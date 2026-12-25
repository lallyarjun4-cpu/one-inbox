import { memo, useRef } from 'react';
import { mailboxName, shortTime } from '../lib/client/format.ts';
import { hrefFor, listOf, type Route } from '../lib/client/route.ts';
import type { Account, MessageSummary } from '../lib/types.ts';
import { useStore } from './context.tsx';
import { useSwipe } from './swipe.ts';
import { Icon } from './ui/Icon.tsx';
import { Stamp } from './ui/Stamp.tsx';

interface MessageRowProps {
  message: MessageSummary;
  account: Account | undefined; // named in the row when there is more than one
  color: number;
  showBox: boolean; // search results come from both inboxes
  route: Route;
  open: boolean;
  picked: boolean | null; // null: not selecting
  onToggle(id: string, range: boolean): void;
  onOpen(id: string): void;
}

/** What a row says: who, when, about what, and how it starts. */
export function RowText({ message, account, showBox, when }: Pick<MessageRowProps, 'message' | 'account' | 'showBox'> & { when: string }) {
  const { from, subject, preview, codes, deal, isRead, box } = message;
  return (
    <>
      <span className="row-line">
        <span className="row-from">
          {!isRead && <span className="visually-hidden">Unread. </span>}
          {from.name}
        </span>
        {message.hasAttachments && <Icon name="attachment" size={15} />}
        <time dateTime={message.receivedAt}>{when}</time>
      </span>
      <span className="row-subject">{subject}</span>
      <span className="row-line">
        <span className="row-preview">
          {codes[0] && (
            <>
              <span className="code-chip">{codes[0]}</span>{' '}
            </>
          )}
          {box === 'promos' && deal ? deal : preview}
        </span>
        {showBox && box === 'promos' && <span className="row-mailbox">Promos</span>}
        {account && <span className="row-mailbox">{mailboxName(account)}</span>}
      </span>
    </>
  );
}

export const MessageRow = memo(function MessageRow({ message, account, color, showBox, route, open, picked, onToggle, onOpen }: MessageRowProps) {
  const store = useStore();
  const row = useRef<HTMLLIElement>(null);
  const { id, from, subject, isRead, box } = message;
  const move = box === 'promos' ? 'to-inbox' : 'to-promos';

  useSwipe(row, picked === null, {
    left: () => void store.act([id], 'archive'),
    right: () => void store.act([id], move),
  });

  return (
    <li ref={row} className="row" data-unread={!isRead || undefined} data-open={open || undefined} data-picked={picked || undefined}>
      <span className="row-under" aria-hidden="true">
        <span className="row-right">
          <Icon name={box === 'promos' ? 'inbox' : 'promos'} />
          {box === 'promos' ? 'Inbox' : 'Promos'}
        </span>
        <span className="row-left">
          Archive
          <Icon name="archive" />
        </span>
      </span>
      <a
        className="row-link"
        href={hrefFor({ ...listOf(route), messageId: id } as Route)}
        aria-current={open || undefined}
        draggable={false}
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey) return;
          event.preventDefault();
          if (picked === null) onOpen(id);
          else onToggle(id, event.shiftKey);
        }}
      >
        <RowText message={message} account={account} showBox={showBox} when={shortTime(message.receivedAt)} />
      </a>
      <button type="button" className="row-pick" aria-pressed={picked ?? false} aria-label={`Select “${subject}” from ${from.name}`} onClick={(event) => onToggle(id, event.shiftKey)}>
        <Stamp color={color} name={from.name} />
        <span className="row-check">{picked && <Icon name="check" size={18} />}</span>
      </button>
      <span className="row-actions">
        <button type="button" className="icon-button" aria-label="Archive" title="Archive" onClick={() => void store.act([id], 'archive')}>
          <Icon name="archive" size={20} />
        </button>
        <button type="button" className="icon-button" aria-label="Delete" title="Delete" onClick={() => void store.act([id], 'trash')}>
          <Icon name="trash" size={20} />
        </button>
      </span>
    </li>
  );
});
