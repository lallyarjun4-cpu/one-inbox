// Puts each code together with what it gets you, its last day and a link, and picks the deals
// that need no code.

import type { FoundCode } from './codes.ts';
import type { LastDay } from './dates.ts';
import type { Deal } from './deals.ts';
import { shopLink } from './links.ts';
import type { Page } from './page.ts';
import type { FoundOffer } from './types.ts';

const MAX_WITHOUT_CODE = 3;
const FAR = 100_000;

export function codeOffers(page: Page, codes: FoundCode[], deals: Deal[], days: LastDay[]): FoundOffer[] {
  const pairs = pairUp(page, codes, deals);
  return codes.map((code, i) => {
    const deal = pairs[i] ?? null;
    return {
      code: code.code,
      headline: deal ? fullest(deal, deals, page, code) : 'Promo code',
      expiresOn: lastDayFor(page, code.at, code.end, codes, days),
      url: code.href ?? shopLink(page, code.at, code.end, code.code),
    };
  });
}

/** Deals that need no code, leaving out those a code is already listed for. */
export function openOffers(page: Page, codes: FoundCode[], withCodes: FoundOffer[], deals: Deal[], days: LastDay[]): FoundOffer[] {
  const taken = new Set(withCodes.map((o) => o.headline));
  const amounts = new Set(pairUp(page, codes, deals).flatMap((d) => (d ? [d.amount] : [])));
  const offers: FoundOffer[] = [];
  const ranked = deals
    .filter((d) => d.kind !== 'sale' && !(d.kind === 'delivery' && d.at >= page.bodyAt))
    .sort((a, b) => weight(page, b) - weight(page, a) || a.at - b.at);
  const candidates = ranked.length > 0 || withCodes.length > 0 ? ranked : deals.filter((d) => d.at < page.bodyAt + 600);
  for (const deal of candidates) {
    if (offers.length >= MAX_WITHOUT_CODE) break;
    if (amounts.has(deal.amount) || codes.some((c) => Math.abs(c.at - deal.at) < 160 && c.at !== deal.at && withCodes.length > 0)) continue;
    const headline = fullest(deal, deals, page, null);
    if (taken.has(headline)) continue;
    amounts.add(deal.amount);
    taken.add(headline);
    offers.push({ code: null, headline, expiresOn: lastDayFor(page, deal.at, deal.end, codes, days), url: shopLink(page, deal.at, deal.end, null) });
  }
  return offers;
}

/** The subject says what an email is about, and the top of it comes next. */
function weight(page: Page, deal: Deal): number {
  if (deal.at < page.bodyAt) return 3;
  return deal.at < page.bodyAt + 700 ? 2 : 1;
}

/**
 * Gives every code its deal. Codes and deals often take turns ("£10 off £50: SPEND50, £25 off
 * £100: SPEND100"), so what matters is not only how close they are but which comes first.
 */
function pairUp(page: Page, codes: FoundCode[], deals: Deal[]): (Deal | null)[] {
  if (deals.length === 0) return codes.map(() => null);
  const cost = (code: FoundCode, deal: Deal, prefer: 'before' | 'after' | null): number => {
    if (deal.at <= code.at && deal.end >= code.end) return 0;
    const isBefore = deal.at < code.at;
    const [from, to] = isBefore ? [deal.end, code.at] : [code.end, deal.at];
    const between = page.low.slice(from, Math.min(to, from + 1_500));
    const lines = between.split('\n').length - 1;
    let c = Math.max(0, to - from) + lines * 25 + (between.match(/[.!?](?=\s)/g)?.length ?? 0) * 20;
    // Another code in between means the deal is probably that one's.
    c += codes.filter((other) => other !== code && other.at >= from && other.end <= to).length * 400;
    if (/^\s*(?:for|to get|to save|gets you|gives you|=|:|-|\()\s*(?:an? |your )?$/.test(between) && !isBefore) c -= 60;
    if (deal.at < page.bodyAt && code.at >= page.bodyAt) c = 700;
    if (deal.kind === 'delivery' && !/ship|deliver|post/i.test(code.code)) c += 60;
    if (deal.kind === 'sale' || deal.kind === 'price') c += 500;
    const inCode: string[] = code.code.match(/\d+/g) ?? [];
    if (deal.numbers.some((n) => inCode.includes(n))) c -= 150;
    if (/ship|deliver|post/i.test(code.code) && deal.kind === 'delivery') c -= 300;
    if (prefer && (prefer === 'before') !== isBefore) c += 150;
    return c;
  };
  const best = (prefer: 'before' | 'after' | null) => {
    let total = 0;
    const picks = codes.map((code) => {
      let pick: Deal | null = null;
      let least = 1_200;
      for (const deal of deals) {
        const c = cost(code, deal, prefer);
        if (c < least) [pick, least] = [deal, c];
      }
      total += least;
      return pick;
    });
    // Two codes with one deal between them is less likely than each having its own.
    total += (codes.length - new Set(picks).size) * 120;
    return { picks, total };
  };
  if (codes.length === 1) return best(null).picks;
  const before = best('before');
  const after = best('after');
  return before.total <= after.total ? before.picks : after.picks;
}

/** The same deal is often said twice, once with more words: "20% off" and "20% off your first order". */
function fullest(deal: Deal, deals: Deal[], page: Page, code: FoundCode | null): string {
  if (deal.detail >= 2) return deal.headline;
  const at = code?.at ?? deal.at;
  const same = deals.filter((d) => d !== deal && d.amount === deal.amount && d.kind === deal.kind && d.detail > deal.detail && /^up to/i.test(d.headline) === /^up to/i.test(deal.headline));
  const fuller = same.sort((a, b) => b.detail - a.detail || Math.abs(a.at - at) - Math.abs(b.at - at))[0];
  if (fuller) return fuller.headline;
  if (deal.detail > 0 || (deal.kind !== 'money' && deal.kind !== 'percent')) return deal.headline;
  const spend = /\b(?:min(?:imum)?\.?(?: order)? spend(?: of| is|:)?|when you spend|on orders (?:over|above)|spend(?: of)?(?: over| at least)?|minimum order(?: value)?(?: of| is|:)?) ?([£$€] ?\d+(?:\.\d\d)?)/.exec(page.low.slice(deal.end, deal.end + 400));
  return spend ? `${deal.headline} orders over ${(spend[1] ?? '').replace(/\s|\.00$/g, '')}` : deal.headline;
}

/** The end date said closest to an offer. With only one in the email, that one. */
function lastDayFor(page: Page, at: number, end: number, codes: FoundCode[], days: LastDay[]): string | null {
  let best: LastDay | null = null;
  let least = Infinity;
  for (const day of days) {
    const isBefore = day.at < at;
    const [from, to] = isBefore ? [day.end, at] : [end, day.at];
    let cost = Math.max(0, to - from) * (isBefore ? 1.3 : 1);
    if (codes.some((c) => c.at >= from && c.end <= to)) cost += FAR / 10;
    if ((day.at < page.bodyAt) !== (at < page.bodyAt)) cost = Math.min(cost + 200, 1_500);
    // "Ends 8 March" says more than "tonight" or "3 days left", unless it stands with another offer.
    if (!day.isExact) cost += 250;
    if (cost < least) [best, least] = [day, cost];
  }
  return best?.day ?? null;
}
