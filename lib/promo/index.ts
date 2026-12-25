// The promo finder: reads one email and says which box it belongs in, which shop it is from and
// what offers and codes are in it. Rules, not AI: the same email always gets the same answer.
//
// The rules are written down in docs/PROMOS.md. Each step has its own file:
//   text.ts   HTML to readable lines and links      deals.ts   "20% off your first order"
//   page.ts   the email as lines and words          dates.ts   the last day an offer works
//   store.ts  who it is from                        sort.ts    inbox or promos
//   codes.ts, token.ts, words.ts  the codes         offers.ts, links.ts  putting offers together
//   signs.ts  the phrases sort.ts goes by

import { findCodes } from './codes.ts';
import { findLastDays } from './dates.ts';
import { findDeals } from './deals.ts';
import { codeOffers, openOffers } from './offers.ts';
import { readPage } from './page.ts';
import { sortEmail } from './sort.ts';
import { readSender } from './store.ts';
import type { EmailInput, PromoResult } from './types.ts';

export { emailText } from './text.ts';
export type { EmailLink, EmailText } from './text.ts';
export type { EmailInput, FoundOffer, PromoResult } from './types.ts';

export function readPromos(email: EmailInput): PromoResult {
  try {
    return read(email);
  } catch {
    // Whatever a stranger managed to send, it must not stop the rest of the mail from loading.
    const store = String(email?.fromName || email?.fromAddress || 'Unknown sender').slice(0, 80);
    return { box: 'inbox', why: null, store, storeKey: String(email?.fromAddress || store).toLowerCase().slice(0, 200), offers: [] };
  }
}

function read(email: EmailInput): PromoResult {
  const page = readPage(email);
  const sender = readSender(email.fromName, email.fromAddress);
  const deals = findDeals(page);
  const found = findCodes(page, deals, sender.companyName);
  const { box, why } = sortEmail(page, sender, deals, found);
  const codes = found.filter((code) => code.sure || box === 'promos');
  const days = findLastDays(page, email.receivedAt, sender.key);

  const offers = codeOffers(page, codes, deals, days);
  if (box === 'promos') offers.push(...openOffers(page, codes, offers, deals, days));
  return { box, why, store: box === 'promos' ? sender.companyName : sender.name, storeKey: sender.key, offers };
}
