import { connectDiscord } from '@/lib/server/bot.ts';
import { json, route } from '@/lib/server/http.ts';

/** The button on the setup page. */
export const POST = route(async (request) => {
  await connectDiscord(request);
  return json({ ok: true });
});
