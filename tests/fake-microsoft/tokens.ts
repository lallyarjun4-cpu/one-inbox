// The tokens Microsoft hands out. Apps must treat all but the ID token as strings without a meaning.
import { createHash, generateKeyPairSync, randomBytes, randomUUID, sign } from 'node:crypto';
import type { KeyObject } from 'node:crypto';
import type { Mailbox } from './store.ts';

export interface AccessToken { mailbox: Mailbox; scopes: Set<string>; expiresAt: number }

const LOGIN = 'https://login.microsoftonline.com';
export const TOKEN_SECONDS = 3599;

let keys: { privateKey: KeyObject; publicKey: KeyObject; kid: string } | null = null;

/** One key per run, made the first time it is needed. */
function signingKeys() {
  if (!keys) {
    const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
    keys = { ...pair, kid: createHash('sha256').update(pair.publicKey.export({ type: 'spki', format: 'der' })).digest('base64url').slice(0, 27) };
  }
  return keys;
}

/** What Microsoft publishes for checking signatures. */
export function publicKeys() {
  const { publicKey, kid } = signingKeys();
  return { keys: [{ ...publicKey.export({ format: 'jwk' }), use: 'sig', kid, x5t: kid, issuer: `${LOGIN}/{tenantid}/v2.0` }] };
}

function jwt(claims: Record<string, unknown>): string {
  const { privateKey, kid } = signingKeys();
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const body = `${part({ typ: 'JWT', alg: 'RS256', kid })}.${part(claims)}`;
  return `${body}.${sign('RSA-SHA256', Buffer.from(body), privateKey).toString('base64url')}`;
}

/** The person as this one app knows them: another app would see another value. */
const pairwise = (mailbox: Mailbox, clientId: string) =>
  createHash('sha256').update(`${mailbox.objectId} ${clientId}`).digest('base64url').padStart(43, 'A').slice(0, 43);

function times() {
  const now = Math.floor(Date.now() / 1000);
  return { iat: now, nbf: now, exp: now + TOKEN_SECONDS + 1 };
}

/** Some claims only come with their scope, as documented. */
export function idToken(mailbox: Mailbox, clientId: string, scopes: string[], nonce: string | null): string {
  return jwt({
    ver: '2.0',
    iss: `${LOGIN}/${mailbox.tenantId}/v2.0`,
    sub: pairwise(mailbox, clientId),
    aud: clientId,
    ...times(),
    ...(scopes.includes('profile') ? { name: mailbox.name, preferred_username: mailbox.email, oid: mailbox.objectId } : {}),
    ...(scopes.includes('email') ? { email: mailbox.email } : {}),
    tid: mailbox.tenantId,
    ...(nonce === null ? {} : { nonce }),
    aio: randomBytes(48).toString('base64url'),
    rh: `1.${randomBytes(30).toString('base64url')}.`,
    uti: randomBytes(16).toString('base64url'),
  });
}

/** Personal accounts get a long string, work accounts a JWT made for Graph. */
export function accessTokenText(mailbox: Mailbox, clientId: string, scopes: string[]): string {
  if (mailbox.kind === 'personal') return `EwB4${randomBytes(900).toString('base64')}`;
  return jwt({
    aud: '00000003-0000-0000-c000-000000000000', iss: `https://sts.windows.net/${mailbox.tenantId}/`, ...times(),
    appid: clientId, name: mailbox.name, oid: mailbox.objectId, scp: scopes.join(' '), sub: pairwise(mailbox, 'graph'),
    tid: mailbox.tenantId, upn: mailbox.email, uti: randomBytes(16).toString('base64url'), ver: '1.0',
  });
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!*$';
const scramble = (length: number) => Array.from(randomBytes(length), byte => LETTERS[byte % LETTERS.length]).join('');

/** Codes and refresh tokens. The personal ones hold characters that have to survive being put in a form. */
export const codeText = (mailbox: Mailbox) =>
  mailbox.kind === 'personal' ? `M.C559_BL2.2.U.${randomUUID()}` : `1.AXkA${randomBytes(600).toString('base64url')}`;
export const refreshTokenText = (mailbox: Mailbox) =>
  mailbox.kind === 'personal' ? `M.C559_BL2.0.U.-${scramble(380)}$$` : `1.AXkA${randomBytes(700).toString('base64url')}`;
