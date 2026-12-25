// Handing out promo codes in Discord. "Grab promo codes" gives somebody the ones they haven't seen yet.
// Once shown, a code moves to "Past promos".

import type { Offer } from '../types.ts';
import { earliestToday } from './clock.ts';
import { db } from './db.ts';
import { listOffers } from './offers.ts';

/** `since` is the moment they pressed Grab. What they have been shown from then on still counts as new, so
 *  they can go back and forth between the pages of what they grabbed. */
export async function sortCodes(userId: string, since: number): Promise<{ fresh: Offer[]; past: Offer[] }> {
  const today = earliestToday();
  const [working, over, rows] = await Promise.all([
    listOffers(userId, { today, show: 'active' }),
    listOffers(userId, { today, show: 'past' }),
    db.query<{ offer_id: string; last_day: string | null; seen_at: Date }>(
      'select offer_id, last_day::text as last_day, seen_at from one_inbox.codes_seen where user_id = $1',
      [userId],
    ),
  ]);
  const seen = new Map(rows.filter((row) => row.seen_at.getTime() < since).map((row) => [row.offer_id, row]));
  const isNew = (offer: Offer) => {
    const before = seen.get(offer.id);
    // A shop can send the same code again after it had run out. That makes it a new one.
    return !before || (before.last_day !== null && before.last_day < offer.receivedAt.slice(0, 10));
  };
  return {
    fresh: working.filter(isNew),
    // Codes that had already run out before anybody grabbed them go straight here.
    past: [...working.filter((offer) => !isNew(offer)), ...over].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)),
  };
}

export async function moveToPast(userId: string, offers: Offer[], at: number): Promise<void> {
  if (!offers.length) return;
  await db.query(
    `insert into one_inbox.codes_seen (user_id, offer_id, last_day, seen_at)
     select $1, seen.id, seen.last_day::date, $4 from unnest($2::text[], $3::text[]) as seen (id, last_day)
     on conflict (user_id, offer_id) do update set last_day = excluded.last_day, seen_at = excluded.seen_at`,
    [userId, offers.map((offer) => offer.id), offers.map((offer) => offer.expiresOn), new Date(at)],
  );
}
