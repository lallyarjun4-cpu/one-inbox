import { ownAccount } from '@/lib/server/accounts.ts';
import { json, route } from '@/lib/server/http.ts';
import { requirePerson } from '@/lib/server/session.ts';
import { startOver } from '@/lib/server/sync.ts';

/** Reads the whole Inbox again from the start, codes included. The next checks do the work. */
export const POST = route(async (request, { id }) => {
  const userId = await requirePerson(request);
  const account = await ownAccount(userId, id!);
  await startOver(userId, account.id);
  return json({ ok: true });
});
