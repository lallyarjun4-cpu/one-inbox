import { useEffect, useState } from 'react';
import { today } from '../lib/client/api.ts';
import { count, dayOrTime, lastDay, mailboxName } from '../lib/client/format.ts';
import { go, hrefFor, type Route } from '../lib/client/route.ts';
import type { Account, Me, Offer } from '../lib/types.ts';
import { useAppState, useList, useStore } from './context.tsx';
import { Coupon } from './Coupon.tsx';
import { RowText } from './MessageRow.tsx';
import { SyncLine } from './Shell.tsx';
import { Icon } from './ui/Icon.tsx';
import { Stamp } from './ui/Stamp.tsx';

const CODES = 4;
const EMAILS = 5;
const INBOX: Route = { page: 'inbox', messageId: null };
const PROMOS: Route = { page: 'promos', tab: 'codes', messageId: null };

/** The first screen: everything from every mailbox at a glance, and the way to the rest. */
export function Overview({ me, onPick }: { me: Me; onPick(accountId: string | undefined): void }) {
  const store = useStore();
  const { active, problem } = useAppState((state) => state.offers);
  const messages = useAppState((state) => state.messages);
  const list = useList({ box: 'inbox' });
  const day = today();
  useEffect(() => void store.loadOffers('active'), [store]);

  const ending = (active ?? []).filter((offer) => endsSoon(offer, day)).length;
  const emails = (list?.ids ?? []).slice(0, EMAILS).map((id) => messages[id]!);
  const accounts = new Map(me.accounts.map((account) => [account.id, account]));
  // The lists behind the links show every mailbox, just like this screen.
  const all = () => onPick(undefined);

  return (
    <div className="overview">
      <div className="pane-top">
        <h1>Overview</h1>
      </div>
      <div className="pane-tools">
        <p className="overview-now">
          <PageLink to={INBOX} onGo={all}>
            {me.counts.inboxUnread ? count(me.counts.inboxUnread, 'unread email', 'unread emails') : 'No unread emails'}
          </PageLink>{' '}
          and{' '}
          <PageLink to={PROMOS} onGo={all}>
            {me.counts.codes ? count(me.counts.codes, 'promo code', 'promo codes') : 'no promo codes yet'}
          </PageLink>
          {ending > 0 && `, ${ending} ending soon`}
        </p>
        <SyncLine />
      </div>

      <div className="overview-parts">
        <section className="overview-codes">
          <div className="overview-head">
            <h2>Promo codes</h2>
            {active && active.length > CODES && (
              <PageLink to={PROMOS} onGo={all}>
                See all {active.length}
              </PageLink>
            )}
          </div>
          {active?.length ? (
            <ul className="coupons" role="list">
              {firstOf(active, day).map((offer) => (
                <Coupon key={offer.id} offer={offer} me={me} today={day} open={false} />
              ))}
            </ul>
          ) : (
            <p className="day-empty">{active ? 'As soon as a shop emails you a code, it shows up here.' : (problem ?? 'Loading your codes')}</p>
          )}
        </section>

        <section className="overview-emails">
          <div className="overview-head">
            <h2>Newest emails</h2>
            {emails.length > 0 && (
              <PageLink to={INBOX} onGo={all}>
                Open the inbox
              </PageLink>
            )}
          </div>
          {emails.length ? (
            <ul role="list">
              {emails.map((message) => (
                <li key={message.id} className="row" data-unread={!message.isRead || undefined}>
                  <PageLink to={{ page: 'inbox', messageId: message.id }} onGo={all} className="row-link">
                    <RowText
                      message={message}
                      account={me.accounts.length > 1 ? accounts.get(message.accountId) : undefined}
                      showBox={false}
                      when={dayOrTime(message.receivedAt)}
                    />
                  </PageLink>
                  <span className="row-pick">
                    <Stamp color={accounts.get(message.accountId)?.color ?? 0} name={message.from.name} />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="day-empty">{list?.ids ? 'No emails yet.' : (list?.failure ?? 'Loading your emails')}</p>
          )}
        </section>

        <Mailboxes accounts={me.accounts} codes={active} onPick={onPick} />
      </div>
    </div>
  );
}

function Mailboxes({ accounts, codes, onPick }: { accounts: Account[]; codes: Offer[] | null; onPick(accountId: string): void }) {
  const store = useStore();
  const [adding, setAdding] = useState(false);
  return (
    <section className="overview-mailboxes">
      <div className="overview-head">
        <h2>Mailboxes</h2>
        <PageLink to={{ page: 'accounts', messageId: null }}>Accounts</PageLink>
      </div>
      <ul role="list">
        {accounts.map((account) => {
          const locked = account.status === 'reconnect';
          return (
            <li key={account.id}>
              <button
                type="button"
                title={account.email}
                onClick={() => {
                  if (locked) return void store.connect(account.id);
                  onPick(account.id);
                  go(INBOX);
                }}
              >
                <Stamp color={account.color} name={mailboxName(account)} />
                <span className="mailbox-text">
                  <span className="mailbox-name">{mailboxName(account)}</span>
                  <span className="hint" data-bad={locked || account.status === 'error' || undefined}>
                    {glance(account, codes?.filter((offer) => offer.accountIds.includes(account.id)).length ?? 0)}
                  </span>
                </span>
                <Icon name="next" size={18} />
              </button>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        className="button plain"
        disabled={adding}
        onClick={async () => {
          setAdding(true);
          await store.connect();
          setAdding(false);
        }}
      >
        <Icon name="plus" size={20} />
        {adding ? 'Opening Microsoft' : 'Add a mailbox'}
      </button>
    </section>
  );
}

function glance(account: Account, codes: number): string {
  if (account.status === 'reconnect') return 'Sign in again to see its new mail';
  if (account.status === 'error') return account.problem ?? 'The last check didn’t work. It is tried again by itself.';
  const now = `${account.unread.toLocaleString()} unread, ${count(codes, 'promo code', 'promo codes')}`;
  return account.status === 'syncing' ? `${now}, older mail is loading` : now;
}

const endsSoon = (offer: Offer, day: string) => offer.expiresOn !== null && ['today', 'soon'].includes(lastDay(offer.expiresOn, day).when);

/** The ones to use first: whatever ends within three days, soonest first. Then the newest. */
function firstOf(offers: Offer[], day: string): Offer[] {
  const soon = offers.filter((offer) => endsSoon(offer, day)).sort((a, b) => a.expiresOn!.localeCompare(b.expiresOn!));
  const rest = offers.filter((offer) => !endsSoon(offer, day)).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
  return [...soon, ...rest].slice(0, CODES);
}

/** A link to another screen of the app. `onGo` runs just before. */
function PageLink({ to, onGo, className, children }: { to: Route; onGo?(): void; className?: string; children: React.ReactNode }) {
  return (
    <a
      className={className}
      href={hrefFor(to)}
      draggable={false}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey) return;
        event.preventDefault();
        onGo?.();
        go(to);
      }}
    >
      {children}
    </a>
  );
}
