import { useState } from 'react';
import { lastDay, mailboxName } from '../lib/client/format.ts';
import { go } from '../lib/client/route.ts';
import type { Me, Offer } from '../lib/types.ts';
import { useStore } from './context.tsx';
import { CopyCode } from './ui/CopyCode.tsx';
import { Icon } from './ui/Icon.tsx';
import { Menu, type MenuItem } from './ui/Menu.tsx';
import { Sheet } from './ui/Sheet.tsx';
import { Stamp } from './ui/Stamp.tsx';

interface CouponProps {
  offer: Offer;
  me: Me;
  today: string;
  open: boolean; // its email is open next to it
}

/** A promo code as a paper coupon. The yellow part is the code: press it to copy. */
export function Coupon({ offer, me, today, open }: CouponProps) {
  const store = useStore();
  const [sharing, setSharing] = useState(false);
  const ends = offer.expiresOn ? lastDay(offer.expiresOn, today) : null;
  const over = offer.status === 'used' || ends?.when === 'over';
  const mailboxes = me.accounts.filter((account) => offer.accountIds.includes(account.id));

  const items: MenuItem[] = [
    { label: 'Open the email', icon: 'unread', run: () => go({ page: 'promos', tab: 'codes', messageId: offer.messageId }, { replace: open }) },
    ...(me.sharing && !offer.shared && !over ? [{ label: 'Share on Discord', icon: 'send' as const, run: () => setSharing(true) }] : []),
    offer.status === 'used'
      ? { label: 'Not used after all', icon: 'undo', run: () => void store.markOffer(offer, 'active') }
      : { label: 'Mark as used', icon: 'done', run: () => void store.markOffer(offer, 'used') },
    { label: 'Remove', icon: 'hide', run: () => void store.markOffer(offer, 'hidden') },
  ];

  return (
    <li className="coupon" data-over={over || undefined} data-open={open || undefined}>
      <div className="coupon-top">
        <p className="coupon-store">{offer.store}</p>
        <Menu label={`More for ${offer.code}`} items={items}>
          <Icon name="more" />
        </Menu>
        <h3>{offer.headline}</h3>
        <p className="coupon-line">
          {offer.status === 'used' ? (
            <span>Used</span>
          ) : (
            ends && <span data-when={ends.when}>{ends.text}</span>
          )}
          {offer.shared && <span>Shared on Discord</span>}
          {offer.url && (
            <a href={offer.url} target="_blank" rel="noopener noreferrer">
              Go to the shop
              <Icon name="open" size={15} />
            </a>
          )}
        </p>
        {me.accounts.length > 1 && (
          <p className="coupon-line coupon-sent">
            <span className="visually-hidden">Sent to </span>
            {mailboxes.map((account) => (
              <span key={account.id}>
                <Stamp color={account.color} size="small" />
                {mailboxName(account)}
              </span>
            ))}
          </p>
        )}
      </div>
      <CopyCode code={offer.code} className="coupon-code" />
      {sharing && <ShareSheet offer={offer} onClose={() => setSharing(false)} />}
    </li>
  );
}

function ShareSheet({ offer, onClose }: { offer: Offer; onClose(): void }) {
  const store = useStore();
  const [busy, setBusy] = useState(false);
  return (
    <Sheet title={`Share ${offer.code} on Discord?`} onClose={onClose}>
      <div className="sheet-text">
        <p>
          Everybody in the channel will see the code, that it is from {offer.store}, and what it is for. They won’t see
          your name, your email, or anything else from the email.
        </p>
        <p>Some codes only work once, or only for you. If you still want to use this one, use it first.</p>
      </div>
      <div className="sheet-buttons">
        <button
          type="button"
          className="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const shared = await store.shareOffer(offer);
            setBusy(false);
            if (shared) onClose();
          }}
        >
          {busy ? 'Sharing' : 'Share it'}
        </button>
        <button type="button" className="button plain" onClick={onClose}>
          Keep it to myself
        </button>
      </div>
    </Sheet>
  );
}
