import { connectDiscord } from '@/lib/server/bot.ts';
import { json, route } from '@/lib/server/http.ts';

/** From the setup page: tells Discord where this site is, and registers the /setup command. `route`
 *  already turns away anything not sent from this site, and all it does is register the site's own
 *  bot with Discord, so there is nothing user-specific to guard. */
export const POST = route(async (request) => {
  await connectDiscord(request);
  return json({ ok: true });
});
