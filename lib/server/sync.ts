// Keeps our copy of every Inbox in step with Outlook. See "Syncing" in docs/ARCHITECTURE.md.

import type { SyncResult } from '../types.ts';
import { db } from './db.ts';
import { graph, OutlookProblem, type Outlook } from './graph.ts';
import { Problem } from './http.ts';
import { hasId, lockMailbox, LostLock, save, startAgain, unlockMailbox, type Mailbox } from './inbox.ts';
import { FIELDS, type OutlookEmail } from './sorting.ts';

type State = SyncResult['accounts'][number]['state'];

const AT_ONCE = 6; // mailboxes
const TURN = 5_000; // how long each gets when there are more than that
const PAGE = 25;
const PATIENCE = 10_000; // the least time any question gets, even when the budget is nearly gone
const LONGEST_WAIT = 60 * 60_000;

const FROM_THE_TOP = `/me/mailFolders/inbox/messages/delta?$select=${FIELDS}&$orderby=receivedDateTime%20desc`;
const NEWEST = `/me/mailFolders/inbox/messages?$select=${FIELDS}&$orderby=receivedDateTime%20desc&$top=${PAGE}`;

/** Checks all of somebody's mailboxes. After `budget` milliseconds it starts nothing new, but it does finish
 *  what it is waiting for. However small the budget, a silent Outlook can make that take 20 seconds. */
export async function syncPerson(userId: string, budget = 25_000): Promise<SyncResult> {
  const rows = await db.query<{ id: string }>(
    `select id from one_inbox.accounts where user_id = $1 and kind = 'outlook' order by lock_until nulls first, created_at`,
    [userId],
  );
  return checkAll(rows.map((row) => row.id), budget);
}

/** Checks everybody's, as many as fit. The ones left over come first the next time. */
export async function syncEverybody(budget: number): Promise<SyncResult> {
  const rows = await db.query<{ id: string }>(
    `select id from one_inbox.accounts where status <> 'reconnect' and kind = 'outlook' order by lock_until nulls first, created_at limit 2000`,
  );
  return checkAll(rows.map((row) => row.id), budget);
}

/** Reads the whole Inbox again. What is on the screen stays until then. */
export async function startOver(userId: string, accountId: string): Promise<void> {
  // Without its lock, a check that is under way now stops before it writes anything else.
  await db.query(
    `update one_inbox.accounts set sync_link = null, sync_loading = true, sync_round = sync_round + 1,
       lock_id = null, lock_until = null
     where id = $1 and user_id = $2 and kind = 'outlook'`,
    [accountId, userId],
  );
}

async function checkAll(ids: string[], budget: number): Promise<SyncResult> {
  const until = Date.now() + budget;
  const turn = ids.length > AT_ONCE ? TURN : budget;
  const accounts = new Map(ids.map((id) => [id, { id, state: 'more' as State, added: 0 }]));
  const queue = [...ids];
  const work = async () => {
    while (queue.length && Date.now() < until) {
      const account = accounts.get(queue.shift()!)!;
      account.state = await check(account.id, Math.min(until, Date.now() + turn), (added) => (account.added += added));
      if (account.state === 'more') queue.push(account.id);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  const results = [...accounts.values()];
  return { accounts: results, more: results.some(({ state }) => state === 'more') };
}

type Count = (added: number) => void;

/** Never throws: trouble with one mailbox must not keep the others waiting. */
async function check(accountId: string, until: number, count: Count): Promise<State> {
  try {
    const mailbox = await lockMailbox(accountId);
    if (!mailbox) {
      const [row] = await db.query<{ status: string }>('select status from one_inbox.accounts where id = $1', [accountId]);
      return row?.status === 'reconnect' ? 'reconnect' : 'busy';
    }
    try {
      return await follow(mailbox, until, count);
    } catch (error) {
      return await explain(mailbox, error);
    } finally {
      await unlockMailbox(mailbox);
    }
  } catch (error) {
    report(error);
    return 'error';
  }
}

interface Page {
  value?: OutlookEmail[];
  '@odata.nextLink'?: string;
  '@odata.deltaLink'?: string;
}

async function follow(mailbox: Mailbox, until: number, count: Count): Promise<State> {
  const outlook = graph(mailbox.id);
  if (mailbox.loading) await peek(mailbox, outlook, count);
  let size = PAGE;
  let ends = 0;
  let startedAgain = false;
  for (;;) {
    const from = mailbox.link;
    let page: Page;
    try {
      page = await outlook.call<Page>(from ?? FROM_THE_TOP, { prefer: `odata.maxpagesize=${size}`, until: atLeast(until) });
    } catch (error) {
      if (!(error instanceof OutlookProblem)) throw error;
      const choked = (error.status === 0 || error.status >= 500) && error.code !== 'busy';
      // Outlook can choke on a page of big emails. One by one they usually get through.
      if (choked && size > 1 && Date.now() < until) {
        size = 1;
        continue;
      }
      // Some saved places never work again without Outlook saying why. From the top there is a way round it,
      // but it is a long one, so only when it really is this place and not all of Outlook that is down.
      if (from && !startedAgain && (isForgotten(error) || (choked && mailbox.stuck && (await isAwake(outlook))))) {
        startedAgain = true;
        ends = 0;
        await startAgain(mailbox);
        continue;
      }
      throw error;
    }
    size = Math.min(PAGE, size * 2);

    const next = page['@odata.nextLink'];
    const link = next ?? page['@odata.deltaLink'];
    // Without a new place to go there is no way on, and trying it again at once would go on for ever.
    if (!link || (next && next === from)) throw new OutlookProblem(502);
    if (!next) ends++;
    // Walking through a big Inbox takes a while, and things change behind our back. One more look at the
    // changes after the walk catches all of that. Only then is it safe to say what is no longer there.
    const finished = !next && (!mailbox.loading || ends > 1);
    count(await save(mailbox, outlook, Array.isArray(page.value) ? page.value : [], { link, finished }));
    if (finished) return 'done';
    // Once at the end, the last look comes straight after it. Otherwise a slow mailbox would never finish.
    if (Date.now() >= (ends ? until + PATIENCE : until)) return 'more';
  }
}

/** While older mail is still coming in: how much there is, and what has arrived since the last time. */
async function peek(mailbox: Mailbox, outlook: Outlook, count: Count): Promise<void> {
  const until = Date.now() + PATIENCE;
  // If these fail, the real check after it runs into the same trouble and says so.
  const [inbox, newest] = await Promise.all([
    outlook.call('/me/mailFolders/inbox?$select=id,totalItemCount', { until }).catch(() => null),
    mailbox.link ? outlook.call<Page>(NEWEST, { until }).catch(() => null) : null,
  ]);
  if (Number.isSafeInteger(inbox?.totalItemCount)) {
    await db.query('update one_inbox.accounts set total = $3 where id = $1 and lock_id = $2', [mailbox.id, mailbox.lock, inbox.totalItemCount]);
  }
  if (!Array.isArray(newest?.value)) return;
  mailbox.newest = newest.value.filter(hasId).map((email) => email.id);
  // Counted as the round before, so that whatever leaves the Inbox during the walk is still noticed at the end.
  count(await save(mailbox, outlook, newest.value, { round: mailbox.round - 1 }));
}

/** Whether Outlook answers a simple question about this mailbox just now. */
const isAwake = (outlook: Outlook) =>
  outlook.call('/me/mailFolders/inbox?$select=id', { until: Date.now() + PATIENCE }).then(() => true, () => false);

const atLeast = (until: number) => Math.max(until, Date.now() + PATIENCE);

/** Outlook no longer knows the place we saved. */
function isForgotten({ status, reasons, code }: OutlookProblem): boolean {
  if (status === 410 || reasons.some((reason) => /syncstate|resync|deltatoken|skiptoken/i.test(reason))) return true;
  // The saved place is all we sent, so if the question made no sense, that is what was wrong with it.
  return status === 400 || code === 'not-found';
}

/** Leaves a note on the mailbox about why it could not be checked. */
async function explain(mailbox: Mailbox, error: unknown): Promise<State> {
  if (error instanceof LostLock) return 'busy';
  const mine = [mailbox.id, mailbox.lock];
  if (error instanceof Problem && error.code === 'reconnect') {
    await db.query(
      `update one_inbox.accounts set status = 'reconnect', problem = $3 where id = $1 and lock_id = $2 and status <> 'reconnect'`,
      [...mine, error.message],
    );
    return 'reconnect';
  }
  if (error instanceof Problem && error.code === 'busy') {
    const wait = Math.min((error instanceof OutlookProblem && error.wait) || 60_000, LONGEST_WAIT);
    await db.query(
      `update one_inbox.accounts set wait_until = now() + $3 * interval '1 millisecond' where id = $1 and lock_id = $2`,
      [...mine, wait],
    );
    return 'busy';
  }
  if (!(error instanceof Problem)) report(error);
  await db.query(
    `update one_inbox.accounts set status = 'error', problem = $3 where id = $1 and lock_id = $2 and status <> 'reconnect'`,
    [...mine, sentence(error)],
  );
  return 'error';
}

// These stay on the screen while the mailbox is tried again by itself, so there is no advice to give.
function sentence(error: unknown): string {
  if (error instanceof OutlookProblem) return error.status === 404 && error.code === 'not-found' ? "Outlook can't find this mailbox's Inbox." : error.what;
  return error instanceof Problem ? error.message : 'Something went wrong here while checking this mailbox.';
}

/** Only what kind of error it was and where. Its message can hold a piece of an email. */
function report(error: unknown): void {
  const { name, code, stack } = (error ?? {}) as { name?: string; code?: string; stack?: string };
  const where = stack?.split('\n').filter((line) => /^\s+at /.test(line)).slice(0, 5).join('\n');
  console.error(`Checking a mailbox failed: ${name ?? 'unknown'} ${code ?? ''}\n${where ?? ''}`);
}
