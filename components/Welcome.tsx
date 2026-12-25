import { problemWords } from '../lib/client/problems.ts';
import type { SignInProblem } from '../lib/types.ts';
import { Stamp } from './ui/Stamp.tsx';

/** The front page for somebody who isn't logged in. */
export function Welcome({ problem }: { problem: SignInProblem | null }) {
  return (
    <main className="welcome">
      <div className="welcome-words">
        <p className="brand">
          <Stamp color={0} name="1" />
          <span>One Inbox</span>
        </p>
        <h1>All your Outlook mail in one inbox</h1>
        <p>
          Connect every Outlook, Hotmail and Live account you have. The promos go in a place of their own, with each promo
          code ready to copy.
        </p>
        {problem && (
          <div className="notice urgent" role="alert">
            <p>{problemWords(problem)}</p>
          </div>
        )}
        <div className="welcome-buttons">
          <a className="button" href="/api/auth/discord">
            Log in with Discord
          </a>
          <a className="button plain" href="/demo">
            Try the demo
          </a>
        </div>
        <p className="hint">
          For members of our Discord server. You connect each mailbox on Microsoft’s own page, so this site never sees a
          password. <a href="/privacy">What it keeps, and who can see it</a>
        </p>
      </div>
      <Picture />
    </main>
  );
}

const ROWS = [
  { color: 1, from: 'Priya Nair', subject: 'Keys for Saturday', text: 'I’ll leave them with next door', time: '14:02', box: 'Home' },
  { color: 2, from: 'Fern & Tide', subject: 'Your order is on its way', text: 'It should be with you tomorrow', time: '13:47', box: 'Old Hotmail' },
  { color: 4, from: 'Marlow Bikes', subject: 'Invoice 2041', text: 'Thanks for the quick turnaround', time: '11:15', box: 'Work' },
];

/** What it looks like inside, drawn with the real thing. Decoration only. */
function Picture() {
  return (
    <div className="welcome-picture" aria-hidden="true">
      <ul>
        {ROWS.map((row) => (
          <li key={row.subject} className="row">
            <span className="row-link">
              <span className="row-line">
                <span className="row-from">{row.from}</span>
                <time>{row.time}</time>
              </span>
              <span className="row-subject">{row.subject}</span>
              <span className="row-line">
                <span className="row-preview">{row.text}</span>
                <span className="row-mailbox">{row.box}</span>
              </span>
            </span>
            <span className="row-pick">
              <Stamp color={row.color} name={row.from} />
            </span>
          </li>
        ))}
      </ul>
      <div className="coupon">
        <div className="coupon-top">
          <p className="coupon-store">Northway Outdoor</p>
          <p className="coupon-headline">20% off orders over £50</p>
          <p className="coupon-line">
            <span>Ends Sunday</span>
          </p>
        </div>
        <span className="coupon-code">
          <span className="copy-code-text">NORTH20</span>
          <span className="copy-code-state">Copy</span>
        </span>
      </div>
    </div>
  );
}
