import { go, hrefFor, type Route } from '../lib/client/route.ts';
import { useAppState } from './context.tsx';

/** Codes or emails: the two halves of Promos. */
export function PromoTabs({ here }: { here: 'codes' | 'emails' }) {
  const counts = useAppState((state) => state.me?.counts);
  const tab = (name: 'codes' | 'emails', label: string, number: number) => {
    const route: Route = { page: 'promos', tab: name, messageId: null };
    return (
      <a
        href={hrefFor(route)}
        aria-current={here === name ? 'page' : undefined}
        onClick={(event) => {
          event.preventDefault();
          go(route, { replace: true });
        }}
      >
        {label}
        {number > 0 && <span>{number}</span>}
      </a>
    );
  };
  return (
    <nav className="switcher" aria-label="Promos">
      {tab('codes', 'Codes', counts?.codes ?? 0)}
      {tab('emails', 'Emails', counts?.promosUnread ?? 0)}
    </nav>
  );
}
