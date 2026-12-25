// Friends, family, work, school, council, health: people writing to a person, and codes they pass on.

import { flyer, flyerText, notice, typedInOutlook, typedInWord } from './markup.ts';
import type { Sample } from './types.ts';

export const inboxPeople: Sample[] = [
  {
    name: 'jess-shares-a-candle-code',
    email: {
      fromName: 'Jess Tolliver',
      fromAddress: 'jess.tolliver@gmail.example',
      subject: 'that candle',
      receivedAt: '2026-10-27T20:05:00Z',
      text: `it was moss & ember!! the fig one. smells like a holiday i can't afford

if you order one put JESS20 in, it's 20% off, think it runs out friday

also are we still on for saturday x`,
    },
    expect: {
      box: 'inbox',
      codes: ['JESS20'],
      headlines: { JESS20: ['20%'] },
      expiresOn: { JESS20: '2026-10-30' },
    },
  },

  {
    name: 'dan-forwards-a-shop-email',
    email: {
      fromName: 'Dan Abara',
      fromAddress: 'danabara@outlook.example',
      subject: 'Fw: 25% off tents, bags and stoves',
      receivedAt: '2026-05-21T18:30:00Z',
      html: typedInOutlook(`<div class="elementToProof" style="font-family: Aptos, Calibri, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);">Didn't you say your tent leaks? This is the shop I meant.</div>
<div id="appendonsend"></div>
<hr style="display:inline-block;width:98%" tabindex="-1">
<div id="divRplyFwdMsg" dir="ltr"><font face="Calibri, sans-serif" style="font-size:11pt" color="#000000"><b>From:</b> Fieldmoor &lt;updates@fieldmoor.example&gt;<br><b>Sent:</b> 21 May 2026 08:02<br><b>To:</b> danabara@outlook.example &lt;danabara@outlook.example&gt;<br><b>Subject:</b> 25% off tents, bags and stoves</font><div>&nbsp;</div></div>
<div><table width="600" align="center" cellpadding="0" cellspacing="0"><tbody><tr><td align="center" bgcolor="#28342b" style="padding:40px; color:#ffffff; font-family:Verdana,Arial,sans-serif; font-size:30px">25% off camping</td></tr><tr><td align="center" style="padding:24px; font-family:Verdana,Arial,sans-serif; font-size:14px">The long weekend forecast is... fine. Use TRAIL25 before Sunday 24 May ends and we'll take 25% off tents, bags and stoves.<br><br><a href="https://fieldmoor.example/camping">Shop camping</a></td></tr><tr><td style="font-size:11px; color:#777777; padding:16px">You signed up for updates. <a href="https://fieldmoor.example/email-stop">Unsubscribe</a></td></tr></tbody></table></div>`),
    },
    expect: {
      box: 'inbox',
      codes: ['TRAIL25'],
      headlines: { TRAIL25: ['25%'] },
      expiresOn: { TRAIL25: '2026-05-24' },
    },
  },

  {
    name: 'mum-forwards-from-her-phone',
    email: {
      fromName: 'Carol Whitlock',
      fromAddress: 'carol.whitlock@hotmail.example',
      subject: 'Fwd: A little something for Mother’s Day',
      receivedAt: '2026-03-09T08:12:00Z',
      text: `No pressure!! Mum xx

Sent from my phone

Begin forwarded message:

> From: Greenhollow Garden Centre <news@greenhollow.example>
> Date: 9 March 2026 at 06:45:10 GMT
> To: carol.whitlock@hotmail.example
> Subject: A little something for Mother's Day
>
> Hydrangeas, hanging baskets, or a voucher and a slice of cake.
>
> £10 off when you spend £50 with code MUM10. Until 15/03/2026.
>
> Greenhollow Garden Centre, Long Lane, Dunmarsh DM7 2LP
> Unsubscribe from this list: https://greenhollow.listmail.example/unsubscribe?u=1b7`,
    },
    expect: {
      box: 'inbox',
      codes: ['MUM10'],
      headlines: { MUM10: ['£10', '£50'] },
      expiresOn: { MUM10: '2026-03-15' },
    },
    traps: ['DM7 2LP'],
  },

  {
    name: 'colleague-shares-a-lunch-discount',
    email: {
      fromName: 'Kofi Mensah-Hale',
      fromAddress: 'kofi@larkspurdesign.example',
      subject: 'Re: lunch',
      receivedAt: '2026-09-08T10:44:00Z',
      html: typedInOutlook(`<div class="elementToProof" style="font-family: Calibri, sans-serif; font-size: 11pt;">The deli downstairs does 10% off for our building, you just put TOWER10 in when you order ahead. The falafel one is the one to get.</div>
<div style="font-family: Calibri, sans-serif; font-size: 11pt;"><br></div>
<div style="font-family: Calibri, sans-serif; font-size: 11pt;">Kofi</div>
<div style="font-family: Calibri, sans-serif; font-size: 9pt; color: rgb(120, 120, 120);">Kofi Mensah-Hale | Studio Manager | Larkspur Design | Floor 4, Weir Tower, WX1 4AA</div>
<hr style="display:inline-block;width:98%" tabindex="-1"><div id="divRplyFwdMsg" dir="ltr"><font face="Calibri, sans-serif" style="font-size:11pt"><b>From:</b> Sam Whitlock<br><b>Sent:</b> Tuesday, September 8, 2026 11:41<br><b>Subject:</b> lunch</font></div>
<div>Anywhere good round here that isn't a meal deal?</div>`),
    },
    expect: {
      box: 'inbox',
      codes: ['TOWER10'],
      headlines: { TOWER10: ['10%'] },
      expiresOn: { TOWER10: null },
    },
    traps: ['WX1 4AA'],
  },

  {
    name: 'maker-replies-by-hand-with-a-code',
    email: {
      fromName: 'Wren',
      fromAddress: 'hello@wrenandwheel.example',
      subject: 'Re: broken mug :(',
      receivedAt: '2026-11-05T09:21:00Z',
      text: `Oh no, I'm so sorry! That one clearly lost a fight with the courier.

I've made you a code for a free replacement: SAMSMUG. Put any mug in your basket, type it in and it'll take the price and the postage off. It only works for you.

No need to send the bits back. They make good drainage in plant pots.

Wren

On 4 Nov 2026, at 21:50, Sam Whitlock wrote:
> Hi, my order #1048 came today but one of the mugs is in about nine pieces.`,
    },
    expect: {
      box: 'inbox',
      codes: ['SAMSMUG'],
      headlines: { SAMSMUG: ['free'] },
      expiresOn: { SAMSMUG: null },
    },
    traps: ['#1048'],
  },

  {
    name: 'school-newsletter-with-uniform-code',
    email: {
      fromName: "St Aldric's Primary School",
      fromAddress: 'office@staldrics-primary.example',
      subject: 'Newsletter 36: last week of term',
      receivedAt: '2026-07-10T14:30:00Z',
      html: typedInWord(`<p class="MsoNormal"><b><span style="font-size:16.0pt">St Aldric&#8217;s Primary School<o:p></o:p></span></b></p>
<p class="MsoNormal">Newsletter 36, Friday 10 July 2026<o:p></o:p></p>
<p class="MsoNormal"><o:p>&nbsp;</o:p></p>
<p class="MsoNormal"><b>Sports day</b><o:p></o:p></p>
<p class="MsoNormal">Thank you to everyone who came, and to Mr Bello for running the parents&#8217; race in a suit.<o:p></o:p></p>
<p class="MsoNormal"><o:p>&nbsp;</o:p></p>
<p class="MsoNormal"><b>Uniform for September</b><o:p></o:p></p>
<p class="MsoNormal">Hopper&#8217;s Schoolwear is giving our families 15% off jumpers and PE kit until 31 August. Order on their website with the code STALDRIC15.<o:p></o:p></p>
<p class="MsoNormal"><o:p>&nbsp;</o:p></p>
<p class="MsoNormal"><b>Dates</b><o:p></o:p></p>
<table class="MsoNormalTable" border="1" cellspacing="0" cellpadding="0" style="border-collapse:collapse"><tr><td style="padding:0cm 5.4pt"><p class="MsoNormal">Tues 14 July<o:p></o:p></p></td><td style="padding:0cm 5.4pt"><p class="MsoNormal">Year 6 leavers&#8217; assembly, 2pm<o:p></o:p></p></td></tr><tr><td style="padding:0cm 5.4pt"><p class="MsoNormal">Fri 17 July<o:p></o:p></p></td><td style="padding:0cm 5.4pt"><p class="MsoNormal">Last day, school closes at 1.30pm<o:p></o:p></p></td></tr></table>`),
    },
    expect: {
      box: 'inbox',
      codes: ['STALDRIC15'],
      headlines: { STALDRIC15: ['15%'] },
      expiresOn: { STALDRIC15: '2026-08-31' },
    },
  },

  {
    name: 'council-bulletin-with-swim-code',
    email: {
      fromName: 'Wexcombe Borough Council',
      fromAddress: 'news@wexcombe-council.example',
      subject: 'Your Wexcombe: bin changes, roadworks and summer activities',
      receivedAt: '2026-07-20T09:00:00Z',
      html: flyer(
        'What’s happening near you this fortnight.',
        `${flyerText('<h2>Bin collections</h2><p>From Monday 3 August, garden waste moves to fortnightly. Your new calendar is on our website: search with your postcode.</p>')}
${flyerText('<h2>Weir Street roadworks</h2><p>The gas mains work will finish on 7 August. Buses 4 and 17 stop on Corn Street until then.</p>')}
${flyerText('<h2>Swim for &pound;1</h2><p>Under 16s can swim for &pound;1 at Dunmarsh Baths. Book online with code SWIM4ONE by Sunday 2 August.</p>')}`,
        `Wexcombe Borough Council, Civic Centre, WX1 1AA. You asked for our residents&#39; bulletin. <a href="https://wexcombe-council.example/bulletin/stop">Unsubscribe</a>`,
      ),
    },
    expect: {
      box: 'inbox',
      codes: ['SWIM4ONE'],
      headlines: { SWIM4ONE: ['£1'] },
      expiresOn: { SWIM4ONE: '2026-08-02' },
      store: 'Wexcombe Borough Council',
    },
    traps: ['WX1 1AA'],
  },

  {
    name: 'friend-sends-new-address-and-door-code',
    email: {
      fromName: 'Tom Penhallow',
      fromAddress: 'tompenhallow@icloud.example',
      subject: 'new place!',
      receivedAt: '2026-04-17T16:58:00Z',
      text: `We're in! Boxes everywhere, no idea where the kettle is.

Flat 9, Mercer Works, Dunmarsh DM4 2RT. The street door code is C4471, then second floor.

Come Sunday if you like. Bring a kettle.

T`,
    },
    expect: { box: 'inbox', codes: [] },
    traps: ['DM4 2RT', 'C4471'],
  },

  {
    name: 'wedding-invitation-dress-code',
    email: {
      fromName: 'Ines and Marcus',
      fromAddress: 'inesandmarcus@gmail.example',
      subject: 'You’re invited! Saturday 5 September',
      receivedAt: '2026-05-10T12:00:00Z',
      html: `<html><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"></head><body style="background:#fbf7f0"><div style="max-width:520px;margin:0 auto;text-align:center;font-family:Georgia,serif;color:#4a4036"><p style="font-size:32px">Ines &amp; Marcus</p><p>are getting married, and would love you to be there</p><p><b>Saturday 5 September 2026, 1pm</b><br>The Old Mill Inn, Saltmere</p><p>Dress code: GARDEN PARTY. Flat shoes, trust us, it's a field.</p><p>Let us know by 1 July, and tell us if you don't eat something.</p><p><a href="https://inesandmarcus.example/rsvp">RSVP here</a></p></div></body></html>`,
    },
    expect: { box: 'inbox', codes: [] },
    traps: ['GARDEN PARTY'],
  },

  {
    name: 'work-code-review-and-code-freeze',
    email: {
      fromName: 'Priya Raman',
      fromAddress: 'priya.raman@larkspurdesign.example',
      subject: 'Code freeze from Thursday',
      receivedAt: '2026-11-23T10:05:00Z',
      html: typedInOutlook(`<div style="font-family: Calibri, sans-serif; font-size: 11pt;">Hi both,</div>
<div style="font-family: Calibri, sans-serif; font-size: 11pt;"><br></div>
<div style="font-family: Calibri, sans-serif; font-size: 11pt;">The client goes into their code freeze at 5pm on Thursday because of Black Friday, so anything on PRJ-4471 needs to have been through code review by Wednesday lunchtime. The discount field on the checkout page is still open, Sam, can you take that one?</div>
<div style="font-family: Calibri, sans-serif; font-size: 11pt;"><br></div>
<div style="font-family: Calibri, sans-serif; font-size: 11pt;">Please book your time to cost code LD-0092.</div>
<div style="font-family: Calibri, sans-serif; font-size: 11pt;"><br></div>
<div style="font-family: Calibri, sans-serif; font-size: 11pt;">P</div>`),
    },
    expect: { box: 'inbox', codes: [] },
    traps: ['PRJ-4471', 'LD-0092'],
  },

  {
    name: 'school-app-parent-code',
    email: {
      fromName: 'Hollin Park Academy',
      fromAddress: 'admin@hollinpark-academy.example',
      subject: 'Your code for the parents’ app',
      receivedAt: '2026-09-04T13:15:00Z',
      html: notice(
        'Hollin Park Academy',
        `<p>Dear parent or carer,</p>
<p>We've moved homework, reports and dinner money into one app. To link your child, download Classgate and enter this code when it asks:</p>
<p style="font-size: 24px;"><strong>7HQ2KX</strong></p>
<p>The code is only for your family and runs out on 30 September. If you have more than one child here you'll get an email for each.</p>`,
        `Hollin Park Academy, reception 01632 960 555`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'Hollin Park Academy' },
    traps: ['7HQ2KX'],
  },

  {
    name: 'pharmacy-prescription-ready',
    email: {
      fromName: 'Weir Street Pharmacy',
      fromAddress: 'ready@weirstreetpharmacy.example',
      subject: 'Your prescription is ready',
      receivedAt: '2026-01-08T15:40:00Z',
      text: `Your prescription is ready to collect from Weir Street Pharmacy. We're open until 6.30pm today.

If we're shut, use the collection machine by the door. Your PIN is 2207-88 and it works until Sunday.

If someone else is collecting for you, they'll need your name and postcode.`,
    },
    expect: { box: 'inbox', codes: [], store: 'Weir Street Pharmacy' },
    traps: ['2207-88'],
  },

  {
    name: 'library-reservation-waiting',
    email: {
      fromName: 'Dunmarsh Libraries',
      fromAddress: 'libraries@dunmarsh-council.example',
      subject: 'A book you reserved is waiting',
      receivedAt: '2026-02-27T11:00:00Z',
      text: `Dear SAM WHITLOCK,

The following item is ready to collect from DUNMARSH CENTRAL:

Title: The salt road
Item: C0448172209
Collect by: 13/03/2026

Your library card number ends 7718. Please bring your card.

Dunmarsh Libraries`,
    },
    expect: { box: 'inbox', codes: [], store: 'Dunmarsh Libraries' },
    traps: ['C0448172209'],
  },

  {
    name: 'council-tax-bill',
    email: {
      fromName: 'Dunmarsh District Council',
      fromAddress: 'counciltax@dunmarsh-council.example',
      subject: 'Your council tax bill for 2026/27',
      receivedAt: '2026-03-12T07:00:00Z',
      html: notice(
        'Dunmarsh District Council',
        `<h1>Your council tax bill is ready</h1>
<p>Account reference: 7702118430<br />Property: Flat 3, 22 Hopper Road, DM2 6TS, band B<br />Amount for the year: &pound;1,488.20</p>
<p>You pay by Direct Debit, so your first instalment of &pound;148.20 will be taken on 1 April 2026.</p>
<p>If you live alone you may be able to get 25% off. <a href="https://dunmarsh-council.example/council-tax/discounts">Check whether you can get a discount</a>.</p>`,
        `Dunmarsh District Council, Town Hall, High Row`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'Dunmarsh District Council' },
    traps: ['7702118430', 'DM2 6TS'],
  },

  {
    name: 'landlord-key-safe-code',
    email: {
      fromName: 'Geoff Birtles',
      fromAddress: 'geoff.birtles@btmail.example',
      subject: 'boiler man weds',
      receivedAt: '2026-10-19T17:36:00Z',
      text: `Sam

Boiler service Weds between 9 and 1. If your out he can use the key safe, code is 5519X. Let me know if that's a problem

Rent is going up to £740 from Jan I'll send a letter

Geoff`,
    },
    expect: { box: 'inbox', codes: [] },
    traps: ['5519X'],
  },

  {
    name: 'work-new-code-of-conduct',
    email: {
      fromName: 'Larkspur Design People Team',
      fromAddress: 'people@larkspurdesign.example',
      subject: 'Please read: updated Code of Conduct',
      receivedAt: '2027-01-11T09:00:00Z',
      html: typedInWord(`<p class="MsoNormal">Hello everyone,<o:p></o:p></p>
<p class="MsoNormal"><o:p>&nbsp;</o:p></p>
<p class="MsoNormal">We&#8217;ve updated our Code of Conduct (document HR-014, version 6). The main change is a clearer section on gifts: anything worth more than &pound;25 from a supplier needs to be declared, and staff discount from clients is for you, not your friends.<o:p></o:p></p>
<p class="MsoNormal"><o:p>&nbsp;</o:p></p>
<p class="MsoNormal">Please read it and tick the box in the staff portal by Friday 22 January.<o:p></o:p></p>
<p class="MsoNormal"><o:p>&nbsp;</o:p></p>
<p class="MsoNormal">Thank you,<br>Moira<o:p></o:p></p>`),
    },
    expect: { box: 'inbox', codes: [] },
    traps: ['HR-014', 'Code of Conduct'],
  },

  {
    name: 'friend-about-the-weekend',
    email: {
      fromName: 'Jess Tolliver',
      fromAddress: 'jess.tolliver@gmail.example',
      subject: 'saturday',
      receivedAt: '2026-10-29T21:14:00Z',
      text: `12.50 train? then lunch at that place with the offers board, they had 2 for 1 on pies last time

bring a coat, it's going to be horrible

j x`,
    },
    expect: { box: 'inbox', codes: [] },
  },
];
