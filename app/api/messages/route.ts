import { json, Problem, route } from '@/lib/server/http.ts';
import { listMessages } from '@/lib/server/messages.ts';
import { requirePerson } from '@/lib/server/session.ts';

export const GET = route(async (request) => {
  const userId = await requirePerson(request);
  const given = new URL(request.url).searchParams;
  const box = given.get('box') || 'inbox';
  if (box !== 'inbox' && box !== 'promos' && box !== 'all') throw new Problem('bad-request', 'There is no such list.');
  const limit = Number(given.get('limit') || 50);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new Problem('bad-request', 'A page has 1 to 100 emails.');
  const page = await listMessages(userId, {
    box,
    accountId: given.get('accountId') || undefined,
    unread: given.get('unread') === '1',
    q: given.get('q') ?? undefined,
    cursor: given.get('cursor'),
    limit,
  });
  return json(page);
});
