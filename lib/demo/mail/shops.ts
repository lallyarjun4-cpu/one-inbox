// The shops in the sample mail. All of them are made up.

import { capital, dayMonth, long, next, plus, SUN } from './dates.ts';
import { a, big, block, button, facts, MONO, p, ROUND, row, SANS, SERIF, sheet, smallPrint, strip, type Write } from './html.ts';

interface Look {
  name: string;
  site: string; // before .example
  back: string; // of the header and the button
  ink: string; // on top of that
  page: string;
  font: string;
}

const NORTHWAY: Look = { name: 'Northway Outdoor', site: 'northway-outdoor', back: '#1d3b2f', ink: '#f4f1e6', page: '#e9ece6', font: SANS };
const KETTLE: Look = { name: 'Copper Kettle', site: 'copperkettle', back: '#7a3e1d', ink: '#fff6ea', page: '#f6ede2', font: SERIF };
const TIDEWATER: Look = { name: 'Tidewater Books', site: 'tidewaterbooks', back: '#17324d', ink: '#ffffff', page: '#eef2f5', font: SERIF };
const FERN: Look = { name: 'Fern & Fig', site: 'fernandfig', back: '#dfe8d2', ink: '#23402a', page: '#f7f9f3', font: ROUND };
const PIZZA: Look = { name: 'Slab Pizza', site: 'slabpizza', back: '#c8321f', ink: '#fffdf5', page: '#fff4dd', font: ROUND };
const HARBOUR: Look = { name: 'Harbour Shoes', site: 'harbourshoes', back: '#20222a', ink: '#ffffff', page: '#efeff2', font: SANS };
const WEBBING: Look = { name: 'Webbing & Tack', site: 'webbingandtack', back: '#c9a13b', ink: '#231a05', page: '#f7f3e7', font: SANS };
const PRINT: Look = { name: 'Inkwell Print', site: 'inkwellprint', back: '#2b2f77', ink: '#ffffff', page: '#eeeefa', font: SANS };
const PADDLE: Look = { name: 'Paddle Shed', site: 'paddleshed', back: '#0f6f86', ink: '#ffffff', page: '#e6f3f5', font: ROUND };
const CINEMA: Look = { name: 'The Lantern Cinema', site: 'lanterncinema', back: '#3a1030', ink: '#ffe9b8', page: '#f3ecef', font: SERIF };
const TOYS: Look = { name: 'Pinecone Toys', site: 'pineconetoys', back: '#f2c230', ink: '#2c2410', page: '#fff9e3', font: ROUND };
const LOAF: Look = { name: 'Little Loaf Bakery', site: 'littleloaf', back: '#e7c9a0', ink: '#3b2411', page: '#fbf4ea', font: SERIF };

interface Offer {
  subject: string;
  title: string;
  words: string[];
  code?: string;
  button: string;
  terms?: string;
}

/** One shop's email: its name on its own colour, what it has to say, the code, a button, small print. */
function shop(look: Look, offer: Offer) {
  const site = `https://${look.site}.example`;
  return {
    from: { name: look.name, address: `hello@${look.site}.example` },
    subject: offer.subject,
    html: sheet({ page: look.page, paper: '#ffffff', ink: '#26262b', font: look.font, first: offer.words[0]! },
      row(`background:${look.back};color:${look.ink};padding:22px 28px;font-size:22px;font-weight:bold`, look.name) +
      row('padding:34px 28px 8px', big(offer.title, 34) + offer.words.map((words) => p(words)).join('')) +
      (offer.code
        ? row('padding:4px 28px 20px', `<div style="border:2px dashed ${look.back};padding:16px;text-align:center;font-family:${MONO};font-size:24px;font-weight:bold;letter-spacing:2px">${offer.code}</div>`)
        : '') +
      row('padding:4px 28px 32px', button(`${site}/shop`, offer.button, look.back, look.ink, 'border-radius:6px')) +
      row('', strip([look.back, look.page, look.back, look.page, look.back, look.page], 8)) +
      smallPrint(site, '#6b6b74', `background:${look.page}`, `${offer.terms ? `${offer.terms} ` : ''}You get this because you signed up for news from ${look.name}.`, `${look.name}, 4 Mill Lane, Kelderby`)),
  };
}

export const northway: Write = (_, now) => {
  const last = next(now, SUN, 1);
  return shop(NORTHWAY, {
    subject: '20% off everything, boots included',
    title: '20% off everything',
    words: ['Jackets, tents, boots and the good socks. Use the code below at the till or online.', `Ends ${long(last)} at midnight.`],
    code: 'NORTH20', button: 'Shop the sale', terms: 'Not to be used with any other offer.',
  });
};

export const kettle: Write = (_, now) => shop(KETTLE, {
  subject: 'Your beans are probably running low',
  title: '15% off your next bag',
  words: [`It has been five weeks. Enter this code at checkout for 15% off any order of coffee. Valid until ${dayMonth(plus(now, 19))}.`],
  code: 'BREW15', button: 'Choose your beans',
});

export const tidewater: Write = (_, now) => shop(TIDEWATER, {
  subject: 'Last day: £5 off two books',
  title: '£5 off when you buy two',
  words: [`One for you and one to give away, or both for you. We won’t tell. The code stops working tonight, ${long(plus(now, 0))}.`],
  code: 'READ5', button: 'Browse the shelves', terms: 'Minimum of two books in one order.',
});

export const fern: Write = () => shop(FERN, {
  subject: 'Something green for a grey windowsill',
  title: '10% off house plants',
  words: ['Ferns, figs and a few that are very hard to kill. Quote this code for 10% off all house plants.'],
  code: 'GREEN10', button: 'See the plants',
});

export const pizza: Write = (_, now) => shop(PIZZA, {
  subject: 'Two for one, tonight and tomorrow',
  title: 'Buy one pizza, get one free',
  words: [`Any two large pizzas for the price of one when you order through the app. ${capital(long(plus(now, 1)))} is the last day.`],
  code: 'SLAB241', button: 'Order now', terms: 'Collection only.',
});

export const harbourOld: Write = (sent) => shop(HARBOUR, {
  subject: '30% off boots this week',
  title: '30% off boots',
  words: [`Our winter boots, 30% off until ${dayMonth(plus(sent, 7))}.`],
  code: 'STEP30', button: 'Shop boots',
});

export const harbourNew: Write = () => shop(HARBOUR, {
  subject: 'New in: the canvas ones are back',
  title: 'They’re back',
  words: ['You asked, we found the last people who still weave this canvas properly. Four colours, all sizes.'],
  button: 'Have a look',
});

export const webbing: Write = (_, now) => shop(WEBBING, {
  subject: 'Trade week: £20 off orders over £150',
  title: '£20 off your next trade order',
  words: [`Springs, webbing, hessian, tacks. Spend £150 or more and take £20 off with your trade code. Offer ends ${dayMonth(plus(now, 9))}.`],
  code: 'TRADE20', button: 'Open the catalogue', terms: 'Trade accounts only. Prices exclude VAT.',
});

export const inkwell: Write = (_, now) => shop(PRINT, {
  subject: 'Free delivery on business cards',
  title: 'Free delivery on all print',
  words: [`New cards for a new year? We’ll bring them round for nothing. Type in the code by ${dayMonth(plus(now, 26))}.`],
  code: 'POSTFREE', button: 'Start your design',
});

export const paddle: Write = (_, now) => shop(PADDLE, {
  subject: 'Club members: 25% off dry bags',
  title: '25% off dry bags',
  words: ['Because somebody always drops their phone in. A code for club members, good for every size of dry bag.', `Use it before ${long(plus(now, 34))}.`],
  code: 'DRYCLUB25', button: 'Shop dry bags',
});

export const lantern: Write = (_, now) => shop(CINEMA, {
  subject: 'What’s on at the Lantern',
  title: 'Monday tickets for £4',
  words: [`Old films on the big screen, every Monday until ${dayMonth(plus(now, 40))}. No code needed, just turn up.`],
  button: 'See what’s on',
});

export const toys: Write = (_, now) => shop(TOYS, {
  subject: 'Free gift wrapping, and a code',
  title: '£10 off orders over £40',
  words: [`Wooden trains, kites and a very serious range of marbles. Your code works until ${dayMonth(plus(now, 13))}.`],
  code: 'CONE10', button: 'Find a present',
});

export const loaf: Write = () => shop(LOAF, {
  subject: 'A loaf on us',
  title: 'A free sourdough loaf',
  words: ['Order anything over £15 and we’ll put a sourdough loaf in the bag for free. Add this code to your basket.'],
  code: 'LOAF4U', button: 'Order for the morning',
});

/** An order confirmation stays in the inbox, even with a thank-you code in it. */
export const order: Write = (sent) => ({
  from: { name: 'Tidewater Books', address: 'orders@tidewaterbooks.example' },
  subject: 'Your order TW-20418 is on its way',
  html: sheet({ page: TIDEWATER.page, paper: '#ffffff', ink: '#26262b', font: SERIF, first: 'Two books, one parcel.' },
    row(`background:${TIDEWATER.back};color:#ffffff;padding:22px 28px;font-size:22px;font-weight:bold`, 'Tidewater Books') +
    row('padding:28px', p('Hello Alex,') + p(`Your order was sent today and should arrive by ${long(plus(sent, 3))}.`) +
      facts([['The Salt Road', '£9.99'], ['A Short History of Kettles', '£12.50'], ['Delivery', '£2.95'], ['<b>Total</b>', '<b>£25.44</b>']]) +
      p('<br>As a thank you, here is 10% off your next order: <b>THANKS10</b>') +
      p(a('https://tidewaterbooks.example/orders/TW-20418', 'Track your parcel', TIDEWATER.back)))),
});

export const dentist: Write = (_, now) => ({
  from: { name: 'Elm Street Dental', address: 'reception@elmstreetdental.example' },
  subject: 'Reminder: your appointment',
  html: sheet({ page: '#f2f5f7', paper: '#ffffff', ink: '#24292f', font: SANS, first: 'Your check-up is coming up.' },
    row('padding:28px', block(44, 6, 'background:#2f7d74;margin-bottom:18px') + p('Dear Alex,') +
      p(`This is a reminder of your check-up on ${long(plus(now, 6))} at 9:20.`) +
      p('If you can’t come, please call us at least a day before.') + p('Elm Street Dental'))),
});

export const invoice: Write = (sent) => ({
  from: { name: 'Marlow Timber', address: 'accounts@marlowtimber.example' },
  subject: 'Invoice 2041',
  html: sheet({ page: '#f4f2ee', paper: '#ffffff', ink: '#2b2620', font: SANS, first: 'Payment due in 30 days.' },
    row('padding:28px', p('<b>Marlow Timber</b>') + p('Thank you for your order. The invoice is attached.') +
      facts([['Beech rails, 12', '£86.40'], ['VAT', '£17.28'], ['<b>To pay</b>', '<b>£103.68</b>'], ['Due', dayMonth(plus(sent, 30))]]))),
  attachments: [{ name: 'Invoice 2041.txt', contentType: 'text/plain', size: 412 }],
});
