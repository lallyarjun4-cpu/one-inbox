'use client';

import { webApi } from '../lib/client/api.ts';
import type { SignInProblem } from '../lib/types.ts';
import { App } from './App.tsx';

export function LiveApp({ problem }: { problem: SignInProblem | null }) {
  return <App api={webApi} problem={problem} />;
}
