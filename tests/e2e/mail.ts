// Made-up mail for trying the site out in a browser.

import type { FakeEmail, FakeMailbox } from '../fake-microsoft/types.ts';

const HOUR = 3_600_000;
const ago = (hours: number) => new Date(Date.now() - hours * HOUR);
/** A day from now, in the words a shop would use: '28 December'. */
const day = (days: number) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' }).format(new Date(Date.now() + days * 24 * HOUR));

const address = (name: string, at: string) => `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@${at}.example`;
const site = (store: string) => store.toLowerCase().replace(/[^a-z]/g, '');

function shop(store: string, hours: number, subject: string, words: string, code: string | null, isRead = false): FakeEmail {
  const offer = code ? `<p>Use code <b>${code}</b> at checkout.</p>` : '';
  return {
    from: { name: store, address: `hello@${site(store)}.example` },
    subject,
    html: `<h1>${store}</h1><p>${words}</p>${offer}<p><a href="https://${site(store)}.example/sale">Shop now</a></p><p style="font-size:12px"><a href="https://${site(store)}.example/unsubscribe">Unsubscribe</a></p>`,
    receivedAt: ago(hours),
    isRead,
  };
}

const letter = (name: string, hours: number, subject: string, text: string, isRead = false): FakeEmail => ({
  from: { name, address: address(name, 'mail') },
  subject,
  text,
  receivedAt: ago(hours),
  isRead,
});

export const mailboxes = (): FakeMailbox[] => [
  {
    email: 'sam.rowe@outlook.example',
    name: 'Sam Rowe',
    emails: [
      letter('Priya Shah', 1, 'Dinner on Friday?', 'We found a table for seven at the place by the canal. Are you coming?\n\nPriya'),
      shop('Northway Outdoor', 3, '20% off everything until Sunday', `20% off all jackets, boots and tents. Ends ${day(2)}.`, 'NORTH-20'),
      letter('Jonas Weber', 6, 'Photos from the lake', 'Finally sorted them. The one with the dog is the best one, have a look.', true),
      shop('Copper Kettle', 20, 'Your next coffee is on us, nearly', `15% off your next order of beans. Valid until ${day(24)}.`, 'BREW15'),
      letter('Mum', 27, 'Sunday lunch', 'Can you bring the big pan back when you come? Dad has plans for it.'),
      shop('Fern & Fig', 50, 'A little green for the new year', '10% off all house plants.', 'GREEN10', true),
      shop('Harbour Shoes', 24 * 20, '30% off boots', `30% off all boots. Ends ${day(-12)}.`, 'STEP30', true),
      letter('Elm Street Dental', 75, 'Your appointment on 8 January', 'This is a reminder of your check-up at 9:20 on Friday 8 January.', true),
    ],
  },
  {
    email: 'rowe.work@hotmail.example',
    name: 'Sam Rowe',
    emails: [
      letter('Jo Bright', 2, 'Notes from Monday', 'Here is what we agreed. Shout if I got anything wrong.'),
      shop('Tidewater Books', 5, '£5 off when you buy two', `£5 off when you buy any two books. Last day: ${day(0)}.`, 'READ5'),
      letter('Marlow Bikes', 30, 'Invoice 2041', 'Thank you for your order. The invoice is attached.', true),
      shop('Pinecone Toys', 44, 'Free delivery all week', `Free delivery on every order. Ends ${day(5)}.`, 'PINEPOST'),
    ],
  },
  {
    email: 'oldsam@live.example',
    name: 'Sam Rowe',
    emails: [
      shop('Saltmarsh Swim', 9, 'Two swimsuits, one price', `Buy one, get one free on all swimwear until ${day(40)}.`, 'TWOSWIM'),
      shop('Little Loaf Bakery', 28, 'A free loaf with your next order', 'A free sourdough loaf with your next order over £15.', 'LOAF4U'),
      shop('Copper Kettle', 60, 'Something warm for the weekend', 'New beans from Huila are in. Come and have a taste.', null, true),
      letter('Alma Ortega', 100, 'Long time no see!', 'I found this address in an old notebook. Is it still you?', true),
    ],
  },
];
