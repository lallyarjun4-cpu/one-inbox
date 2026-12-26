import { useState } from 'react';
import { count, mailboxName } from '../lib/client/format.ts';
import type { Account, Me } from '../lib/types.ts';
import { AddMail } from './AddMail.tsx';
import { useStore } from './context.tsx';
import { Icon } from './ui/Icon.tsx';
import { Menu, type MenuItem } from './ui/Menu.tsx';
import { Sheet } from './ui/Sheet.tsx';
import { Stamp } from './ui/Stamp.tsx';

type Asking = { what: 'edit' | 'disconnect'; account: Account } | { what: 'delete' };

/** The mailboxes, and everything there is to set. */
export function AccountsPage({ me }: { me: Me }) {
  const store = useStore();
  const [asking, setAsking] = useState<Asking | null>(null);
  const close = () => setAsking(null);
  const { demo } = store.api;

  return (
    <div className="accounts">
      <div className="pane-top">
        <h1>Accounts</h1>
      </div>

      <section>
        <ul className="mailboxes" role="list">
          {me.accounts.map((account) => (
            <Mailbox key={account.id} account={account} ask={setAsking} />
          ))}
        </ul>
        <AddMail canAdd={me.canAdd} className="button wide" />
        {me.canAdd.own && <p className="hint">The site makes you an address of your own. You can have one at a time, for six months.</p>}
        {me.canAdd.outlook && (
          <p className="hint">Outlook, Hotmail, Live and Microsoft 365. There is no limit. You sign in on Microsoft’s own page each time.</p>
        )}
      </section>

      <section>
        <h2>Emails</h2>
        <div className="setting">
          <div>
            <p id="pictures">Show pictures in emails</p>
            <p className="hint">When this is off, senders can’t see that you opened their email. You can still show the pictures of one email at a time.</p>
          </div>
          <button
            type="button"
            role="switch"
            className="switch"
            aria-checked={me.settings.showPictures}
            aria-labelledby="pictures"
            onClick={() => void store.updateSettings({ showPictures: !me.settings.showPictures })}
          />
        </div>
      </section>

      {demo ? (
        <section>
          <h2>This is a demo</h2>
          <p className="hint">The mail and the shops are made up. Nothing you do here leaves your browser.</p>
        </section>
      ) : (
        <section>
          <h2>You</h2>
          <p>Logged in with Discord as {me.user.name}</p>
          <div className="you-buttons">
            <button type="button" className="button plain" onClick={() => void store.signOut(false)}>
              <Icon name="signOut" size={20} />
              Log out
            </button>
            <button type="button" className="button plain" onClick={() => void store.signOut(true)}>
              Log out everywhere
            </button>
            <button type="button" className="button danger" onClick={() => setAsking({ what: 'delete' })}>
              Delete everything
            </button>
          </div>
          <p className="hint">
            <a href="/privacy">What this site keeps, and who can see it</a>
          </p>
        </section>
      )}

      {asking?.what === 'edit' && <EditSheet account={asking.account} onClose={close} />}
      {asking?.what === 'disconnect' && (
        <Sure
          title={`${asking.account.kind === 'own' ? 'Close' : 'Disconnect'} ${mailboxName(asking.account)}?`}
          text={
            asking.account.kind === 'own'
              ? `Its emails are deleted for good, and nobody gets this address again. You can only get a new one from ${closingDay(asking.account)}.`
              : 'Its emails and codes disappear from here. Nothing changes in Outlook, and you can add it again whenever you like.'
          }
          yes={asking.account.kind === 'own' ? 'Close it' : 'Disconnect'}
          no="Keep it"
          run={() => store.disconnect(asking.account)}
          onClose={close}
        />
      )}
      {asking?.what === 'delete' && (
        <Sure
          title="Delete everything here?"
          text="All your mailboxes are disconnected, and everything this site keeps about you is deleted at once. Emails in Outlook stay as they are. Emails at an address from this site are gone for good."
          yes="Delete everything"
          no="Keep my inbox"
          run={() => store.deleteMe()}
          onClose={close}
        />
      )}
    </div>
  );
}

function Mailbox({ account, ask }: { account: Account; ask(asking: Asking): void }) {
  const store = useStore();
  const broken = account.status === 'reconnect';
  const items: MenuItem[] = [
    { label: 'Name and colour', icon: 'rename', run: () => ask({ what: 'edit', account }) },
    ...(broken || account.kind === 'own' ? [] : [{ label: 'Load its mail again', icon: 'refresh' as const, run: () => void store.rescan(account) }]),
    { label: account.kind === 'own' ? 'Close this address' : 'Disconnect', icon: 'close', danger: true, run: () => ask({ what: 'disconnect', account }) },
  ];
  return (
    <li>
      <Stamp color={account.color} name={mailboxName(account)} />
      <div className="mailbox-text">
        <p className="mailbox-name">{mailboxName(account)}</p>
        {account.nickname && <p className="hint">{account.email}</p>}
        <p className="hint" data-bad={broken || account.status === 'error' || undefined}>
          {about(account)}
        </p>
        {account.closesAt && <p className="hint">Closes on {closingDay(account)}. Change it before then wherever you log in with it.</p>}
        {broken && (
          <button type="button" className="button" onClick={() => void store.connect(account.id)}>
            Sign in again
          </button>
        )}
      </div>
      <Menu label={`More for ${mailboxName(account)}`} items={items}>
        <Icon name="more" />
      </Menu>
    </li>
  );
}

function closingDay({ closesAt }: Account): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(closesAt ?? 0));
}

function about(account: Account): string {
  if (account.problem) return account.problem;
  if (account.status === 'reconnect') return 'Microsoft wants you to sign in to this mailbox again.';
  if (account.status === 'error') return 'The last check didn’t work. It is tried again by itself.';
  if (account.status === 'syncing') {
    return account.total ? `Loading older mail: ${account.loaded.toLocaleString()} of ${account.total.toLocaleString()}` : 'Loading its mail';
  }
  return `${count(account.loaded, 'email', 'emails')}, ${account.unread.toLocaleString()} unread`;
}

function EditSheet({ account, onClose }: { account: Account; onClose(): void }) {
  const store = useStore();
  const [name, setName] = useState(account.nickname ?? '');
  const [color, setColor] = useState(account.color);
  const [busy, setBusy] = useState(false);
  return (
    <Sheet title="Name and colour" onClose={onClose}>
      <form
        className="edit"
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          const saved = await store.updateAccount(account.id, { nickname: name.trim() || null, color });
          setBusy(false);
          if (saved) onClose();
        }}
      >
        <label htmlFor="nickname">What do you call this mailbox?</label>
        <input id="nickname" className="field" maxLength={40} autoComplete="off" placeholder={account.email} value={name} onChange={(event) => setName(event.target.value)} />
        <fieldset>
          <legend>Its colour</legend>
          <div className="colors">
            {Array.from({ length: 12 }, (_, index) => (
              <label key={index}>
                <input type="radio" name="color" checked={color === index} onChange={() => setColor(index)} />
                <span className="visually-hidden">Colour {index + 1}</span>
                <Stamp color={index} name={name || account.email} />
              </label>
            ))}
          </div>
        </fieldset>
        <div className="sheet-buttons">
          <button type="submit" className="button" disabled={busy}>
            {busy ? 'Saving' : 'Save'}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

interface SureProps {
  title: string;
  text: string;
  yes: string;
  no: string;
  run(): Promise<boolean>;
  onClose(): void;
}

/** Asks before something that can't be undone. */
function Sure({ title, text, yes, no, run, onClose }: SureProps) {
  const [busy, setBusy] = useState(false);
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="sheet-text">
        <p>{text}</p>
      </div>
      <div className="sheet-buttons">
        <button
          type="button"
          className="button danger"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            if (await run()) onClose();
            else setBusy(false);
          }}
        >
          {yes}
        </button>
        <button type="button" className="button plain" onClick={onClose}>
          {no}
        </button>
      </div>
    </Sheet>
  );
}
