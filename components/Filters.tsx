import { useState } from 'react';
import { mailboxName } from '../lib/client/format.ts';
import type { Account } from '../lib/types.ts';
import type { Filter } from './Shell.tsx';
import { Icon } from './ui/Icon.tsx';
import { Sheet } from './ui/Sheet.tsx';
import { Stamp } from './ui/Stamp.tsx';

interface FiltersProps {
  accounts: Account[];
  filter: Filter;
  setFilter(filter: Filter): void;
  unreadToo?: boolean; // also offer "Unread"
}

/** Which mailbox, and only unread or everything. */
export function Filters({ accounts, filter, setFilter, unreadToo = false }: FiltersProps) {
  const [choosing, setChoosing] = useState(false);
  const picked = accounts.find((account) => account.id === filter.accountId);
  const choose = (accountId: string | undefined) => {
    setFilter({ ...filter, accountId });
    setChoosing(false);
  };

  return (
    <div className="filters">
      {accounts.length > 1 && (
        <button type="button" className="filter mailbox-filter" data-on={picked ? '' : undefined} onClick={() => setChoosing(true)}>
          {picked && <Stamp color={picked.color} size="small" />}
          <span>{picked ? mailboxName(picked) : 'All mailboxes'}</span>
          <Icon name="down" size={14} />
        </button>
      )}
      {unreadToo && (
        <button
          type="button"
          className="filter"
          data-on={filter.unread ? '' : undefined}
          aria-pressed={filter.unread}
          onClick={() => setFilter({ ...filter, unread: !filter.unread })}
        >
          Unread
        </button>
      )}
      {choosing && (
        <Sheet title="Which mailbox?" onClose={() => setChoosing(false)}>
          <ul className="choices">
            <li>
              <button type="button" aria-pressed={!picked} onClick={() => choose(undefined)}>
                <span className="choice-name">All mailboxes</span>
                {!picked && <Icon name="check" />}
              </button>
            </li>
            {accounts.map((account) => (
              <li key={account.id}>
                <button type="button" aria-pressed={account === picked} onClick={() => choose(account.id)}>
                  <Stamp color={account.color} name={mailboxName(account)} />
                  <span className="choice-name">
                    {mailboxName(account)}
                    {account.nickname && <small>{account.email}</small>}
                  </span>
                  {account === picked && <Icon name="check" />}
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </div>
  );
}
