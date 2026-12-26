import { describe, expect, it } from 'vitest';
import { demoApi } from '../../lib/demo/api.ts';

const NOW = new Date('2026-12-26T12:00:00Z');
const open = () => demoApi({ now: () => NOW, wait: async () => undefined });

describe('the demo', () => {
  it('opens with mail in the inbox, promos apart, and codes to use', async () => {
    const api = open();
    const [me, inbox, promos, codes] = await Promise.all([
      api.me(), api.messages({ box: 'inbox' }), api.messages({ box: 'promos' }), api.offers({ show: 'active' }),
    ]);
    expect(me.accounts).toHaveLength(3);
    // People, bills and orders stay in the inbox, also when there is a code inside.
    expect(inbox.items.map(({ id }) => id).sort()).toEqual(
      ['callum-saturday', 'club-rota', 'dentist', 'kit-shoes', 'mum-sunday', 'tidewater-order', 'timber-invoice', 'wing-chairs'],
    );
    expect(promos.items.length).toBeGreaterThanOrEqual(10);
    expect(me.counts.codes).toBe(codes.length);
    expect(codes.length).toBeGreaterThanOrEqual(8);
    expect(codes[0]!.expiresOn).toBe('2026-12-26');
    const beans = codes.filter(({ code }) => code === 'BREW15');
    expect(beans).toHaveLength(1);
    expect(beans[0]!.accountIds.sort()).toEqual(['home', 'workshop']);
  });

  it('pages without gaps or repeats, and finds words anywhere', async () => {
    const api = open();
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page = await api.messages({ box: 'all', limit: 4, cursor });
      seen.push(...page.items.map(({ id }) => id));
      cursor = page.nextCursor;
    } while (cursor);
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen).toEqual((await api.messages({ box: 'all' })).items.map(({ id }) => id));
    expect((await api.messages({ box: 'all', q: 'whippet chairs' })).items.map(({ id }) => id)).toEqual(['wing-chairs']);
  });

  it('archives and takes it back, and remembers a sender', async () => {
    const api = open();
    await api.act({ ids: ['dentist'], action: 'archive' });
    const ids = async (box: 'inbox' | 'promos') => (await api.messages({ box })).items.map(({ id }) => id);
    expect(await ids('inbox')).not.toContain('dentist');
    await api.act({ ids: ['dentist'], action: 'restore' });
    expect(await ids('inbox')).toContain('dentist');
    await api.act({ ids: ['harbour-boots'], action: 'to-inbox', always: true });
    expect(await ids('inbox')).toEqual(expect.arrayContaining(['harbour-boots', 'harbour-canvas']));
    expect((await api.act({ ids: ['nothing'], action: 'read' })).failed).toHaveLength(1);
  });

  it('keeps used codes under past, and removed ones nowhere', async () => {
    const api = open();
    const [first, second] = await api.offers({ show: 'active' });
    await api.markOffer(first!.id, 'used');
    await api.markOffer(second!.id, 'hidden');
    const past = (await api.offers({ show: 'past' })).map(({ id }) => id);
    expect(past).toContain(first!.id);
    expect(past).not.toContain(second!.id);
    expect((await api.shareOffer(first!.id)).shared).toBe(true);
  });

  it('adds a mailbox that fills up, once, and lets go of one', async () => {
    const api = open();
    await api.connect();
    expect((await api.me()).accounts.at(-1)!.status).toBe('syncing');
    expect((await api.sync()).more).toBe(true);
    while ((await api.sync()).more);
    expect((await api.me()).accounts.at(-1)).toMatchObject({ status: 'ok', loaded: 4 });
    await expect(api.connect()).rejects.toThrow('last mailbox');
    await api.disconnect('home');
    expect((await api.messages({ box: 'all' })).items.some(({ accountId }) => accountId === 'home')).toBe(false);
  });
});
