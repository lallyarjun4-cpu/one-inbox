// Placeholder until the real server lands. What the pages ask the server directly.
import type { SetupStatus } from '../types.ts';

/** Is everything filled in? Decides whether / shows the setup steps. */
export async function setupStatus(): Promise<SetupStatus> {
  return { ready: false, items: [], redirectUri: 'http://localhost:3000/api/auth/callback' };
}

/** Who is signed in, from the session cookie. */
export async function currentUser(): Promise<{ id: string } | null> {
  return null;
}
