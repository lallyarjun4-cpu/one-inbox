import { useEffect, useMemo, useRef, useState } from 'react';
import { count, dayHeading } from '../lib/client/format.ts';
import { go, hrefFor, listOf, type Route } from '../lib/client/route.ts';
import type { ListQuery } from '../lib/client/store.ts';
import type { Box, Me, MessageAction, MessageSummary } from '../lib/types.ts';
import { useAppState, useList, useStore } from './context.tsx';
import { Filters } from './Filters.tsx';
import { MessageRow } from './MessageRow.tsx';
import { PromoTabs } from './PromoTabs.tsx';
import { SyncLine, type Filter } from './Shell.tsx';
import { useShortcuts } from './shortcuts.ts';
import { Icon } from './ui/Icon.tsx';

interface MessagePaneProps {
  box: Box;
  route: Route;
  me: Me;
  filter: Filter;
  setFilter(filter: Filter): void;
}

export function MessagePane({ box, route, me, filter, setFilter }: MessagePaneProps) {
  const store = useStore();
  const [search, setSearch] = useState<string | null>(null); // null: the search field is closed
  const wanted = useSettled((search ?? '').trim(), 250);
  const query: ListQuery = wanted
    ? { box: 'all', accountId: filter.accountId, q: wanted } // searching looks everywhere
    : { box, accountId: filter.accountId, unread: filter.unread };
  const list = useList(query);
  const messages = useAppState((state) => state.messages);
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null); // null: not selecting
  const lastPicked = useRef<string | null>(null);
  const accounts = useMemo(() => new Map(me.accounts.map((account) => [account.id, account])), [me.accounts]);
  const ids = list?.ids ?? [];

  useEffect(() => {
    store.showing = query;
    return () => void (store.showing = null);
  });
  useBackToRow(route);

  const toggle = (id: string, range: boolean) => {
    const next = new Set(picked);
    const from = range && lastPicked.current ? ids.indexOf(lastPicked.current) : -1;
    const to = ids.indexOf(id);
    if (from >= 0) for (let i = Math.min(from, to); i <= Math.max(from, to); i++) next.add(ids[i]!);
    else if (!next.delete(id)) next.add(id);
    lastPicked.current = id;
    setPicked(next);
  };

  const act = (action: MessageAction) => {
    const chosen = ids.filter((id) => picked?.has(id));
    setPicked(null);
    void store.act(chosen, action);
  };

  const step = (by: number) => {
    const at = route.messageId ? ids.indexOf(route.messageId) : -1;
    const id = ids[Math.max(0, Math.min(ids.length - 1, at + by))];
    if (id) open(id);
  };
  const open = (id: string) => go({ ...listOf(route), messageId: id } as Route, { replace: route.messageId !== null });
  useShortcuts({ j: () => step(1), k: () => step(-1), '/': () => setSearch(search ?? '') });

  const title = box === 'promos' ? 'Promos' : 'Inbox';
  const waiting = me.accounts.filter((account) => account.status === 'reconnect');

  return (
    <>
      <div className="pane-top">
        {search === null ? (
          <>
            <h1>{title}</h1>
            <button type="button" className="icon-button" aria-label="Search" title="Search (/)" onClick={() => setSearch('')}>
              <Icon name="search" />
            </button>
            <button type="button" className="icon-button" aria-label="Select emails" title="Select emails" disabled={!ids.length} onClick={() => setPicked(picked ? null : new Set())}>
              <Icon name="select" />
            </button>
          </>
        ) : (
          <SearchField value={search} onChange={setSearch} label="Search all your mail" />
        )}
      </div>

      {search === null && (
        <>
          {box === 'promos' && <PromoTabs here="emails" />}
          <div className="pane-tools">
            <Filters accounts={me.accounts} filter={filter} setFilter={setFilter} unreadToo />
            <SyncLine />
          </div>
          {waiting.map((account) => (
            <div key={account.id} className="notice urgent">
              <p>{account.nickname || account.email} needs you to sign in again.</p>
              <button type="button" className="link-button" onClick={() => void store.connect(account.id)}>
                Sign in
              </button>
            </div>
          ))}
        </>
      )}

      {list && list.arrived.length > 0 && (
        <button
          type="button"
          className="arrived"
          onClick={() => {
            store.showArrived(query);
            window.scrollTo({ top: 0 });
            document.querySelector('.list-pane')?.scrollTo({ top: 0 });
          }}
        >
          {count(list.arrived.length, 'new email', 'new emails')}
        </button>
      )}

      {ids.length > 0 && (
        <Groups ids={ids} messages={messages}>
          {(message) => (
            <MessageRow
              key={message.id}
              message={message}
              account={me.accounts.length > 1 ? accounts.get(message.accountId) : undefined}
              color={accounts.get(message.accountId)?.color ?? 0}
              showBox={query.box === 'all'}
              route={route}
              open={message.id === route.messageId}
              picked={picked ? picked.has(message.id) : null}
              onToggle={toggle}
              onOpen={open}
            />
          )}
        </Groups>
      )}
      <ListEnd query={query} empty={emptyWords(box, wanted, filter, me)} />

      {picked && (
        <div className="bulk" role="toolbar" aria-label="Selected emails">
          <button type="button" className="icon-button" aria-label="Stop selecting" onClick={() => setPicked(null)}>
            <Icon name="close" />
          </button>
          <button type="button" className="link-button bulk-count" onClick={() => setPicked(picked.size === ids.length ? new Set() : new Set(ids))}>
            {picked.size === 0 ? 'Select all' : `${picked.size} selected`}
          </button>
          <BulkButton label="Mark as read" icon="read" off={!picked.size} run={() => act('read')} />
          <BulkButton
            label={box === 'promos' ? 'Move to inbox' : 'Move to Promos'}
            icon={box === 'promos' ? 'inbox' : 'promos'}
            off={!picked.size}
            run={() => act(box === 'promos' ? 'to-inbox' : 'to-promos')}
          />
          <BulkButton label="Archive" icon="archive" off={!picked.size} run={() => act('archive')} />
          <BulkButton label="Delete" icon="trash" off={!picked.size} run={() => act('trash')} />
        </div>
      )}
    </>
  );
}

function BulkButton({ label, icon, off, run }: { label: string; icon: 'read' | 'inbox' | 'promos' | 'archive' | 'trash'; off: boolean; run(): void }) {
  return (
    <button type="button" className="icon-button" aria-label={label} title={label} disabled={off} onClick={run}>
      <Icon name={icon} />
    </button>
  );
}

export function SearchField({ value, onChange, label }: { value: string; onChange(value: string | null): void; label: string }) {
  return (
    <form className="search" role="search" onSubmit={(event) => { event.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); }}>
      <Icon name="search" size={20} />
      <input
        className="field"
        type="search"
        enterKeyHint="search"
        autoFocus
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => event.key === 'Escape' && onChange(null)}
      />
      <button type="button" className="link-button" onClick={() => onChange(null)}>
        Cancel
      </button>
    </form>
  );
}

/** Emails under Today, Yesterday, Monday and so on. */
function Groups({ ids, messages, children }: { ids: string[]; messages: Readonly<Record<string, MessageSummary>>; children(message: MessageSummary): React.ReactNode }) {
  const groups: { heading: string; items: MessageSummary[] }[] = [];
  const now = new Date();
  for (const id of ids) {
    const message = messages[id];
    if (!message) continue;
    const heading = dayHeading(message.receivedAt, now);
    if (groups.at(-1)?.heading === heading) groups.at(-1)!.items.push(message);
    else groups.push({ heading, items: [message] });
  }
  return groups.map((group) => (
    <section key={group.heading} className="day">
      <h2>{group.heading}</h2>
      <ul role="list">{group.items.map(children)}</ul>
    </section>
  ));
}

/** The bottom of the list: loads older mail when it comes into view, or says why there is nothing. */
function ListEnd({ query, empty }: { query: ListQuery; empty: { title: string; text: string } }) {
  const store = useStore();
  const list = useList(query);
  const end = useRef<HTMLDivElement>(null);
  const more = Boolean(list?.ids && list.cursor !== null && !list.failure);

  useEffect(() => {
    if (!more || list?.loading) return;
    // Starts a good while before the bottom is reached, so that scrolling never has to wait.
    const seen = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && void store.load(query), { rootMargin: '1200px' });
    seen.observe(end.current!);
    return () => seen.disconnect();
  });

  if (list?.failure) {
    return (
      <div className="notice" role="alert">
        <p>{list.failure}</p>
        <button type="button" className="link-button" onClick={() => void store.load(query)}>
          Try again
        </button>
      </div>
    );
  }
  if (!list?.ids) return <Waiting />;
  if (!list.ids.length && list.cursor === null) {
    return (
      <div className="empty">
        <h2>{empty.title}</h2>
        <p>{empty.text}</p>
      </div>
    );
  }
  return <div ref={end} className="list-end">{more ? <span className="visually-hidden">Loading older mail</span> : null}</div>;
}

function Waiting() {
  return (
    <div className="waiting" aria-hidden="true">
      {[72, 48, 64, 56, 80, 52].map((width) => (
        <div key={width} style={{ '--w': `${width}%` } as React.CSSProperties} />
      ))}
    </div>
  );
}

function emptyWords(box: Box, search: string, filter: Filter, me: Me): { title: string; text: string } {
  if (search) return { title: `Nothing found for “${search}”`, text: 'Try fewer words, or part of the sender’s name.' };
  if (filter.unread) return { title: 'All read', text: 'New mail shows up here by itself.' };
  if (me.accounts.some((account) => account.status === 'syncing')) return { title: 'Your mail is on its way', text: 'The newest emails come first. You can leave this open.' };
  if (box === 'promos') return { title: 'No promos', text: 'Emails that are selling something land here, out of your inbox.' };
  return { title: 'Your inbox is empty', text: 'New mail shows up here by itself.' };
}

/** The value once it has stopped changing for a moment. */
function useSettled(value: string, wait: number): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), value ? wait : 0);
    return () => clearTimeout(timer);
  }, [value, wait]);
  return settled;
}

/** Closing an email puts the keyboard, and whoever has the screen read out loud, back on its row. */
function useBackToRow(route: Route): void {
  const was = useRef(route);
  useEffect(() => {
    const before = was.current;
    was.current = route;
    if (!before.messageId || route.messageId) return;
    const row = [...document.querySelectorAll<HTMLElement>('.row-link')].find((link) => link.getAttribute('href') === hrefFor(before));
    row?.focus({ preventScroll: true });
  }, [route]);
}
