// Signed browser session for the calendar routes (spec 13).
//
// Cookie value: base64url(JSON { email, exp }) + "." + base64url(HMAC-SHA256).
// It only depends on CALENDAR_SESSION_SECRET, so it survives server restarts;
// rotating the secret invalidates every session.

import { createHmac, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

export const SESSION_COOKIE_NAME = 'lgm_cal_session';
export const SESSION_MAX_AGE_SEC = 30 * 24 * 60 * 60; // 30 days
const SESSION_COOKIE_PATH = '/api/calendar';

interface SessionPayload {
  email: string;
  exp: number; // epoch ms
}

function sign(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

export function createSessionValue(email: string, secret: string, now = Date.now()): string {
  const payload: SessionPayload = { email, exp: now + SESSION_MAX_AGE_SEC * 1000 };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  return `${encoded}.${sign(encoded, secret)}`;
}

/** Returns the session email when the signature, expiry and allowed email check out. */
export function verifySessionValue(
  value: string,
  secret: string,
  allowedEmail: string,
  now = Date.now(),
): string | null {
  const [encoded, signature, ...rest] = value.split('.');
  if (!encoded || !signature || rest.length > 0) return null;

  const expected = Buffer.from(sign(encoded, secret), 'utf8');
  const received = Buffer.from(signature, 'utf8');
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;

  let payload: Partial<SessionPayload>;
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (typeof payload.email !== 'string' || typeof payload.exp !== 'number') return null;
  if (payload.exp <= now) return null;
  if (payload.email.toLowerCase() !== allowedEmail.toLowerCase()) return null;
  return payload.email;
}

export function readCookie(req: IncomingMessage, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return null;
}

// No Secure flag: the LAN dashboard is served over plain http.
export function sessionCookie(value: string): string {
  return `${SESSION_COOKIE_NAME}=${value}; Path=${SESSION_COOKIE_PATH}; Max-Age=${SESSION_MAX_AGE_SEC}; HttpOnly; SameSite=Lax`;
}

export function clearedSessionCookie(): string {
  return `${SESSION_COOKIE_NAME}=; Path=${SESSION_COOKIE_PATH}; Max-Age=0; HttpOnly; SameSite=Lax`;
}
