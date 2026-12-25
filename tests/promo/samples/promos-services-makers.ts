// Marketing from software, phone, insurance, gym and energy companies, and from one-person shops.

import { button, campaign, drip, flyer, flyerText, notice, words } from './markup.ts';
import type { Sample } from './types.ts';

export const promosServicesMakers: Sample[] = [
  {
    name: 'tasklane-black-friday-annual-plan',
    email: {
      fromName: 'Tasklane',
      fromAddress: 'team@news.tasklane.example',
      subject: 'Our one sale of the year: 40% off Tasklane Team',
      receivedAt: '2026-11-27T15:00:00Z',
      html: drip(
        'We only do this once a year.',
        `${words('40% off your first year', 30)}
${words('We don&rsquo;t do pop-ups, countdown clocks or &ldquo;limited spots&rdquo;. We do one sale, and this is it.')}
${words('Pick annual billing on Tasklane Team, add <code style="background:#f3f3f3;padding:2px 6px;">BF40</code> on the billing page, and pay $86 instead of $144 per seat. Good until December 1.')}
${button('https://app.tasklane.example/upgrade?plan=team', 'Upgrade to Team')}`,
        `Tasklane, Inc. 2261 Pier St, San Francisco, CA 94114. <a href="https://news.tasklane.example/unsubscribe">Unsubscribe</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['BF40'],
      headlines: { BF40: ['40%'] },
      expiresOn: { BF40: '2026-12-01' },
      store: 'Tasklane',
    },
  },

  {
    name: 'cloudcrate-upgrade-offer-no-code',
    email: {
      fromName: 'Cloudcrate',
      fromAddress: 'hello@cloudcrate.example',
      subject: 'Twice the space, half the price',
      receivedAt: '2026-06-15T13:00:00Z',
      html: drip(
        '2 TB for £3.99 a month.',
        `${words('2 TB for &pound;3.99 a month', 28)}
${words('That&rsquo;s half price for your first year. Room for every photo, every video, and the 14 near-identical pictures of the same sunset.')}
${button('https://cloudcrate.example/upgrade', 'Upgrade now')}
${words('The discount is already on your account, so there&rsquo;s nothing to type.', 13)}`,
        `Renews at &pound;7.99 a month after 12 months. Cancel any time. <a href="https://cloudcrate.example/emails">Unsubscribe from offers</a>`,
      ),
    },
    expect: { box: 'promos', codes: [], store: 'Cloudcrate' },
  },

  {
    name: 'chirrup-time-to-upgrade-no-code',
    email: {
      fromName: 'Chirrup Mobile',
      fromAddress: 'offers@mail.chirrup.example',
      subject: 'Sam, you can upgrade early',
      receivedAt: '2026-09-22T09:45:00Z',
      html: campaign(
        'New phones from £19 a month.',
        `<tr><td bgcolor="#ff5a5f" style="padding:18px 28px;font-family:Verdana,sans-serif;font-size:22px;color:#ffffff;">chirrup</td></tr>
<tr><td style="padding:28px;font-family:Verdana,sans-serif;font-size:14px;line-height:23px;color:#333333;"><span style="font-size:24px;line-height:32px;">Time for a new phone?</span><br /><br />Good news, Sam. You can upgrade 60 days early, and we'll pay off what's left on your plan. New phones start at &pound;19 a month with nothing up front, and we'll give you up to &pound;180 for your old one.<br /><br /><a href="https://mail.chirrup.example/r/upg" style="color:#ff5a5f;font-weight:bold;">See your upgrade offers</a></td></tr>`,
        `Subject to a credit check. 24 month plan. Trade-in value depends on model and condition. <a href="https://mail.chirrup.example/r/stop">Stop marketing emails</a>`,
      ),
    },
    expect: { box: 'promos', codes: [], store: 'Chirrup Mobile' },
  },

  {
    name: 'hearthguard-new-customer-quote-offer',
    email: {
      fromName: 'Hearthguard Insurance',
      fromAddress: 'quotes@hearthguard.example',
      subject: 'Home insurance, minus 15%',
      receivedAt: '2027-02-01T09:00:00Z',
      html: campaign(
        'It takes about four minutes.',
        `<tr><td style="padding:22px 28px;border-top:6px solid #274b8f;font-family:Arial,sans-serif;font-size:20px;color:#274b8f;"><b>Hearthguard</b></td></tr>
<tr><td style="padding:0 28px 26px;font-family:Arial,sans-serif;font-size:15px;line-height:24px;color:#333333;">Your boiler, your bike, that one good rug. Get a quote before the end of the month and take 15% off a new home policy.<br /><br />Enter offer code <b>HEARTH15</b> on the quote page.<br /><br /><a href="https://hearthguard.example/home/quote" style="background:#274b8f;color:#ffffff;padding:11px 24px;text-decoration:none;">Get a quote</a></td></tr>`,
        `New customers only. Offer ends 28/02/2027. Minimum premium &pound;60. You asked us to email you when we had an offer. <a href="https://hearthguard.example/unsubscribe">Unsubscribe</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['HEARTH15'],
      headlines: { HEARTH15: ['15%'] },
      expiresOn: { HEARTH15: '2027-02-28' },
      store: 'Hearthguard Insurance',
    },
  },

  {
    name: 'ironleaf-no-joining-fee',
    email: {
      fromName: 'Ironleaf Gyms',
      fromAddress: 'hello@ironleafgyms.example',
      subject: 'No resolutions. No joining fee.',
      receivedAt: '2027-01-04T06:30:00Z',
      text: `Morning,

We're not going to talk about January.

If you happen to fancy a gym with free parking and no mirrors in the changing room, join online by 31 Jan and skip the £25 joining fee. Your promo code is NOJOIN.

From £22.99 a month, cancel when you like.

https://ironleafgyms.example/join

Ironleaf Gyms
Unsubscribe: https://ironleafgyms.example/u/2217`,
    },
    expect: {
      box: 'promos',
      codes: ['NOJOIN'],
      headlines: { NOJOIN: ['joining fee'] },
      expiresOn: { NOJOIN: '2027-01-31' },
      store: 'Ironleaf Gyms',
    },
  },

  {
    name: 'wattle-refer-a-friend-own-code',
    email: {
      fromName: 'Wattle Energy',
      fromAddress: 'hello@wattle-energy.example',
      subject: 'You get £50. Your neighbour gets £50.',
      receivedAt: '2026-10-01T10:15:00Z',
      html: notice(
        'Wattle Energy',
        `<h1>Give &pound;50, get &pound;50</h1>
<p>Know someone who moans about their energy bill? Of course you do. When they switch to us with your code, you'll both get &pound;50 in credit.</p>
<table width="100%" cellpadding="0" cellspacing="0" role="presentation"><tr><td align="center" style="border: 1px solid #cccccc; padding: 14px;">Your referral code<br /><strong style="font-size: 22px;">WATTLE-SAM-8813</strong></td></tr></table>
<p><a href="https://wattle-energy.example/refer/share">Share it</a>. There's no limit on how many people you can invite.</p>`,
        `Credit is paid once their switch completes. <a href="https://wattle-energy.example/preferences">Email preferences</a>`,
      ),
    },
    expect: { box: 'promos', codes: [], store: 'Wattle Energy' },
    traps: ['WATTLE-SAM-8813'],
  },

  {
    name: 'printwick-two-codes-two-dates',
    email: {
      fromName: 'Printwick Photo',
      fromAddress: 'smile@printwick.example',
      subject: 'Half price photo books, and free delivery on the rest',
      receivedAt: '2026-12-03T12:00:00Z',
      html: campaign(
        'Grandparents are easy to buy for. This is why.',
        `<tr><td align="center" style="padding:24px;font-family:Arial,sans-serif;font-size:22px;color:#3c2a6b;">Printwick</td></tr>
<tr><td style="padding:0 28px 12px;"><table width="100%" border="0" cellspacing="0" cellpadding="0" bgcolor="#f1ecff"><tr><td style="padding:20px;font-family:Arial,sans-serif;font-size:15px;line-height:23px;color:#333333;"><b style="font-size:20px;">50% off photo books</b><br />Hardback, any size, up to 120 pages.<br />Code: <b>BOOK50</b> &nbsp; Ends 14 December</td></tr></table></td></tr>
<tr><td style="padding:0 28px 28px;"><table width="100%" border="0" cellspacing="0" cellpadding="0" bgcolor="#fff1ec"><tr><td style="padding:20px;font-family:Arial,sans-serif;font-size:15px;line-height:23px;color:#333333;"><b style="font-size:20px;">Free delivery on everything else</b><br />Mugs, calendars, that jigsaw of the dog.<br />Code: <b>POSTFREE</b> &nbsp; Ends 10 December</td></tr></table></td></tr>`,
        `One code per order. Last posting date for Christmas is 17 December. <a href="https://printwick.example/unsubscribe">Unsubscribe</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['BOOK50', 'POSTFREE'],
      headlines: { BOOK50: ['50%'], POSTFREE: ['free'] },
      expiresOn: { BOOK50: '2026-12-14', POSTFREE: '2026-12-10' },
      store: 'Printwick Photo',
    },
  },

  {
    name: 'streamhollow-come-back-no-code',
    email: {
      fromName: 'Streamhollow',
      fromAddress: 'info@mail.streamhollow.example',
      subject: 'Come back for £1.99 a month',
      receivedAt: '2026-04-21T17:00:00Z',
      html: drip(
        'You left before the good bit.',
        `${words('Three months for &pound;1.99 a month', 28)}
${words('You left halfway through series two of Saltmarsh. We&rsquo;re not saying it was a mistake. We&rsquo;re saying there&rsquo;s a series three now.')}
${button('https://streamhollow.example/return', 'Restart my membership')}`,
        `&pound;1.99 a month for 3 months, then &pound;8.99 a month until you cancel. For people who left before 1 March 2026. <a href="https://streamhollow.example/unsub">Unsubscribe</a>`,
      ),
    },
    expect: { box: 'promos', codes: [], store: 'Streamhollow' },
  },

  {
    name: 'wren-wheel-maker-writes-to-her-list',
    email: {
      fromName: 'Wren & Wheel Ceramics',
      fromAddress: 'hello@wrenandwheel.example',
      subject: 'shop update tonight, 7pm',
      receivedAt: '2026-10-15T16:00:00Z',
      text: `Hello lovely people,

The kiln has been kind this month. 40 mugs, 12 of the big serving bowls, and a handful of wonky seconds, all going up in the shop at 7pm tonight.

As you're on my newsletter you get 10% off with KILN10 till Sunday night. Please don't put it on the internet, I will run out of mugs.

wrenandwheel.example

Thank you for buying things made by a person,
Wren

You signed up for this at my shop or a market. To stop: wrenandwheel.example/unsubscribe`,
    },
    expect: {
      box: 'promos',
      codes: ['KILN10'],
      headlines: { KILN10: ['10%'] },
      expiresOn: { KILN10: '2026-10-18' },
      store: 'Wren & Wheel Ceramics',
    },
  },

  {
    name: 'moss-ember-quoted-printable-leftovers',
    email: {
      fromName: 'Moss & Ember Candles',
      fromAddress: 'wick@mossandember.example',
      subject: '15% off for spooky season',
      receivedAt: '2026-10-20T09:00:00Z',
      text: `Hi there,=20

It=E2=80=99s dark by six and we couldn=E2=80=99t be happier.=20

Take 15% off all candles until 31 October. Use code EMBER15=20
at the checkout. Candles start at =C2=A39.50.=20

Shop: https://mossandember.example/candles?utm_source=3Dnews&utm_medium=3Demail=20

Moss & Ember Candles=20
Unsubscribe: https://mossandember.example/unsubscribe?id=3D2217`,
    },
    expect: {
      box: 'promos',
      codes: ['EMBER15'],
      headlines: { EMBER15: ['15%'] },
      expiresOn: { EMBER15: '2026-10-31' },
      store: 'Moss & Ember Candles',
    },
  },

  {
    name: 'stitch-by-nell-long-tracking-links',
    email: {
      fromName: 'Stitch by Nell',
      fromAddress: 'nell@stitchbynell.example',
      subject: 'This weekend only: 20% off thread',
      receivedAt: '2026-02-06T11:00:00Z',
      text: `Stitch by Nell
( https://click.mail.stitchbynell.example/ls/click?upn=u001.RkV4nKQ2-2BvZ8TqB7hJ0sX1cYpL9mWd3EfGtUaNiOeRb5Vw6Cx_7HjQKz9M2PSALE4T8yBnVcX1LrDf0Gs )

20% OFF ALL THREAD, THIS WEEKEND ONLY

Every colour, every weight, including the fourteen greens. Type THREADS20 in the voucher box when you check out.

Shop thread
( https://click.mail.stitchbynell.example/ls/click?upn=u001.Zp7XkQ2-2FvN8bTqR4hJ9sW1cYmL0dGa3EfKtUiPoOeSn5Vx6Bz_2MjQRw8C4DISC0UNT9yHgVbX3LqTf1Es )

New patterns
( https://click.mail.stitchbynell.example/ls/click?upn=u001.Lm3BvQ8-2BxT5nRqW7hK2sJ4cYdP1fGa6EzHtUoCiNeMb9Vr0Xy_5NjQSk1F7H2yDgLbZ4WqPf3As )

------------------------------------------------------------
You are receiving this email because you opted in at stitchbynell.example.

Unsubscribe
( https://click.mail.stitchbynell.example/wf/unsubscribe?upn=u001.Qw9ErTy-2FuIoPaSdFgHjKlZxCvBnM1 )`,
    },
    expect: {
      box: 'promos',
      codes: ['THREADS20'],
      headlines: { THREADS20: ['20%'] },
      expiresOn: { THREADS20: '2026-02-08' },
      store: 'Stitch by Nell',
    },
    traps: ['DISC0UNT9yHgVbX3LqTf1Es'],
  },

  {
    name: 'tiny-print-room-one-line',
    email: {
      fromName: 'The Tiny Print Room',
      fromAddress: 'post@tinyprintroom.example',
      subject: 'Today only',
      receivedAt: '2026-07-08T09:00:00Z',
      text: '20% off all prints today with code QUICK20. tinyprintroom.example (unsubscribe: tinyprintroom.example/bye)',
    },
    expect: {
      box: 'promos',
      codes: ['QUICK20'],
      headlines: { QUICK20: ['20%'] },
      expiresOn: { QUICK20: '2026-07-08' },
      store: 'The Tiny Print Room',
    },
  },

  {
    name: 'cairn-clover-euro-and-dots-in-the-date',
    email: {
      fromName: 'Cairn & Clover',
      fromAddress: 'hello@cairnandclover.example',
      subject: 'A small thank you for a big year',
      receivedAt: '2026-12-29T10:00:00Z',
      html: flyer(
        '€10 to spend on wool and whatnot.',
        `${flyerText('<p>Dear friends,</p><p>You kept our little shop in Galway open for another year, so here is &euro;10 off any order over &euro;60.</p>')}
${flyerText('<table border="0" cellpadding="10" cellspacing="0" style="border:1px solid #2f6b4f;"><tbody><tr><td><strong>Voucher code</strong></td><td>CLOVER-10</td></tr><tr><td><strong>Valid until</strong></td><td>12.01.2027</td></tr></tbody></table>')}
${flyerText('<p>Go raibh maith agaibh,<br>Aoife</p>')}`,
        `Cairn &amp; Clover, Kiln Lane, Galway. <a href="https://cairnandclover.listmail.example/unsub">Unsubscribe</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['CLOVER-10'],
      headlines: { 'CLOVER-10': ['€10', '€60'] },
      expiresOn: { 'CLOVER-10': '2027-01-12' },
      store: 'Cairn & Clover',
    },
  },

  {
    name: 'big-rons-beds-all-in-capitals',
    email: {
      fromName: "Big Ron's Beds",
      fromAddress: 'ron@bigronsbeds.example',
      subject: 'EVERYTHING MUST GO',
      receivedAt: '2026-01-22T08:00:00Z',
      html: `<html><body bgcolor="yellow"><center><font face="Arial Black" color="red" size="7">EVERYTHING MUST GO!!!</font><br>
<font face="Arial" size="5"><b>UP TO 60% OFF MATTRESSES, DIVANS AND HEADBOARDS</b></font><br><br>
<table border="4" bordercolor="red" cellpadding="12" bgcolor="white"><tr><td align="center"><font face="Arial" size="4"><b>EXTRA 5% OFF ONLINE<br>USE CODE CLEAROUT AT CHECKOUT<br>ENDS SUNDAY</b></font></td></tr></table><br>
<font face="Arial" size="3">FREE DELIVERY WITHIN 20 MILES. OLD BED TAKEN AWAY. ASK FOR RON.<br><a href="http://bigronsbeds.example/">BIGRONSBEDS.EXAMPLE</a> OR CALL 01632 960 977<br><br>
<font size="1">UNIT 9 CANAL ESTATE, DUNMARSH. TO STOP GETTING OUR EMAILS <a href="http://bigronsbeds.example/stop.asp">CLICK HERE</a></font></font></center></body></html>`,
    },
    expect: {
      box: 'promos',
      codes: ['CLEAROUT'],
      headlines: { CLEAROUT: ['5%'] },
      expiresOn: { CLEAROUT: '2026-01-25' },
      store: "Big Ron's Beds",
    },
  },

  {
    name: 'fieldmoor-invisible-character-inside-the-code',
    email: {
      fromName: 'Fieldmoor',
      fromAddress: 'updates@fieldmoor.example',
      subject: 'Winter layers, 25% off',
      receivedAt: '2027-01-08T08:00:00Z',
      html: drip(
        'Base layers, mid layers, silly hats.',
        `${words('25% off winter layers', 28)}
${words('Base layers, mid layers, and hats that make you look like a boiled egg.')}
${words('<span style="border:2px dashed #28342b;padding:10px 22px;font-size:20px;">WINTER&zwnj;25</span>')}
${words('Type it in at checkout, or say it to a human at the till. Until Monday.', 14)}
${button('https://fieldmoor.example/layers', 'Layer up')}`,
        `Full price winter layers only. <a href="https://fieldmoor.example/email-stop">Unsubscribe</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['WINTER25'],
      headlines: { WINTER25: ['25%'] },
      expiresOn: { WINTER25: '2027-01-11' },
      store: 'Fieldmoor',
    },
  },
];
