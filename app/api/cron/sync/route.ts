import { clearOut } from '@/lib/server/cleanup.ts';
import { equal } from '@/lib/server/crypto.ts';
import { env } from '@/lib/server/env.ts';
import { json, Problem, route } from '@/lib/server/http.ts';
import { closeAddresses } from '@/lib/server/own.ts';
import { syncEverybody } from '@/lib/server/sync.ts';

export const maxDuration = 60;

/** Once a day, see vercel.json. Vercel sends CRON_SECRET along. */
export const GET = route(async (request) => {
  const { cronSecret } = env();
  if (!cronSecret) throw new Problem('not-found', 'There is no daily check here: CRON_SECRET is not set.');
  if (!equal(request.headers.get('authorization') ?? '', `Bearer ${cronSecret}`)) {
    throw new Problem('forbidden', 'Only the daily check may ask for this.');
  }
  await closeAddresses(Date.now() + 15_000);
  const cleared = await clearOut();
  const { accounts, more } = await syncEverybody(30_000);
  return json({ cleared, mailboxes: accounts.length, added: accounts.reduce((sum, { added }) => sum + added, 0), more });
});
