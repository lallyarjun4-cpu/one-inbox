// What nobody needs any more. Runs once a day, before the daily check.

import { db } from './db.ts';

export interface Cleared {
  people: number;
  sessions: number;
  emails: number;
}

export async function clearOut(): Promise<Cleared> {
  // Everything of theirs goes with them: mailboxes and the keys to them, mail, codes, rules.
  const people = await db.query(`delete from one_inbox.users u where seen_at < now() - interval '90 days'
       and not exists (select 1 from one_inbox.accounts where user_id = u.id and kind = 'own') -- those were promised for longer
     returning 1`,
  );
  const sessions = await db.query('delete from one_inbox.sessions where expires_at < now() returning 1');
  await db.query('delete from one_inbox.adding where until < now()');
  // Archived and deleted emails are kept a while for undo, and an archived one for as long as its code works.
  const emails = await db.query(
    `delete from one_inbox.messages m
     where m.place <> 'inbox'
       -- There is no other copy of these, so what is archived stays.
       and not (m.place = 'archive' and exists (select 1 from one_inbox.accounts a where a.id = m.account_id and a.kind = 'own'))
       and coalesce(m.touched_at, m.received_at) < now() - interval '30 days'
       and not (m.place = 'archive' and exists (
         select 1 from one_inbox.offers o where o.message_id = m.id
           and (o.expires_on >= current_date - 1 or (o.expires_on is null and o.received_at > now() - interval '91 days'))
       ))
     returning 1`,
  );
  return { people: people.length, sessions: sessions.length, emails: emails.length };
}
