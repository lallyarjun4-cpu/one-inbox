import { useState } from 'react';
import type { Me } from '../lib/types.ts';
import { useStore } from './context.tsx';
import { Icon } from './ui/Icon.tsx';

/** The ways to get mail in here: an address made by the site, or an Outlook mailbox. Whichever this site has. */
export function AddMail({ canAdd, className = 'button' }: { canAdd: Me['canAdd']; className?: string }) {
  const store = useStore();
  const [busy, setBusy] = useState<'own' | 'outlook' | null>(null);
  const press = async (what: 'own' | 'outlook') => {
    setBusy(what);
    await (what === 'own' ? store.getAddress() : store.connect());
    setBusy(null);
  };
  return (
    <>
      {canAdd.own && (
        <button type="button" className={className} disabled={busy !== null} onClick={() => void press('own')}>
          <Icon name="plus" size={20} />
          {busy === 'own' ? 'Making your address' : 'Get a new email address'}
        </button>
      )}
      {canAdd.outlook && (
        <button type="button" className={canAdd.own ? `${className} plain` : className} disabled={busy !== null} onClick={() => void press('outlook')}>
          <Icon name="plus" size={20} />
          {busy === 'outlook' ? 'Opening Microsoft' : 'Add Outlook'}
        </button>
      )}
    </>
  );
}
