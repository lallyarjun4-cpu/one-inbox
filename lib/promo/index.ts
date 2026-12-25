// Placeholder until the real promo finder lands.
import type { EmailInput, PromoResult } from './types.ts';

export type { EmailInput, FoundOffer, PromoResult } from './types.ts';

export function readPromos(email: EmailInput): PromoResult {
  return { box: 'inbox', why: null, store: email.fromName || email.fromAddress, storeKey: email.fromAddress, offers: [] };
}
