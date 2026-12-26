'use client';

import { useState } from 'react';
import { copyText } from '../lib/client/copy.ts';
import type { ApiError, SetupStatus } from '../lib/types.ts';
import { Icon } from './ui/Icon.tsx';
import { Stamp } from './ui/Stamp.tsx';

/** What the owner sees until the site is ready for its members. */
export function SetupPage({ status }: { status: SetupStatus }) {
  // Getting mail in takes longest to arrange, so the bot doesn't wait for it.
  const later = (key: string) => /^(MICROSOFT|MAIL)_/.test(key);
  const settingsWork = status.items.every((item) => item.ok || later(item.key));
  return (
    <main className="setup">
      <p className="brand">
        <Stamp color={0} name="1" />
        <span>One Inbox</span>
      </p>
      <h1>Let’s get this site ready</h1>

      <section>
        <h2>1. The settings</h2>
        <p className="hint">These go in the site’s settings at Vercel. After changing one there, redeploy the site and come back. The two for Mail let the bot make email addresses, the two from Microsoft let people add their Outlook. One of these pairs is enough.</p>
        <ul className="setup-items" role="list">
          {status.items.map((item) => (
            <li key={item.key} data-ok={item.ok || undefined}>
              <Icon name={item.ok ? 'done' : 'warning'} size={20} />
              <div>
                <code>{item.key}</code>
                <p className="hint">{item.ok ? (later(item.key) ? 'Looks right. The first email is the real test.' : 'Works') : item.problem}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>2. Two addresses to paste</h2>
        <Address label="On the Microsoft app page, as the redirect URI" value={status.microsoftRedirect} />
        <Address label="On the Discord app page, under OAuth2, as a redirect" value={status.discordRedirect} />
      </section>

      <section>
        <h2>3. The Discord bot</h2>
        {settingsWork && status.inviteUrl ? (
          <Bot inviteUrl={status.inviteUrl} />
        ) : (
          <p className="hint">This part opens up once the settings above work. The ones for Mail and Microsoft can come later.</p>
        )}
      </section>

      <button type="button" className="button plain" onClick={() => location.reload()}>
        <Icon name="refresh" size={20} />
        Check again
      </button>
    </main>
  );
}

function Address({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="setup-address">
      <p>{label}</p>
      <div>
        <code>{value}</code>
        <button type="button" className="button plain" onClick={async () => setCopied(await copyText(value))}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
    </div>
  );
}

function Bot({ inviteUrl }: { inviteUrl: string }) {
  const [state, setState] = useState<'ready' | 'busy' | 'done'>('ready');
  const [problem, setProblem] = useState<string | null>(null);
  const connect = async () => {
    setState('busy');
    setProblem(null);
    try {
      const response = await fetch('/api/discord/connect', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
      if (response.ok) return setState('done');
      const answer = (await response.json().catch(() => null)) as ApiError | null;
      setProblem(answer?.error.message ?? 'That didn’t work. Try again in a minute.');
    } catch {
      setProblem('No connection. Check your internet and try again.');
    }
    setState('ready');
  };
  return (
    <ol className="setup-steps">
      <li>
        <p>Tell Discord where this site is.</p>
        <button type="button" className="button" disabled={state !== 'ready'} onClick={() => void connect()}>
          {state === 'done' ? 'Done' : state === 'busy' ? 'Connecting' : 'Connect to Discord'}
        </button>
        {problem && (
          <p className="notice urgent" role="alert">
            {problem}
          </p>
        )}
      </li>
      <li>
        <p>Add the bot to your server.</p>
        <a className="button plain" href={inviteUrl} target="_blank" rel="noopener noreferrer">
          Add the bot
          <Icon name="open" size={18} />
        </a>
      </li>
      <li>
        <p>
          In the channel where people should log in, type <code>/setup</code> and send it. The bot posts the buttons there, and
          this site opens for everybody in that server.
        </p>
      </li>
    </ol>
  );
}
