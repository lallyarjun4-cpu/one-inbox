import { useEffect, useRef, useState } from 'react';
import { mailboxName } from '../lib/client/format.ts';
import type { Account, MessageDetail } from '../lib/types.ts';
import { useStore } from './context.tsx';
import { Icon } from './ui/Icon.tsx';

export type ReplyTo = 'sender' | 'all';

// Unsent replies, so that looking something up in another email doesn't lose them.
const drafts = new Map<string, string>();

interface ReplyBoxProps {
  detail: MessageDetail;
  account: Account;
  many: boolean; // there is somebody else to reply to besides the sender
  to: ReplyTo | null; // null: closed
  setTo(to: ReplyTo | null): void;
}

export function ReplyBox({ detail, account, many, to, setTo }: ReplyBoxProps) {
  const store = useStore();
  const [text, setText] = useState(() => drafts.get(detail.id) ?? '');
  const [sending, setSending] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const open = to !== null || text !== '';

  useEffect(() => {
    if (to) field.current?.focus();
  }, [to]);

  // Grows with what is written.
  useEffect(() => {
    if (!field.current) return;
    field.current.style.height = 'auto';
    field.current.style.height = `${field.current.scrollHeight + 2}px`;
  }, [text, open]);

  const write = (value: string) => {
    setText(value);
    if (value) drafts.set(detail.id, value);
    else drafts.delete(detail.id);
  };
  const close = () => {
    write('');
    setTo(null);
  };
  const send = async () => {
    if (!text.trim() || sending) return;
    setSending(true);
    const sent = await store.reply(detail.id, text.trim(), to === 'all');
    setSending(false);
    if (sent) close();
  };

  if (!open) {
    return (
      <div className="reply-buttons">
        <button type="button" className="button plain" onClick={() => setTo('sender')}>
          <Icon name="reply" size={20} />
          Reply
        </button>
        {many && (
          <button type="button" className="button plain" onClick={() => setTo('all')}>
            <Icon name="replyAll" size={20} />
            Reply to all
          </button>
        )}
      </div>
    );
  }

  return (
    <form
      className="reply"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <label htmlFor="reply">{to === 'all' ? 'Reply to everybody' : `Reply to ${detail.from.name}`}</label>
      <textarea
        id="reply"
        ref={field}
        className="field"
        rows={4}
        maxLength={50_000}
        value={text}
        onChange={(event) => write(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) void send();
        }}
      />
      <div className="reply-bottom">
        <button type="submit" className="button" disabled={sending || !text.trim()}>
          <Icon name="send" size={20} />
          {sending ? 'Sending' : 'Send'}
        </button>
        <button type="button" className="button plain" disabled={sending} onClick={close}>
          Cancel
        </button>
        <p>From {mailboxName(account)}</p>
      </div>
    </form>
  );
}
