import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { count, mailboxName } from '../lib/client/format.ts';
import { problemWords } from '../lib/client/problems.ts';
import { go, hrefFor, listOf, useRoute, type Route } from '../lib/client/route.ts';
import type { Account, Me, SignInProblem } from '../lib/types.ts';
import { AccountsPage } from './AccountsPage.tsx';
import { AddMail } from './AddMail.tsx';
import type { Added } from './App.tsx';
import { CodesPage } from './CodesPage.tsx';
import { useAppState, useStore } from './context.tsx';
import { MessagePane } from './MessagePane.tsx';
import { Overview } from './Overview.tsx';
import { Reader } from './Reader.tsx';
import { Icon, type IconName } from './ui/Icon.tsx';
import { Stamp } from './ui/Stamp.tsx';
import { Toasts } from './ui/Toasts.tsx';

export interface Filter {
  accountId?: string;
  unread: boolean;
}

export function Shell({ problem, added }: { problem: SignInProblem | null; added: Added | null }) {
  const store = useStore();
  const route = useRoute();
  const me = useAppState((state) => state.me);
  const loadProblem = useAppState((state) => state.problem);
  const [filter, setFilter] = useState<Filter>({ unread: false });
  const [notice, setNotice] = useState(problem);
  const [news, setNews] = useState(added);
  const places = usePlaces(route);

  // The address keeps no trace of ?problem= or ?added=, or a reload would say it again.
  useEffect(() => {
    if (location.search) history.replaceState(history.state, '', location.pathname + location.hash);
  }, []);

  // A mailbox that was disconnected can't be the one to look at.
  const accountId = me?.accounts.some((account) => account.id === filter.accountId) ? filter.accountId : undefined;
  const shown = { ...filter, accountId };

  if (!me) return <Opening problem={loadProblem} onRetry={() => void store.refreshMe().then(() => store.check())} />;

  const codes = route.page === 'promos' && route.tab === 'codes';
  const box = route.page === 'promos' ? 'promos' : 'inbox';
  const empty = me.accounts.length === 0 && route.page !== 'accounts';
  const wide = empty || route.page === 'overview' || route.page === 'accounts' || (codes && !route.messageId);
  const newest = news && me.accounts.find((account) => account.id === news.id);
  const pick = (id: string | undefined) => setFilter({ ...filter, accountId: id });

  return (
    <div className="app" data-wide={wide || undefined} data-reading={(!wide && route.messageId !== null) || undefined}>
      <Side route={route} accounts={me.accounts} accountId={accountId} onPick={pick} />
      <main ref={places} className="pane list-pane">
        {notice && (
          <div className="notice urgent" role="alert">
            <p>{problemWords(notice)}</p>
            <button type="button" className="link-button" onClick={() => setNotice(null)}>
              Close
            </button>
          </div>
        )}
        {newest && (
          <div className="notice news" role="status">
            <p>
              {newest.email} is connected.{news.fromDiscord && ' You can go back to Discord now, or look around here.'}
            </p>
            <button type="button" className="link-button" onClick={() => void store.connect()}>
              Add another
            </button>
            <button type="button" className="link-button" onClick={() => setNews(null)}>
              Close
            </button>
          </div>
        )}
        {empty ? (
          <FirstMailbox name={me.user.name} canAdd={me.canAdd} />
        ) : route.page === 'overview' ? (
          <Overview me={me} onPick={pick} />
        ) : route.page === 'accounts' ? (
          <AccountsPage me={me} />
        ) : codes ? (
          <CodesPage me={me} route={route} filter={shown} setFilter={setFilter} />
        ) : (
          <MessagePane key={box} box={box} route={route} me={me} filter={shown} setFilter={setFilter} />
        )}
      </main>
      {!wide && (
        <section className="pane read-pane" aria-label="Email">
          {route.messageId ? <Reader key={route.messageId} id={route.messageId} route={route} me={me} /> : <NothingOpen />}
        </section>
      )}
      <Tabs route={route} />
      <Toasts />
    </div>
  );
}

/** Every screen keeps its place, as apps do: going back to a list finds it where it was left. The page
 *  itself scrolls on a phone, only the list on a computer. */
function usePlaces(route: Route): React.RefObject<HTMLElement | null> {
  const store = useStore();
  const pane = useRef<HTMLElement>(null);
  const places = useRef(new Map<string, number>());
  const list = hrefFor(listOf(route));
  const reading = route.messageId !== null;
  const ready = useAppState((state) => state.me !== null);

  useLayoutEffect(() => {
    if (pane.current) pane.current.scrollTop = places.current.get(list) ?? 0;
  }, [list, ready]);
  useLayoutEffect(() => {
    window.scrollTo(0, reading ? 0 : (places.current.get(list) ?? 0));
  }, [list, reading]);

  useEffect(() => {
    const element = pane.current;
    const moved = (place: number) => {
      places.current.set(list, place);
      store.scrolled(place < 60);
    };
    const onPage = () => {
      if (!reading && !element?.scrollTop) moved(window.scrollY);
    };
    const onPane = () => moved(element!.scrollTop);
    store.scrolled((places.current.get(list) ?? 0) < 60);
    window.addEventListener('scroll', onPage, { passive: true });
    element?.addEventListener('scroll', onPane, { passive: true });
    return () => {
      window.removeEventListener('scroll', onPage);
      element?.removeEventListener('scroll', onPane);
    };
  }, [store, list, reading, ready]);
  return pane;
}

function Opening({ problem, onRetry }: { problem: string | null; onRetry(): void }) {
  if (!problem) return <p className="opening" role="status">Opening your inbox</p>;
  return (
    <div className="opening" role="alert">
      <p>{problem}</p>
      <button type="button" className="button" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

function FirstMailbox({ name, canAdd }: { name: string; canAdd: Me['canAdd'] }) {
  return (
    <div className="first">
      <div className="first-stamps" aria-hidden="true">
        <Stamp color={0} name="1" size="large" />
        <Stamp color={3} name="2" size="large" />
        <Stamp color={1} name="3" size="large" />
      </div>
      <h1>Hello {name}, {canAdd.own ? 'get your email address' : 'add your first Outlook'}</h1>
      {canAdd.own ? (
        <p>
          One press makes you a brand new address. What is sent to it shows up here, with the promo codes picked out. It is
          yours for six months, and it can only receive.
        </p>
      ) : (
        <p>
          You sign in on Microsoft’s own page, and your mail appears here. Then add your other Outlook, Hotmail and Live
          accounts the same way, as many as you have.
        </p>
      )}
      <AddMail canAdd={canAdd} />
    </div>
  );
}

function NothingOpen() {
  return <p className="nothing-open">Pick an email to read it here</p>;
}

interface Place {
  label: string;
  icon: IconName;
  route: Route;
}

const PLACES: Place[] = [
  { label: 'Overview', icon: 'overview', route: { page: 'overview', messageId: null } },
  { label: 'Inbox', icon: 'inbox', route: { page: 'inbox', messageId: null } },
  { label: 'Promos', icon: 'promos', route: { page: 'promos', tab: 'codes', messageId: null } },
  { label: 'Accounts', icon: 'accounts', route: { page: 'accounts', messageId: null } },
];

function PlaceLink({ place, here, className }: { place: Place; here: boolean; className: string }) {
  const counts = useAppState((state) => state.me?.counts);
  const page = place.route.page;
  const number = page === 'inbox' ? (counts?.inboxUnread ?? 0) : page === 'promos' ? (counts?.codes ?? 0) : 0;
  const meaning = page === 'inbox' ? 'unread' : number === 1 ? 'code' : 'codes';
  return (
    <a
      className={className}
      href={hrefFor(place.route)}
      aria-current={here ? 'page' : undefined}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey) return;
        event.preventDefault();
        go(place.route);
        if (here) window.scrollTo({ top: 0, behavior: 'smooth' });
      }}
    >
      <Icon name={here ? (`${place.icon}Filled` as IconName) : place.icon} size={24} />
      <span>{place.label}</span>
      {number > 0 && (
        <span className={`count ${page}`}>
          {number > 999 ? '999+' : number}
          <span className="visually-hidden"> {meaning}</span>
        </span>
      )}
    </a>
  );
}

function Tabs({ route }: { route: Route }) {
  return (
    <nav className="tabs" aria-label="Main">
      {PLACES.map((place) => (
        <PlaceLink key={place.label} place={place} here={route.page === place.route.page} className="tab" />
      ))}
    </nav>
  );
}

interface SideProps {
  route: Route;
  accounts: Account[];
  accountId: string | undefined;
  onPick(accountId: string | undefined): void;
}

function Side({ route, accounts, accountId, onPick }: SideProps) {
  const pick = (id: string | undefined) => {
    onPick(id);
    if (route.page === 'accounts' || route.page === 'overview') go({ page: 'inbox', messageId: null });
  };
  return (
    <nav className="side" aria-label="Main">
      <p className="brand">
        <Stamp color={0} name="1" />
        <span>One Inbox</span>
      </p>
      {PLACES.map((place) => (
        <PlaceLink key={place.label} place={place} here={route.page === place.route.page} className="side-link" />
      ))}
      {accounts.length > 1 && (
        <div className="side-mailboxes">
          <h2>Mailboxes</h2>
          <ul>
            <li>
              <button type="button" className="side-link" aria-pressed={!accountId} onClick={() => pick(undefined)}>
                All mailboxes
              </button>
            </li>
            {accounts.map((account) => (
              <li key={account.id}>
                <button type="button" className="side-link" aria-pressed={account.id === accountId} title={account.email} onClick={() => pick(account.id)}>
                  <Stamp color={account.color} size="small" />
                  <span>{mailboxName(account)}</span>
                  {account.unread > 0 && (
                    <span className="count">
                      {account.unread}
                      <span className="visually-hidden"> unread</span>
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <SyncLine />
    </nav>
  );
}

/** One quiet line that says whether the mail is up to date. */
export function SyncLine() {
  const store = useStore();
  const accounts = useAppState((state) => state.me?.accounts);
  const checking = useAppState((state) => state.checking);
  const offline = useAppState((state) => state.offline);
  const loading = accounts?.filter((account) => account.status === 'syncing') ?? [];
  let text = 'Up to date';
  if (offline) text = 'No internet connection';
  else if (loading.length) {
    const loaded = loading.reduce((sum, account) => sum + account.loaded, 0);
    const total = loading.reduce((sum, account) => sum + (account.total ?? account.loaded), 0);
    text = total > loaded ? `Loading older mail: ${loaded.toLocaleString()} of ${total.toLocaleString()}` : `Loading ${count(loading.length, 'mailbox', 'mailboxes')}`;
  } else if (checking) text = 'Checking for new mail';
  return (
    <p className="sync-line">
      <span role="status">{text}</span>
      <button type="button" className="icon-button" aria-label="Check for new mail" title="Check for new mail" disabled={checking} onClick={() => void store.check()}>
        <span className={checking ? 'turning' : undefined}>
          <Icon name="refresh" size={18} />
        </span>
      </button>
    </p>
  );
}
