'use client';

import { useEffect, useState } from 'react';
import type { Api } from '../lib/client/api.ts';
import { Store } from '../lib/client/store.ts';
import type { SignInProblem } from '../lib/types.ts';
import { StoreContext } from './context.tsx';
import { Shell } from './Shell.tsx';

/** The whole app. `api` decides whether it talks to the site or to the demo in the browser. */
export function App({ api, problem }: { api: () => Api; problem?: SignInProblem | null }) {
  const [store] = useState(() => new Store(api()));
  useEffect(() => store.start(), [store]);
  return (
    <StoreContext value={store}>
      <Shell problem={problem ?? null} />
    </StoreContext>
  );
}
