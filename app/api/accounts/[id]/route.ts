import { changeAccount, disconnect } from '@/lib/server/accounts.ts';
import { json, readBody, route } from '@/lib/server/http.ts';
import { requirePerson } from '@/lib/server/session.ts';

export const PATCH = route<{ id: string }>(async (request, { id }) =>
  json(await changeAccount(await requirePerson(request), id, await readBody(request))),
);

export const DELETE = route<{ id: string }>(async (request, { id }) => {
  await disconnect(await requirePerson(request), id);
  return json({ ok: true });
});
