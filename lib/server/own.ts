// Addresses this site makes itself, on its own domain. Mail to them comes in at POST /api/mail, from the
// small program in docs/mail-worker.js. Unlike with Outlook there is no other copy, so here the emails
// themselves are kept: locked, and only for as long as the address is open.
//
// The rules: one open address for each member of the Discord server, for six months, and an address that
// has been somebody's is never given to anybody else.

import { randomInt, randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';
import PostalMime, { type Address, type Email } from 'postal-mime';
import { emailText } from '../promo/index.ts';
import type { Person } from '../types.ts';
import { hash, sealBytes, unsealBytes } from './crypto.ts';
import { db, transaction } from './db.ts';
import { discord } from './discord.ts';
import { env } from './env.ts';
import { Problem } from './http.ts';
import { insert } from './inbox.ts';
import { settingProblem } from './settings.ts';
import { plainRow, toRow, type OutlookEmail } from './sorting.ts';
import { oneLine } from './text.ts';

const MONTHS = 6;
const WARNING = 14; // days before an address closes
const MOST_OPEN = 100; // addresses. With ROOM, this keeps a small free database from filling up
const MOST_EMAILS = 300; // in one mailbox. The oldest make room for new ones
const ROOM = 4_000_000; // bytes in one mailbox, as stored
export const BIGGEST = 2_500_000; // bytes in one email

/** Whether this site can make addresses at all. */
export function makesAddresses(): boolean {
  return !settingProblem('MAIL_DOMAIN') && !settingProblem('MAIL_SECRET') && !settingProblem('APP_SECRET');
}

export interface OwnAddress {
  accountId: string;
  address: string;
  closesAt: Date;
  isNew: boolean;
}

/** Somebody's address: the one they have, or a new one. */
export async function giveAddress(userId: string): Promise<OwnAddress> {
  if (!makesAddresses()) throw new Problem('bad-request', 'This site can’t make email addresses yet.');
  return transaction(async (tx) => {
    // One at a time, or pressing twice would make two.
    await tx.query('select pg_advisory_xact_lock(706172003)');
    const [person] = await tx.query<{ discord_id: string }>('select discord_id from one_inbox.users where id = $1', [userId]);
    if (!person) throw new Problem('signed-out', 'You are logged out. Log in again to carry on.');
    const member = memberKey(person.discord_id);
    const [known] = await tx.query<{ address: string; account_id: string | null; closes_at: Date }>(
      'select address, account_id, closes_at from one_inbox.addresses where member = $1 and closes_at > now()',
      [member],
    );
    if (known?.account_id) return { accountId: known.account_id, address: known.address, closesAt: known.closes_at, isNew: false };
    if ((await tx.query('select 1 from one_inbox.blocked where member = $1', [member])).length) {
      throw new Problem('forbidden', 'The owner of this site has switched this off for you.');
    }
    // They closed it early. Otherwise closing and asking again would give as many as anybody likes.
    if (known) throw new Problem('bad-request', `You closed your last address. You can get a new one from ${dayName(known.closes_at)}.`);
    const [open] = await tx.query<{ count: number }>(
      'select count(*)::int as count from one_inbox.addresses where account_id is not null and closes_at > now()',
    );
    if (open!.count >= MOST_OPEN) throw new Problem('busy', 'All the addresses this site can hand out are taken at the moment.');

    const accountId = randomUUID();
    let address = makeUp();
    while ((await tx.query('select 1 from one_inbox.addresses where address = $1', [address])).length) address = makeUp();
    await tx.query(
      `insert into one_inbox.accounts (id, user_id, kind, ms_key, email, tokens, sync_loading, color) values ($1, $2, 'own', $3, $4, '', false, (
         select c from generate_series(0, 11) c left join one_inbox.accounts a on a.user_id = $2 and a.color = c
         group by c order by count(a.id), c limit 1
       ))`,
      [accountId, userId, `own:${address}`, address],
    );
    const [made] = await tx.query<{ closes_at: Date }>(
      `insert into one_inbox.addresses (address, member, account_id, closes_at)
       values ($1, $2, $3, now() + make_interval(months => $4)) returning closes_at`,
      [address, member, accountId, MONTHS],
    );
    return { accountId, address, closesAt: made!.closes_at, isNew: true };
  });
}

/** Who somebody is at Discord, without the number itself: this stays after they have deleted everything. */
const memberKey = (discordId: string) => hash(`address ${env().appSecret} ${discordId}`);

const FIRST = 'amber brave calm clever cosy crisp dapper eager early fancy gentle golden happy jolly keen kind lively lucky mellow merry misty neat noble polar proud quick quiet rapid royal rustic silver smart snowy steady sunny swift tidy vivid warm witty'.split(' ');
const SECOND = 'acorn badger beacon birch bison breeze canyon cedar comet coral crane dolphin ember falcon fern finch forest fox glacier harbor hawk heron island juniper kestrel lantern maple meadow otter panda pebble pine puffin raven river robin sparrow tiger walnut willow'.split(' ');

function makeUp(): string {
  const pick = (words: string[]) => words[randomInt(words.length)]!;
  return `${pick(FIRST)}${pick(SECOND)}${randomInt(1000, 10_000)}@${env().mailDomain}`;
}

/** The owner of the site switches somebody's address off, or on again. What it has received stays readable. */
export async function allowAddress(discordId: string, allowed: boolean): Promise<void> {
  const member = memberKey(discordId);
  await transaction(async (tx) => {
    await tx.query('select pg_advisory_xact_lock(706172003)');
    if (allowed) await tx.query('delete from one_inbox.blocked where member = $1', [member]);
    else await tx.query('insert into one_inbox.blocked (member) values ($1) on conflict do nothing', [member]);
  });
}

const squeeze = promisify(gzip);
const unsqueeze = promisify(gunzip);

export type Received = 'saved' | 'unknown';

/** One email, exactly as it was sent. Sending the same one twice does nothing the second time. */
export async function receive(to: string, raw: Uint8Array): Promise<Received> {
  // name+anything@ is the same mailbox, as in most places.
  const address = to.trim().toLowerCase().replace(/\+[^@]*(?=@)/, '');
  const [mailbox] = await db.query<{ id: string; user_id: string }>(
    `select a.id, a.user_id from one_inbox.addresses d join one_inbox.accounts a on a.id = d.account_id
     where d.address = $1 and d.closes_at > now() and not exists (select 1 from one_inbox.blocked where member = d.member)`,
    [address],
  );
  if (!mailbox) return 'unknown';

  const row = toRow(asOutlook(hash(Buffer.from(raw).toString('latin1')), await parse(raw)));
  const id = { id: mailbox.id, userId: mailbox.user_id };
  const letter = sealBytes(await squeeze(raw), letterLock(mailbox.id, row.outlook_id));
  const save = (version: typeof row) =>
    transaction(async (tx) => {
      const held = await tx.query('update one_inbox.accounts set synced_at = now() where id = $1 returning 1', [mailbox.id]);
      if (!held.length) return 'unknown' as const; // closed a moment ago
      const known = await tx.query('select 1 from one_inbox.messages where account_id = $1 and outlook_id = $2', [mailbox.id, row.outlook_id]);
      if (known.length) return 'saved' as const;
      await insert(tx, id, [version], 1);
      await tx.query(
        `insert into one_inbox.letters (message_id, raw, size)
         select id, $3, $4 from one_inbox.messages where account_id = $1 and outlook_id = $2`,
        [mailbox.id, row.outlook_id, letter, letter.length],
      );
      await tx.query(
        `delete from one_inbox.messages where id in (
           select id from (
             select m.id, row_number() over newest as place, sum(l.size) over newest as used
             from one_inbox.messages m join one_inbox.letters l on l.message_id = m.id where m.account_id = $1
             window newest as (order by m.received_at desc, m.id desc rows unbounded preceding)
           ) all_of_them where place > 1 and (place > $2 or used > $3)
         )`,
        [mailbox.id, MOST_EMAILS, ROOM],
      );
      return 'saved' as const;
    });
  try {
    return await save(row);
  } catch (error) {
    // Something the promo finder made of it may be more than the database takes. The email matters more.
    console.error(`An email could not be saved as it was: ${(error as { code?: string }).code ?? 'unknown'}`);
    return save(plainRow(row));
  }
}

const letterLock = (accountId: string, outlookId: string) => `letter ${accountId} ${outlookId}`;

const parse = (raw: Uint8Array): Promise<Email> => PostalMime.parse(raw, { attachmentEncoding: 'arraybuffer' });

/** In the shape the rest of the site already knows. The time is when it came in: a sender can write any date. */
function asOutlook(id: string, email: Email): OutlookEmail {
  const from = email.from ?? email.sender;
  const text = email.text?.trim() ? email.text : emailText(email.html ?? '').text;
  return {
    id,
    subject: email.subject,
    bodyPreview: text.slice(0, 2_000),
    body: email.html ? { contentType: 'html', content: email.html } : { contentType: 'text', content: email.text ?? '' },
    from: from ? { emailAddress: { name: from.name, address: from.address } } : null,
    receivedDateTime: new Date().toISOString(),
    isRead: false,
    hasAttachments: email.attachments.some((file) => !file.contentId || file.disposition === 'attachment'),
  };
}

export interface Letter {
  html: string | null;
  text: string;
  to: Person[];
  cc: Person[];
  files: { id: string; name: string | null; contentType: string; size: number; contentId: string | null; content: Uint8Array }[];
}

/** The email itself. The caller has made sure whose it is. */
export async function openLetter(message: { id: string; account_id: string; outlook_id: string }): Promise<Letter> {
  const [row] = await db.query<{ raw: string }>('select raw from one_inbox.letters where message_id = $1', [message.id]);
  const bytes = row && unsealBytes(row.raw, letterLock(message.account_id, message.outlook_id));
  if (!bytes) throw new Problem('not-found', 'That email can’t be opened any more.');
  const email = await parse(await unsqueeze(bytes));
  return {
    html: email.html ?? null,
    text: email.text ?? '',
    to: people(email.to),
    cc: people(email.cc),
    files: email.attachments.map((file, index) => {
      const content = typeof file.content === 'string' ? Buffer.from(file.content) : new Uint8Array(file.content);
      return { id: String(index), name: file.filename, contentType: file.mimeType, size: content.byteLength, contentId: file.contentId ?? null, content };
    }),
  };
}

function people(list: Address[] | undefined): Person[] {
  return (list ?? [])
    .flatMap((one) => one.group ?? [one])
    .map((one) => {
      const address = oneLine(one.address, 320).toLowerCase();
      return { address, name: oneLine(one.name, 200) || address };
    })
    .filter((one) => one.name);
}

/** Once a day: closes what is over, and tells people two weeks before. */
export async function closeAddresses(until: number): Promise<void> {
  await db.query(
    `delete from one_inbox.accounts where id in (select account_id from one_inbox.addresses where closes_at <= now())`,
  );
  const soon = await db.query<{ address: string; discord_id: string; closes_at: Date }>(
    `select d.address, u.discord_id, d.closes_at
     from one_inbox.addresses d join one_inbox.accounts a on a.id = d.account_id join one_inbox.users u on u.id = a.user_id
     where d.warned_at is null and d.closes_at < now() + make_interval(days => $1) order by d.closes_at`,
    [WARNING],
  );
  for (const { address, discord_id, closes_at } of soon) {
    if (Date.now() > until) return; // the others tomorrow
    try {
      const chat = await discord<{ id: string }>('POST', '/users/@me/channels', { body: { recipient_id: discord_id } });
      await discord('POST', `/channels/${encodeURIComponent(chat.id)}/messages`, {
        body: {
          content: `Your One Inbox address \`${address}\` closes on **${dayName(closes_at)}**, and its emails go with it. If you use it to log in anywhere, change the email address there before then.`,
          allowed_mentions: { parse: [] },
        },
      });
    } catch {
      // Many people don't take messages from bots. The site and the bot's own answers say it as well.
    }
    await db.query('update one_inbox.addresses set warned_at = now() where address = $1', [address]);
  }
}

export function dayName(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date);
}
