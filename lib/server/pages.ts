// What the pages ask the server directly, without going through /api.

import { headers } from 'next/headers';
import type { SetupStatus } from '../types.ts';
import { currentPerson } from './session.ts';
import { checkSetup } from './setup.ts';

/** Is everything filled in? Decides whether / shows the setup steps. */
export async function setupStatus(): Promise<SetupStatus> {
  return checkSetup(await asked());
}

/** Who is logged in, from the session cookie. */
export async function currentUser(): Promise<{ id: string } | null> {
  const id = await currentPerson(await asked());
  return id ? { id } : null;
}

/** A page only gets to see the headers. They hold all the server needs: the cookies and the site's address. */
async function asked(): Promise<Request> {
  return new Request('http://localhost', { headers: await headers() });
}
