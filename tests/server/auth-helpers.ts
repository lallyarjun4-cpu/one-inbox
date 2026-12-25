// Small helpers for the tests about who is who.

import { vi } from 'vitest';
import { SITE, type Browser } from './world.ts';

/** Where a request sends the browser next. */
export async function visit(browser: Browser, path: string): Promise<URL> {
  const response = await browser.send('GET', path);
  return new URL(response.headers.get('location') ?? 'nowhere:', SITE);
}

/** Coming back from Discord or Microsoft with exactly this in the address. */
export async function comeBack(browser: Browser, where: 'discord' | 'microsoft', answer: Record<string, string>): Promise<string> {
  const end = await visit(browser, `/api/auth/${where}/callback?${new URLSearchParams(answer)}`);
  return end.pathname + end.search;
}

/** Keeps the server's log quiet, and answers with everything that was written to it. */
export function readLog(): () => string {
  const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  return () => spy.mock.calls.flat().map(String).join('\n');
}

/** Calls to addresses with this in them get another answer. The others go through. */
export function intercept(part: string, answer: (body: URLSearchParams) => Response | Promise<Response>) {
  const real = globalThis.fetch;
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) =>
    String(input).includes(part) ? answer(new URLSearchParams(String(init?.body ?? ''))) : real(input, init),
  );
}

/** Runs something with other settings, and puts the old ones back. */
export async function withSettings<T>(settings: Record<string, string>, work: () => Promise<T>): Promise<T> {
  const before = { ...process.env };
  Object.assign(process.env, settings);
  try {
    return await work();
  } finally {
    for (const name of Object.keys(settings)) {
      if (before[name] === undefined) delete process.env[name];
      else process.env[name] = before[name];
    }
  }
}
