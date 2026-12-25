// Who is logged in: a random token in a cookie. The database only knows its hash, so a copy of the
// database is no use for getting in.

import { setTimeout as pause } from 'node:timers/promises';
import { readCookie, writeCookie } from './cookies.ts';
import { hash, randomToken } from './crypto.ts';
import { db } from './db.ts';
import { isMember } from './discord.ts';
import { Problem } from './http.ts';

const COOKIE = 'one-inbox';
const DAYS = 60;

/** The id of the person who is logged in. */
export async function requirePerson(request: Request): Promise<string> {
  const session = await findSession(request);
  if (!session) throw new Problem('signed-out', 'You are logged out. Log in again to carry on.');
  if (session.due && !(await renew(session))) {
    throw new Problem('signed-out', 'You are no longer in the Discord server this site is for, so you have been logged out.');
  }
  return session.user_id;
}

/** The same, for pages and trips: nobody is fine too. */
export async function currentPerson(request: Request): Promise<string | null> {
  return (await findSession(request))?.user_id ?? null;
}

interface Session {
  token_hash: string;
  user_id: string;
  discord_id: string;
  due: boolean; // for its daily renewal
}

async function findSession(request: Request): Promise<Session | null> {
  const token = readCookie(request, COOKIE);
  if (!token) return null;
  const [session] = await db.query<Session>(
    `select s.token_hash, s.user_id, u.discord_id, s.used_at < now() - interval '1 day' as due
     from one_inbox.sessions s join one_inbox.users u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now()`,
    [hash(token)],
  );
  return session ?? null;
}

/** At most once a day: the session lasts 60 days from now, if they are still in the server. False: they aren't. */
async function renew(session: Session): Promise<boolean> {
  // Opening the site sends several requests at once. The first one asks Discord, the others carry on.
  const first = await db.query(
    `with used as (
       update one_inbox.sessions set used_at = now() where token_hash = $1 and used_at < now() - interval '1 day' returning user_id
     )
     update one_inbox.users u set seen_at = now() from used where u.id = used.user_id returning 1`,
    [session.token_hash],
  );
  if (!first.length) return true;

  // Three seconds at most: nobody should have to wait because Discord is having a bad day.
  const member = await Promise.race([isMember(session.discord_id), pause(3_000, null, { ref: false })]).catch(() => null);
  if (member === false) {
    await db.query('delete from one_inbox.sessions where user_id = $1', [session.user_id]);
    return false;
  }
  if (member) {
    await db.query('update one_inbox.sessions set expires_at = now() + make_interval(days => $2) where token_hash = $1', [session.token_hash, DAYS]);
  } else {
    // Discord didn't say. They stay logged in, and are due again in ten minutes. Not at the next request:
    // while Discord is down, every click would have to wait for it.
    await db.query(`update one_inbox.sessions set used_at = now() - interval '23 hours 50 minutes' where token_hash = $1`, [session.token_hash]);
  }
  return true;
}

/** Answers with the cookie to send along. Whoever was logged in here before is not any more. */
export async function startSession(request: Request, userId: string): Promise<string> {
  const token = randomToken();
  const before = readCookie(request, COOKIE);
  await db.query('delete from one_inbox.sessions where token_hash = $1 or expires_at <= now()', [before ? hash(before) : '']);
  await db.query('insert into one_inbox.sessions (token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(days => $3))', [
    hash(token),
    userId,
    DAYS,
  ]);
  return sessionCookie(request, token);
}

/** The same cookie again, for another 60 days, so the browser doesn't forget it before the session ends.
 *  The screen asks for /api/me whenever it opens, so it goes along with that. */
export function keepSession(request: Request): string {
  return sessionCookie(request, readCookie(request, COOKIE) ?? '');
}

/** Logs out this browser, or everywhere. Answers with the cookie that clears this one. */
export async function endSession(request: Request, everywhere = false): Promise<string> {
  const session = await findSession(request);
  if (session && everywhere) await db.query('delete from one_inbox.sessions where user_id = $1', [session.user_id]);
  else if (session) await db.query('delete from one_inbox.sessions where token_hash = $1', [session.token_hash]);
  return clearedSession(request);
}

export function clearedSession(request: Request): string {
  return writeCookie(request, COOKIE, '', 0);
}

function sessionCookie(request: Request, token: string): string {
  return writeCookie(request, COOKIE, token, DAYS * 24 * 60 * 60);
}
