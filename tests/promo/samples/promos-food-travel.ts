// Marketing from supermarkets, restaurants, takeaways, airlines, hotels, trains and cinemas.

import { button, campaign, drip, flyer, flyerText, fromPlainText, notice, picture, words } from './markup.ts';
import type { Sample } from './types.ts';

export const promosFoodTravel: Sample[] = [
  {
    name: 'fairacre-first-online-shop-into-next-year',
    email: {
      fromName: 'Fairacre',
      fromAddress: 'offers@email.fairacre.example',
      subject: '£15 off your first online shop',
      receivedAt: '2026-12-30T09:00:00Z',
      html: campaign(
        'New year, new fridge.',
        `<tr><td bgcolor="#1c6b3a" style="padding:18px 28px;font-family:Arial,sans-serif;font-size:24px;font-weight:bold;color:#ffffff;">Fairacre</td></tr>
<tr><td align="center" style="padding:32px 40px 8px;font-family:Arial,sans-serif;font-size:30px;line-height:36px;color:#1c6b3a;">&pound;15 off when you spend &pound;80 or more</td></tr>
<tr><td align="center" style="padding:0 40px 20px;font-family:Arial,sans-serif;font-size:15px;line-height:23px;color:#333333;">It's cold, the car park is worse, and we now deliver to WX4 2PL. Pick a slot, fill a basket and use code <strong>FAIR15</strong> when you pay.</td></tr>
<tr><td align="center" style="padding:0 40px 32px;"><a href="https://click.email.fairacre.example/ls/click?upn=u001.b7Qk2" style="display:inline-block;background:#1c6b3a;color:#ffffff;padding:12px 30px;font-family:Arial,sans-serif;font-size:15px;text-decoration:none;">Book a slot</a></td></tr>`,
        `Offer ends 31 January 2027. First online order only. Minimum spend excludes infant formula, tobacco and gift cards. Fairacre Supermarkets Ltd. <a href="https://click.email.fairacre.example/ls/unsub?u=8">Unsubscribe</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['FAIR15'],
      headlines: { FAIR15: ['£15', '£80'] },
      expiresOn: { FAIR15: '2027-01-31' },
      store: 'Fairacre',
    },
    traps: ['WX4 2PL'],
  },

  {
    name: 'fairacre-three-till-vouchers-three-dates',
    email: {
      fromName: 'Fairacre',
      fromAddress: 'offers@email.fairacre.example',
      subject: 'Sam, 3 money-off vouchers inside',
      receivedAt: '2026-06-08T07:00:00Z',
      html: campaign(
        'Picked for you, from what you usually buy.',
        `<tr><td bgcolor="#1c6b3a" style="padding:18px 28px;font-family:Arial,sans-serif;font-size:24px;font-weight:bold;color:#ffffff;">Fairacre</td></tr>
<tr><td style="padding:24px 28px 10px;font-family:Arial,sans-serif;font-size:15px;line-height:23px;color:#333333;">Scan these at the till, or type the voucher number in at the online checkout.</td></tr>
<tr><td style="padding:0 28px 28px;"><table width="100%" border="0" cellspacing="0" cellpadding="0" style="font-family:Arial,sans-serif;font-size:14px;color:#333333;">
<tr><td style="border:1px dashed #1c6b3a;padding:16px;"><strong style="font-size:18px;">&pound;1 off</strong> any Farmhouse cheese<br />Voucher 2204417793<br /><span style="color:#777777;">Use by 14 June</span></td></tr>
<tr><td height="10"></td></tr>
<tr><td style="border:1px dashed #1c6b3a;padding:16px;"><strong style="font-size:18px;">50p off</strong> any sourdough loaf<br />Voucher 2204417802<br /><span style="color:#777777;">Use by 21 June</span></td></tr>
<tr><td height="10"></td></tr>
<tr><td style="border:1px dashed #1c6b3a;padding:16px;"><strong style="font-size:18px;">&pound;3 off</strong> when you spend &pound;15 on wine<br />Voucher 2204417811<br /><span style="color:#777777;">Use by 28 June</span></td></tr>
</table></td></tr>`,
        `Each voucher works once. <a href="https://click.email.fairacre.example/ls/unsub?u=8">Stop sending me vouchers</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['2204417793', '2204417802', '2204417811'],
      headlines: { '2204417793': ['£1'], '2204417802': ['50p'], '2204417811': ['£3', '£15'] },
      expiresOn: { '2204417793': '2026-06-14', '2204417802': '2026-06-21', '2204417811': '2026-06-28' },
      store: 'Fairacre',
    },
  },

  {
    name: 'goodbarrow-weekly-offers-no-code',
    email: {
      fromName: 'Goodbarrow',
      fromAddress: 'hello@goodbarrow.example',
      subject: 'This week: 3 for 2 on berries 🍓',
      receivedAt: '2026-07-08T06:00:00Z',
      html: flyer(
        'Strawberries, raspberries, and a very good tomato.',
        `${flyerText('<h2>What&#39;s good this week</h2><ul><li>3 for 2 on all berries</li><li>Half price courgettes, 45p each</li><li>Vine tomatoes, now &pound;1.80</li><li>New: oat milk in returnable bottles</li></ul>')}
${flyerText('<p>Add them to your box before 8pm the day before your delivery. Offers run until Tuesday 14 July, or until we&#39;ve sold out.</p><p><a href="https://goodbarrow.example/offers">Fill my box</a></p>')}`,
        `Goodbarrow, Unit 2, The Old Dairy, Dunmarsh. <a href="https://goodbarrow.listmail.example/unsub?u=4">Unsubscribe</a>`,
      ),
    },
    expect: { box: 'promos', codes: [], store: 'Goodbarrow' },
  },

  {
    name: 'noshdash-friday-treat-today-only',
    email: {
      fromName: 'Nosh Dash',
      fromAddress: 'hungry@noshdash.example',
      subject: 'It’s Friday. You’ve earned a curry 🍛',
      receivedAt: '2026-10-16T15:00:00Z',
      html: drip(
        '£8 off tonight',
        `${picture('https://img.noshdash.example/mail/friday.png', 'A table full of takeaway boxes')}
${words('&pound;8 off when you spend &pound;20', 28)}
${words('Today only, from 5pm. Pop FRIYAY8 in the basket and put the oven back to bed.')}
${button('https://noshdash.example/open?c=fri', 'Order now')}`,
        `Delivery and service fees apply. Nosh Dash Ltd. Fewer emails like this? <a href="https://noshdash.example/prefs">Change your preferences</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['FRIYAY8'],
      headlines: { FRIYAY8: ['£8', '£20'] },
      expiresOn: { FRIYAY8: '2026-10-16' },
      store: 'Nosh Dash',
    },
  },

  {
    name: 'noshdash-one-code-for-new-one-for-old',
    email: {
      fromName: 'Nosh Dash',
      fromAddress: 'hungry@noshdash.example',
      subject: 'Two codes. Pick yours.',
      receivedAt: '2026-09-24T11:30:00Z',
      html: drip(
        'New here, or back for more?',
        `<tr><td style="padding:20px 25px;"><table width="100%" cellpadding="0" cellspacing="0" border="0"><tbody><tr>
<td width="48%" valign="top" align="center" style="background:#fff3d6;padding:22px 12px;font-family:Helvetica,Arial;font-size:15px;line-height:1.5;color:#222222;"><strong>New here?</strong><br>50% off your first order, up to &pound;12 off<br><br><span style="font-size:22px;font-weight:bold;">HELLO50</span></td>
<td width="4%"></td>
<td width="48%" valign="top" align="center" style="background:#dff5e6;padding:22px 12px;font-family:Helvetica,Arial;font-size:15px;line-height:1.5;color:#222222;"><strong>Back for more?</strong><br>20% off your next order<br><br><span style="font-size:22px;font-weight:bold;">TREAT20</span></td>
</tr></tbody></table></td></tr>
${words('Both codes end at 11pm on Sunday.')}
${button('https://noshdash.example/open?c=two', 'See what&#39;s nearby')}`,
        `Nosh Dash Ltd, 77 Ladle Street, Wexcombe. <a href="https://noshdash.example/prefs">Change your preferences</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['HELLO50', 'TREAT20'],
      headlines: { HELLO50: ['50%'], TREAT20: ['20%'] },
      expiresOn: { HELLO50: '2026-09-27', TREAT20: '2026-09-27' },
      store: 'Nosh Dash',
    },
  },

  {
    name: 'copper-ladle-quote-it-when-you-book',
    email: {
      fromName: 'The Copper Ladle',
      fromAddress: 'table@copperladle.example',
      subject: 'Come and eat midweek',
      receivedAt: '2026-03-04T10:00:00Z',
      text: `Hello Sam,

The kitchen is quiet in the middle of the week and we would rather it wasn't.

Until Wednesday 25 March, mains are 50% off from Monday to Wednesday if you quote LADLE50 when you book.

Book at https://copperladle.example/book or ring us on 01632 960 148.

The lamb shoulder is back on, if that helps you decide.

Marta and everyone at The Copper Ladle

--
You're on our list because you've eaten with us. Reply STOP and we'll take you off it.`,
    },
    expect: {
      box: 'promos',
      codes: ['LADLE50'],
      headlines: { LADLE50: ['50%'] },
      expiresOn: { LADLE50: '2026-03-25' },
      store: 'The Copper Ladle',
    },
  },

  {
    name: 'copper-ladle-new-menu-no-dress-code',
    email: {
      fromName: 'The Copper Ladle',
      fromAddress: 'table@copperladle.example',
      subject: 'The spring menu starts Thursday',
      receivedAt: '2026-04-06T09:30:00Z',
      html: flyer(
        'Wild garlic with nearly everything.',
        `${flyerText('<h2>The spring menu starts Thursday</h2><p>Wild garlic soup. Asparagus with a very soft egg. A rhubarb tart we have been arguing about since January.</p>')}
${flyerText('<p>Three courses for &pound;34, or two for &pound;27. There is no dress code: come in your wellies, half the kitchen does.</p><p><a href="https://copperladle.example/book">Book a table</a></p>')}`,
        `The Copper Ladle, 12 Weir Street, Wexcombe WX1 4DN. <a href="https://copperladle.listmail.example/unsub">Unsubscribe</a>`,
      ),
    },
    expect: { box: 'promos', codes: [], store: 'The Copper Ladle' },
    traps: ['dress code', 'WX1 4DN'],
  },

  {
    name: 'dray-bean-free-drink-at-the-till',
    email: {
      fromName: 'Dray & Bean',
      fromAddress: 'rewards@drayandbean.example',
      subject: 'A free drink is waiting ☕',
      receivedAt: '2026-04-27T08:00:00Z',
      html: notice(
        'Dray &amp; Bean Rewards',
        `<h1>That's nine stamps. The next one's on us.</h1>
<p>Any drink, any size, any silly number of extra shots. Show this code at the till:</p>
<table width="100%" cellpadding="0" cellspacing="0" role="presentation"><tr><td align="center" style="background-color: #f4f4f7; padding: 16px;"><strong style="font-size: 28px;">DB-55821</strong></td></tr></table>
<p>Expires in 7 days. While you're here, the banana bread is back and it's &pound;2.40 with any drink.</p>`,
        `Dray &amp; Bean Coffee, 3 Malt Row, Wexcombe<br /><a href="https://drayandbean.example/emails">Unsubscribe from rewards emails</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['DB-55821'],
      headlines: { 'DB-55821': ['free'] },
      expiresOn: { 'DB-55821': '2026-05-04' },
      store: 'Dray & Bean',
    },
  },

  {
    name: 'dozen-done-us-short-date',
    email: {
      fromName: 'Dozen & Done Bakery',
      fromAddress: 'sprinkles@dozenanddone.example',
      subject: 'Spooky sprinkles are here 🎃',
      receivedAt: '2026-10-19T14:00:00Z',
      text: `Boo, y'all!

The pumpkin glazed is back, and so are the little candy eyeballs.

BUY A DOZEN, GET A DOZEN FREE
Code: DOZEN2X
At checkout or at the counter. Good through 10/31.

$14 a dozen, before the free dozen, which we feel is a pretty good deal.

Order ahead: https://dozenanddone.example/order

Dozen & Done Bakery, 210 Peach St, Macon, GA 31201
Unsubscribe: https://dozenanddone.example/bye`,
    },
    expect: {
      box: 'promos',
      codes: ['DOZEN2X'],
      headlines: { DOZEN2X: ['free'] },
      expiresOn: { DOZEN2X: '2026-10-31' },
      store: 'Dozen & Done Bakery',
    },
  },

  {
    name: 'harvest-row-us-coupon-fourth-of-march',
    email: {
      fromName: 'Harvest Row Market',
      fromAddress: 'savings@harvestrow.example',
      subject: '$10 off your next grocery order',
      receivedAt: '2026-02-20T15:00:00Z',
      html: campaign(
        'Clip it, cart it, eat it.',
        `<tr><td style="padding:20px 28px;font-family:Arial,sans-serif;font-size:22px;font-weight:bold;color:#b8471b;">Harvest Row Market</td></tr>
<tr><td align="center" style="padding:10px 28px 28px;"><table width="420" border="0" cellspacing="0" cellpadding="0" style="border:3px dashed #b8471b;"><tr><td align="center" style="padding:20px;font-family:Arial,sans-serif;color:#222222;"><span style="font-size:34px;font-weight:bold;">$10 OFF</span><br />your order of $50 or more<br /><br />Promo code: <b>HARVEST10</b><br /><span style="font-size:12px;color:#777777;">Exp. 03/04/2026. Limit one per household.</span></td></tr></table></td></tr>`,
        `Not valid on alcohol, stamps or gift cards. Harvest Row Market, 900 E 14th St, Des Moines, IA 50316. <a href="https://harvestrow.example/unsubscribe">Unsubscribe</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['HARVEST10'],
      headlines: { HARVEST10: ['$10', '$50'] },
      expiresOn: { HARVEST10: '2026-03-04' },
      store: 'Harvest Row Market',
    },
  },

  {
    name: 'bun-barrel-free-delivery-no-code-needed',
    email: {
      fromName: 'Bun & Barrel',
      fromAddress: 'burgers@bunandbarrel.example',
      subject: 'Free delivery all weekend 🍔',
      receivedAt: '2026-08-07T16:30:00Z',
      html: drip(
        'Stay exactly where you are.',
        `${words('Free delivery all weekend', 30)}
${words('No code needed. No minimum spend. Just burgers, arriving.')}
${button('https://bunandbarrel.example/order', 'Order now')}`,
        `Within 3 miles of our kitchens, until 10pm Sunday. <a href="https://bunandbarrel.example/unsub">Unsubscribe</a>`,
      ),
    },
    expect: { box: 'promos', codes: [], store: 'Bun & Barrel' },
    traps: ['No code needed'],
  },

  {
    name: 'masala-mile-festive-rupees',
    email: {
      fromName: 'Masala Mile',
      fromAddress: 'offers@masalamile.example',
      subject: '🪔 Flat ₹150 OFF for the festive week',
      receivedAt: '2026-11-06T06:00:00Z',
      html: drip(
        'Sweets first, questions later.',
        `${words('Flat &#8377;150 off', 32)}
${words('On orders above &#8377;499. Biryani, thalis, and yes, the whole mithai counter.')}
${words('Apply code <b>FESTIVE150</b> at checkout. Valid till 15 Nov.')}
${button('https://masalamile.example/menu', 'Order now')}`,
        `T&amp;Cs apply. Not valid on combos. Masala Mile Foods Pvt Ltd, Pune. <a href="https://masalamile.example/unsubscribe">Unsubscribe</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['FESTIVE150'],
      headlines: { FESTIVE150: ['₹150', '₹499'] },
      expiresOn: { FESTIVE150: '2026-11-15' },
      store: 'Masala Mile',
    },
  },

  {
    name: 'skylark-seat-sale-no-code',
    email: {
      fromName: 'Skylark Airways',
      fromAddress: 'fares@news.skylarkairways.example',
      subject: 'Seats from £19.99. Pack light.',
      receivedAt: '2026-01-29T06:10:00Z',
      html: campaign(
        'Half a million seats. Three days to pick one.',
        `<tr><td bgcolor="#0b3c7d" align="center" style="padding:34px;font-family:Arial,sans-serif;color:#ffffff;"><span style="font-size:36px;font-weight:bold;">The big seat sale</span><br />500,000 seats from &pound;19.99 one way</td></tr>
<tr><td style="padding:20px 28px;"><table width="100%" border="0" cellspacing="0" cellpadding="8" style="font-family:Arial,sans-serif;font-size:14px;color:#222222;"><tr><td>Lisbon</td><td align="right">&pound;24.99</td></tr><tr><td>Palermo</td><td align="right">&pound;27.99</td></tr><tr><td>Gdansk</td><td align="right">&pound;19.99</td></tr></table></td></tr>
<tr><td align="center" style="padding:0 0 28px;"><a href="https://news.skylarkairways.example/go/8812" style="background:#ffc400;color:#0b3c7d;padding:12px 30px;font-family:Arial,sans-serif;font-weight:bold;text-decoration:none;display:inline-block;">Find a flight</a></td></tr>`,
        `Book by midnight on Tuesday 3 February for travel between 1 March and 30 June. One way per person including taxes. Bags cost extra. <a href="https://news.skylarkairways.example/unsub">Unsubscribe</a>`,
      ),
    },
    expect: { box: 'promos', codes: [], store: 'Skylark Airways' },
  },

  {
    name: 'meridia-book-by-is-not-travel-by',
    email: {
      fromName: 'Meridia Air',
      fromAddress: 'offers@meridia-air.example',
      subject: '15% off return flights this autumn',
      receivedAt: '2026-08-31T08:30:00Z',
      html: campaign(
        'Summer can have an extension.',
        `<tr><td style="padding:22px 28px;font-family:Tahoma,Arial,sans-serif;font-size:20px;color:#7a1450;">meridia</td></tr>
<tr><td><img src="https://meridia-air.example/m/aug/coast.jpg" width="600" alt="Coast from the air" style="display:block;" /></td></tr>
<tr><td style="padding:26px 28px 6px;font-family:Tahoma,Arial,sans-serif;font-size:26px;color:#7a1450;">15% off all return flights</td></tr>
<tr><td style="padding:0 28px 20px;"><table border="0" cellspacing="0" cellpadding="4" style="font-family:Tahoma,Arial,sans-serif;font-size:14px;color:#333333;"><tr><td><b>Promo code</b></td><td>FLYAWAY15</td></tr><tr><td><b>Book by</b></td><td>8 Sept 2026</td></tr><tr><td><b>Travel between</b></td><td>1 Oct 2026 and 31 March 2027</td></tr></table></td></tr>
<tr><td style="padding:0 28px 30px;"><a href="https://meridia-air.example/book" style="background:#7a1450;color:#ffffff;padding:12px 26px;font-family:Tahoma,Arial,sans-serif;font-size:14px;text-decoration:none;display:inline-block;">Search flights</a></td></tr>`,
        `Discount is off the fare, not taxes and charges. Blackout dates 19 December to 4 January. <a href="https://meridia-air.example/emails">Manage emails</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['FLYAWAY15'],
      headlines: { FLYAWAY15: ['15%'] },
      expiresOn: { FLYAWAY15: '2026-09-08' },
      store: 'Meridia Air',
    },
  },

  {
    name: 'harbourline-three-nights-for-two',
    email: {
      fromName: 'Harbourline Hotels',
      fromAddress: 'stay@mail.harbourline.example',
      subject: 'Stay three nights, pay for two',
      receivedAt: '2027-01-18T09:00:00Z',
      html: campaign(
        'Sea air, big breakfast, no hurry.',
        `<tr><td><img src="https://mail.harbourline.example/i/jan-pier.jpg" width="600" alt="Pier in winter sun" style="display:block;" /></td></tr>
<tr><td style="padding:30px 40px;font-family:Georgia,serif;font-size:16px;line-height:26px;color:#22404f;"><span style="font-size:28px;line-height:34px;">Stay three nights, pay for two</span><br /><br />At any of our nine hotels, breakfast included. Enter STAY3PAY2 in the offer code box when you search. Book by Monday 15 February for stays until 30 April.<br /><br /><a href="https://mail.harbourline.example/c/71" style="color:#22404f;">Choose your harbour</a></td></tr>`,
        `Harbourline Hotels Group. Sent to members of Harbourline Club. <a href="https://mail.harbourline.example/u/71">Unsubscribe</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['STAY3PAY2'],
      expiresOn: { STAY3PAY2: '2027-02-15' },
      store: 'Harbourline Hotels',
    },
  },

  {
    name: 'sundown-suites-us-fifth-of-april',
    email: {
      fromName: 'Sundown Suites',
      fromAddress: 'deals@sundownsuites.example',
      subject: '20% off spring getaways',
      receivedAt: '2026-03-16T16:00:00Z',
      html: campaign(
        'Pools are open. Rates from $84 a night.',
        `<tr><td bgcolor="#f28c28" align="center" style="padding:26px;font-family:Arial,sans-serif;font-size:26px;font-weight:bold;color:#ffffff;">SUNDOWN SUITES</td></tr>
<tr><td align="center" style="padding:28px 40px;font-family:Arial,sans-serif;font-size:16px;line-height:25px;color:#333333;"><b style="font-size:24px;">Save 20% on two nights or more</b><br /><br />Pools are open and the waffle iron is hot. Rates from $84 a night.<br /><br />Use promo code <b>SUNSET</b> and book by 04/05/2026.<br /><br /><a href="https://sundownsuites.example/book?src=em0316" style="background:#f28c28;color:#ffffff;padding:12px 26px;text-decoration:none;">Book now</a></td></tr>`,
        `Subject to availability. Sundown Suites Hospitality LLC, 4410 Desert Willow Rd, Tempe, AZ 85282. <a href="https://sundownsuites.example/optout">Unsubscribe</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['SUNSET'],
      headlines: { SUNSET: ['20%'] },
      expiresOn: { SUNSET: '2026-04-05' },
      store: 'Sundown Suites',
    },
  },

  {
    name: 'railhop-ends-thursday-in-the-next-month',
    email: {
      fromName: 'RailHop',
      fromAddress: 'tickets@railhop.example',
      subject: '£5 off your next trip',
      receivedAt: '2026-01-30T12:00:00Z',
      html: fromPlainText(`Hi Sam,

Somewhere you've been meaning to go is about £12 away.

Take £5 off any trip over £25 with code HOP5. Ends Thursday.

Find a train: https://railhop.example/search?utm_source=crm&utm_medium=email&utm_campaign=JAN30_HOP

The RailHop team

You're getting this because you said yes to offers. Change your mind here: https://railhop.example/preferences
RailHop Ltd, Platform House, Wexcombe`),
    },
    expect: {
      box: 'promos',
      codes: ['HOP5'],
      headlines: { HOP5: ['£5', '£25'] },
      expiresOn: { HOP5: '2026-02-05' },
      store: 'RailHop',
    },
    traps: ['JAN30_HOP'],
  },

  {
    name: 'gaslight-whats-on-no-code',
    email: {
      fromName: 'Gaslight Cinemas',
      fromAddress: 'popcorn@gaslightcinemas.example',
      subject: 'This week: a heist, a whale and a musical',
      receivedAt: '2026-02-19T11:00:00Z',
      html: campaign(
        'Tickets from £5 on Mondays.',
        `<tr><td bgcolor="#111111" style="padding:18px 24px;font-family:Impact,Arial,sans-serif;font-size:28px;color:#f3c64b;">GASLIGHT</td></tr>
<tr><td style="padding:20px 24px;"><table width="100%" border="0" cellspacing="0" cellpadding="0" style="font-family:Arial,sans-serif;font-size:14px;line-height:21px;color:#222222;">
<tr><td width="120" valign="top"><img src="https://gaslightcinemas.example/p/vault9.jpg" width="110" alt="The Ninth Vault poster" /></td><td valign="top"><b>The Ninth Vault</b> (12A)<br />Six thieves, one lift, no signal. From Friday.<br /><a href="https://gaslightcinemas.example/f/vault">Book now</a></td></tr>
<tr><td height="16" colspan="2"></td></tr>
<tr><td valign="top"><img src="https://gaslightcinemas.example/p/marrow.jpg" width="110" alt="Marrowbone Bay poster" /></td><td valign="top"><b>Marrowbone Bay</b> (PG)<br />A girl, a lighthouse and a very large whale.<br /><a href="https://gaslightcinemas.example/f/marrow">Book now</a></td></tr>
</table></td></tr>
<tr><td bgcolor="#f3c64b" align="center" style="padding:18px;font-family:Arial,sans-serif;font-size:16px;color:#111111;"><b>All tickets &pound;5 on Mondays.</b> Bring everyone.</td></tr>`,
        `Gaslight Cinemas, 5 Lamp Street, Wexcombe. <a href="https://gaslightcinemas.example/unsub">Unsubscribe</a>`,
      ),
    },
    expect: { box: 'promos', codes: [], store: 'Gaslight Cinemas' },
  },

  {
    name: 'gaslight-two-for-one-short-text',
    email: {
      fromName: 'Gaslight Cinemas',
      fromAddress: 'popcorn@gaslightcinemas.example',
      subject: '2 for 1, all September',
      receivedAt: '2026-09-01T10:00:00Z',
      text: `2 for 1 tickets every Tuesday and Wednesday until 30 Sept. Use REEL241 at https://gaslightcinemas.example. Any film, any seat, any friend.

Not for you? https://gaslightcinemas.example/unsub`,
    },
    expect: {
      box: 'promos',
      codes: ['REEL241'],
      headlines: { REEL241: ['2 for 1'] },
      expiresOn: { REEL241: '2026-09-30' },
      store: 'Gaslight Cinemas',
    },
  },

  {
    name: 'palm-compass-tiers-in-a-list',
    email: {
      fromName: 'Palm & Compass Holidays',
      fromAddress: 'sunshine@palmandcompass.example',
      subject: 'Up to £400 off summer 2027 ☀️',
      receivedAt: '2026-12-29T07:30:00Z',
      html: flyer(
        'The best rooms go in January.',
        `${flyerText('<h1>Up to &pound;400 off summer 2027</h1><p>The best rooms always go in January. So do the best savings:</p>')}
${flyerText('<ul><li><strong>SUN100</strong>: &pound;100 off holidays over &pound;1,000</li><li><strong>SUN200</strong>: &pound;200 off holidays over &pound;2,000</li><li><strong>SUN400</strong>: &pound;400 off holidays over &pound;3,500</li></ul><p>Book by 31 Jan. Deposits from &pound;60 per person.</p><p><a href="https://palmandcompass.example/summer27">Find your sunshine</a></p>')}`,
        `Palm &amp; Compass Holidays Ltd. Financially protected, licence number 11874. <a href="https://palmandcompass.listmail.example/unsub">Unsubscribe</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['SUN100', 'SUN200', 'SUN400'],
      headlines: { SUN100: ['£100', '£1,000'], SUN200: ['£200', '£2,000'], SUN400: ['£400', '£3,500'] },
      expiresOn: { SUN100: '2027-01-31', SUN200: '2027-01-31', SUN400: '2027-01-31' },
      store: 'Palm & Compass Holidays',
    },
    traps: ['11874'],
  },

  {
    name: 'northlight-conference-early-bird',
    email: {
      fromName: 'Northlight Design Conference',
      fromAddress: 'hello@northlightconf.example',
      subject: 'Early bird pricing ends this Friday',
      receivedAt: '2027-03-01T16:00:00Z',
      html: drip(
        'Two days, 24 speakers, one very good taco truck.',
        `${words('Early bird ends this Friday', 28)}
${words('Two days in Austin, 24 speakers, zero panels about the future of buttons. All passes are 25% off with code EARLYBIRD, so a full pass is $449 instead of $599.')}
${button('https://northlightconf.example/tickets', 'Get my ticket')}`,
        `Northlight Events Inc., Austin, TX. You signed up for conference news. <a href="https://northlightconf.example/unsub">Unsubscribe</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['EARLYBIRD'],
      headlines: { EARLYBIRD: ['25%'] },
      expiresOn: { EARLYBIRD: '2027-03-05' },
      store: 'Northlight Design Conference',
    },
  },
];
