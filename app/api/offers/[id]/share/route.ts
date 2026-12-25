import { json, route } from '@/lib/server/http.ts';
import { requirePerson } from '@/lib/server/session.ts';
import { shareCode } from '@/lib/server/share.ts';

/** Shares one code in the Discord channel. The person's choice, from the website. The channel is shown
 *  the code, never who shared it. */
export const POST = route(async (request, { id }) => {
  const userId = await requirePerson(request);
  return json(await shareCode(userId, id!));
});
