import { useEffect, useState } from 'react';
import { today } from '../lib/client/api.ts';
import { lastDay } from '../lib/client/format.ts';
import type { Route } from '../lib/client/route.ts';
import type { Me, Offer } from '../lib/types.ts';
import { useAppState, useStore } from './context.tsx';
import { Coupon } from './Coupon.tsx';
import { Filters } from './Filters.tsx';
import { SearchField } from './MessagePane.tsx';
import { PromoTabs } from './PromoTabs.tsx';
import { SyncLine, type Filter } from './Shell.tsx';
import { Icon } from './ui/Icon.tsx';

interface CodesPageProps {
  me: Me;
  route: Route;
  filter: Filter;
  setFilter(filter: Filter): void;
}

/** Every promo code from every mailbox. */
export function CodesPage({ me, route, filter, setFilter }: CodesPageProps) {
  const store = useStore();
  const offers = useAppState((state) => state.offers);
  const [search, setSearch] = useState<string | null>(null);
  const [showPast, setShowPast] = useState(false);
  const day = today();

  useEffect(() => void store.loadOffers('active'), [store]);
  useEffect(() => {
    if (showPast) void store.loadOffers('past');
  }, [store, showPast]);

  const words = (search ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  const wanted = (offer: Offer) => {
    if (filter.accountId && !offer.accountIds.includes(filter.accountId)) return false;
    const text = `${offer.store} ${offer.code} ${offer.headline} ${offer.subject}`.toLowerCase();
    return words.every((word) => text.includes(word));
  };
  const active = offers.active?.filter(wanted);
  const past = offers.past?.filter(wanted);
  const show = (list: Offer[]) => (
    <ul className="coupons" role="list">
      {list.map((offer) => (
        <Coupon key={offer.id} offer={offer} me={me} today={day} open={offer.messageId === route.messageId} />
      ))}
    </ul>
  );

  return (
    <>
      <div className="pane-top">
        {search === null ? (
          <>
            <h1>Promos</h1>
            <button type="button" className="icon-button" aria-label="Search" title="Search" onClick={() => setSearch('')}>
              <Icon name="search" />
            </button>
          </>
        ) : (
          <SearchField value={search} onChange={setSearch} label="Search your codes" />
        )}
      </div>
      {search === null && <PromoTabs here="codes" />}
      <div className="pane-tools">
        <Filters accounts={me.accounts} filter={filter} setFilter={setFilter} />
        <SyncLine />
      </div>

      {!active && !offers.problem && <p className="reader-opening">Loading your codes</p>}
      {offers.problem && (
        <div className="notice" role="alert">
          <p>{offers.problem}</p>
          <button type="button" className="link-button" onClick={() => void store.loadOffers('active')}>
            Try again
          </button>
        </div>
      )}
      {active && !active.length && (
        <div className="empty">
          <h2>{words.length ? 'No code like that' : 'No codes right now'}</h2>
          <p>{words.length ? 'Try the name of the shop.' : 'As soon as a shop emails you a code, it shows up here.'}</p>
        </div>
      )}
      {active &&
        groups(active, day).map((group) => (
          <section key={group.heading} className="day">
            <h2>{group.heading}</h2>
            {show(group.offers)}
          </section>
        ))}

      {active && (
        <section className="day past">
          <h2>
            <button type="button" aria-expanded={showPast} onClick={() => setShowPast(!showPast)}>
              Used and ended codes
              <Icon name="down" size={16} />
            </button>
          </h2>
          {showPast && past && (past.length ? show(past) : <p className="day-empty">None yet.</p>)}
        </section>
      )}
    </>
  );
}

function groups(offers: Offer[], day: string): { heading: string; offers: Offer[] }[] {
  const soon: Offer[] = [];
  const later: Offer[] = [];
  const open: Offer[] = [];
  for (const offer of offers) {
    if (!offer.expiresOn) open.push(offer);
    else if (['today', 'soon', 'over'].includes(lastDay(offer.expiresOn, day).when)) soon.push(offer);
    else later.push(offer);
  }
  return [
    { heading: 'Ending soon', offers: soon },
    { heading: 'Still time', offers: later },
    { heading: 'No end date given', offers: open },
  ].filter((group) => group.offers.length > 0);
}
