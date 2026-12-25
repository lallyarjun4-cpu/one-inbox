// Bookings, tickets, trips, appointments and meetings, and the reminders about them.

import { campaign, fromPlainText, notice, typedInWord } from './markup.ts';
import type { Sample } from './types.ts';

export const inboxBookings: Sample[] = [
  {
    name: 'harbourline-booking-with-spa-code',
    email: {
      fromName: 'Harbourline Hotels',
      fromAddress: 'reservations@mail.harbourline.example',
      subject: 'Booking confirmed: Saltmere, 2 nights',
      receivedAt: '2027-02-02T20:14:00Z',
      html: campaign(
        'We’re looking forward to seeing you.',
        `<tr><td style="padding:26px 40px 8px;font-family:Georgia,serif;font-size:26px;color:#22404f;">Your stay is booked</td></tr>
<tr><td style="padding:0 40px 18px;"><table width="100%" border="0" cellspacing="0" cellpadding="7" style="font-family:Arial,sans-serif;font-size:14px;color:#22404f;border:1px solid #cfdadf;"><tr><td>Booking reference</td><td><b>HB-77421K</b></td></tr><tr><td>Hotel</td><td>Harbourline Saltmere, Quay Road, SM4 1HB</td></tr><tr><td>Check in</td><td>Friday 19 March 2027, from 3pm</td></tr><tr><td>Check out</td><td>Sunday 21 March 2027, by 11am</td></tr><tr><td>To pay at the hotel</td><td>&pound;268.00</td></tr></table></td></tr>
<tr><td style="padding:0 40px 30px;font-family:Georgia,serif;font-size:15px;line-height:24px;color:#22404f;"><b>While you're here</b><br />The spa is open until 9pm. Book a treatment before you arrive and SPA10 takes 10% off.</td></tr>`,
        `Free cancellation until 6pm on 17 March 2027. <a href="https://mail.harbourline.example/b/HB-77421K">Change or cancel your booking</a>`,
      ),
    },
    expect: {
      box: 'inbox',
      codes: ['SPA10'],
      headlines: { SPA10: ['10%'] },
      store: 'Harbourline Hotels',
    },
    traps: ['HB-77421K', 'SM4 1HB'],
  },

  {
    name: 'gaslight-tickets-with-popcorn-code',
    email: {
      fromName: 'Gaslight Cinemas',
      fromAddress: 'tickets@gaslightcinemas.example',
      subject: 'Your tickets: The Ninth Vault',
      receivedAt: '2026-02-21T14:09:00Z',
      html: notice(
        'GASLIGHT',
        `<h1>The Ninth Vault (12A)</h1>
<table width="100%" cellpadding="6" cellspacing="0" role="presentation"><tr><td>When</td><td>Saturday 21 February, 7.45pm</td></tr><tr><td>Where</td><td>Wexcombe, Screen 3</td></tr><tr><td>Seats</td><td>F14, F15</td></tr><tr><td>Booking</td><td>GL-20418</td></tr></table>
<p style="text-align: center;"><img src="https://gaslightcinemas.example/qr/GL-20418.png" width="160" height="160" alt="Ticket barcode" /></p>
<p>Scan this at the door. Trailers run for about 20 minutes.</p>
<p>P.S. Flash the code POPUPGRADE at the kiosk and we'll turn your regular popcorn into a large for free.</p>`,
        `Gaslight Cinemas, 5 Lamp Street, Wexcombe`,
      ),
    },
    expect: {
      box: 'inbox',
      codes: ['POPUPGRADE'],
      headlines: { POPUPGRADE: ['free'] },
      store: 'Gaslight Cinemas',
    },
    traps: ['GL-20418', 'F14'],
  },

  {
    name: 'railhop-tickets-with-next-trip-code',
    email: {
      fromName: 'RailHop',
      fromAddress: 'tickets@railhop.example',
      subject: 'Your tickets to Saltmere',
      receivedAt: '2027-03-29T08:40:00Z',
      text: `Hi Sam,

You're booked.

Wexcombe to Saltmere
Friday 2 April 2027, 09:12, arrives 11:47
Coach C, seat 41A
1 adult, Advance Single, £18.40

Collection reference: TKQ4R7ZP
Type it into any station ticket machine with the card you paid with.

Going somewhere else soon? RAIL10 takes 10% off your next trip until 30 April.

RailHop
Booking number 9920418`,
    },
    expect: {
      box: 'inbox',
      codes: ['RAIL10'],
      headlines: { RAIL10: ['10%'] },
      expiresOn: { RAIL10: '2027-04-30' },
      store: 'RailHop',
    },
    traps: ['TKQ4R7ZP', '9920418'],
  },

  {
    name: 'theatre-tickets-with-dinner-code',
    email: {
      fromName: 'Wexcombe Playhouse',
      fromAddress: 'boxoffice@wexcombeplayhouse.example',
      subject: 'Your booking for “The Lighthouse Keeper’s Wife”',
      receivedAt: '2026-10-02T12:26:00Z',
      html: campaign(
        'Order VT-118842. Doors open at 6.30pm.',
        `<tr><td bgcolor="#5a1020" style="padding:18px 28px;font-family:Georgia,serif;font-size:22px;color:#ffffff;">Wexcombe Playhouse</td></tr>
<tr><td style="padding:24px 28px;font-family:Georgia,serif;font-size:15px;line-height:24px;color:#333333;">Dear Sam Whitlock,<br /><br />Thank you for booking. Your e-tickets are attached.<br /><br /><b>The Lighthouse Keeper's Wife</b><br />Thursday 15 October 2026, 7.30pm<br />Stalls, row K, seats 7 and 8<br />Order number VT-118842<br />&pound;56.00 paid<br /><br />Eating first? The Copper Ladle next door gives our audiences 20% off its early menu. Quote CURTAIN20 when you book your table.</td></tr>`,
        `Latecomers may have to wait for a break in the performance. Box office 01632 960 480`,
      ),
    },
    expect: {
      box: 'inbox',
      codes: ['CURTAIN20'],
      headlines: { CURTAIN20: ['20%'] },
      store: 'Wexcombe Playhouse',
    },
    traps: ['VT-118842'],
  },

  {
    name: 'skylark-itinerary-with-lounge-code',
    email: {
      fromName: 'Skylark Airways',
      fromAddress: 'bookings@skylarkairways.example',
      subject: 'Itinerary K7QX2M: Lisbon, 14 May',
      receivedAt: '2026-04-02T21:31:00Z',
      html: campaign(
        'Keep this email. You’ll need your booking reference to check in.',
        `<tr><td bgcolor="#0b3c7d" style="padding:18px 28px;font-family:Arial,sans-serif;font-size:20px;color:#ffffff;">Skylark Airways</td></tr>
<tr><td style="padding:22px 28px;font-family:Arial,sans-serif;font-size:15px;color:#222222;">Booking reference <b style="font-size:24px;">K7QX2M</b></td></tr>
<tr><td style="padding:0 28px 18px;"><table width="100%" border="1" bordercolor="#dddddd" cellspacing="0" cellpadding="8" style="font-family:Arial,sans-serif;font-size:13px;color:#222222;"><tr><td>Out</td><td>SK4417</td><td>Thu 14 May 2026</td><td>06:55 to 09:50</td></tr><tr><td>Back</td><td>SK4418</td><td>Mon 18 May 2026</td><td>20:15 to 23:05</td></tr></table></td></tr>
<tr><td style="padding:0 28px 26px;font-family:Arial,sans-serif;font-size:14px;line-height:21px;color:#222222;">Passenger: WHITLOCK/SAM<br />Total paid: &pound;112.96<br /><br />Early flight? Lounge entry is 15% off when you book online with LOUNGE15.</td></tr>`,
        `Online check-in opens 48 hours before departure. Skylark Airways Ltd`,
      ),
    },
    expect: {
      box: 'inbox',
      codes: ['LOUNGE15'],
      headlines: { LOUNGE15: ['15%'] },
      store: 'Skylark Airways',
    },
    traps: ['K7QX2M', 'SK4417', 'SK4418'],
  },

  {
    name: 'meridia-check-in-is-open',
    email: {
      fromName: 'Meridia Air',
      fromAddress: 'checkin@meridia-air.example',
      subject: 'Check in now for ME218 to Palermo',
      receivedAt: '2026-10-09T05:30:00Z',
      html: campaign(
        'You fly tomorrow.',
        `<tr><td style="padding:22px 28px;font-family:Tahoma,Arial,sans-serif;font-size:20px;color:#7a1450;">meridia</td></tr>
<tr><td style="padding:0 28px 20px;font-family:Tahoma,Arial,sans-serif;font-size:15px;line-height:23px;color:#333333;">Hi Sam, check-in is open for ME218, Saturday 10 October at 11:25.<br /><br />Booking code: <b>R2D8LP</b><br />Bags: 1 cabin bag, 1 checked (23kg)<br /><br /><a href="https://meridia-air.example/checkin?pnr=R2D8LP">Check in</a></td></tr>`,
        `Bag drop closes 45 minutes before departure. Terminal 2.`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'Meridia Air' },
    traps: ['ME218', 'R2D8LP'],
  },

  {
    name: 'old-mill-inn-door-code-and-wifi',
    email: {
      fromName: 'The Old Mill Inn',
      fromAddress: 'stay@oldmillinn.example',
      subject: 'For your arrival tomorrow',
      receivedAt: '2026-05-28T15:00:00Z',
      text: `Hello Sam,

We're looking forward to having you both tomorrow. The bar shuts at 11, so if you're later than that, let yourselves in:

Front door code: 4491#
Room: 6 (top of the stairs, mind your head)
Wifi password: millwheel22

Breakfast is 8 to 10. Tell us tonight if you'd like kippers.

Safe travels,
Bea and Col`,
    },
    expect: { box: 'inbox', codes: [], store: 'The Old Mill Inn' },
    traps: ['4491#', 'millwheel22'],
  },

  {
    name: 'riverbank-dental-reminder',
    email: {
      fromName: 'Riverbank Dental',
      fromAddress: 'reception@riverbankdental.example',
      subject: 'Appointment reminder',
      receivedAt: '2026-02-16T09:00:00Z',
      text: `Dear Sam Whitlock, this is a reminder of your check-up with Dr Osei on Thursday 19 February at 08:50.

If you can't make it, please ring 01632 960 233 at least 24 hours before. We charge £25 for missed appointments.

Patient number 118204
Riverbank Dental, 2 Mill Bank, Wexcombe WX2 3RB`,
    },
    expect: { box: 'inbox', codes: [], store: 'Riverbank Dental' },
    traps: ['118204', 'WX2 3RB'],
  },

  {
    name: 'elm-grove-surgery-blood-test',
    email: {
      fromName: 'Elm Grove Surgery',
      fromAddress: 'noreply@elmgrovesurgery.example',
      subject: 'Your blood test is booked',
      receivedAt: '2026-09-03T10:35:00Z',
      html: fromPlainText(`Dear Sam,

Your appointment is with the practice nurse on Wednesday 9 September at 9.10am.

Please don't eat anything after midnight. Water is fine. Bring the form with the barcode on it (form number BT 5520 118).

If you no longer need this appointment, cancel it so that someone else can have it: https://elmgrovesurgery.example/cancel/7f31

Elm Grove Surgery
This inbox is not monitored.`),
    },
    expect: { box: 'inbox', codes: [], store: 'Elm Grove Surgery' },
    traps: ['BT 5520 118'],
  },

  {
    name: 'halo-comb-hair-appointment',
    email: {
      fromName: 'Halo & Comb',
      fromAddress: 'bookings@haloandcomb.example',
      subject: 'See you Saturday, Sam',
      receivedAt: '2026-06-18T17:20:00Z',
      html: notice(
        'Halo &amp; Comb',
        `<h1>You're booked in</h1>
<p>Cut and finish with Dee<br />Saturday 20 June, 10.15am<br />&pound;38</p>
<p>Need to move it? You can <a href="https://haloandcomb.example/b/88f2">change your appointment online</a> up to 24 hours before.</p>`,
        `Halo &amp; Comb, 31 Corn Street, Dunmarsh`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'Halo & Comb' },
  },

  {
    name: 'garage-mot-booked',
    email: {
      fromName: 'Tolliver Motors',
      fromAddress: 'workshop@tollivermotors.example',
      subject: 'MOT booking WX19 KLP',
      receivedAt: '2026-08-19T08:55:00Z',
      text: `Hi Sam

Your car (WX19 KLP) is booked in for its MOT and a service on Tuesday 25 August. Drop it off between 8 and 9, keys through the letterbox if we're not open.

Job number 20771. MOT £54.85, service £165 plus parts.

Gary
Tolliver Motors`,
    },
    expect: { box: 'inbox', codes: [], store: 'Tolliver Motors' },
    traps: ['WX19 KLP', '20771'],
  },

  {
    name: 'online-meeting-invite-with-passcode',
    email: {
      fromName: 'Priya Raman',
      fromAddress: 'priya.raman@larkspurdesign.example',
      subject: 'Invitation: Q3 planning',
      receivedAt: '2026-07-01T09:12:00Z',
      html: typedInWord(`<p class="MsoNormal">Morning all, agenda to follow. Priya<o:p></o:p></p>
<p class="MsoNormal"><o:p>&nbsp;</o:p></p>
<div><div style="margin-bottom:6pt"><span style="font-size:18.0pt;font-family:&quot;Segoe UI&quot;,sans-serif;color:#252424">________________________________________________________________________________</span></div>
<p class="MsoNormal"><b><span style="font-size:18.0pt;font-family:&quot;Segoe UI&quot;,sans-serif;color:#252424">Online meeting</span></b></p>
<p class="MsoNormal"><a href="https://meet.larkspurdesign.example/j/38422190755?pwd=q7RtL2">Join the meeting now</a></p>
<p class="MsoNormal"><span style="font-size:10.0pt">Meeting ID: </span><span style="font-size:10.0pt">384 221 907 55</span></p>
<p class="MsoNormal"><span style="font-size:10.0pt">Passcode: </span><span style="font-size:10.0pt">q7RtL2</span></p>
<p class="MsoNormal">Tuesday 7 July 2026, 10:00 to 11:00</p></div>`),
    },
    expect: { box: 'inbox', codes: [] },
    traps: ['384 221 907 55', 'q7RtL2'],
  },

  {
    name: 'ironleaf-class-booked',
    email: {
      fromName: 'Ironleaf Gyms',
      fromAddress: 'bookings@ironleafgyms.example',
      subject: 'You’re in: Spin with Kofi, Weds 18:30',
      receivedAt: '2026-03-10T12:01:00Z',
      html: notice(
        'Ironleaf',
        `<h1>You're in</h1>
<p>Spin with Kofi<br />Wednesday 11 March, 18:30 to 19:15<br />Studio 2, bike 9</p>
<p>Can't make it? Cancel by 16:30 on the day so someone on the waiting list can have your bike. Miss three in a month and online booking is paused for a week.</p>
<p>Booking IL-5520-0311</p>`,
        `Ironleaf Gyms, Wexcombe`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'Ironleaf Gyms' },
    traps: ['IL-5520-0311'],
  },

  {
    name: 'stowaway-parking-booked-with-gate-code',
    email: {
      fromName: 'Stowaway Parking',
      fromAddress: 'bookings@stowawayparking.example',
      subject: 'Parking confirmed: SP-4471920',
      receivedAt: '2026-04-30T19:44:00Z',
      html: notice(
        'Stowaway Parking',
        `<h1>Your space is booked</h1>
<table width="100%" cellpadding="6" cellspacing="0" role="presentation"><tr><td>Reference</td><td>SP-4471920</td></tr><tr><td>Arrive</td><td>Thu 14 May 2026, 04:45</td></tr><tr><td>Leave</td><td>Mon 18 May 2026, 23:45</td></tr><tr><td>Car</td><td>WX19 KLP</td></tr><tr><td>Paid</td><td>&pound;41.60</td></tr></table>
<p>At the barrier, type gate code C2207. The bus to the terminal runs every 12 minutes.</p>
<p>For your sat nav: DM9 9ZX</p>`,
        `Lost? Ring the hut on 01632 960 909, day or night.`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'Stowaway Parking' },
    traps: ['SP-4471920', 'C2207', 'DM9 9ZX', 'WX19 KLP'],
  },

  {
    name: 'copper-ladle-table-booked-dress-code',
    email: {
      fromName: 'The Copper Ladle',
      fromAddress: 'table@copperladle.example',
      subject: 'Your table on New Year’s Eve',
      receivedAt: '2026-12-02T16:40:00Z',
      html: notice(
        'The Copper Ladle',
        `<h1>We'll see you on New Year's Eve</h1>
<p>Table for 4, Thursday 31 December, 7.30pm. Five courses, &pound;75 a head, &pound;100 deposit paid.</p>
<p>Dress code: smart, sparkles welcome.</p>
<p>Please tell us about allergies by 20 December. To cancel and get your deposit back, let us know by 17 December.</p>`,
        `The Copper Ladle, 12 Weir Street, Wexcombe`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'The Copper Ladle' },
    traps: ['Dress code'],
  },

  {
    name: 'palm-compass-balance-due',
    email: {
      fromName: 'Palm & Compass Holidays',
      fromAddress: 'bookings@palmandcompass.example',
      subject: 'Your holiday balance is due',
      receivedAt: '2027-04-12T10:00:00Z',
      html: notice(
        'Palm &amp; Compass Holidays',
        `<h1>12 weeks to go</h1>
<p>Booking PC-884120, Corfu, 5 to 12 July 2027, 2 adults.</p>
<p>The balance of &pound;1,184.00 is due by Monday 26 April 2027. Pay online with your booking number and surname, or call us.</p>
<p>If we haven't heard from you by then we may have to cancel the booking and keep your deposit.</p>`,
        `Financially protected, licence number 11874`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'Palm & Compass Holidays' },
    traps: ['PC-884120', '11874'],
  },

  {
    name: 'blueheron-gate-change-us',
    email: {
      fromName: 'BlueHeron Air',
      fromAddress: 'alerts@blueheronair.example',
      subject: 'Gate change: BH 2214 to Denver',
      receivedAt: '2026-11-25T19:06:00Z',
      text: 'BlueHeron flight BH 2214 to Denver now departs from Gate C31 at 2:55 PM. Confirmation code QX7LMN. Boarding starts at 2:20 PM.',
    },
    expect: { box: 'inbox', codes: [], store: 'BlueHeron Air' },
    traps: ['BH 2214', 'QX7LMN', 'C31'],
  },

  {
    name: 'vet-booster-reminder',
    email: {
      fromName: 'Hedgerow Vets',
      fromAddress: 'hello@hedgerowvets.example',
      subject: 'Biscuit is due a booster',
      receivedAt: '2026-05-05T08:30:00Z',
      html: notice(
        'Hedgerow Vets',
        `<h1>Time for Biscuit's booster</h1>
<p>Dear Sam,</p>
<p>Our records show that Biscuit's yearly vaccination is due on 21 May. If it's more than three months late she'll have to start the course again.</p>
<p>Ring us on 01632 960 757 or <a href="https://hedgerowvets.example/book">book a time online</a>. The booster is &pound;49 and includes a full health check.</p>`,
        `Hedgerow Vets, 8 Green Lane, Dunmarsh`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'Hedgerow Vets' },
  },
];
