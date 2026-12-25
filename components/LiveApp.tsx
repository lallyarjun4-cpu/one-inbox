'use client';

import { webApi } from '../lib/client/api.ts';
import type { SignInProblem } from '../lib/types.ts';
import { App, type Added } from './App.tsx';

export function LiveApp({ problem, added }: { problem: SignInProblem | null; added: Added | null }) {
  return <App api={webApi} problem={problem} added={added} />;
}
