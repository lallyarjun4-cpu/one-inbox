// Sharing a code in the Discord channel. Always somebody's own choice, one code at a time, from the site.

import type { Offer } from '../types.ts';
import { earliestToday } from './clock.ts';
import { db } from './db.ts';
import { discord, DiscordRefusal, site } from './discord.ts';
import { Problem } from './http.ts';
import { findOffer } from './offers.ts';
import { sharedCode } from './panel.ts';

const A_DAY = 10;

export async function shareOffer(userId: string, id: string): Promise<Offer> {
  const { channelId } = await site();
  if (!channelId) throw new Problem('bad-request', 'There is no Discord channel to share codes in yet.');
  const { offer, storeKey, codeKey } = await findOffer(userId, id);
  if (offer.expiresOn && offer.expiresOn < earliestToday()) throw new Problem('bad-request', 'That code has run out.');

  const [person] = await db.query<{ discord_id: string; today: number }>(
    `select discord_id, (
       select count(*)::int from one_inbox.shares where user_id = $1 and shared_at > now() - interval '1 day'
     ) as today
     from one_inbox.users where id = $1`,
    [userId],
  );
  if (!person || person.today >= A_DAY) throw new Problem('bad-request', `You can share ${A_DAY} codes a day. Try again tomorrow.`);

  // Whoever gets to write this down posts it. For anybody else it has been shared already.
  const mine = await db.query(
    `insert into one_inbox.shares as s (store_key, code_key, user_id) values ($1, $2, $3)
     on conflict (store_key, code_key) do update set user_id = excluded.user_id, shared_at = now()
       where s.shared_at <= now() - interval '30 days'
     returning 1`,
    [storeKey, codeKey, userId],
  );
  if (!mine.length) return { ...offer, shared: true };

  try {
    await discord('POST', `/channels/${channelId}/messages`, { body: sharedCode(offer, person.discord_id) });
  } catch (error) {
    // It isn't in the channel, so it can be shared again.
    await db.query('delete from one_inbox.shares where store_key = $1 and code_key = $2 and user_id = $3', [storeKey, codeKey, userId]);
    if (error instanceof DiscordRefusal && (error.status === 403 || error.status === 404)) {
      throw new Problem('bad-request', 'The bot can’t write in its channel any more. Ask the owner of the server to type /setup again.');
    }
    throw error instanceof DiscordRefusal ? new Problem('server', 'Discord did not take it. Try again in a minute.') : error;
  }
  return { ...offer, shared: true };
}
