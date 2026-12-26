// The person who is logged in: what the screen needs to know about them, their settings, and deleting them.

import type { Me, Settings } from '../types.ts';
import { readAccounts, toAccount } from './accounts.ts';
import { db } from './db.ts';
import { Problem } from './http.ts';
import { countCodes } from './offers.ts';
import { makesAddresses } from './own.ts';
import { connectsOutlook } from './settings.ts';

interface PersonRow {
  id: string;
  name: string;
  show_pictures: boolean;
  sharing: boolean;
}

/** `today` is the date where the person is: it decides which codes still work. */
export async function readMe(userId: string, today: string): Promise<Me> {
  const [people, mailboxes, codes] = await Promise.all([
    db.query<PersonRow>(
      `select id, name, show_pictures, exists (select from one_inbox.site where channel_id is not null) as sharing
       from one_inbox.users where id = $1`,
      [userId],
    ),
    readAccounts(userId),
    countCodes(userId, today),
  ]);
  const person = people[0];
  if (!person) throw new Problem('signed-out', 'You are logged out. Log in again to carry on.');
  return {
    user: { id: person.id, name: person.name },
    accounts: mailboxes.map(toAccount),
    settings: { showPictures: person.show_pictures },
    counts: {
      inboxUnread: mailboxes.reduce((sum, mailbox) => sum + mailbox.unread, 0),
      promosUnread: mailboxes.reduce((sum, mailbox) => sum + mailbox.unread_promos, 0),
      codes,
    },
    canAdd: { outlook: connectsOutlook(), own: makesAddresses() && !mailboxes.some(({ kind }) => kind === 'own') },
    sharing: person.sharing,
  };
}

/** Only changes what is given. */
export async function changeSettings(userId: string, changes: Record<string, unknown>): Promise<Settings> {
  const { showPictures } = changes;
  if (showPictures !== undefined && typeof showPictures !== 'boolean') throw new Problem('bad-request', 'That setting can only be on or off.');
  const [row] = await db.query<{ show_pictures: boolean }>(
    'update one_inbox.users set show_pictures = coalesce($2, show_pictures) where id = $1 returning show_pictures',
    [userId, showPictures ?? null],
  );
  if (!row) throw new Problem('signed-out', 'You are logged out. Log in again to carry on.');
  return { showPictures: row.show_pictures };
}

/** Everything about them goes at once: mailboxes, mail, codes, settings, and being logged in anywhere. */
export async function deletePerson(userId: string): Promise<void> {
  // `adding` only knows their number at Discord: people can press "Add email" there before they have ever
  // been here. So it doesn't go by itself, like the rest.
  await db.query(
    `with person as (delete from one_inbox.users where id = $1 returning discord_id)
     delete from one_inbox.adding where discord_id in (select discord_id from person)`,
    [userId],
  );
}
