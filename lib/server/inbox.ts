// Writes what Outlook says about one mailbox's Inbox into our tables.
//
// Outlook's list of changes can be older than what somebody has just done here, can give half an email,
// and can call an email gone and present in the same breath (archive it, then undo). Whenever the list
// leaves room for doubt about an email, that email itself is asked for before anything is written.

import { randomUUID } from 'node:crypto';
import { db, transaction, type Db } from './db.ts';
import { idInPath, type Outlook } from './graph.ts';
import { Problem } from './http.ts';
import { FIELDS, isRead, plainRow, toRow, type EmailRow, type OutlookEmail } from './sorting.ts';

/** One mailbox while it is being checked. Only whoever holds its lock may write. */
export interface Mailbox {
  id: string;
  userId: string;
  lock: string;
  link: string | null; // where to carry on; null: from the top
  loading: boolean; // still walking through the older mail
  round: number;
  asked: Date; // the database's time just before the next question to Outlook
  newest: string[]; // fetched directly in this check, which can be ahead of Outlook's own list of changes
  stuck: boolean; // nothing but failures for over an hour
}

/** Somebody else is checking this mailbox now, or it was disconnected or started again meanwhile. */
export class LostLock extends Error {}

const DOUBT = 2 * 60_000;
const MOST_LOOKUPS = 3;
const LOOKUP_TIME = 10_000;

/** Microsoft's ids are plain letters, digits and a few signs. The database can't look for just anything. */
export function hasId(email: OutlookEmail | null): email is OutlookEmail {
  return typeof email?.id === 'string' && /^[\x21-\x7E]+$/.test(email.id);
}

/** What Outlook said about one email. Null: it is not in the Inbox. */
interface Word {
  email: OutlookEmail | null;
  whole: boolean; // everything we asked for is there
  since: Date; // after this moment somebody here may know better
}

class Doubtful extends Error {
  readonly ids: string[];
  constructor(ids: string[]) {
    super();
    this.ids = ids;
  }
}

export async function lockMailbox(accountId: string): Promise<Mailbox | null> {
  const lock = randomUUID();
  const [row] = await db.query<{ user_id: string; sync_link: string | null; sync_loading: boolean; sync_round: number; now: Date; stuck: boolean }>(
    `update one_inbox.accounts set lock_id = $2, lock_until = now() + interval '90 seconds'
     where id = $1 and status <> 'reconnect' and (lock_id is null or lock_until < now())
       and (wait_until is null or wait_until <= now())
     returning user_id, sync_link, sync_loading, sync_round, now() as now,
       status = 'error' and coalesce(synced_at, created_at) < now() - interval '1 hour' as stuck`,
    [accountId, lock],
  );
  if (!row) return null;
  const { user_id: userId, sync_link: link, sync_loading: loading, sync_round: round, now: asked, stuck } = row;
  return { id: accountId, userId, lock, link, loading, round, asked, newest: [], stuck };
}

/** Outlook has forgotten where we were. The emails stay; whatever is not seen again by the end goes. */
export async function startAgain(mailbox: Mailbox): Promise<void> {
  const [row] = await db.query<{ sync_round: number }>(
    `update one_inbox.accounts set sync_link = null, sync_loading = true, sync_round = sync_round + 1
     where id = $1 and lock_id = $2 returning sync_round`,
    [mailbox.id, mailbox.lock],
  );
  if (!row) throw new LostLock();
  Object.assign(mailbox, { link: null, loading: true, round: row.sync_round });
}

/** `lock_until` stays behind as the time of the last check, which decides whose turn it is next. */
export async function unlockMailbox(mailbox: Mailbox): Promise<void> {
  await db.query('update one_inbox.accounts set lock_id = null, lock_until = now() where id = $1 and lock_id = $2', [
    mailbox.id,
    mailbox.lock,
  ]);
}

/**
 * Saves one answer from Outlook, together with where to carry on. Answers with how many emails are new.
 * `round`: the round these emails count as seen in. `finished`: Outlook has nothing more to tell, so
 * whatever was not seen in this round has left the Inbox.
 */
export async function save(
  mailbox: Mailbox,
  outlook: Outlook,
  emails: OutlookEmail[],
  { link = mailbox.link, round = mailbox.round, finished = false } = {},
): Promise<number> {
  const words = new Map<string, Word | null>(); // null: Outlook contradicts itself
  const since = new Date(mailbox.asked.getTime() - DOUBT);
  for (const email of emails.filter(hasId)) {
    const before = words.get(email.id);
    if (before === undefined) {
      const whole = 'body' in email && 'receivedDateTime' in email;
      words.set(email.id, email['@removed'] ? { email: null, whole: true, since } : { email, whole, since });
    } else if (before?.email && !email['@removed']) {
      // The same email twice in one answer is normal. The later one can have less in it.
      words.set(email.id, { ...before, email: { ...before.email, ...email }, whole: before.whole || 'body' in email });
    } else if (before?.email || !email['@removed']) {
      words.set(email.id, null);
    }
  }

  let oneByOne = false;
  for (let lookups = 0; ; ) {
    try {
      const { added, now } = await transaction((tx) =>
        write(tx, mailbox, words, { link, round, finished, oneByOne, leaveDoubts: lookups >= MOST_LOOKUPS }),
      );
      mailbox.asked = now;
      mailbox.link = link;
      if (finished) mailbox.loading = false;
      return added;
    } catch (error) {
      if (error instanceof Doubtful) {
        lookups++;
        await lookUp(outlook, error.ids, words);
      } else if (error instanceof LostLock || error instanceof Problem || oneByOne) {
        throw error;
      } else {
        // One of these emails is more than the database can take. Find out which, and save the others.
        oneByOne = true;
      }
    }
  }
}

interface Known {
  outlook_id: string;
  place: string;
  is_read: boolean;
  round: number;
  received_at: Date;
  touched_at: Date | null;
}

async function write(
  tx: Db,
  mailbox: Mailbox,
  words: Map<string, Word | null>,
  step: { link: string | null; round: number; finished: boolean; oneByOne: boolean; leaveDoubts: boolean },
): Promise<{ added: number; now: Date }> {
  // Everything that changes emails takes hold of the mailbox's row first, so they come one after another.
  const [mine] = await tx.query<{ now: Date }>(
    `update one_inbox.accounts set
       lock_until = now() + interval '90 seconds', synced_at = now(),
       sync_link = $3, sync_loading = sync_loading and not $4,
       problem = case when status = 'error' then null else problem end,
       status = case when status = 'error' then 'ok' else status end
     where id = $1 and lock_id = $2 returning clock_timestamp() as now`,
    [mailbox.id, mailbox.lock, step.link, step.finished],
  );
  if (!mine) throw new LostLock();

  const known = new Map<string, Known>();
  if (words.size) {
    const rows = await tx.query<Known>(
      `select outlook_id, place, is_read, round, received_at, touched_at from one_inbox.messages
       where account_id = $1 and outlook_id = any($2::text[])`,
      [mailbox.id, [...words.keys()]],
    );
    for (const row of rows) known.set(row.outlook_id, row);
  }

  const doubts: string[] = [];
  const whole: EmailRow[] = [];
  const changes: { outlook_id: string; is_read: boolean | null; has_attachments: boolean | null }[] = [];
  const gone: string[] = [];
  let added = 0;
  for (const [id, word] of words) {
    const row = known.get(id);
    if (!word || isDoubtful(word, row)) {
      doubts.push(id);
    } else if (!word.email) {
      if (row?.place === 'inbox') gone.push(id);
    } else if (!row || (word.whole && row.round < step.round)) {
      const email = toRow(word.email);
      whole.push({ ...email, outlook_id: id, received_at: email.received_at ?? row?.received_at.toISOString() ?? null });
      if (!row) added++;
    } else {
      const { hasAttachments } = word.email;
      changes.push({ outlook_id: id, is_read: isRead(word.email), has_attachments: typeof hasAttachments === 'boolean' ? hasAttachments : null });
    }
  }
  if (step.finished) doubts.push(...(await newButUnseen(tx, mailbox, step.round, words)));
  if (doubts.length && !step.leaveDoubts) throw new Doubtful(doubts);

  if (step.oneByOne) await insertOneByOne(tx, mailbox, whole, step.round);
  else if (whole.length) await insert(tx, mailbox, whole, step.round);
  if (changes.length) {
    await tx.query(
      `update one_inbox.messages m set
         is_read = coalesce(x.is_read, m.is_read), has_attachments = coalesce(x.has_attachments, m.has_attachments),
         place = 'inbox', round = greatest(m.round, $3)
       from jsonb_to_recordset($2::jsonb) as x (outlook_id text, is_read boolean, has_attachments boolean)
       where m.account_id = $1 and m.outlook_id = x.outlook_id`,
      [mailbox.id, JSON.stringify(changes), step.round],
    );
  }
  if (gone.length) {
    await tx.query(
      `delete from one_inbox.messages where account_id = $1 and outlook_id = any($2::text[]) and place = 'inbox'`,
      [mailbox.id, gone],
    );
  }
  if (step.finished && mailbox.loading) {
    await tx.query(
      `delete from one_inbox.messages
       where account_id = $1 and place = 'inbox' and round < $2 and not (outlook_id = any($3::text[]))`,
      [mailbox.id, step.round, doubts],
    );
  }
  return { added, now: mine.now };
}

function isDoubtful(word: Word, row: Known | undefined): boolean {
  // Half of an email we don't have yet.
  if (!row) return word.email !== null && !word.whole;
  // Somebody changed it here a moment ago, and Outlook says something else.
  if (!row.touched_at || row.touched_at <= word.since) return false;
  if (!word.email) return row.place === 'inbox';
  const read = isRead(word.email);
  return row.place !== 'inbox' || (read !== null && read !== row.is_read);
}

/** Not seen in this round, but only because it is so new: just delivered, or just moved back from here. */
async function newButUnseen(tx: Db, mailbox: Mailbox, round: number, words: Map<string, Word | null>): Promise<string[]> {
  if (!mailbox.loading) return [];
  const rows = await tx.query<{ outlook_id: string }>(
    `select outlook_id from one_inbox.messages
     where account_id = $1 and place = 'inbox' and round < $2 and (touched_at > $3 or outlook_id = any($4::text[]))`,
    [mailbox.id, round, new Date(mailbox.asked.getTime() - DOUBT), mailbox.newest],
  );
  return rows.map((row) => row.outlook_id).filter((id) => !words.has(id));
}

export async function insert(tx: Db, mailbox: Pick<Mailbox, 'id' | 'userId'>, rows: EmailRow[], round: number): Promise<void> {
  // Order of say: moved by hand, then the person's rule for the sender, then the promo finder.
  await tx.query(
    `insert into one_inbox.messages as m (user_id, account_id, outlook_id, from_name, from_address, subject, preview,
       received_at, is_read, has_attachments, box, sorted_by, why, store, store_key, codes, deal, search, round)
     select $1, $2, x.outlook_id, x.from_name, x.from_address, x.subject, x.preview,
       coalesce(x.received_at, date_trunc('second', now())), x.is_read, x.has_attachments,
       coalesce(r.box, x.box), case when r.box is null then 'finder' else 'rule' end,
       case when r.box is null then x.why when r.box = 'promos' then $5 end,
       x.store, x.store_key, x.codes, x.deal, x.search, $4
     from jsonb_to_recordset($3::jsonb) as x (outlook_id text, from_name text, from_address text, subject text,
       preview text, received_at timestamptz, is_read boolean, has_attachments boolean, box text, why text,
       store text, store_key text, codes text[], deal text, search text)
     left join one_inbox.sender_rules r on r.user_id = $1 and r.address = x.from_address
     on conflict (account_id, outlook_id) do update set
       from_name = excluded.from_name, from_address = excluded.from_address, subject = excluded.subject,
       preview = excluded.preview, received_at = excluded.received_at, is_read = excluded.is_read,
       has_attachments = excluded.has_attachments, place = 'inbox',
       box = case when m.sorted_by = 'hand' then m.box else excluded.box end,
       why = case when m.sorted_by = 'hand' then m.why else excluded.why end,
       sorted_by = case when m.sorted_by = 'hand' then m.sorted_by else excluded.sorted_by end,
       store = excluded.store, store_key = excluded.store_key, codes = excluded.codes, deal = excluded.deal,
       search = excluded.search, round = greatest(m.round, excluded.round)`,
    [mailbox.userId, mailbox.id, JSON.stringify(rows), round, WHY_RULE],
  );
  await tx.query(
    `delete from one_inbox.offers o using one_inbox.messages m
     where o.message_id = m.id and m.account_id = $1 and m.outlook_id = any($2::text[])`,
    [mailbox.id, rows.map((row) => row.outlook_id)],
  );
  const codes = rows.flatMap((row) => row.found.map((code) => ({ outlook_id: row.outlook_id, ...code })));
  if (!codes.length) return;
  await tx.query(
    `insert into one_inbox.offers (message_id, user_id, account_id, store, store_key, code, code_key, headline,
       expires_on, url, received_at)
     select m.id, m.user_id, m.account_id, x.store, x.store_key, x.code, x.code_key, x.headline, x.expires_on, x.url, m.received_at
     from jsonb_to_recordset($2::jsonb) as x (outlook_id text, store text, store_key text, code text, code_key text,
       headline text, expires_on date, url text)
     join one_inbox.messages m on m.account_id = $1 and m.outlook_id = x.outlook_id`,
    [mailbox.id, JSON.stringify(codes)],
  );
}

export const WHY_RULE = 'You asked for everything from this sender to go here.';
export const WHY_HAND = 'You moved it here.';

async function insertOneByOne(tx: Db, mailbox: Mailbox, rows: EmailRow[], round: number): Promise<void> {
  for (const row of rows) {
    // First as it is, then without what the promo finder said. After that it is left out: one email must
    // never keep a mailbox from moving on.
    for (const version of [row, plainRow(row)]) {
      await tx.query('savepoint one_email');
      try {
        await insert(tx, mailbox, [version], round);
        await tx.query('release savepoint one_email');
        break;
      } catch (error) {
        await tx.query('rollback to savepoint one_email');
        console.error(`An email could not be saved: ${(error as { code?: string }).code ?? 'unknown'}`);
      }
    }
  }
}

/** Asks for the emails themselves: which are in the Inbox right now, and what do they look like? */
async function lookUp(outlook: Outlook, ids: string[], words: Map<string, Word | null>): Promise<void> {
  const [time] = await db.query<{ now: Date }>('select clock_timestamp() as now');
  for (let start = 0; start < ids.length; start += 19) {
    const some = ids.slice(start, start + 19);
    const [folder, ...answers] = await outlook.batch([
      { method: 'GET', path: '/me/mailFolders/inbox?$select=id' },
      ...some.map((id) => ({ method: 'GET' as const, path: `/me/messages/${idInPath(id)}?$select=${FIELDS},parentFolderId` })),
    ], Date.now() + LOOKUP_TIME);
    if (folder!.problem) throw folder!.problem;
    answers.forEach(({ value, problem }, index) => {
      const id = some[index]!;
      if (problem && problem.code !== 'not-found') {
        // Not now: the whole page can be tried again later. Not at all: leave this one as it is and carry on.
        if (problem.code !== 'microsoft') throw problem;
        words.delete(id);
        return;
      }
      const here = !problem && value?.parentFolderId === folder!.value?.id;
      words.set(id, { email: here ? { ...value, id } : null, whole: true, since: time!.now });
    });
  }
}
