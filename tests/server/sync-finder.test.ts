// The promo finder reads what strangers send. If one of them trips it up, only that email may suffer.

import { afterEach, expect, test, vi } from 'vitest';
import { ALEX, JO, letters, list, NOON, syncAll } from './message-samples.ts';
import { startWorld, type World } from './world.ts';

const read = vi.hoisted(() => ({ lengths: [] as number[] }));

vi.mock('../../lib/promo/index.ts', () => ({
  readPromos({ subject, html = '', fromName }: { subject: string; html?: string; fromName: string }) {
    read.lengths.push(html.length);
    if (subject === 'Trip') throw new RangeError(`could not read: ${html}`);
    if (subject === 'Nonsense') {
      return {
        box: 'promos', why: ` two\n\nlines\0 ${'x'.repeat(5000)}`, store: '', storeKey: 'S'.repeat(5000),
        offers: [
          { code: 'GOOD10', headline: '', expiresOn: '2026-02-31', url: 'javascript:alert(1)' },
          { code: 'good10', headline: 'The same again', expiresOn: null, url: null },
          { code: null, headline: 'No code needed', expiresOn: null, url: null },
          { code: ' \0 ', headline: 'Nothing', expiresOn: null, url: null },
          ...Array.from({ length: 50 }, (_, index) => ({ code: `MANY${index}`, headline: 'Many', expiresOn: '2026-12-31', url: `https://shop.example/${'y'.repeat(index * 1000)}` })),
        ],
      };
    }
    return { box: 'inbox', why: null, store: fromName, storeKey: 'fairweather.example', offers: [] };
  },
}));

let world: World;
afterEach(() => world.close());

test('an email that trips it up stays in the Inbox, and nonsense is cut to size', async () => {
  const noisy = vi.spyOn(console, 'error').mockImplementation(() => {});
  world = await startWorld([
    {
      email: ALEX,
      name: 'Alex Morgan',
      emails: [
        ...letters(2),
        { from: JO, subject: 'Trip', html: '<p>Between us: the surprise is on Sunday</p>', receivedAt: new Date(NOON + 1000) },
        { from: JO, subject: 'Nonsense', html: `<p>${'z'.repeat(900_000)}</p>`, receivedAt: new Date(NOON + 2000) },
      ],
    },
  ]);
  const alex = await world.member('alex');
  await alex.addMailbox(ALEX);
  expect(await syncAll(alex)).toMatchObject([{ state: 'done', added: 4 }]);

  expect(await list(alex)).toMatchObject([{ subject: 'Trip', codes: [], box: 'inbox' }, { subject: 'Letter 1' }, { subject: 'Letter 2' }]);
  const [nonsense] = await list(alex, 'box=promos');
  expect(nonsense!.codes).toHaveLength(20);
  expect(nonsense!.codes[0]).toBe('GOOD10');
  const { items } = (await alex.get('/api/offers?today=2026-11-20')).body;
  expect(items).toHaveLength(20);
  const good = items.find(({ code }: { code: string }) => code === 'GOOD10');
  expect(good).toMatchObject({ store: 'Jo Fairweather', headline: 'Promo code', expiresOn: null, url: null });
  expect(items.every(({ url }: { url: string | null }) => url === null || (url.startsWith('https://') && url.length <= 4000))).toBe(true);
  // An enormous email is only read as far as makes sense.
  expect(Math.max(...read.lengths)).toBeLessThanOrEqual(400_000);
  expect(noisy).toHaveBeenCalledWith('The promo finder stumbled over an email: RangeError');
  expect(JSON.stringify(noisy.mock.calls)).not.toContain('surprise');
});
