// Encrypted on-disk store for the Google Calendar refresh token (spec 13), so
// the calendar stays connected across restarts of the app.
//
// File (.calendar-token in the project root, git-ignored):
//   JSON { v: 1, iv, tag, data } in base64, where data is
//   JSON { email, refreshToken, savedAt, scope? } encrypted with AES-256-GCM.
//   scope (spec 15) is missing in files saved before Tasks: calendar only.
// The key is derived from CALENDAR_TOKEN_SECRET, so the file alone is useless
// without the .env.

import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const TOKEN_FILE = resolve(process.cwd(), '.calendar-token');
const TOKEN_TMP_FILE = `${TOKEN_FILE}.tmp`;
const KEY_SALT = 'lgm-calendar-token';
const FILE_VERSION = 1;

export interface StoredToken {
  email: string;
  refreshToken: string;
  savedAt: number; // epoch ms
  scope?: string; // granted scopes, space separated; absent = old file, calendar only
}

interface TokenFile {
  v: number;
  iv: string;
  tag: string;
  data: string;
}

function deriveKey(secret: string): Buffer {
  return scryptSync(secret, KEY_SALT, 32);
}

export function deleteToken() {
  rmSync(TOKEN_FILE, { force: true });
  rmSync(TOKEN_TMP_FILE, { force: true });
}

// Written to a temp file and renamed, so a crash never leaves half a file.
export function saveToken(token: StoredToken, secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', deriveKey(secret), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(token), 'utf8'), cipher.final()]);
  const file: TokenFile = {
    v: FILE_VERSION,
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    data: data.toString('base64'),
  };
  writeFileSync(TOKEN_TMP_FILE, JSON.stringify(file), { mode: 0o600 });
  renameSync(TOKEN_TMP_FILE, TOKEN_FILE);
}

/**
 * Returns the stored token for `allowedEmail`, or null when there is none.
 * An unreadable file (secret changed, corrupt) or one for another account is
 * logged and deleted.
 */
export function loadToken(secret: string, allowedEmail: string): StoredToken | null {
  let raw: string;
  try {
    raw = readFileSync(TOKEN_FILE, 'utf8');
  } catch {
    return null; // no file: not connected
  }

  try {
    const file = JSON.parse(raw) as Partial<TokenFile>;
    if (file.v !== FILE_VERSION || !file.iv || !file.tag || !file.data) throw new Error('unknown format');
    const decipher = createDecipheriv('aes-256-gcm', deriveKey(secret), Buffer.from(file.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(file.tag, 'base64'));
    const json = Buffer.concat([decipher.update(Buffer.from(file.data, 'base64')), decipher.final()]).toString('utf8');
    const token = JSON.parse(json) as Partial<StoredToken>;
    if (typeof token.email !== 'string' || typeof token.refreshToken !== 'string') throw new Error('invalid content');
    if (token.email.toLowerCase() !== allowedEmail.toLowerCase()) {
      console.warn('[calendar] stored token belongs to another account; deleted');
      deleteToken();
      return null;
    }
    return {
      email: token.email,
      refreshToken: token.refreshToken,
      savedAt: token.savedAt ?? 0,
      ...(typeof token.scope === 'string' ? { scope: token.scope } : {}),
    };
  } catch (error) {
    console.warn(`[calendar] could not read .calendar-token (${(error as Error).message}); deleted`);
    deleteToken();
    return null;
  }
}
