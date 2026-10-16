// Minimal Google OAuth 2.0 client (spec 13): PKCE, authorization URL, code
// exchange, access token refresh and id_token decoding. Only fetch +
// node:crypto, no SDK. The id_token comes straight from Google's token
// endpoint over TLS, so decoding it and checking aud / iss / exp is enough.

import { createHash, randomBytes } from 'node:crypto';

const AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];
export const OAUTH_REQUEST_TIMEOUT_MS = 10_000;

export const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.readonly';
const LOCALHOST_SCOPES = ['openid', 'email', CALENDAR_SCOPE].join(' ');

export class GoogleOAuthError extends Error {
  /** OAuth error code from Google's JSON body (e.g. "invalid_grant"), if any. */
  readonly code: string | null;

  constructor(message: string, code: string | null = null) {
    super(message);
    this.name = 'GoogleOAuthError';
    this.code = code;
  }
}

export interface TokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
  id_token?: string;
}

export interface IdTokenIdentity {
  email: string;
  emailVerified: boolean;
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

export function createPkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = randomToken(48);
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
  return { codeVerifier, codeChallenge };
}

export function buildAuthUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
  loginHint: string;
}): string {
  const url = new URL(AUTH_ENDPOINT);
  url.search = new URLSearchParams({
    client_id: params.clientId,
    redirect_uri: params.redirectUri,
    response_type: 'code',
    scope: LOCALHOST_SCOPES,
    access_type: 'offline',
    // Without consent Google does not hand out a new refresh token, and the
    // token only lives in memory, so every startup needs a fresh one.
    prompt: 'consent',
    state: params.state,
    code_challenge: params.codeChallenge,
    code_challenge_method: 'S256',
    login_hint: params.loginHint,
  }).toString();
  return url.toString();
}

/** POSTs a form to a Google OAuth endpoint and returns the JSON body, or throws GoogleOAuthError. */
export async function postOAuthForm(endpoint: string, form: Record<string, string>): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(form).toString(),
      signal: AbortSignal.timeout(OAUTH_REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw new GoogleOAuthError(`Google OAuth request failed: ${(error as Error).message}`);
  }

  const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
  if (!response.ok) {
    const code = typeof body?.error === 'string' ? body.error : null;
    throw new GoogleOAuthError(`Google OAuth responded ${response.status}${code ? ` (${code})` : ''}`, code);
  }
  if (!body) throw new GoogleOAuthError('Google OAuth returned an invalid body');
  return body;
}

function asTokenResponse(body: unknown): TokenResponse {
  const token = body as Partial<TokenResponse>;
  if (typeof token.access_token !== 'string' || typeof token.expires_in !== 'number') {
    throw new GoogleOAuthError('Google OAuth returned no access token');
  }
  return token as TokenResponse;
}

export async function exchangeCode(params: {
  clientId: string;
  clientSecret: string;
  code: string;
  codeVerifier: string;
  redirectUri: string;
}): Promise<TokenResponse> {
  const body = await postOAuthForm(TOKEN_ENDPOINT, {
    client_id: params.clientId,
    client_secret: params.clientSecret,
    code: params.code,
    code_verifier: params.codeVerifier,
    redirect_uri: params.redirectUri,
    grant_type: 'authorization_code',
  });
  return asTokenResponse(body);
}

/** Throws GoogleOAuthError with code "invalid_grant" when the refresh token was revoked or expired. */
export async function refreshAccessToken(params: {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}): Promise<TokenResponse> {
  const body = await postOAuthForm(TOKEN_ENDPOINT, {
    client_id: params.clientId,
    client_secret: params.clientSecret,
    refresh_token: params.refreshToken,
    grant_type: 'refresh_token',
  });
  return asTokenResponse(body);
}

/** Decodes an id_token from the token endpoint and checks aud, iss and exp. */
export function decodeIdToken(idToken: string, clientId: string, now = Date.now()): IdTokenIdentity {
  const payloadPart = idToken.split('.')[1];
  if (!payloadPart) throw new GoogleOAuthError('Malformed id_token');

  let claims: Record<string, unknown>;
  try {
    claims = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8'));
  } catch {
    throw new GoogleOAuthError('Malformed id_token');
  }

  if (claims.aud !== clientId) throw new GoogleOAuthError('id_token audience mismatch');
  if (typeof claims.iss !== 'string' || !GOOGLE_ISSUERS.includes(claims.iss)) {
    throw new GoogleOAuthError('id_token issuer mismatch');
  }
  if (typeof claims.exp !== 'number' || claims.exp * 1000 <= now) {
    throw new GoogleOAuthError('id_token expired');
  }
  if (typeof claims.email !== 'string') throw new GoogleOAuthError('id_token has no email');

  return {
    email: claims.email,
    emailVerified: claims.email_verified === true || claims.email_verified === 'true',
  };
}

const DEVICE_CODE_ENDPOINT = 'https://oauth2.googleapis.com/device/code';
const DEVICE_GRANT_TYPE = 'urn:ietf:params:oauth:grant-type:device_code';
// The device flow only proves identity: Google does not allow calendar scopes on it.
const DEVICE_SCOPES = 'openid email';

export interface DeviceCodeResponse {
  device_code: string;
  user_code: string;
  verification_url: string;
  expires_in: number;
  interval: number;
}

export async function requestDeviceCode(clientId: string): Promise<DeviceCodeResponse> {
  const body = (await postOAuthForm(DEVICE_CODE_ENDPOINT, {
    client_id: clientId,
    scope: DEVICE_SCOPES,
  })) as Partial<DeviceCodeResponse>;
  if (
    typeof body.device_code !== 'string' ||
    typeof body.user_code !== 'string' ||
    typeof body.verification_url !== 'string' ||
    typeof body.expires_in !== 'number'
  ) {
    throw new GoogleOAuthError('Google returned an invalid device code');
  }
  return { ...body, interval: typeof body.interval === 'number' ? body.interval : 5 } as DeviceCodeResponse;
}

/**
 * Polls the device flow once. While the user has not finished, throws
 * GoogleOAuthError with code "authorization_pending", "slow_down",
 * "access_denied" or "expired_token".
 */
export async function pollDeviceToken(params: {
  clientId: string;
  clientSecret: string;
  deviceCode: string;
}): Promise<TokenResponse> {
  const body = await postOAuthForm(TOKEN_ENDPOINT, {
    client_id: params.clientId,
    client_secret: params.clientSecret,
    device_code: params.deviceCode,
    grant_type: DEVICE_GRANT_TYPE,
  });
  return asTokenResponse(body);
}

export function hasScope(grantedScope: string | undefined, scope: string): boolean {
  return (grantedScope ?? '').split(' ').includes(scope);
}
