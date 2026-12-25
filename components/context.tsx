import { createContext, useContext, useEffect, useSyncExternalStore } from 'react';
import { listKey, type List, type ListQuery, type State, type Store } from '../lib/client/store.ts';

export const StoreContext = createContext<Store | null>(null);

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('This has to be inside <App>');
  return store;
}

/** Picks something out of the state. `pick` must not build anything new: only return what is there. */
export function useAppState<T>(pick: (state: State) => T): T {
  const store = useStore();
  return useSyncExternalStore(store.subscribe, () => pick(store.snapshot()), () => pick(store.snapshot()));
}

/** A list of emails, loaded and kept fresh for as long as it is on the screen. */
export function useList(query: ListQuery): List | undefined {
  const store = useStore();
  const key = listKey(query);
  // The key says everything about the query, so it stands in for it here.
  useEffect(() => store.watch(query), [store, key]);
  return useAppState((state) => state.lists[key]);
}
