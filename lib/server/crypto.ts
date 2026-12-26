// Locks what must not be readable in the database or in a cookie, and makes random tokens.

import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from './env.ts';
import { Problem } from './http.ts';

// At the front of everything sealed, so the way of locking can change without losing what is saved.
const VERSION = 'v1.';
const IV = 12;
const TAG = 16;

export const SHORTEST_SECRET = 32;

/** Only opens again with the same purpose: what was sealed for one mailbox is no use in another. */
export function seal(text: string, purpose: string): string {
  return sealBytes(Buffer.from(text), purpose);
}

export function sealBytes(content: Uint8Array, purpose: string): string {
  const iv = randomBytes(IV);
  const cipher = createCipheriv('aes-256-gcm', key(purpose), iv, { authTagLength: TAG });
  cipher.setAAD(Buffer.from(VERSION + purpose));
  const locked = Buffer.concat([cipher.update(content), cipher.final()]);
  return VERSION + Buffer.concat([iv, cipher.getAuthTag(), locked]).toString('base64url');
}

/** Null when it can't be opened: changed on the way, meant for something else, or APP_SECRET is a new one. */
export function unseal(sealed: string, purpose: string): string | null {
  return unsealBytes(sealed, purpose)?.toString('utf8') ?? null;
}

export function unsealBytes(sealed: string, purpose: string): Buffer | null {
  if (!sealed.startsWith(VERSION)) return null;
  const bytes = Buffer.from(sealed.slice(VERSION.length), 'base64url');
  if (bytes.length < IV + TAG) return null;
  const decipher = createDecipheriv('aes-256-gcm', key(purpose), bytes.subarray(0, IV), { authTagLength: TAG });
  decipher.setAAD(Buffer.from(VERSION + purpose));
  decipher.setAuthTag(bytes.subarray(IV, IV + TAG));
  try {
    return Buffer.concat([decipher.update(bytes.subarray(IV + TAG)), decipher.final()]);
  } catch {
    return null;
  }
}

/** 256 random bits, safe in a cookie or an address. */
export function randomToken(): string {
  return randomBytes(32).toString('base64url');
}

/** For things that are random already, such as session tokens. Not for passwords. */
export function hash(text: string): string {
  return createHash('sha256').update(text).digest('base64url');
}

/** Takes the same time whether the two differ at the start, at the end or in length. */
export function equal(a: string, b: string): boolean {
  const digest = (text: string) => createHash('sha256').update(text).digest();
  return timingSafeEqual(digest(a), digest(b));
}

function key(purpose: string): Uint8Array {
  const { appSecret } = env();
  if (appSecret.length < SHORTEST_SECRET) throw new Problem('server', 'This site is not set up yet: APP_SECRET is missing or too short.');
  return new Uint8Array(hkdfSync('sha256', appSecret, 'one-inbox', purpose, 32));
}
