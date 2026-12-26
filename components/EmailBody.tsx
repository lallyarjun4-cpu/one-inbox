'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { keepFitted, type Fitting } from '../lib/client/email/fit.ts';
import { prepare, type Prepared } from '../lib/client/email/prepare.ts';
import { readTheme, themeCss, themeProbe, watchTheme } from '../lib/client/email/theme.ts';
import type { Attachment } from '../lib/types.ts';

export interface EmailBodyProps {
  html: string; // straight from the sender, not safe
  attachments: Attachment[]; // for pictures inside the email: <img src="cid:..."> matches contentId
  pictures: boolean; // true: load pictures from the internet
  onHeldBack(count: number): void; // how many internet pictures were held back
}

let pages = 0;

/** What a stranger wrote. It is cleaned (lib/client/email) and shown in a frame where nothing can run.
 *  Never give that frame `allow-scripts`: together with `allow-same-origin` it could undo all of this. */
export function EmailBody({ html, attachments, pictures, onHeldBack }: EmailBodyProps) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const isOpen = useRef(false); // the older messages, so that they stay open when the pictures come in
  const [whole, setWhole] = useState(false);
  const [email, setEmail] = useState<Prepared | 'broken' | null>(null);
  const [isReady, setReady] = useState(false);
  const report = useEffectEvent(onHeldBack);
  // The same email can arrive again as a new object. That is no reason to start over.
  const files = JSON.stringify(attachments.filter((file) => file.contentId).map(({ contentId, url }) => ({ contentId, url })));

  // Only here, never on the server: cleaning takes a real browser.
  useEffect(() => {
    try {
      const prepared = prepare({
        html, pictures, whole,
        attachments: JSON.parse(files),
        here: window.location.href,
        theme: readTheme(box.current!),
        key: String(++pages),
      });
      setEmail(prepared);
      report(prepared.heldBack);
    } catch (error) {
      console.error(error);
      setEmail('broken');
      report(0);
    }
  }, [html, files, pictures, whole]);

  const page = email && email !== 'broken' ? email : null;

  useEffect(() => {
    const element = frame.current;
    if (!element || !page) return;
    let fitting: Fitting | null = null;
    let waiting = 0;
    /** As soon as the browser has started on the page. Its `load` only comes after the last picture. */
    const start = (): boolean => {
      const inside = element.contentDocument;
      if (inside?.documentElement?.dataset.oiPage !== page.key || !inside.body) return false;
      if (fitting) {
        fitting.again();
        return true;
      }
      const older = inside.querySelector<HTMLDetailsElement>('details[data-oi-earlier]');
      if (older) older.open = isOpen.current;
      older?.addEventListener('toggle', () => (isOpen.current = older.open));
      inside.addEventListener('keydown', passOn);
      fitting = keepFitted(element, inside, () => readTheme(box.current!));
      setReady(true);
      return true;
    };
    /** The app's keys go on working after a click in the email. */
    const passOn = (event: KeyboardEvent) => {
      if (!event.isTrusted || event.ctrlKey || event.metaKey || event.altKey) return;
      const copy = new KeyboardEvent('keydown', { key: event.key, code: event.code, shiftKey: event.shiftKey, bubbles: true, cancelable: true });
      if (!element.dispatchEvent(copy)) event.preventDefault();
    };
    const look = () => {
      if (!start()) waiting = requestAnimationFrame(look);
    };
    const onLoad = () => {
      cancelAnimationFrame(waiting);
      // Out of reach when the whole site is itself shown inside a locked frame. Then it scrolls by itself.
      if (!start() && !element.contentDocument) {
        element.style.height = '75vh';
        setReady(true);
      }
    };
    element.addEventListener('load', onLoad);
    look();
    const stopWatching = watchTheme(() => {
      const root = element.contentDocument?.documentElement;
      for (const [name, value] of themeCss(readTheme(box.current!))) root?.style.setProperty(name, value);
    });
    return () => {
      cancelAnimationFrame(waiting);
      element.removeEventListener('load', onLoad);
      stopWatching();
      fitting?.stop();
    };
  }, [page]);

  return (
    <div ref={box} style={themeProbe}>
      {email === 'broken' && (
        <div className="notice" role="alert">
          <p>This email can’t be shown here. Open it in Outlook to read it.</p>
        </div>
      )}
      {page && (
        <iframe
          ref={frame}
          title="Email"
          sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          referrerPolicy="no-referrer"
          srcDoc={page.page}
          // Light, whatever the site is: otherwise the browser paints a white sheet of its own under the page.
          style={{ display: 'block', width: '100%', height: 200, border: 0, colorScheme: 'light', visibility: isReady ? 'visible' : 'hidden' }}
        />
      )}
      {page?.cut && (
        <div className="notice">
          <p>
            {whole
              ? 'The rest is too long to show here. Open it in Outlook to read all of it.'
              : page.cut === 'earlier'
                ? 'The earlier messages are very long. Some of them were left out.'
                : 'This is a very long email. This is the first part.'}
          </p>
          {!whole && (
            <button type="button" className="link-button" onClick={() => setWhole(true)}>
              Show all of it
            </button>
          )}
        </div>
      )}
    </div>
  );
}
