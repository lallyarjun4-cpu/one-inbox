// What the tests of the Discord bot share: a server with the buttons in its channel, and Sam, who is logged
// in and has a mailbox with two promo codes and a letter in it.

import type { FakePerson, Shown } from '../fake-discord/index.ts';
import { read } from '../fake-discord/read.ts';
import type { FakeEmail } from '../fake-microsoft/types.ts';
import { db } from '../../lib/server/db.ts';
import { startWorld } from './world.ts';

const HOUR = 3_600_000;
const NOW = Date.now(); // once, so that the same words give the same minute everywhere in a test
export const ago = (hours: number) => new Date(NOW - hours * HOUR);
export const day = (days: number) => new Date(NOW + days * 24 * HOUR);
export const words = (date: Date) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(date);

export const promo = (store: string, code: string, what: string, receivedAt: Date, more = ''): FakeEmail => ({
  from: { name: store, address: `news@${store.toLowerCase().replace(/[^a-z]/g, '')}.example` },
  subject: `${what} at ${store}`,
  html: `<p>${what}. Use code <b>${code}</b> at checkout. ${more}</p><p><a href="https://shop.example/?member=4711">Shop now</a></p><p>Unsubscribe</p>`,
  receivedAt,
});

export const letter = (name: string, subject: string, receivedAt: Date): FakeEmail => ({
  from: { name, address: `${name.toLowerCase().replace(/[^a-z]/g, '')}@mail.example` },
  subject,
  text: 'Hi, just the secret middle of a letter. See you soon.',
  receivedAt,
});

/** What somebody reads. */
export const text = (shown: Shown) => read(shown.message.content).text;
export const buttons = (shown: Shown) => (shown.message.components ?? []).flatMap((row) => row.components).map((part) => part.label ?? 'list');
/** Where a link button goes. */
export const linkIn = (shown: Shown, label: string) => {
  const found = (shown.message.components ?? []).flatMap((row) => row.components).find((part) => part.label === label)?.url;
  if (!found) throw new Error(`There is no link called ${label}, only ${buttons(shown).join(', ')}`);
  return found;
};
/** Long enough ago that the mailboxes are checked again. */
export const laterOn = () => db.query(`update one_inbox.accounts set lock_until = now() - interval '5 minutes'`);

export async function startBotWorld(settings: Record<string, string> = {}) {
  const world = await startWorld(
    [
      {
        email: 'sam@outlook.example',
        name: 'Sam',
        emails: [
          promo('Northway Outdoor', 'NORTH-20', '20% off everything', ago(5), `Ends ${words(day(4))}.`),
          promo('Copper Kettle', 'BREW15', '15% off your next order', ago(30)),
          letter('Priya Shah', 'Dinner on Friday?', ago(1)),
        ],
      },
      { email: 'sam.work@hotmail.example', name: 'Sam', emails: [letter('Jo Bright', 'Notes from Monday', ago(3))] },
      {
        email: 'robin@outlook.example',
        name: 'Robin',
        emails: [promo('Tidewater Books', 'READ5', '£5 off two books', ago(2)), promo('Copper Kettle', 'BREW15', '15% off your next order', ago(28))],
      },
    ],
    settings,
  );
  const panel = await world.panel();
  const sam = await world.member('sam');
  const person: FakePerson = sam.person!;
  await sam.addMailbox('sam@outlook.example');
  await world.settled();
  return {
    world,
    panel,
    sam,
    person,
    press: (label: string, on: Shown = panel, who = person) => world.ask(world.discord.press(who, on, label)),
    /** Everything in the channel that everybody can read. */
    everybodySees: () => JSON.stringify(world.discord.channel.filter((shown) => !shown.onlyFor).map((shown) => shown.message)),
  };
}

export type BotWorld = Awaited<ReturnType<typeof startBotWorld>>;
