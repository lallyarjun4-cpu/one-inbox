// The keys to each mailbox. Saved sealed, so a copy of the database opens nothing, and renewed in time.

import { seal, unseal } from './crypto.ts';
import { db } from './db.ts';
import { Problem } from './http.ts';
import { MicrosoftRefusal, refreshTokens, type Tokens } from './microsoft.ts';
import { mayReadFor } from './session.ts';
import { isUuid } from './text.ts';

const SPARE = 5 * 60_000; // an access token with less than this left is renewed first

const SIGN_IN_AGAIN = 'Microsoft wants you to sign in to this mailbox again.';
const RENEW_SECRET = "This site's Microsoft password (its client secret) has run out or is wrong. Whoever runs the site needs to renew it.";
const NOT_LET_IN = 'Microsoft no longer lets this site in. Connect this mailbox again. If that does not help, whoever runs the site needs to check its app at Microsoft.';

// Opening the page asks for several things at once. They wait for the same new token instead of each getting one.
const refreshing = new Map<string, Promise<string>>();

/** An access token that works now. Pass the one Outlook just refused to get a new one. */
export async function accessToken(accountId: string, refused?: string): Promise<string> {
  const row = await readRow(accountId);
  const tokens = openTokens(accountId, row.tokens);
  if (!tokens) return signInAgain(accountId, row.tokens, refused);
  if (tokens.access !== refused && tokens.until - Date.now() > SPARE) return tokens.access;

  let fresh = refreshing.get(accountId);
  if (!fresh) {
    fresh = refresh(accountId, row.tokens, tokens, refused).finally(() => refreshing.delete(accountId));
    refreshing.set(accountId, fresh);
  }
  return fresh;
}

export function sealTokens(accountId: string, tokens: Tokens): string {
  return seal(JSON.stringify(tokens), purpose(accountId));
}

const purpose = (accountId: string) => `tokens of mailbox ${accountId}`;

/** Null when APP_SECRET is no longer the one they were sealed with. */
function openTokens(accountId: string, sealed: string): Tokens | null {
  const text = unseal(sealed, purpose(accountId));
  return text ? (JSON.parse(text) as Tokens) : null;
}

interface Row {
  tokens: string;
  status: string;
  problem: string | null;
  user_id: string;
  discord_id: string;
  on_hold: boolean | null; // they logged out everywhere, see session.ts
  away: boolean; // not seen for a day. Everybody who is here themselves has just been seen
}

/** Everything read from Outlook starts here, so this is also where it stops. */
async function readRow(accountId: string): Promise<Row> {
  const [row] = isUuid(accountId)
    ? await db.query<Row>(
        `select a.tokens, a.status, a.problem, a.user_id, u.discord_id, a.wait_until = 'infinity' as on_hold,
           u.seen_at < now() - interval '1 day' as away
         from one_inbox.accounts a join one_inbox.users u on u.id = a.user_id where a.id = $1`,
        [accountId],
      )
    : [];
  if (!row) throw new Problem('not-found', 'That mailbox is not connected here any more.');
  if (row.on_hold || (row.away && !(await mayReadFor(row.user_id, row.discord_id)))) {
    throw new Problem('signed-out', 'This mailbox is left alone until you log in again.');
  }
  // Nothing changes until the person has been to Microsoft, so there is no point in asking again.
  if (row.status === 'reconnect') throw new Problem('reconnect', row.problem ?? SIGN_IN_AGAIN);
  return row;
}

async function refresh(accountId: string, sealed: string, tokens: Tokens, refused?: string): Promise<string> {
  let fresh: Tokens;
  try {
    fresh = await refreshTokens(tokens.refresh);
  } catch (error) {
    if (!(error instanceof MicrosoftRefusal)) throw error;
    switch (error.reason) {
      case 'grant':
      case 'person':
      case 'admin':
        return signInAgain(accountId, sealed, refused);
      case 'secret':
      case 'app': {
        // Nothing the owner of the mailbox can do. It is tried again by itself, for when it has been put right.
        console.error(error.message);
        const problem = error.reason === 'secret' ? RENEW_SECRET : NOT_LET_IN;
        await db.query(`update one_inbox.accounts set status = 'error', problem = $2 where id = $1 and status <> 'reconnect'`, [accountId, problem]);
        throw new Problem('microsoft', problem);
      }
      case 'busy':
        throw new Problem('busy', 'Microsoft asked us to slow down. Try again in a minute.');
      default:
        throw new Problem('microsoft', 'Microsoft is not answering properly right now. Try again in a minute.');
    }
  }
  // Somebody else may have saved newer ones meanwhile, for example by signing in again. Those stay.
  await db.query('update one_inbox.accounts set tokens = $2 where id = $1 and tokens = $3', [accountId, sealTokens(accountId, fresh), sealed]);
  return fresh.access;
}

/** Marks the mailbox, unless its owner has signed in again since these tokens were read. */
async function signInAgain(accountId: string, sealed: string, refused?: string): Promise<string> {
  const marked = await db.query(
    `update one_inbox.accounts set status = 'reconnect', problem = $3 where id = $1 and tokens = $2 returning 1`,
    [accountId, sealed, SIGN_IN_AGAIN],
  );
  if (marked.length) throw new Problem('reconnect', SIGN_IN_AGAIN);
  refreshing.delete(accountId);
  return accessToken(accountId, refused);
}
