// Placeholder demo engine. The real one (lib/demo/api.ts, written by its own helper) runs the whole site
// in the browser over made-up mail. Until it lands, this keeps the demo page loading and the build green
// by answering with an empty inbox and a short note. It implements the same Api the screens expect.

import type { Api } from '../client/api.ts';
import type { Account, Me, Settings } from '../types.ts';

const SETTINGS: Settings = { showPictures: false };

const ME: Me = {
  user: { id: 'demo', name: 'you' },
  accounts: [] as Account[],
  settings: SETTINGS,
  counts: { inboxUnread: 0, promosUnread: 0, codes: 0 },
  sharing: false,
};

const EMPTY = { items: [], nextCursor: null };

/** Stands in for the in-browser demo until the full engine is written. */
export function demoApi(): Api {
  const soon = async (): Promise<never> => {
    throw Object.assign(new Error('The demo is still being built. Check back soon.'), { code: 'server' });
  };
  return {
    demo: true,
    me: async () => ME,
    messages: async () => EMPTY,
    message: soon,
    act: async () => ({ done: [], failed: [] }),
    reply: async () => undefined,
    offers: async () => [],
    markOffer: soon,
    shareOffer: soon,
    sync: async () => ({ accounts: [], more: false }),
    connect: async () => undefined,
    updateAccount: soon,
    disconnect: async () => undefined,
    rescan: async () => undefined,
    updateSettings: async (change) => ({ ...SETTINGS, ...change }),
    signOut: async () => undefined,
    deleteMe: async () => undefined,
  };
}
