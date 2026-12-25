'use client';

import { useEffect, useState } from 'react';
import type { Api } from '../lib/client/api.ts';
import { Store } from '../lib/client/store.ts';
import type { SignInProblem } from '../lib/types.ts';
import { StoreContext } from './context.tsx';
import { Shell } from './Shell.tsx';

/** The mailbox somebody has just come back from Microsoft with. */
export interface Added {
  id: string;
  fromDiscord: boolean;
}

interface AppProps {
  api: () => Api; // decides whether it talks to the site or to the demo in the browser
  problem?: SignInProblem | null;
  added?: Added | null;
}

/** The whole app. */
export function App({ api, problem = null, added = null }: AppProps) {
  const [store] = useState(() => new Store(api()));
  useEffect(() => store.start(), [store]);
  return (
    <StoreContext value={store}>
      <Shell problem={problem} added={added} />
    </StoreContext>
  );
}
