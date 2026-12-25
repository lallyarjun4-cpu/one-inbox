// Sharing a code with everyone in the Discord channel. Always the person's own choice, one code at a
// time, from the website. Only the store, the code, what it is for and its last day go across: never the
// link that was in the email, because those are often personal.

import type { Offer } from '../types.ts';
import { today } from './clock.ts';
import { db } from './db.ts';
import { discord, site } from './discord.ts';
import { Problem } from './http.ts';
import { findOffer } from './offers.ts';
import { sharedMessage } from './panel.ts';

/** Posts one of the person's codes in the channel, and remembers it so it isn't posted twice. */
export async function shareCode(userId: string, offerId: string): Promise<Offer> {
  const where = await site();
  if (!where.channelId) throw new Problem('bad-request', 'There is no Discord channel set up for sharing yet.');
  const { offer, storeKey, codeKey } = await findOffer(userId, offerId);

  // One row per store and code: whoever gets there first posts it, and a second press changes nothing.
  const [row] = await db.query<{ first: boolean }>(
    `insert into one_inbox.shares (store_key, code_key, user_id) values ($1, $2, $3)
     on conflict (store_key, code_key) do nothing returning true as first`,
    [storeKey, codeKey, userId],
  );
  if (!row) return { ...offer, shared: true }; // already shared by somebody

  try {
    await discord('POST', `/channels/${where.channelId}/messages`, { body: sharedMessage(offer, today()) });
  } catch (error) {
    // It didn't go out, so don't pretend it did: let it be shared again.
    await db.query('delete from one_inbox.shares where store_key = $1 and code_key = $2 and user_id = $3', [storeKey, codeKey, userId]);
    throw error instanceof Problem ? error : new Problem('bad-request', 'That couldn’t be posted to Discord. Try again in a minute.');
  }
  return { ...offer, shared: true };
}
