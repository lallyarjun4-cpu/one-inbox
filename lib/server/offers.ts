// Promo codes. One line per store and code, however many emails and mailboxes it came in.

import type { Offer, OfferQuery, OfferStatus } from '../types.ts';
import { ownAccount } from './accounts.ts';
import { db } from './db.ts';
import { Problem } from './http.ts';
import { searchWords } from './text.ts';

// Every code of one person ($1). The newest email decides the headline, link and last day.
// Each row is read once, on purpose. With the newest ones joined back on afterwards, a database without
// statistics (right after a first load) compared every code with every used one, and took ten times as long.
const CODES = `
  with sent as (
    select o.store_key, o.code_key, o.store, o.code, o.headline, o.url, o.expires_on, o.received_at, o.message_id, m.subject,
      row_number() over newest_first as turn,
      array_agg(o.account_id) over (newest_first rows between unbounded preceding and unbounded following) as account_ids,
      (array_agg(o.expires_on) filter (where o.expires_on is not null)
        over (newest_first rows between unbounded preceding and unbounded following))[1] as known_last_day
    from one_inbox.offers o
    -- Emails archived from here still count, deleted ones don't.
    join one_inbox.messages m on m.id = o.message_id and m.place <> 'trash'
    where o.user_id = $1
    window newest_first as (partition by o.store_key, o.code_key order by o.received_at desc, o.message_id)
  ),
  codes as (
    select s.store_key, s.code_key, s.message_id, s.account_ids, s.store, s.code, s.headline, s.url, s.subject, s.received_at,
      -- The newest email often leaves out the last day an earlier one gave. A last day that had already
      -- gone by when the newest email came is dropped: the store is offering the code again.
      coalesce(s.expires_on, case
        when s.known_last_day >= (s.received_at at time zone 'UTC')::date then s.known_last_day
      end) as expires_on,
      coalesce(k.status, 'active') as status,
      h.shared_at is not null as shared
    from sent s
    left join one_inbox.code_marks k
      on k.user_id = $1 and k.store_key = s.store_key and k.code_key = s.code_key
    left join one_inbox.shares h
      on h.store_key = s.store_key and h.code_key = s.code_key and h.shared_at > now() - interval '30 days'
    where s.turn = 1
  )`;

const COLUMNS = `store_key, code_key, message_id, account_ids, store, code, headline,
  expires_on::text as expires_on, url, subject, received_at, status, shared`;

// Can still be used on the person's own date ($2). With no last day, a code counts for 90 days.
const USABLE = `(status = 'active' and case
  when expires_on is null then received_at >= (($2::date - 90)::timestamp at time zone 'UTC')
  else expires_on >= $2::date
end)`;

interface CodeRow {
  store_key: string;
  code_key: string;
  message_id: string;
  account_ids: string[];
  store: string;
  code: string;
  headline: string;
  expires_on: string | null;
  url: string | null;
  subject: string;
  received_at: Date;
  status: OfferStatus;
  shared: boolean;
}

export async function listOffers(userId: string, query: OfferQuery): Promise<Offer[]> {
  if (query.accountId) await ownAccount(userId, query.accountId);
  const past = query.show === 'past';
  const rows = await db.query<CodeRow>(
    `${CODES}
     select ${COLUMNS} from codes
     where status <> 'hidden' and ${USABLE} = $3 and ($4::uuid is null or $4::uuid = any(account_ids))
     order by ${past ? '' : 'expires_on nulls last,'} received_at desc, store_key, code_key`,
    [userId, checkDay(query.today), !past, query.accountId ?? null],
  );
  const words = searchWords(query.q);
  return rows
    .filter((row) => {
      const text = `${row.store} ${row.code} ${row.headline} ${row.subject}`.toLowerCase();
      return words.every((word) => text.includes(word));
    })
    .map(toOffer);
}

/** How many codes can still be used. The same ones the list shows. */
export async function countCodes(userId: string, today: string): Promise<number> {
  const [row] = await db.query<{ codes: number }>(
    `${CODES} select count(*)::int as codes from codes where ${USABLE}`,
    [userId, checkDay(today)],
  );
  return row?.codes ?? 0;
}

/** One code of this person's, by the id the screens know it by. Anybody else's is `not-found`. */
export async function findOffer(
  userId: string,
  id: string,
): Promise<{ offer: Offer; storeKey: string; codeKey: string }> {
  const [storeKey, codeKey] = readId(id);
  const [row] = await db.query<CodeRow>(
    `${CODES} select ${COLUMNS} from codes where store_key = $2 and code_key = $3`,
    [userId, storeKey, codeKey],
  );
  if (!row) throw gone();
  return { offer: toOffer(row), storeKey, codeKey };
}

/** Remembers that a code was used or removed, or forgets it again ('active'). */
export async function markOffer(userId: string, id: string, status: OfferStatus): Promise<Offer> {
  const { offer, storeKey, codeKey } = await findOffer(userId, id);
  if (status === 'active') {
    await db.query('delete from one_inbox.code_marks where user_id = $1 and store_key = $2 and code_key = $3', [
      userId,
      storeKey,
      codeKey,
    ]);
  } else {
    await db.query(
      `insert into one_inbox.code_marks (user_id, store_key, code_key, status) values ($1, $2, $3, $4)
       on conflict (user_id, store_key, code_key) do update set status = excluded.status, marked_at = now()`,
      [userId, storeKey, codeKey, status],
    );
  }
  return { ...offer, status };
}

function toOffer(row: CodeRow): Offer {
  return {
    id: makeId(row.store_key, row.code_key),
    messageId: row.message_id,
    accountIds: [...new Set(row.account_ids)],
    store: row.store,
    code: row.code,
    headline: row.headline,
    expiresOn: row.expires_on,
    url: row.url,
    subject: row.subject,
    receivedAt: row.received_at.toISOString(),
    status: row.status,
    shared: row.shared,
  };
}

// The id is the store and the code themselves, so it stays the same whichever email is the newest.
function makeId(storeKey: string, codeKey: string): string {
  return Buffer.from(`${storeKey}\n${codeKey}`).toString('base64url');
}

function readId(id: string): [string, string] {
  const [storeKey = '', codeKey = ''] = Buffer.from(id.slice(0, 2000), 'base64url').toString().split('\n');
  if (makeId(storeKey, codeKey) !== id || !codeKey || storeKey.includes('\0') || codeKey.includes('\0')) throw gone();
  return [storeKey, codeKey];
}

function gone(): Problem {
  return new Problem('not-found', 'That code is not here any more.');
}

function checkDay(day: string): string {
  const date = /^20\d\d-\d\d-\d\d$/.test(day) ? new Date(`${day}T00:00:00Z`) : null;
  if (!date || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== day) {
    throw new Problem('bad-request', 'That date could not be read.');
  }
  return day;
}
