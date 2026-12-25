import { json, route } from '@/lib/server/http.ts';
import { deletePerson, readMe } from '@/lib/server/me.ts';
import { clearedSession, keepSession, requirePerson } from '@/lib/server/session.ts';

export const GET = route(async (request) => {
  const person = await requirePerson(request);
  const today = new URL(request.url).searchParams.get('today') ?? new Date().toISOString().slice(0, 10);
  return json(await readMe(person, today), { headers: { 'set-cookie': keepSession(request) } });
});

export const DELETE = route(async (request) => {
  await deletePerson(await requirePerson(request));
  return json({ ok: true }, { headers: { 'set-cookie': clearedSession(request) } });
});
