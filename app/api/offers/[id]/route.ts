import { json, Problem, readBody, route } from '@/lib/server/http.ts';
import { markOffer } from '@/lib/server/offers.ts';
import { requirePerson } from '@/lib/server/session.ts';

/** Used, removed, or back again ('active'). */
export const PATCH = route(async (request, { id }) => {
  const userId = await requirePerson(request);
  const { status } = await readBody(request);
  if (status !== 'active' && status !== 'used' && status !== 'hidden') throw new Problem('bad-request', 'That request could not be read.');
  return json(await markOffer(userId, id!, status));
});
