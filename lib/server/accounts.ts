// The mailboxes somebody has connected.

import { randomUUID } from 'node:crypto';
import type { Account } from '../types.ts';
import { db, transaction } from './db.ts';
import { Problem } from './http.ts';
import type { Tokens } from './microsoft.ts';
import { isUuid } from './text.ts';
import { sealTokens } from './tokens.ts';

const COLORS = 12;
const LONGEST_NAME = 40;

/** A row of one_inbox.accounts, see schema.ts. Without the locks: those are for inbox.ts and session.ts. */
export interface AccountRow {
  id: string;
  user_id: string;
  kind: Account['kind'];
  ms_key: string;
  email: string;
  nickname: string | null;
  color: number;
  tokens: string;
  status: 'ok' | 'reconnect' | 'error';
  problem: string | null;
  total: number | null;
  synced_at: Date | null;
  sync_link: string | null;
  sync_loading: boolean;
  sync_round: number;
  created_at: Date;
}

/** Somebody else's mailbox is as good as not there. */
export async function ownAccount(userId: string, accountId: string): Promise<AccountRow> {
  const [row] = isUuid(accountId)
    ? await db.query<AccountRow>('select * from one_inbox.accounts where id = $1 and user_id = $2', [accountId, userId])
    : [];
  return row ?? gone();
}

function gone(): never {
  throw new Problem('not-found', 'That mailbox is not connected here any more.');
}

/** Oldest connection first. */
export async function listAccounts(userId: string): Promise<Account[]> {
  return (await readAccounts(userId)).map(toAccount);
}

type Counted = AccountRow & { closes_at: Date | null; unread: number; unread_promos: number; loaded: number };

/** The rows with their emails counted: all of somebody's mailboxes, or one of them. */
export async function readAccounts(userId: string, accountId: string | null = null): Promise<Counted[]> {
  return db.query<Counted>(
    `select a.*, d.closes_at, unread.inbox as unread, unread.promos as unread_promos, seen.loaded
     from one_inbox.accounts a
     left join one_inbox.addresses d on d.account_id = a.id
     cross join lateral (
       select count(*) filter (where box = 'inbox')::int as inbox, count(*) filter (where box = 'promos')::int as promos
       from one_inbox.messages where account_id = a.id and place = 'inbox' and not is_read
     ) unread
     cross join lateral (
       select count(*)::int as loaded from one_inbox.messages where account_id = a.id and place = 'inbox'
     ) seen
     where a.user_id = $1 and ($2::uuid is null or a.id = $2)
     order by a.created_at, a.id`,
    [userId, accountId],
  );
}

export function toAccount(row: Counted): Account {
  return {
    id: row.id,
    kind: row.kind,
    closesAt: row.closes_at?.toISOString() ?? null,
    email: row.email,
    nickname: row.nickname,
    color: row.color,
    status: row.status === 'ok' && row.sync_loading ? 'syncing' : row.status,
    problem: row.status === 'ok' ? null : row.problem,
    unread: row.unread,
    loaded: row.loaded,
    total: row.total,
    syncedAt: row.synced_at?.toISOString() ?? null,
  };
}

/** Only changes what is given. */
export async function changeAccount(userId: string, accountId: string, changes: Record<string, unknown>): Promise<Account> {
  const { id } = await ownAccount(userId, accountId);
  const rename = changes.nickname !== undefined;
  const nickname = rename ? checkNickname(changes.nickname) : null;
  const color = changes.color === undefined ? null : checkColor(changes.color);
  // The rest stays as the database has it now: a name and a colour can be changed at the same moment.
  await db.query(
    'update one_inbox.accounts set nickname = case when $2 then $3 else nickname end, color = coalesce($4, color) where id = $1',
    [id, rename, nickname, color],
  );
  const [row] = await readAccounts(userId, id);
  return row ? toAccount(row) : gone();
}

function checkNickname(value: unknown): string | null {
  if (value === null) return null;
  if (typeof value !== 'string') throw new Problem('bad-request', 'That name could not be read.');
  // Line breaks and invisible characters have no place in a name, and the database refuses some of them.
  const name = value.replace(/[\s\p{Cc}]+/gu, ' ').trim();
  if ([...name].length > LONGEST_NAME) throw new Problem('bad-request', `A name can have at most ${LONGEST_NAME} letters.`);
  return name || null;
}

function checkColor(value: unknown): number {
  if (Number.isInteger(value) && (value as number) >= 0 && (value as number) < COLORS) return value as number;
  throw new Problem('bad-request', 'That colour is not one of the choices.');
}

/** Its mail and codes go with it, at once. Nothing changes in Outlook. */
export async function disconnect(userId: string, accountId: string): Promise<void> {
  const { id } = await ownAccount(userId, accountId);
  await db.query('delete from one_inbox.accounts where id = $1', [id]);
}

export interface Mailbox {
  key: string; // see Identity in microsoft.ts
  email: string;
  total: number | null; // emails in its inbox
}

/** Connects a mailbox to somebody who just signed in to it, or gives one they already have its new tokens.
 *  Answers with its id, or null when it belongs to somebody else here. */
export async function connectMailbox(userId: string, mailbox: Mailbox, tokens: Tokens): Promise<string | null> {
  return transaction(async (tx) => {
    // One at a time, or two people connecting the same mailbox at the same moment would both be told yes.
    await tx.query('select pg_advisory_xact_lock(706172002)');
    const [known] = await tx.query<{ id: string; user_id: string }>('select id, user_id from one_inbox.accounts where ms_key = $1', [mailbox.key]);
    if (known && known.user_id !== userId) return null;
    if (known) {
      await tx.query(
        `update one_inbox.accounts set tokens = $2, email = $3, total = coalesce($4, total), status = 'ok', problem = null where id = $1`,
        [known.id, sealTokens(known.id, tokens), mailbox.email, mailbox.total],
      );
      return known.id;
    }
    const id = randomUUID();
    // The first colour nobody of theirs has yet. After twelve mailboxes, the one used least.
    await tx.query(
      `insert into one_inbox.accounts (id, user_id, ms_key, email, tokens, total, color) values ($1, $2, $3, $4, $5, $6, (
         select c from generate_series(0, $7 - 1) c
         left join one_inbox.accounts a on a.user_id = $2 and a.color = c
         group by c order by count(a.id), c limit 1
       ))`,
      [id, userId, mailbox.key, mailbox.email, sealTokens(id, tokens), mailbox.total, COLORS],
    );
    return id;
  });
}
