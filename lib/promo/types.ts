// What goes into and comes out of the promo finder (lib/promo/index.ts).

import type { Box } from '../types.ts';

export interface EmailInput {
  fromName: string;
  fromAddress: string;
  subject: string;
  preview?: string;
  html?: string; // the email as sent. Give html or text, or both (html wins)
  text?: string;
  receivedAt: string; // ISO time. Dates like "ends Sunday" are worked out from this
}

export interface FoundOffer {
  code: string | null; // exactly as printed in the email; null for a deal that needs no code
  headline: string; // a few words: '20% off orders over £50', 'Free delivery'
  expiresOn: string | null; // YYYY-MM-DD, the last day it works; null when the email doesn't say
  url: string | null; // the shop link closest to it
}

export interface PromoResult {
  box: Box; // promos: marketing with something to buy or save on. inbox: everything else
  why: string | null; // plain words for the person, only when box is 'promos'
  store: string; // 'Northway Outdoor', worked out from the sender
  storeKey: string; // the same for every address the store sends from: 'northway-outdoor.example'
  offers: FoundOffer[]; // best first, the ones with codes before the ones without.
  //                       An email that stays in the inbox can still have codes in it
  //                       (an order confirmation with "10% off your next order: THANKS10")
}
