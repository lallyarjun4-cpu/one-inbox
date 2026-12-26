import { readAccounts, toAccount } from '@/lib/server/accounts.ts';
import { json, route } from '@/lib/server/http.ts';
import { giveAddress } from '@/lib/server/own.ts';
import { requirePerson } from '@/lib/server/session.ts';

/** A brand new address on the site's own domain. Whoever has one already gets that one. */
export const POST = route(async (request) => {
  const userId = await requirePerson(request);
  const { accountId } = await giveAddress(userId);
  const [row] = await readAccounts(userId, accountId);
  return json(toAccount(row!));
});
