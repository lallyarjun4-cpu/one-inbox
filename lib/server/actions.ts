// The buttons: read, archive, delete, undo, and moving between the Inbox and Promos.

import type { ActionRequest, ActionResult, Box, MessageAction } from '../types.ts';
import { db, transaction, type Db } from './db.ts';
import { graph, idInPath, type BatchAnswer, type BatchRequest, type Outlook } from './graph.ts';
import { Problem } from './http.ts';
import { WHY_HAND, WHY_RULE } from './inbox.ts';
import { isUuid } from './text.ts';

const MOST = 200;
const IN_ONE_GO = 20; // Outlook's limit for a batch
const PATIENCE = 45_000;
const GONE_HERE = 'That email is not here any more.';

const ACTIONS: MessageAction[] = ['read', 'unread', 'archive', 'trash', 'restore', 'to-promos', 'to-inbox'];
const SORT: Partial<Record<MessageAction, Box>> = { 'to-promos': 'promos', 'to-inbox': 'inbox' };
const FOLDER: Partial<Record<MessageAction, string>> = { archive: 'archive', trash: 'deleteditems', restore: 'inbox' };
const PLACE: Partial<Record<MessageAction, string>> = { archive: 'archive', trash: 'trash', restore: 'inbox' };

export function readActionRequest(body: Record<string, unknown>): ActionRequest {
  const { ids, action, always } = body;
  if (!ACTIONS.includes(action as MessageAction) || !Array.isArray(ids) || !ids.every((id) => typeof id === 'string')) {
    throw new Problem('bad-request', 'That request could not be read.');
  }
  if (!ids.length) throw new Problem('bad-request', 'Pick at least one email.');
  if (ids.length > MOST) throw new Problem('bad-request', `Pick at most ${MOST} emails at a time.`);
  return { ids: [...new Set((ids as string[]).map((id) => id.toLowerCase()))], action: action as MessageAction, always: always === true };
}

interface Row {
  id: string;
  account_id: string;
  kind: 'outlook' | 'own';
  outlook_id: string;
  from_address: string;
}

export async function act(userId: string, { ids, action, always }: ActionRequest): Promise<ActionResult> {
  const rows = await db.query<Row>(
    `select m.id, m.account_id, a.kind, m.outlook_id, m.from_address
     from one_inbox.messages m join one_inbox.accounts a on a.id = m.account_id where m.user_id = $1 and m.id = any($2::uuid[])`,
    [userId, ids.filter(isUuid)],
  );
  const failures = new Map<string, string>(); // id of the email: what went wrong
  const box = SORT[action];
  if (box) {
    await sort(userId, rows, box, always === true);
  } else {
    // Mail to the site's own addresses is only here, so there is nobody to ask first.
    for (const accountId of new Set(rows.filter((row) => row.kind === 'own').map((row) => row.account_id))) {
      await changeHere(accountId, rows.filter((row) => row.account_id === accountId).map((row) => row.id), action);
    }
    const outlooks = rows.filter((row) => row.kind === 'outlook');
    const until = Date.now() + PATIENCE;
    await Promise.all(
      [...new Set(outlooks.map((row) => row.account_id))].map((accountId) =>
        changeInOutlook(accountId, rows.filter((row) => row.account_id === accountId), action, until, failures),
      ),
    );
  }
  const found = new Set(rows.map((row) => row.id));
  for (const id of ids) if (!found.has(id)) failures.set(id, GONE_HERE);
  return {
    done: ids.filter((id) => !failures.has(id)),
    failed: [...failures].map(([id, message]) => ({ id, message })),
  };
}

async function changeHere(accountId: string, ids: string[], action: MessageAction): Promise<void> {
  await transaction(async (tx) => {
    if (!(await holdMailboxes(tx, 'id', accountId))) return;
    await tx.query(
      `update one_inbox.messages set place = coalesce($2, place), is_read = coalesce($3, is_read), touched_at = now() where id = any($1::uuid[])`,
      [ids, PLACE[action] ?? null, action === 'read' ? true : action === 'unread' ? false : null],
    );
  });
}

/** Outlook first. Our own copy only changes for what Outlook has agreed to. */
async function changeInOutlook(accountId: string, rows: Row[], action: MessageAction, until: number, failures: Map<string, string>): Promise<void> {
  const outlook = graph(accountId);
  for (let start = 0; start < rows.length; start += IN_ONE_GO) {
    const some = rows.slice(start, start + IN_ONE_GO);
    // A check of the mailbox can notice that these have left the Inbox, and throw them away, before we get
    // to write down where they went. So we keep what we know about them until then.
    const copies = FOLDER[action] ? await copy(some) : [];
    let answers: BatchAnswer[];
    try {
      answers = await outlook.batch(some.map((row) => question(row, action)), until);
    } catch (error) {
      if (!(error instanceof Problem)) throw error;
      // The whole mailbox is out of reach, so there is no point in asking about the rest.
      for (const row of rows.slice(start)) failures.set(row.id, error.message);
      return;
    }
    const gone = await goneFromOutlook(outlook, some.filter((_, index) => answers[index]!.problem?.status === 404), until);
    const done: string[] = [];
    some.forEach((row, index) => {
      const { problem } = answers[index]!;
      if (!problem) done.push(row.id);
      // Not in the way any more is all that archive and delete are for.
      else if (gone.has(row.id) && (action === 'archive' || action === 'trash')) return;
      // Outlook still has the email, so it is the folder that it could not find.
      else if (problem.status === 404 && action === 'archive') failures.set(row.id, NO_FOLDER);
      else failures.set(row.id, problem.message);
    });
    await writeDown(accountId, action, done, [...gone], copies);
  }
}

const NO_FOLDER = 'This mailbox has no Archive folder yet. Archive one email in Outlook itself, then it works here too.';

function question({ outlook_id }: Row, action: MessageAction): BatchRequest {
  const path = `/me/messages/${idInPath(outlook_id)}`;
  // Outlook would send the whole email back, text and all, for each of them.
  const prefer = 'return=minimal';
  const destinationId = FOLDER[action];
  if (destinationId) return { method: 'POST', path: `${path}/move`, body: { destinationId }, prefer };
  return { method: 'PATCH', path, body: { isRead: action === 'read' }, prefer };
}

/** "Not found" can also be about the folder an email should go to. Only what is really gone is gone. */
async function goneFromOutlook(outlook: Outlook, rows: Row[], until: number): Promise<Set<string>> {
  if (!rows.length) return new Set();
  const answers = await outlook
    .batch(rows.map((row) => ({ method: 'GET', path: `/me/messages/${idInPath(row.outlook_id)}?$select=id` })), until)
    .catch((error): BatchAnswer[] => {
      if (error instanceof Problem) return [];
      throw error;
    });
  return new Set(rows.filter((_, index) => answers[index]?.problem?.status === 404).map((row) => row.id));
}

interface Copy {
  message: unknown;
  offers: unknown[];
}

function copy(rows: Row[]): Promise<Copy[]> {
  return db.query<Copy>(
    `select to_jsonb(m) as message,
       coalesce((select jsonb_agg(to_jsonb(o)) from one_inbox.offers o where o.message_id = m.id), '[]') as offers
     from one_inbox.messages m where m.id = any($1::uuid[])`,
    [rows.map((row) => row.id)],
  );
}

async function writeDown(accountId: string, action: MessageAction, done: string[], gone: string[], copies: Copy[]): Promise<void> {
  if (!done.length && !gone.length) return;
  await transaction(async (tx) => {
    if (!(await holdMailboxes(tx, 'id', accountId))) return; // disconnected meanwhile
    if (gone.length) await tx.query('delete from one_inbox.messages where id = any($1::uuid[])', [gone]);
    if (!done.length) return;
    const place = PLACE[action];
    if (!place) {
      await tx.query('update one_inbox.messages set is_read = $2, touched_at = now() where id = any($1::uuid[])', [done, action === 'read']);
      return;
    }
    const moved = copies.filter(({ message }) => done.includes((message as { id: string }).id));
    await tx.query(
      `with back as (
         insert into one_inbox.messages select * from jsonb_populate_recordset(null::one_inbox.messages, $1::jsonb)
         on conflict do nothing returning id
       )
       insert into one_inbox.offers
       select o.* from jsonb_populate_recordset(null::one_inbox.offers, $2::jsonb) o join back on back.id = o.message_id`,
      [JSON.stringify(moved.map((one) => one.message)), JSON.stringify(moved.flatMap((one) => one.offers))],
    );
    await tx.query('update one_inbox.messages set place = $2, touched_at = now() where id = any($1::uuid[])', [done, place]);
  });
}

/** Only changes where they show here. `always`: the same for everything from these senders, now and later. */
async function sort(userId: string, rows: Row[], box: Box, always: boolean): Promise<void> {
  if (!rows.length) return;
  await transaction(async (tx) => {
    await holdMailboxes(tx, 'user_id', userId);
    const byHand = always ? rows.filter((row) => !row.from_address) : rows;
    if (byHand.length) {
      await tx.query(
        `update one_inbox.messages set box = $3, sorted_by = 'hand', why = $4 where user_id = $1 and id = any($2::uuid[])`,
        [userId, byHand.map((row) => row.id), box, box === 'promos' ? WHY_HAND : null],
      );
    }
    const senders = always ? [...new Set(rows.map((row) => row.from_address))].filter(Boolean) : [];
    if (!senders.length) return;
    await tx.query(
      `insert into one_inbox.sender_rules (user_id, address, box) select $1, address, $3 from unnest($2::text[]) address
       on conflict (user_id, address) do update set box = excluded.box, created_at = now()`,
      [userId, senders, box],
    );
    await tx.query(
      `update one_inbox.messages set box = $3, sorted_by = 'rule', why = $4 where user_id = $1 and from_address = any($2::text[])`,
      [userId, senders, box, box === 'promos' ? WHY_RULE : null],
    );
  });
}

/** Whoever changes emails holds their mailbox first, always in the same order, so nobody waits in a circle. */
async function holdMailboxes(tx: Db, column: 'id' | 'user_id', value: string): Promise<boolean> {
  const rows = await tx.query(`select 1 from one_inbox.accounts where ${column} = $1 order by id for update`, [value]);
  return rows.length > 0;
}
