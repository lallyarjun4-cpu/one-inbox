// What the bot says: only words and buttons. bot.ts decides who gets to see it.
//
// Plain messages without embeds, because some servers don't let bots post those.

import type { Account, Me, MessageSummary, Offer } from '../types.ts';
import { earliestToday } from './clock.ts';
import { dayName as fullDay, type OwnAddress } from './own.ts';
import { oneLine } from './text.ts';

export interface BotMessage {
  content: string; // 2000 characters at most, or Discord refuses it
  components: Row[];
  allowed_mentions: { parse: [] }; // nothing the bot says pings anybody
}

interface Row {
  type: 1;
  components: (Button | Picker)[];
}

interface Button {
  type: 2;
  style: 1 | 2 | 5; // blue, grey, link
  label: string;
  custom_id?: string;
  url?: string;
  disabled?: boolean;
}

interface Picker {
  type: 3;
  custom_id: string;
  options: { label: string; value: string; default?: boolean }[];
}

/** One page of a list. */
export interface Part<T> {
  items: T[];
  page: number;
  pages: number;
  total: number;
}

export function part<T>(all: T[], page: number, size: number): Part<T> {
  const pages = Math.max(1, Math.ceil(all.length / size));
  const at = Math.min(Math.max(page, 0), pages - 1);
  return { items: all.slice(at * size, (at + 1) * size), page: at, pages, total: all.length };
}

export const CODES = 7; // on one page. Even with the longest names this fits in one message
export const EMAILS = 5;
const MAILBOXES = 24; // Discord's lists hold 25, and one is "All mailboxes"

export function say(content: string, ...rows: (Button | Picker)[][]): BotMessage {
  return {
    content,
    // Always there, also when empty: when a message changes, whatever isn't mentioned stays as it was.
    components: rows.filter((row) => row.length).map((components) => ({ type: 1, components })),
    allowed_mentions: { parse: [] },
  };
}

/** The ways to get mail in here that work on this site. */
export type Ways = Me['canAdd'];

/** Who reads a message, and where its links go. */
export interface Reader {
  site: string;
  member: string; // their Discord id
}

/** Straight to Microsoft's own page, to add a mailbox or to sign in again to the one given. See connect.ts. */
function microsoft({ site, member }: Reader, account?: Account): string {
  return `${site}/api/auth/microsoft?member=${member}${account ? `&account=${account.id}` : ''}`;
}

const button = (label: string, id: string, options: Partial<Button> = {}): Button => ({ type: 2, style: 2, label, custom_id: id, ...options });
const link = (label: string, url: string): Button => ({ type: 2, style: 5, label, url });

/** The message with the buttons, in the channel for everybody. */
export function panel(site: string, ways: Ways): BotMessage {
  return say(
    [
      '**One Inbox**',
      'All your emails and every promo code in them, in one place.',
      '',
      ...(ways.own ? ['**Get an email** makes you a brand new address. What is sent to it shows up in your inbox here by itself.'] : []),
      ...(ways.outlook || !ways.own ? ['**Add email** connects your own Outlook. You sign in on Microsoft’s own page, once for each mailbox you have.'] : []),
      '**Grab promo codes** gives you the new ones. Once you have seen them they move to **Past promos**.',
      'The **website** shows everything at a glance.',
      '',
      'Only you can see what the buttons show you.',
    ].join('\n'),
    [
      ...(ways.own ? [button('Get an email', 'new', { style: 1 })] : []),
      button('Grab promo codes', 'grab', { style: 1 }),
      button('Past promos', 'past'),
      button('My inbox', 'inbox'),
    ],
    [...(ways.outlook || !ways.own ? [button('Add email', 'add')] : []), link('Website', `${site}/`)],
  );
}

/** What the other buttons answer somebody without a mailbox, when this site can make them one. */
export function getEmail(to: Reader, outlook: boolean): BotMessage {
  return say(
    '**You don’t have an email here yet**\n\nPress the button and you get a brand new address. Emails sent to it show up here and on the website by themselves.',
    [button('Get an email', 'new', { style: 1 }), ...(outlook ? [link('Connect my Outlook', microsoft(to))] : [])],
  );
}

/** Their address on this site's own domain, new or not. */
export function ownAddress({ address, closesAt, isNew }: OwnAddress, { site }: Reader): BotMessage {
  return say(
    [
      isNew ? '**Your new email address**' : '**Your email address**',
      asAddress(address),
      [
        `It is yours until **${fullDay(closesAt)}**. Then it closes, its emails go, and nobody else ever gets it.`,
        'It only receives emails. The newest 300 are kept.',
        'Whoever runs this site could get at what is stored here, so don’t use it for banks or anything you can’t afford to lose.',
      ].join('\n'),
    ].join('\n\n'),
    [button('My inbox', 'inbox', { style: 1 }), button('Grab promo codes', 'grab'), link('Website', `${site}/`)],
  );
}

/** The way to Microsoft's page. Also what the other buttons answer when there is no mailbox yet. */
export function addEmail(accounts: Account[], asked: boolean, to: Reader): BotMessage {
  const names = accounts.slice(0, 10).map((account) => plain(nameOf(account), 40));
  const more = accounts.length > names.length ? ` and ${accounts.length - names.length} more` : '';
  const locked = accounts.filter((account) => account.status === 'reconnect').slice(0, 4);
  return say(
    [
      asked ? '**Add your email**' : '**You haven’t added your email yet**',
      [
        '1. Press the button. The first time, your browser asks you to log in to Discord. That makes sure your mail only goes to you.',
        '2. Sign in to your Outlook, Hotmail or Live account on Microsoft’s own page. Your password stays there.',
        '3. Come back. This message tells you when it is connected.',
      ].join('\n'),
      ...(names.length ? [`Connected so far: ${names.join(', ')}${more}`] : []),
    ].join('\n\n'),
    [link('Sign in with Microsoft', microsoft(to))],
    locked.map((account) => link(oneLine(`Sign in again: ${nameOf(account)}`, 80), microsoft(to, account))),
  );
}

/** The same message, once it worked. */
export function connected(email: string): BotMessage {
  return say(
    `**${plain(email, 80)} is connected**\n\nGrab promo codes shows what is in it. You can add as many mailboxes as you have.`,
    [button('Grab promo codes', 'grab', { style: 1 }), button('My inbox', 'inbox'), button('Add another', 'add')],
  );
}

/** What they haven't seen yet. `since` is when they pressed Grab: the page buttons carry it along. */
export function newCodes(codes: Part<Offer>, since: number, anyPast: boolean, accounts: Account[], to: Reader): BotMessage {
  const past = anyPast ? [button('Past promos', 'past')] : [];
  if (!codes.total) {
    const nothing = anyPast
      ? '**No new promo codes.** The ones you have already seen are under Past promos.'
      : '**No promo codes yet.** When a shop emails you one, grab again and it will be here.';
    return say([nothing, ...notes(accounts, to)].join('\n\n'), past);
  }
  const lines = codes.items.map((offer) => {
    const day = offer.expiresOn ? `last day ${dayName(offer.expiresOn)}, ` : '';
    return `${about(offer)}\n${asCode(offer.code)} ${day}sent ${moment(offer.receivedAt, 'R')}`;
  });
  const title = codes.total === 1 ? '**1 new promo code**' : `**${codes.total} new promo codes**`;
  return say([title + pageOf(codes), ...lines, ...notes(accounts, to)].join('\n\n'), [
    ...turn(codes, (page) => `grab:${page}:${since}`, 'Previous', 'Next'),
    ...past,
  ]);
}

/** Everything they have seen before, and what had run out already: what it did and when it was sent. */
export function pastCodes(codes: Part<Offer>, { site }: Reader): BotMessage {
  if (!codes.total) return say('**Past promos**\n\nNothing here yet. Codes move here once you have seen them under Grab promo codes.');
  const today = earliestToday();
  const lines = codes.items.map((offer) => {
    const over = offer.expiresOn !== null && offer.expiresOn < today;
    const now = offer.status === 'used' ? ', used' : !offer.expiresOn ? '' : `, ${over ? 'ran out' : 'works until'} ${dayName(offer.expiresOn)}`;
    return `${about(offer)}\n${asCode(offer.code)} sent ${moment(offer.receivedAt, 'D')}${now}`;
  });
  return say([`**Past promos**${pageOf(codes)}`, ...lines].join('\n\n'), [
    ...turn(codes, (page) => `past:${page}`, 'Newer', 'Older'),
    link('Open One Inbox', `${site}/#/promos/codes`),
  ]);
}

/** Who wrote, about what, and when. Never what the email says: that stays off Discord. */
export function inbox(emails: Part<MessageSummary>, more: boolean, accountId: string | null, accounts: Account[], to: Reader): BotMessage {
  const { site } = to;
  const lines = emails.items.map((email) => {
    const mailbox = accounts.find((account) => account.id === email.accountId);
    const where = accountId || accounts.length < 2 || !mailbox ? '' : ` to ${plain(nameOf(mailbox), 30)}`;
    return `${email.isRead ? '' : '● '}**${plain(email.from.name, 40)}**${where}, ${moment(email.receivedAt, 'R')}
${plain(email.subject, 100)} [Open](<${site}/#/inbox/${email.id}>)`;
  });
  const chosen = accounts.find((account) => account.id === accountId);
  const title = `**${chosen ? plain(nameOf(chosen), 60) : 'Your inbox'}**${pageOf(emails)}`;
  const last = emails.page === emails.pages - 1;
  const which: Picker = {
    type: 3,
    custom_id: 'inbox:0:pick',
    options: [
      { label: 'All mailboxes', value: 'all', default: !accountId },
      ...accounts.slice(0, MAILBOXES).map((account) => ({ label: oneLine(nameOf(account), 100), value: account.id, default: account.id === accountId })),
    ],
  };
  return say(
    [
      title,
      ...(lines.length ? lines : ['No emails here.']),
      ...(last && more ? ['Older emails are on the site.'] : []),
      ...(accounts.length > MAILBOXES ? ['Your other mailboxes are on the site.'] : []),
      ...notes(accounts, to),
    ].join('\n\n'),
    accounts.length > 1 ? [which] : [],
    [...turn(emails, (page) => `inbox:${page}:${accountId ?? 'all'}`, 'Newer', 'Older'), link('Open One Inbox', `${site}/`)],
  );
}

/** What the channel sees when somebody shares a code. Without the link: those are often personal. */
export function sharedCode(offer: Offer, discordId: string): BotMessage {
  const day = offer.expiresOn ? `\nLast day: ${dayName(offer.expiresOn)}` : '';
  return say(`${about(offer)}\n${asCode(offer.code)}${day}\nShared by <@${discordId}>`);
}

/** What is in the way of a complete answer. */
function notes(accounts: Account[], to: Reader): string[] {
  const locked = accounts.filter((account) => account.status === 'reconnect');
  const [first] = locked;
  const again =
    locked.length > 1
      ? `Microsoft wants you to sign in again to ${locked.length} of your mailboxes. Press Add email to do that.`
      : first && `Microsoft wants you to sign in to ${plain(nameOf(first), 40)} again: [Sign in](<${microsoft(to, first)}>)`;
  const closing = accounts.find(({ closesAt }) => closesAt && Date.parse(closesAt) - Date.now() < 14 * 86_400_000);
  return [
    ...(closing ? [`${asAddress(closing.email)} closes on ${fullDay(new Date(closing.closesAt!))}. If you log in anywhere with it, change the email address there first.`] : []),
    ...(accounts.some((account) => account.status === 'syncing') ? ['Your older emails are still being read. There may be more in a few minutes.'] : []),
    ...(again ? [again] : []),
  ];
}

function turn(list: Part<unknown>, id: (page: number) => string, back: string, on: string): Button[] {
  if (list.pages < 2) return [];
  return [
    button(back, id(list.page - 1), { disabled: list.page === 0 }),
    button(on, id(list.page + 1), { disabled: list.page === list.pages - 1 }),
  ];
}

const pageOf = (list: Part<unknown>) => (list.pages > 1 ? `, page ${list.page + 1} of ${list.pages}` : '');
const nameOf = (account: Account) => account.nickname || account.email;
const about = (offer: Offer) => `**${plain(offer.store, 40)}**: ${plain(offer.headline, 90)}`;

/** Discord writes this out in the reader's own language and time zone. R: '2 hours ago'. D: '3 December 2026'. */
const moment = (iso: string, style: 'R' | 'D') => `<t:${Math.floor(Date.parse(iso) / 1000)}:${style}>`;

function dayName(day: string): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
}

const asAddress = (address: string) => `\`${address}\``;

/** Easy to pick out and to copy. Backslashes would show up in here, so nothing is escaped. */
const asCode = (code: string) => `\`${oneLine(code.replaceAll('`', ''), 60)}\``;

/** Words out of somebody's email, shown exactly as they were written: no formatting, links or pings.
 *  `room` counts the backslashes too. */
function plain(text: string, room: number): string {
  let out = '';
  for (const letter of oneLine(text, room)) {
    const next = /[!-/:-@[-`{-~]/.test(letter) ? `\\${letter}` : letter;
    if (out.length + next.length >= room) return `${out}…`;
    out += next;
  }
  return out;
}
