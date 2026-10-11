// Minimal ONVIF client for the camera PTZ (spec 09). Hand-built SOAP 1.2
// envelopes over fetch, WS-Security UsernameToken (PasswordDigest) via
// node:crypto, and tag lookup by local name (prefixes vary between vendors).
// Runs only in the Vite Node process; never imported from src/.

import { createHash, randomBytes } from 'node:crypto';

export interface OnvifConfig {
  host: string;
  port: number;
  username: string;
  password: string;
  timeoutMs: number;
}

export interface OnvifClient {
  continuousMove(pan: number, tilt: number): Promise<void>; // -1..1 each axis
  stop(): Promise<void>;
  gotoHome(): Promise<void>;
}

// Short, user-facing message (shown in the viewer OSD). Never contains the password.
export class OnvifError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OnvifError';
  }
}

interface OnvifSession {
  clockOffsetMs: number;
  ptzXAddr: string;
  profileToken: string;
}

const NS_DEVICE = 'http://www.onvif.org/ver10/device/wsdl';
const NS_MEDIA = 'http://www.onvif.org/ver10/media/wsdl';
const NS_PTZ = 'http://www.onvif.org/ver20/ptz/wsdl';
const NS_SCHEMA = 'http://www.onvif.org/ver10/schema';

const WSSE_NS = 'http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd';
const WSU_NS = 'http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-utility-1.0.xsd';
const PASSWORD_DIGEST_TYPE =
  'http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordDigest';
const NONCE_ENCODING_TYPE =
  'http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-soap-message-security-1.0#Base64Binary';

// --- XML helpers -----------------------------------------------------------

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function unescapeXml(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

// Matches <prefix:Name ...>inner</prefix:Name> (or without prefix), non-greedy.
function elementRegex(localName: string, flags = ''): RegExp {
  return new RegExp(
    `<(?:[\\w.-]+:)?${localName}(?=[\\s>/])([^>]*)>([\\s\\S]*?)</(?:[\\w.-]+:)?${localName}\\s*>`,
    flags,
  );
}

function findElement(xml: string, localName: string): { attrs: string; inner: string } | null {
  const match = elementRegex(localName).exec(xml);
  return match ? { attrs: match[1], inner: match[2] } : null;
}

function findText(xml: string, localName: string): string | null {
  const element = findElement(xml, localName);
  return element ? unescapeXml(element.inner.trim()) : null;
}

function hasElement(xml: string, localName: string): boolean {
  return new RegExp(`<(?:[\\w.-]+:)?${localName}(?=[\\s>/])`).test(xml);
}

// --- SOAP transport --------------------------------------------------------

function buildSecurityHeader(username: string, password: string, clockOffsetMs: number): string {
  const nonce = randomBytes(16);
  // Camera-clock time, second precision (some firmwares reject milliseconds).
  const created = new Date(Date.now() + clockOffsetMs).toISOString().replace(/\.\d{3}Z$/, 'Z');
  const digest = createHash('sha1')
    .update(Buffer.concat([nonce, Buffer.from(created, 'utf8'), Buffer.from(password, 'utf8')]))
    .digest('base64');

  return (
    `<wsse:Security s:mustUnderstand="1" xmlns:wsse="${WSSE_NS}" xmlns:wsu="${WSU_NS}">` +
    '<wsse:UsernameToken>' +
    `<wsse:Username>${escapeXml(username)}</wsse:Username>` +
    `<wsse:Password Type="${PASSWORD_DIGEST_TYPE}">${digest}</wsse:Password>` +
    `<wsse:Nonce EncodingType="${NONCE_ENCODING_TYPE}">${nonce.toString('base64')}</wsse:Nonce>` +
    `<wsu:Created>${created}</wsu:Created>` +
    '</wsse:UsernameToken>' +
    '</wsse:Security>'
  );
}

function buildEnvelope(body: string, securityHeader: string | null): string {
  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope">' +
    (securityHeader ? `<s:Header>${securityHeader}</s:Header>` : '') +
    `<s:Body>${body}</s:Body>` +
    '</s:Envelope>'
  );
}

// Turns a SOAP Fault into a short message. Subcodes (ter:NotAuthorized, ...)
// are checked first; the Reason text is the fallback.
function describeFault(xml: string): string {
  const fault = findElement(xml, 'Fault');
  if (!fault) return 'Unknown camera error';

  const codes = [...fault.inner.matchAll(elementRegex('Value', 'g'))].map((m) =>
    m[2].trim().replace(/^[\w.-]+:/, ''),
  );
  if (codes.some((code) => /NotAuthorized|FailedAuthentication|InvalidSecurity/i.test(code))) {
    return 'Authentication failed';
  }
  if (codes.some((code) => /NoHomePosition|NoSuchHomePosition/i.test(code))) {
    return 'Home position not supported';
  }
  if (codes.some((code) => /ActionNotSupported|NotSupported/i.test(code))) {
    return 'Operation not supported';
  }

  const reason = findText(fault.inner, 'Text');
  if (reason) return reason;
  const specific = codes.filter((code) => !/^(Sender|Receiver)$/.test(code)).pop();
  return specific ?? 'Unknown camera error';
}

async function soapRequest(
  url: string,
  action: string,
  body: string,
  securityHeader: string | null,
  timeoutMs: number,
): Promise<string> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': `application/soap+xml; charset=utf-8; action="${action}"` },
      body: buildEnvelope(body, securityHeader),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') {
      throw new OnvifError('Camera timed out');
    }
    throw new OnvifError('Camera not reachable');
  }

  const text = await response.text().catch(() => '');
  if (hasElement(text, 'Fault')) throw new OnvifError(describeFault(text));
  if (response.status === 401) throw new OnvifError('Authentication failed');
  if (!response.ok) throw new OnvifError(`Camera HTTP ${response.status}`);
  return text;
}

// --- Session initialization ------------------------------------------------

// Camera clock minus local clock, from the UTC part of GetSystemDateAndTime.
// Falls back to 0 if the camera only reports local time or answers a Fault.
async function fetchClockOffset(deviceUrl: string, timeoutMs: number): Promise<number> {
  let xml: string;
  try {
    xml = await soapRequest(
      deviceUrl,
      `${NS_DEVICE}/GetSystemDateAndTime`,
      `<tds:GetSystemDateAndTime xmlns:tds="${NS_DEVICE}"/>`,
      null,
      timeoutMs,
    );
  } catch (error) {
    if (error instanceof OnvifError && /not reachable|timed out/.test(error.message)) throw error;
    return 0;
  }

  const utc = findElement(xml, 'UTCDateTime');
  if (!utc) return 0;
  const field = (name: string) => Number(findText(utc.inner, name));
  const cameraMs = Date.UTC(
    field('Year'),
    field('Month') - 1,
    field('Day'),
    field('Hour'),
    field('Minute'),
    field('Second'),
  );
  return Number.isFinite(cameraMs) ? cameraMs - Date.now() : 0;
}

export function createOnvifClient(config: OnvifConfig): OnvifClient {
  const deviceUrl = `http://${config.host}:${config.port}/onvif/device_service`;
  let sessionPromise: Promise<OnvifSession> | null = null;

  async function initSession(): Promise<OnvifSession> {
    const clockOffsetMs = await fetchClockOffset(deviceUrl, config.timeoutMs);
    const auth = () => buildSecurityHeader(config.username, config.password, clockOffsetMs);

    const capabilitiesXml = await soapRequest(
      deviceUrl,
      `${NS_DEVICE}/GetCapabilities`,
      `<tds:GetCapabilities xmlns:tds="${NS_DEVICE}"><tds:Category>All</tds:Category></tds:GetCapabilities>`,
      auth(),
      config.timeoutMs,
    );
    const mediaXAddr = findText(findElement(capabilitiesXml, 'Media')?.inner ?? '', 'XAddr');
    const ptzXAddr = findText(findElement(capabilitiesXml, 'PTZ')?.inner ?? '', 'XAddr');
    if (!mediaXAddr) throw new OnvifError('Media service not found');
    if (!ptzXAddr) throw new OnvifError('PTZ not supported');

    const profilesXml = await soapRequest(
      mediaXAddr,
      `${NS_MEDIA}/GetProfiles`,
      `<trt:GetProfiles xmlns:trt="${NS_MEDIA}"/>`,
      auth(),
      config.timeoutMs,
    );
    let profileToken: string | null = null;
    for (const match of profilesXml.matchAll(elementRegex('Profiles', 'g'))) {
      const [, attrs, inner] = match;
      if (!hasElement(inner, 'PTZConfiguration')) continue;
      const token = /\btoken="([^"]*)"/.exec(attrs)?.[1];
      if (token) {
        profileToken = unescapeXml(token);
        break;
      }
    }
    if (!profileToken) throw new OnvifError('No PTZ profile found');

    return { clockOffsetMs, ptzXAddr, profileToken };
  }

  function getSession(): Promise<OnvifSession> {
    if (!sessionPromise) {
      sessionPromise = initSession();
      sessionPromise.catch(() => {
        sessionPromise = null;
      });
    }
    return sessionPromise;
  }

  // Runs a PTZ operation; any failure drops the cached session so the next
  // command re-initializes (e.g. after the camera rebooted).
  async function ptzRequest(operation: string, buildBody: (profileToken: string) => string) {
    try {
      const session = await getSession();
      await soapRequest(
        session.ptzXAddr,
        `${NS_PTZ}/${operation}`,
        buildBody(escapeXml(session.profileToken)),
        buildSecurityHeader(config.username, config.password, session.clockOffsetMs),
        config.timeoutMs,
      );
    } catch (error) {
      sessionPromise = null;
      throw error instanceof OnvifError ? error : new OnvifError('Unexpected PTZ error');
    }
  }

  return {
    continuousMove(pan, tilt) {
      return ptzRequest(
        'ContinuousMove',
        (token) =>
          `<tptz:ContinuousMove xmlns:tptz="${NS_PTZ}" xmlns:tt="${NS_SCHEMA}">` +
          `<tptz:ProfileToken>${token}</tptz:ProfileToken>` +
          `<tptz:Velocity><tt:PanTilt x="${pan}" y="${tilt}"/></tptz:Velocity>` +
          '</tptz:ContinuousMove>',
      );
    },

    stop() {
      return ptzRequest(
        'Stop',
        (token) =>
          `<tptz:Stop xmlns:tptz="${NS_PTZ}">` +
          `<tptz:ProfileToken>${token}</tptz:ProfileToken>` +
          '<tptz:PanTilt>true</tptz:PanTilt>' +
          '<tptz:Zoom>false</tptz:Zoom>' +
          '</tptz:Stop>',
      );
    },

    async gotoHome() {
      try {
        await ptzRequest(
          'GotoHomePosition',
          (token) =>
            `<tptz:GotoHomePosition xmlns:tptz="${NS_PTZ}">` +
            `<tptz:ProfileToken>${token}</tptz:ProfileToken>` +
            '</tptz:GotoHomePosition>',
        );
      } catch (error) {
        if (error instanceof OnvifError && error.message === 'Operation not supported') {
          throw new OnvifError('Home position not supported');
        }
        throw error;
      }
    },
  };
}
