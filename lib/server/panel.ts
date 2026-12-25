// What the bot writes in Discord: the panel it posts once, and the private answers to "My codes" and
// "My inbox". Pure functions, so they are easy to test and hold no secrets. Everything people typed into
// an email is escaped and can never ping anybody (allowed_mentions is empty on every message we send).

import type { Account, MessageSummary, Offer } from '../types.ts';

const EPHEMERAL = 1 << 6; // only the person who pressed sees it
const QUIET = 1 << 2; // no link previews, so a shop URL doesn't unfurl in the private view
export const PER_PAGE = 8;

export interface BotMessage {
  content: string;
  flags?: number;
  allowed_mentions: { parse: [] };
  components?: Row[];
}

interface Row {
  type: 1;
  components: Button[];
}

interface Button {
  type: 2;
  style: number; // 2 grey, 5 link
  label: string;
  custom_id?: string;
  url?: string;
  disabled?: boolean;
}

/** The buttons the bot posts in the channel, once, for everyone. */
export function panelMessage(siteUrl: string): BotMessage {
  return {
    content: [
      '**One Inbox**',
      'Connect your Outlook, Hotmail and Live accounts and read them all in one place, with every promo code gathered for you.',
      '',
      'Press a button to see yours. Only you can see what they show.',
    ].join('\n'),
    allowed_mentions: { parse: [] },
    components: [
      {
        type: 1,
        components: [
          { type: 2, style: 5, label: 'Log in', url: `${siteUrl}/` },
          { type: 2, style: 2, label: 'My codes', custom_id: 'codes:0' },
          { type: 2, style: 2, label: 'My inbox', custom_id: 'inbox:0' },
        ],
      },
    ],
  };
}

/** Shown when somebody presses a button before they have logged in. */
export function loginMessage(siteUrl: string): BotMessage {
  return {
    content: 'You haven’t logged in yet. Open One Inbox, log in with Discord and connect a mailbox, then come back and press the button again.',
    flags: EPHEMERAL,
    allowed_mentions: { parse: [] },
    components: [{ type: 1, components: [{ type: 2, style: 5, label: 'Open One Inbox', url: `${siteUrl}/` }] }],
  };
}

/** The person's own codes, a page at a time. */
export function codesMessage(offers: Offer[], page: number, today: string, siteUrl: string): BotMessage {
  if (!offers.length) {
    return note('You have no codes right now. As soon as a shop emails you one, it shows up here.', siteUrl);
  }
  const { items, nav, heading } = paginate(offers, page, 'codes', offers.length);
  const lines = items.map((offer) => {
    const bits = [`**${md(offer.store)}** — ${md(offer.headline)}`, `\`${md(offer.code)}\``];
    const ends = endsText(offer.expiresOn, today);
    if (ends) bits.push(`· ${ends}`);
    const line = [bits.join('  ')];
    if (offer.url) line.push(`<${safeUrl(offer.url)}>`);
    return line.join('\n');
  });
  return {
    content: `**Your codes**${heading}\n\n${lines.join('\n\n')}`,
    flags: EPHEMERAL | QUIET,
    allowed_mentions: { parse: [] },
    components: nav,
  };
}

/** The person's newest emails, a page at a time. */
export function inboxMessage(messages: MessageSummary[], accounts: Account[], page: number, siteUrl: string): BotMessage {
  if (!messages.length) {
    return note('Your inbox is empty here. Connect a mailbox on the site and your mail will appear.', siteUrl);
  }
  const named = new Map(accounts.map((account) => [account.id, account.nickname || account.email]));
  const { items, nav, heading } = paginate(messages, page, 'inbox', messages.length);
  const lines = items.map((email) => {
    const where = accounts.length > 1 ? `  ·  ${md(named.get(email.accountId) ?? 'a mailbox')}` : '';
    const dot = email.isRead ? '' : '🔵 ';
    return `${dot}**${md(email.from.name)}**${where}\n${md(email.subject)}\n<${siteUrl}/#/inbox/${encodeURIComponent(email.id)}>`;
  });
  return {
    content: `**Your newest email**${heading}\n\n${lines.join('\n\n')}`,
    flags: EPHEMERAL | QUIET,
    allowed_mentions: { parse: [] },
    components: nav,
  };
}

/** What the bot posts in the channel when somebody shares a code with everyone. No name goes with it:
 *  the channel sees the code, never who shared it. */
export function sharedMessage(offer: Offer, today: string): BotMessage {
  const lines = [`**${md(offer.store)}** — ${md(offer.headline)}`, `Code: \`${md(offer.code)}\``];
  const ends = endsText(offer.expiresOn, today);
  if (ends) lines.push(ends);
  if (offer.url) lines.push(safeUrl(offer.url));
  return { content: lines.join('\n'), allowed_mentions: { parse: [] } };
}

function note(content: string, siteUrl: string): BotMessage {
  return {
    content,
    flags: EPHEMERAL,
    allowed_mentions: { parse: [] },
    components: [{ type: 1, components: [{ type: 2, style: 5, label: 'Open One Inbox', url: `${siteUrl}/` }] }],
  };
}

/** The slice to show, the Newer/Older buttons, and a "3 of 20" heading. */
function paginate<T>(all: T[], page: number, kind: string, total: number): { items: T[]; nav: Row[]; heading: string } {
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const here = Math.min(Math.max(page, 0), pages - 1);
  const items = all.slice(here * PER_PAGE, here * PER_PAGE + PER_PAGE);
  const heading = pages > 1 ? `  (${here + 1} of ${pages})` : '';
  if (pages < 2) return { items, nav: [], heading };
  return {
    items,
    heading,
    nav: [
      {
        type: 1,
        components: [
          { type: 2, style: 2, label: '◀ Newer', custom_id: `${kind}:${here - 1}`, disabled: here === 0 },
          { type: 2, style: 2, label: 'Older ▶', custom_id: `${kind}:${here + 1}`, disabled: here >= pages - 1 },
        ],
      },
    ],
  };
}

const DAY = 86_400_000;

/** 'ends today', 'ends tomorrow', 'ends Sunday', 'ends 14 January', or nothing. */
function endsText(expiresOn: string | null, today: string): string {
  if (!expiresOn) return '';
  const end = new Date(`${expiresOn}T12:00:00Z`);
  const left = Math.round((end.getTime() - new Date(`${today}T12:00:00Z`).getTime()) / DAY);
  if (left < 0) return 'ended';
  if (left === 0) return 'ends today';
  if (left === 1) return 'ends tomorrow';
  const style: Intl.DateTimeFormatOptions = left < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'long' };
  return `ends ${new Intl.DateTimeFormat('en-GB', { ...style, timeZone: 'UTC' }).format(end)}`;
}

/** Turns off Discord's formatting in anything a stranger wrote, and defuses @mentions as a second guard. */
function md(text: string): string {
  return text.replace(/[\\*_~`|>#@:/\[\]()-]/g, '\\$&').replace(/\n+/g, ' ').slice(0, 300);
}

/** Only ordinary web links, so a shop link can't become javascript: or anything odd. */
function safeUrl(url: string): string {
  return URL.canParse(url) && /^https?:$/.test(new URL(url).protocol) ? url : '';
}
