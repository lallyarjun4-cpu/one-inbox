import { json, Problem, route } from '@/lib/server/http.ts';
import { listOffers } from '@/lib/server/offers.ts';
import { requirePerson } from '@/lib/server/session.ts';

export const GET = route(async (request) => {
  const userId = await requirePerson(request);
  const given = new URL(request.url).searchParams;
  const show = given.get('show') || 'active';
  if (show !== 'active' && show !== 'past') throw new Problem('bad-request', 'There is no such list.');
  const items = await listOffers(userId, {
    today: given.get('today') ?? '',
    show,
    accountId: given.get('accountId') || undefined,
    q: given.get('q') ?? undefined,
  });
  return json({ items });
});
