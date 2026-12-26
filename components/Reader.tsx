import { useEffect, useRef, useState, type ReactNode } from 'react';
import { count, fileSize, fullTime, mailboxName } from '../lib/client/format.ts';
import { go, leaveMessage, listOf, type Route } from '../lib/client/route.ts';
import type { Account, Attachment, Me, MessageAction, MessageDetail, MessageSummary, Person } from '../lib/types.ts';
import { useAppState, useStore } from './context.tsx';
import { EmailBody } from './EmailBody.tsx';
import { ReplyBox, type ReplyTo } from './ReplyBox.tsx';
import { useShortcuts } from './shortcuts.ts';
import { CopyCode } from './ui/CopyCode.tsx';
import { Icon, type IconName } from './ui/Icon.tsx';
import { Menu, type MenuItem } from './ui/Menu.tsx';
import { Stamp } from './ui/Stamp.tsx';

/** One email, open. */
export function Reader({ id, route, me }: { id: string; route: Route; me: Me }) {
  const store = useStore();
  const message = useAppState((state) => state.messages[id]);
  const detail = useAppState((state) => state.details[id]);
  const problem = useAppState((state) => state.detailProblems[id]);
  const [replyTo, setReplyTo] = useState<ReplyTo | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const account = me.accounts.find((other) => other.id === message?.accountId);

  useEffect(() => {
    void store.open(id);
    top.current?.closest('.read-pane')?.scrollTo(0, 0);
    top.current?.focus({ preventScroll: true });
  }, [store, id]);

  /** Does something that takes this email out of the list, and moves on. */
  const finish = (action: MessageAction) => {
    const sideBySide = window.matchMedia('(min-width: 760px)').matches;
    const next = sideBySide ? store.neighbour(id) : null;
    void store.act([id], action);
    if (next) go({ ...listOf(route), messageId: next } as Route, { replace: true });
    else leaveMessage();
  };
  const toPromos = message?.box !== 'promos';
  const move = () => finish(toPromos ? 'to-promos' : 'to-inbox');
  const markUnread = () => {
    void store.act([id], 'unread');
    leaveMessage();
  };
  const many = detail ? othersIn(detail, account).length > 1 : false;

  useShortcuts({
    e: () => finish('archive'),
    '#': () => finish('trash'),
    u: markUnread,
    r: () => setReplyTo('sender'),
    Escape: leaveMessage,
  });

  return (
    <div ref={top} className="reader" tabIndex={-1}>
      <div className="reader-back">
        <button type="button" onClick={leaveMessage}>
          <Icon name="back" />
          {route.page === 'promos' ? 'Promos' : 'Inbox'}
        </button>
      </div>

      {message && (
        <div className="actions" role="toolbar" aria-label="This email">
          <Action label="Archive" icon="archive" run={() => finish('archive')} />
          <Action label="Delete" icon="trash" run={() => finish('trash')} />
          <Action label={toPromos ? 'To Promos' : 'To inbox'} icon={toPromos ? 'promos' : 'inbox'} run={move} />
          {detail?.canReply !== false && <Action label="Reply" icon="reply" run={() => setReplyTo('sender')} />}
          <Menu label="More" className="action" items={moreItems()}>
            <Icon name="more" />
            <span>More</span>
          </Menu>
        </div>
      )}

      {message && <Head message={message} detail={detail} account={account} />}
      {detail ? (
        <Body detail={detail} always={me.settings.showPictures} />
      ) : problem ? (
        <div className="notice" role="alert">
          <p>{problem}</p>
          <button type="button" className="link-button" onClick={() => void store.open(id)}>
            Try again
          </button>
        </div>
      ) : (
        <p className="reader-opening" role="status">
          Opening the email
        </p>
      )}
      {detail?.canReply && account && <ReplyBox detail={detail} account={account} many={many} to={replyTo} setTo={setReplyTo} />}
    </div>
  );

  function moreItems(): MenuItem[] {
    const box = toPromos ? 'promos' : 'inbox';
    return [
      { label: 'Mark as unread', icon: 'unread', run: markUnread },
      ...(many && detail?.canReply ? [{ label: 'Reply to all', icon: 'replyAll' as const, run: () => setReplyTo('all') }] : []),
      {
        label: `Always put ${message!.from.name} in ${toPromos ? 'Promos' : 'the inbox'}`,
        icon: toPromos ? 'promos' : 'inbox',
        run: () => {
          leaveMessage();
          void store.always(message!, box);
        },
      },
      ...(detail?.outlookUrl ? [{ label: 'Open in Outlook', icon: 'open' as const, href: detail.outlookUrl }] : []),
    ];
  }
}

function Action({ label, icon, run }: { label: string; icon: IconName; run(): void }) {
  return (
    <button type="button" className="action" onClick={run}>
      <Icon name={icon} />
      <span>{label}</span>
    </button>
  );
}

function Head({ message, detail, account }: { message: MessageSummary; detail: MessageDetail | undefined; account: Account | undefined }) {
  return (
    <header className="reader-head">
      <h2>{message.subject}</h2>
      <div className="reader-from">
        <Stamp color={account?.color ?? 0} name={message.from.name} />
        <div>
          <p className="reader-name">{message.from.name}</p>
          {/* Always the real address: the name can say anything. */}
          {message.from.name !== message.from.address && <p className="reader-small">{message.from.address}</p>}
          {detail && <Recipients detail={detail} account={account} />}
          <p className="reader-small">
            <time dateTime={message.receivedAt}>{fullTime(message.receivedAt)}</time>
          </p>
        </div>
      </div>
      {message.codes.length > 0 && (
        <div className="reader-codes">
          {message.deal && <p>{message.deal}</p>}
          <ul>
            {message.codes.map((code) => (
              <li key={code}>
                <CopyCode code={code} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {message.box === 'promos' && detail?.why && <p className="reader-small">{detail.why}</p>}
    </header>
  );
}

function Recipients({ detail, account }: { detail: MessageDetail; account: Account | undefined }) {
  const others = [...detail.to, ...detail.cc].filter((person) => person.address !== account?.email.toLowerCase());
  const to = account ? mailboxName(account) : (detail.to[0]?.name ?? '');
  if (!others.length) return <p className="reader-small">To {to}</p>;
  const line = (label: string, people: Person[]) =>
    people.length > 0 && (
      <p>
        {label}: {people.map((person) => (person.name === person.address ? person.address : `${person.name} (${person.address})`)).join(', ')}
      </p>
    );
  return (
    <details className="reader-small">
      <summary>
        To {to} and {count(others.length, 'other', 'others')}
      </summary>
      {line('To', detail.to)}
      {line('Copy to', detail.cc)}
    </details>
  );
}

function Body({ detail, always }: { detail: MessageDetail; always: boolean }) {
  const store = useStore();
  const [shown, setShown] = useState(false);
  const [heldBack, setHeldBack] = useState(0);
  const pictures = always || shown;
  const files = detail.attachments.filter((file) => !file.isInline);
  return (
    <>
      {heldBack > 0 && !pictures && (
        <div className="notice reader-pictures">
          <p>Pictures are off, so the sender can’t see that you opened this.</p>
          <button type="button" className="link-button" onClick={() => setShown(true)}>
            Show pictures
          </button>
          <button type="button" className="link-button" onClick={() => void store.updateSettings({ showPictures: true })}>
            Always show them
          </button>
        </div>
      )}
      {files.length > 0 && <Files files={files} />}
      <EmailBody html={detail.html} attachments={detail.attachments} pictures={pictures} onHeldBack={setHeldBack} />
    </>
  );
}

function Files({ files }: { files: Attachment[] }) {
  const line = (file: Attachment): ReactNode => (
    <li key={file.id}>
      <a href={file.url} download={file.name}>
        <Icon name={file.contentType.startsWith('image/') ? 'picture' : 'file'} size={20} />
        <span>{file.name}</span>
        <small>{fileSize(file.size)}</small>
      </a>
    </li>
  );
  return (
    <ul className="files" aria-label="Attachments">
      {files.map(line)}
    </ul>
  );
}

/** Everybody a reply to all would go to. */
function othersIn(detail: MessageDetail, account: Account | undefined): Person[] {
  const everybody = new Map([detail.from, ...detail.to, ...detail.cc].map((person) => [person.address.toLowerCase(), person]));
  everybody.delete(account?.email.toLowerCase() ?? '');
  return [...everybody.values()];
}
