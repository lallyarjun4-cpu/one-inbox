// Which screen is showing. It lives in the address after the #, so Back, reload and bookmarks work, and
// the same code also runs in the demo link.

import { useSyncExternalStore } from 'react';

export type Route =
  | { page: 'overview'; messageId: null }
  | { page: 'inbox'; messageId: string | null }
  | { page: 'promos'; tab: 'codes' | 'emails'; messageId: string | null }
  | { page: 'accounts'; messageId: null };

export function parseRoute(hash: string): Route {
  let parts: string[];
  try {
    parts = hash.replace(/^#?\/?/, '').split('/').map(decodeURIComponent);
  } catch {
    parts = [];
  }
  const [page, second, third] = parts;
  if (page === 'promos') return { page, tab: second === 'emails' ? 'emails' : 'codes', messageId: third || null };
  if (page === 'accounts') return { page, messageId: null };
  if (page === 'inbox') return { page, messageId: second || null };
  return { page: 'overview', messageId: null };
}

export function hrefFor(route: Route): string {
  const message = route.messageId ? `/${encodeURIComponent(route.messageId)}` : '';
  if (route.page === 'overview') return '#/';
  if (route.page === 'promos') return `#/promos/${route.tab}${message}`;
  return `#/${route.page}${message}`;
}

/** Where Back goes from an open email. */
export function listOf(route: Route): Route {
  return { ...route, messageId: null } as Route;
}

const START: Route = { page: 'overview', messageId: null };
let current: Route = START;
let started = false;
const listeners = new Set<() => void>();

function change(route: Route): void {
  if (hrefFor(route) === hrefFor(current)) return;
  current = route;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  if (!started) {
    started = true;
    window.addEventListener('popstate', () => change(parseRoute(location.hash)));
    window.addEventListener('hashchange', () => change(parseRoute(location.hash)));
    change(parseRoute(location.hash));
  }
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, () => current, () => START);
}

/** Goes to a screen. `replace` leaves no step behind for the Back button. */
export function go(route: Route, options: { replace?: boolean } = {}): void {
  try {
    if (options.replace) history.replaceState(history.state, '', hrefFor(route));
    else history.pushState({ fromHere: true }, '', hrefFor(route));
  } catch {
    // Some embedded pages may not touch the address. Everything still works without it.
  }
  change(route);
}

/** Leaves an open email. Uses the browser's own Back when the list is the step before, so steps don't pile up. */
export function leaveMessage(): void {
  const state = history.state as { fromHere?: boolean } | null;
  if (state?.fromHere && current.messageId) history.back();
  else go(listOf(current), { replace: true });
}
