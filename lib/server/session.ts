// Who is signed in: a random token in a cookie. The database only knows its hash, so a copy of the
// database is no use for getting in.

import { readCookie, writeCookie } from './cookies.ts';
import { hash, randomToken } from './crypto.ts';
import { db } from './db.ts';
import { Problem } from './http.ts';

const COOKIE = 'one-inbox';
const DAYS = 60;

/** The id of the signed-in person. */
export async function requirePerson(request: Request): Promise<string> {
  const person = await currentPerson(request);
  if (!person) throw new Problem('signed-out', 'You are signed out. Sign in again to carry on.');
  return person;
}

export async function currentPerson(request: Request): Promise<string | null> {
  const token = readCookie(request, COOKIE);
  if (!token) return null;
  const [session] = await db.query<{ user_id: string }>(
    'select user_id from one_inbox.sessions where token_hash = $1 and expires_at > now()',
    [hash(token)],
  );
  return session?.user_id ?? null;
}

/** Answers with the cookie to send along. */
export async function startSession(request: Request, userId: string): Promise<string> {
  const token = randomToken();
  await db.query(
    `insert into one_inbox.sessions (token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(days => $3))`,
    [hash(token), userId, DAYS],
  );
  await db.query('delete from one_inbox.sessions where expires_at <= now()');
  return sessionCookie(request, token);
}

/** At most once a day, so staying signed in doesn't cost a write each time. Answers with the cookie to
 *  send again, or null when it isn't time yet. The screen asks for /api/me whenever it opens: done there. */
export async function renewSession(request: Request): Promise<string | null> {
  const token = readCookie(request, COOKIE);
  if (!token) return null;
  const renewed = await db.query(
    `update one_inbox.sessions set used_at = now(), expires_at = now() + make_interval(days => $2)
     where token_hash = $1 and expires_at > now() and used_at < now() - interval '1 day' returning 1`,
    [hash(token), DAYS],
  );
  return renewed.length ? sessionCookie(request, token) : null;
}

/** Signs out this browser, or every browser. Answers with the cookie that clears this one. */
export async function endSession(request: Request, everywhere = false): Promise<string> {
  const token = readCookie(request, COOKIE);
  if (token) {
    const mine = everywhere
      ? 'user_id = (select user_id from one_inbox.sessions where token_hash = $1 and expires_at > now())'
      : 'token_hash = $1';
    await db.query(`delete from one_inbox.sessions where ${mine}`, [hash(token)]);
  }
  return clearedSession(request);
}

export function clearedSession(request: Request): string {
  return writeCookie(request, COOKIE, '', 0);
}

function sessionCookie(request: Request, token: string): string {
  return writeCookie(request, COOKIE, token, DAYS * 24 * 60 * 60);
}
