import { json, readBody, route } from '@/lib/server/http.ts';
import { readReply, reply } from '@/lib/server/reply.ts';
import { requirePerson } from '@/lib/server/session.ts';

export const maxDuration = 60; // three trips to Outlook, and it can be slow to send

export const POST = route(async (request, { id }) => {
  const userId = await requirePerson(request);
  await reply(userId, id!, readReply(await readBody(request)));
  return json({ ok: true });
});
