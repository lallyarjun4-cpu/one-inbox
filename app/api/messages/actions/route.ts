import { act, readActionRequest } from '@/lib/server/actions.ts';
import { json, readBody, route } from '@/lib/server/http.ts';
import { requirePerson } from '@/lib/server/session.ts';

export const maxDuration = 60; // 200 emails is ten trips to Outlook

export const POST = route(async (request) => {
  const userId = await requirePerson(request);
  return json(await act(userId, readActionRequest(await readBody(request))));
});
