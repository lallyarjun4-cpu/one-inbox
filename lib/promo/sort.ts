// Decides whether an email is marketing or real mail, by adding up what speaks for each.
//
// Losing a real email in Promos is worse than leaving a promo in the inbox, so real mail wins when
// both are strong (an order confirmation full of shop talk), and so does the inbox when neither is.

import type { Box } from '../types.ts';
import type { FoundCode } from './codes.ts';
import type { Deal } from './deals.ts';
import type { Page } from './page.ts';
import {
  ABOUT_YOU, ABOUT_YOU_SUBJECT, BORROWED, BULK, BULK_LINK, FACTS, ISSUE_NUMBER, MARKETING_ADDRESS, MARKETING_HOST, NOTICE_SUBJECT, OFFER_TERMS, OFFICIAL_SENDER, PUBLICATION, READING,
  REAL_ADDRESS, REAL_LEAD, REAL_LINK, REAL_SUBJECT, SELLING_LINK, SELLING_SUBJECT, SPONSOR, THEMES, VIEW_ONLINE,
} from './signs.ts';
import type { Sender } from './store.ts';

export interface Verdict {
  box: Box;
  why: string | null;
}

/** What was found, in points. Kept together so a surprising answer can be looked into. */
export interface Weights {
  person: number; // written by somebody
  real: number; // about something you did, booked, owe or must know
  reading: number; // a newsletter to read
  bulk: number; // sent to many people at once
  aside: number; // signs that the offer is only a side note in an email about something of yours
  selling: number; // wants you to buy, book or subscribe
  sellingSubject: number; // the part of it that is in the subject
}

// How far to read, in characters. What an email is about is said near the top.
const LEAD = 1_400;
// An offer this many words into an email is what it opens with.
const OPENING = 9;
const FACTS_BY = 12_000;
const MAX_BODY = 24_000;
const MAX_TAIL = 5_000;

export function sortEmail(page: Page, sender: Sender, deals: Deal[], codes: FoundCode[]): Verdict {
  const weights = weigh(page, sender, deals, codes);
  const box = decide(weights);
  return { box, why: box === 'promos' ? explain(page, deals, codes, weights) : null };
}

function decide({ person, real, reading, bulk, aside, selling, sellingSubject }: Weights): Box {
  if (person >= 3 || real >= 9) return 'inbox';
  if (reading >= 5 && reading >= sellingSubject + 2) return 'inbox';
  // The clearer it is that it went out to everybody, the less it takes.
  let enough = bulk >= 5 ? 1.5 : bulk >= 3 ? 2 : bulk >= 2 ? 4.5 : 7;
  if (real >= 4) enough = real + 5;
  else enough += real * 0.75;
  if (reading >= 3) enough += reading + 1;
  // "Your bike is ready, and while you're here…": only an email that sells and sells is a promo then.
  if (aside > 0) enough = Math.max(enough, 6 + aside);
  return selling >= enough ? 'promos' : 'inbox';
}

export function weigh(page: Page, sender: Sender, deals: Deal[], codes: FoundCode[]): Weights {
  // Runs of characters longer than any word are cut short, so that no phrase can spend long on one.
  const flat = page.low.replace(/[\n\t]/g, ' ').replace(/\S{60,}/g, (run) => run.slice(0, 40).padEnd(run.length, '~'));
  const printed = flat.slice(0, page.bodyAt).trim();
  // "Win a trip" and "£20 off your first box" must not look like a trip or a box you have coming.
  let plain = blankDeals(blank(flat.slice(0, page.bodyAt + MAX_BODY), BORROWED), deals);
  // The "access code" to a sale opens nobody's account.
  if (EARLY_SALE.test(flat)) plain = blank(plain, /\b(?:access (?:code|password)|password|passcode)\b/g);
  const subject = plain.slice(0, page.bodyAt).replace(REPLY, '').trim();
  const body = plain.slice(page.bodyAt);
  const top = flat.slice(page.bodyAt, page.bodyAt + LEAD);
  const tail = flat.slice(Math.max(page.bodyAt, flat.length - MAX_TAIL));

  const leaves = has(BULK, tail) || has(BULK, top) || page.links.some((l) => BULK_LINK.test(l.href));
  const fromMarketing = MARKETING_HOST.test(sender.host) && sender.host !== sender.key;
  const bulk =
    (leaves ? 3 : 0) + (has(VIEW_ONLINE, top) || has(VIEW_ONLINE, tail) ? 2 : 0) + (fromMarketing ? 2 : 0) + (MARKETING_ADDRESS.test(sender.local) ? 1 : 0) + (has(OFFER_TERMS, flat.slice(page.bodyAt)) ? 1 : 0);

  let real = 0;
  if (has(REAL_SUBJECT, subject)) real += 6;
  if (has(NOTICE_SUBJECT, subject)) real += 6;
  if (OFFICIAL_SENDER.test(`${sender.name} ${sender.host.replace(/[-.]/g, ' ')}`.toLowerCase())) real += 5;
  if (REAL_ADDRESS.test(sender.local)) real += 2;
  const said = count(REAL_LEAD, body.slice(0, LEAD), 4);
  real += said > 0 ? 3 + said * 2 : 0;
  real += Math.min(8, count(FACTS, body.slice(0, FACTS_BY), 6) * 1.6);
  const { realLinks, sellingLinks } = readLinks(page);
  real += Math.min(3, realLinks);

  const reading = Math.min(8, count(READING, flat, 5) * 1.6) + (PUBLICATION.test(sender.name.toLowerCase()) ? 2 : 0) + (has(READING, subject) ? 2 : 0) + (SPONSOR.test(flat) ? 2 : 0) + (ISSUE_NUMBER.test(subject) ? 3 : 0);

  const inSubject = deals.some((d) => d.at < page.bodyAt);
  const amounts = new Set(deals.filter((d) => d.at >= page.bodyAt).map((d) => d.amount)).size;
  const sellingSubject = (inSubject ? 5 : 0) + Math.min(4, count(SELLING_SUBJECT, printed, 3) * 2);
  const selling =
    sellingSubject +
    (amounts > 0 ? 1 + Math.min(4, amounts) : 0) +
    (codes.some((c) => c.sure) ? 1.5 : 0) +
    (sellingLinks > 0 ? 1 + Math.min(2, sellingLinks) * 0.5 : 0) +
    Math.min(3, count(SELLING_SUBJECT, top, 6) * 0.5) +
    (sellingLinks > 0 && /[£$€] ?\d/.test(top) ? 1 : 0);

  // Only what is said before the first offer counts, since marketing says "for your order" after it.
  const firstOffer = Math.min(flat.length, ...deals.filter((d) => d.at >= page.bodyAt).map((d) => d.at), ...codes.filter((c) => c.at >= page.bodyAt).map((c) => c.at));
  const before = body.slice(0, Math.min(LEAD * 2, firstOffer - page.bodyAt));
  const greeting = sender.isPersonal && /(?:^|\W)(?:hi|hey|hello|hiya|dear) \w+/.test(before.slice(0, 300)) ? 2 : 0;
  // An offer nobody leads up to, with no shop button, is a side note whatever the email is about.
  const talksShop = count(SELLING_SUBJECT, top, 3) >= 3;
  const opens = before.replace(VIEW_ONLINE, ' ').split(/ +/).filter((word) => /\w/.test(word)).length <= OPENING;
  const isThePoint = sellingSubject >= 4 || opens || sellingLinks > 0 || amounts >= 2 || talksShop;
  const about = inSubject ? 0 : Math.min(4, (has(ABOUT_YOU_SUBJECT, subject) ? 2 : subject.startsWith('your ') ? 1 : 0) + count(ABOUT_YOU, before, 4) + greeting);
  // Without an offer there is nothing to be a side note: shop news is weighed as it is.
  const offers = deals.length > 0 || codes.length > 0;
  const aside = !offers ? 0 : !isThePoint ? Math.max(about, leaves ? 0 : 1) : about >= 2 || sellingLinks === 0 ? about : 0;

  return { person: weighPerson(page, sender, flat, leaves, fromMarketing), real, reading, bulk, aside, selling, sellingSubject };
}

const EARLY_SALE = /\bearly access\b|\b(?:vip|private|secret|members'?|preview|sample|friends (?:and|&) family) (?:sale|shopping|preview|event)\b|\bpre-?sale\b|\bbefore (?:anyone|everyone) else\b/;
const REPLY = /^\s*(?:(?:re|fwd?|aw|wg|tr|sv|rv)\s*(?:\[\d+\])?\s*:\s*)+/;
const QUOTED = /-{3,} ?(?:original message|forwarded message)|begin forwarded message|\bon [^:]{8,90} wrote:|\bfrom: .{3,120}? (?:sent|date): .{5,60}? (?:to|subject): /;
const FROM_A_PHONE = /\bsent from (?:my|outlook|yahoo|mail for|gmail)\b/;

function weighPerson(page: Page, sender: Sender, flat: string, leaves: boolean, fromMarketing: boolean): number {
  const isBulk = leaves || fromMarketing;
  let person = 0;
  if (sender.isOwnMailbox) person += 6;
  if (sender.isPersonal) person += isBulk ? 1 : 4;
  const start = flat.slice(page.bodyAt, page.bodyAt + 12_000);
  // A forwarded shop email has the shop's unsubscribe link in it, so for people that says nothing.
  const signs = (REPLY.test(flat.slice(0, page.bodyAt)) ? 1 : 0) + (QUOTED.test(start) ? 1 : 0) + (FROM_A_PHONE.test(start) ? 1 : 0);
  person += signs * (isBulk && !sender.isPersonal && !(signs > 1) ? 1 : 5);
  if (!isBulk && /^(?:hi|hey|hello|hiya|dear|morning|afternoon|evening|good morning)\b/.test(start.trim())) person += 1;
  return person;
}

function readLinks(page: Page): { realLinks: number; sellingLinks: number } {
  let realLinks = 0;
  let sellingLinks = 0;
  for (const link of page.links.slice(0, 300)) {
    const text = link.text.toLowerCase().replace(/[’‘]/g, "'").slice(0, 80);
    if (REAL_LINK.test(text)) realLinks++;
    else if (SELLING_LINK.test(text)) sellingLinks++;
  }
  return { realLinks, sellingLinks };
}

/** One short sentence for the person. */
function explain(page: Page, deals: Deal[], codes: FoundCode[], weights: Weights): string {
  const best = deals.find((d) => d.at < page.bodyAt) ?? deals[0];
  const offer = best ? best.headline.charAt(0).toLowerCase() + best.headline.slice(1) : '';
  const isBulk = weights.bulk >= 3;
  if (codes.length > 0) return isBulk ? 'Has a promo code and an unsubscribe link' : `Has a promo code${best ? ` for ${offer}` : ''}`;
  if (best) return `Selling something: ${offer}`;
  const top = page.low.slice(0, page.bodyAt + LEAD).replace(/[\n\t]/g, ' ');
  const theme = THEMES.find(([pattern]) => pattern.test(top.slice(0, page.bodyAt))) ?? THEMES.find(([pattern]) => pattern.test(top));
  return theme?.[1] ?? (isBulk ? 'Shop news with an unsubscribe link' : 'Looks like marketing from a shop');
}

function has(pattern: RegExp, text: string): boolean {
  pattern.lastIndex = 0;
  return pattern.test(text);
}

/** How many different phrases of a kind there are, up to a limit. */
function count(pattern: RegExp, text: string, limit: number): number {
  const seen = new Set<string>();
  let looked = 0;
  for (const m of text.matchAll(pattern)) {
    seen.add(m[0].trim());
    if (seen.size >= limit || ++looked > 60) break;
  }
  return seen.size;
}

function blank(text: string, pattern: RegExp): string {
  return text.replace(pattern, (m) => '~'.repeat(m.length));
}

function blankDeals(text: string, deals: Deal[]): string {
  let out = '';
  let from = 0;
  for (const deal of deals) {
    if (deal.end <= from || deal.at >= text.length) continue;
    const at = Math.max(from, deal.at);
    const end = Math.min(deal.end, text.length);
    out += text.slice(from, at) + '~'.repeat(end - at);
    from = end;
  }
  return out + text.slice(from);
}
