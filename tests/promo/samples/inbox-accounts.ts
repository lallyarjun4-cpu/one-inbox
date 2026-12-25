// Security codes, sign-ins, bills, banks, renewals and changes to an account.

import { campaign, fromPlainText, notice } from './markup.ts';
import type { Sample } from './types.ts';

export const inboxAccounts: Sample[] = [
  {
    name: 'saltleaf-confirm-your-email-then-welcome-code',
    email: {
      fromName: 'Saltleaf Botanics',
      fromAddress: 'accounts@saltleaf.example',
      subject: 'Confirm your email address',
      receivedAt: '2026-05-21T19:02:00Z',
      html: notice(
        'Saltleaf Botanics',
        `<h1>One quick check</h1>
<p>Enter this code to finish setting up your account. It runs out in 15 minutes.</p>
<p style="font-size: 32px; font-weight: bold; letter-spacing: 8px; text-align: center;">620194</p>
<p>Once you're in, WELCOME10 takes 10% off your first order.</p>
<p>Not you? Ignore this and nothing will happen.</p>`,
        `Saltleaf Botanics Ltd, 2 Quay Cottages, Saltmere`,
      ),
    },
    expect: {
      box: 'inbox',
      codes: ['WELCOME10'],
      headlines: { WELCOME10: ['10%'] },
      expiresOn: { WELCOME10: null },
      store: 'Saltleaf Botanics',
    },
    traps: ['620194'],
  },

  {
    name: 'hearthguard-renewal-with-code',
    email: {
      fromName: 'Hearthguard Insurance',
      fromAddress: 'renewals@hearthguard.example',
      subject: 'Your home insurance renews on 14 March',
      receivedAt: '2027-02-18T07:30:00Z',
      html: campaign(
        'Your renewal documents are ready.',
        `<tr><td style="padding:22px 28px;border-top:6px solid #274b8f;font-family:Arial,sans-serif;font-size:20px;color:#274b8f;"><b>Hearthguard</b></td></tr>
<tr><td style="padding:0 28px 18px;font-family:Arial,sans-serif;font-size:15px;line-height:23px;color:#333333;">Dear Sam Whitlock,<br /><br />Your home insurance policy ends at midnight on Sunday 14 March 2027. Here is what it will cost to carry on.</td></tr>
<tr><td style="padding:0 28px 18px;"><table width="100%" border="0" cellspacing="0" cellpadding="8" style="font-family:Arial,sans-serif;font-size:14px;color:#333333;border:1px solid #cccccc;"><tr><td>Policy number</td><td>HG-HOM-2291047</td></tr><tr><td>Last year's price</td><td>&pound;228.00</td></tr><tr><td>This year's price</td><td>&pound;241.60</td></tr></table></td></tr>
<tr><td style="padding:0 28px 26px;font-family:Arial,sans-serif;font-size:15px;line-height:23px;color:#333333;">We won't renew it automatically. If you renew online by 14 March, enter STAYPUT15 and we'll take 15% off.<br /><br />You may be able to get the cover you want at a better price if you shop around.</td></tr>`,
        `Hearthguard Insurance is authorised and regulated, firm reference 771902.`,
      ),
    },
    expect: {
      box: 'inbox',
      codes: ['STAYPUT15'],
      headlines: { STAYPUT15: ['15%'] },
      expiresOn: { STAYPUT15: '2027-03-14' },
      store: 'Hearthguard Insurance',
    },
    traps: ['HG-HOM-2291047', '771902'],
  },

  {
    name: 'chirrup-bill-with-cinema-code',
    email: {
      fromName: 'Chirrup Mobile',
      fromAddress: 'billing@mail.chirrup.example',
      subject: 'Your October bill is ready',
      receivedAt: '2026-10-14T06:20:00Z',
      html: campaign(
        'This month it’s £18.00.',
        `<tr><td bgcolor="#ff5a5f" style="padding:18px 28px;font-family:Verdana,sans-serif;font-size:22px;color:#ffffff;">chirrup</td></tr>
<tr><td style="padding:24px 28px;font-family:Verdana,sans-serif;font-size:14px;line-height:23px;color:#333333;">Hi Sam, your bill for October is <b>&pound;18.00</b>. We'll take it by Direct Debit on or after 28 October.<br /><br />Account number: 8820-1174-03<br />Your number: 07700 900417<br /><br /><a href="https://mail.chirrup.example/r/bill" style="color:#ff5a5f;">See the full bill</a></td></tr>
<tr><td bgcolor="#fdf0f0" style="padding:18px 28px;font-family:Verdana,sans-serif;font-size:13px;line-height:21px;color:#333333;"><b>This month's thank you:</b> 25% off tickets at Gaslight Cinemas with code CHIRRUP25, until 30 November.</td></tr>`,
        `Chirrup Mobile Ltd. This is a service message about your account.`,
      ),
    },
    expect: {
      box: 'inbox',
      codes: ['CHIRRUP25'],
      headlines: { CHIRRUP25: ['25%'] },
      expiresOn: { CHIRRUP25: '2026-11-30' },
      store: 'Chirrup Mobile',
    },
    traps: ['8820-1174-03', '07700 900417'],
  },

  {
    name: 'ashdown-bank-one-time-passcode',
    email: {
      fromName: 'Ashdown Bank',
      fromAddress: 'alerts@ashdownbank.example',
      subject: 'Your one-time passcode',
      receivedAt: '2026-08-04T11:52:00Z',
      html: notice(
        'Ashdown Bank',
        `<p>Use this code to approve your payment of &pound;185.00 to FIELDMOOR:</p>
<p style="font-size: 30px; font-weight: bold;">482913</p>
<p>It expires in 10 minutes. Nobody from Ashdown Bank will ever ask you for this code. If somebody has, hang up and call the number on the back of your card.</p>`,
        `Ashdown Bank plc. Please don't reply to this email.`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'Ashdown Bank' },
    traps: ['482913'],
  },

  {
    name: 'chirrup-sign-in-code-in-the-subject',
    email: {
      fromName: 'Chirrup Mobile',
      fromAddress: 'noreply@mail.chirrup.example',
      subject: 'CH-4471 is your Chirrup code',
      receivedAt: '2026-09-22T10:01:00Z',
      text: 'CH-4471 is your Chirrup code. Use it to sign in. Don’t give it to anyone, even us.',
    },
    expect: { box: 'inbox', codes: [], store: 'Chirrup Mobile' },
    traps: ['CH-4471'],
  },

  {
    name: 'tasklane-sign-in-code-made-of-words',
    email: {
      fromName: 'Tasklane',
      fromAddress: 'login@tasklane.example',
      subject: 'Your temporary Tasklane login code',
      receivedAt: '2026-11-30T16:18:00Z',
      html: notice(
        'Tasklane',
        `<h1>Log in to Tasklane</h1>
<p><a href="https://app.tasklane.example/login?t=9f3c1a77be">Click here to log in with this magic link</a></p>
<p>Or copy and paste this temporary login code:</p>
<p style="background-color: #f4f4f4; padding: 16px; font-family: monospace;">plum-harbour-sixty</p>
<p>If you didn't try to log in, you can safely ignore this email.</p>`,
        `Tasklane, Inc.`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'Tasklane' },
    traps: ['plum-harbour-sixty'],
  },

  {
    name: 'cloudcrate-backup-codes',
    email: {
      fromName: 'Cloudcrate Security',
      fromAddress: 'security@cloudcrate.example',
      subject: 'Your new backup codes',
      receivedAt: '2026-02-03T14:44:00Z',
      text: `Two-step sign-in is on. If you lose your phone, any one of these codes will let you in. Each works once.

8F3K-22LQ
QX71-9BTM
4HZR-K0PD
7WNC-55VJ
M2TE-81XA
J9GS-3RYU

Print them or write them down, and keep them somewhere that isn't Cloudcrate.`,
    },
    expect: { box: 'inbox', codes: [] },
    traps: ['8F3K-22LQ', 'QX71-9BTM'],
  },

  {
    name: 'pellwick-password-reset',
    email: {
      fromName: 'Pellwick',
      fromAddress: 'account@email.pellwick.example',
      subject: 'Reset your password',
      receivedAt: '2026-07-06T20:27:00Z',
      html: campaign(
        'This link works for one hour.',
        `<tr><td align="center" style="padding:20px 0;"><img src="https://image.email.pellwick.example/lib/fe3115707164/m/1/logo.png" width="148" alt="Pellwick" /></td></tr>
<tr><td style="padding:10px 40px 30px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:23px;color:#333333;">Hi Sam,<br /><br />Somebody, hopefully you, asked to reset the password on your Pellwick account.<br /><br /><a href="https://www.pellwick.example/account/reset/8d1f77c2e09b" style="background:#1f3b2d;color:#ffffff;padding:12px 26px;text-decoration:none;display:inline-block;">Choose a new password</a><br /><br />The link works for one hour. If it wasn't you, you don't need to do anything.</td></tr>`,
        `Pellwick Ltd, 4 Tannery Yard, Wexcombe WX9 8AG`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'Pellwick' },
    traps: ['WX9 8AG'],
  },

  {
    name: 'flockr-new-sign-in',
    email: {
      fromName: 'Flockr',
      fromAddress: 'security@flockr.example',
      subject: 'New sign-in from a laptop',
      receivedAt: '2026-12-19T06:33:00Z',
      html: notice(
        'Flockr',
        `<h1>Was this you?</h1>
<p>Somebody signed in to @samwhit with the right password.</p>
<p>Device: laptop, web browser<br />Place: near Gdansk, Poland<br />Address: 203.0.113.47<br />Time: 19 December 2026, 06:31 UTC</p>
<p>If it was you, carry on. If not, <a href="https://flockr.example/secure">lock your account now</a>.</p>`,
        `You can't turn off security emails.`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'Flockr' },
    traps: ['203.0.113.47'],
  },

  {
    name: 'paperkite-terms-and-code-of-conduct',
    email: {
      fromName: 'Paperkite',
      fromAddress: 'legal@paperkite.example',
      subject: 'We’re updating our terms on 1 February',
      receivedAt: '2027-01-06T13:00:00Z',
      html: notice(
        'Paperkite',
        `<h1>Our terms are changing</h1>
<p>From 1 February 2027 we're changing three things in our terms of service:</p>
<ul><li>How long we keep deleted invoices: 90 days, up from 30</li><li>Which court hears a dispute, if we ever have one</li><li>A new code of conduct for the community forum</li></ul>
<p>You don't need to do anything. If you don't agree, you can close your account before that date and we'll refund any months you haven't used.</p>`,
        `Paperkite Ltd. We have to send this to every customer.`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'Paperkite' },
    traps: ['code of conduct'],
  },

  {
    name: 'streamhollow-price-is-going-up',
    email: {
      fromName: 'Streamhollow',
      fromAddress: 'info@mail.streamhollow.example',
      subject: 'Your price is changing',
      receivedAt: '2026-01-28T10:00:00Z',
      html: notice(
        'Streamhollow',
        `<h1>We're changing the price of your plan</h1>
<p>From your bill on 3 March 2026, Streamhollow Standard will be &pound;8.99 a month. You pay &pound;7.99 now.</p>
<p>You don't have to do anything to keep watching. If you'd rather not, you can cancel any time in your account settings.</p>`,
        `Streamhollow, member services`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'Streamhollow' },
  },

  {
    name: 'wattle-energy-bill',
    email: {
      fromName: 'Wattle Energy',
      fromAddress: 'bills@wattle-energy.example',
      subject: 'Your energy statement: you’re £46.20 in credit',
      receivedAt: '2026-06-02T05:10:00Z',
      html: notice(
        'Wattle Energy',
        `<h1>Hello Sam, here's May</h1>
<table width="100%" cellpadding="6" cellspacing="0" role="presentation"><tr><td>Account</td><td>A-4471-9920</td></tr><tr><td>Electricity used</td><td>204 kWh, &pound;50.18</td></tr><tr><td>Gas used</td><td>118 kWh, &pound;7.43</td></tr><tr><td>You paid</td><td>&pound;95.00</td></tr><tr><td><b>Balance</b></td><td><b>&pound;46.20 in credit</b></td></tr></table>
<p>Meter Z18N044718 was last read on 30 May. Send us a reading at the end of every month and your bills will always be right.</p>`,
        `Smell gas? Don't email. Call the emergency line straight away.`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'Wattle Energy' },
    traps: ['A-4471-9920', 'Z18N044718'],
  },

  {
    name: 'ashdown-bank-statement-ready',
    email: {
      fromName: 'Ashdown Bank',
      fromAddress: 'alerts@ashdownbank.example',
      subject: 'Your statement is ready',
      receivedAt: '2026-04-01T04:00:00Z',
      text: `Dear Sam Whitlock,

Your March statement for the account ending 8820 is ready. Log in to the app or online banking to see it.

We never put links to log in inside our emails.

Ashdown Bank plc`,
    },
    expect: { box: 'inbox', codes: [], store: 'Ashdown Bank' },
  },

  {
    name: 'tasklane-card-declined',
    email: {
      fromName: 'Tasklane',
      fromAddress: 'billing@tasklane.example',
      subject: 'Action needed: your payment didn’t go through',
      receivedAt: '2027-06-02T15:00:00Z',
      html: notice(
        'Tasklane',
        `<h1>We couldn't charge your card</h1>
<p>Your bank said no to $14.00 for Tasklane Team (invoice 5F21C0-0007). It's usually an expired card.</p>
<p><a href="https://app.tasklane.example/billing">Update your card</a></p>
<p>We'll try again on June 9. After that, your workspace becomes read-only until it's sorted.</p>`,
        `Tasklane, Inc. 2261 Pier St, San Francisco, CA 94114`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'Tasklane' },
    traps: ['5F21C0-0007'],
  },

  {
    name: 'tidewater-card-fraud-check-us',
    email: {
      fromName: 'Tidewater Card Services',
      fromAddress: 'fraud@tidewatercard.example',
      subject: 'Did you make this purchase?',
      receivedAt: '2026-11-27T18:09:00Z',
      text: `We put a hold on your card ending in 4417.

$212.40 at COPPERFIN SWIM on 11/27/2026 at 1:04 PM ET

If this was you, reply YES and try again. If it wasn't, reply NO and we'll cancel the card and mail you a new one.

Case 5520-881
Tidewater Card Services`,
    },
    expect: { box: 'inbox', codes: [], store: 'Tidewater Card Services' },
    traps: ['5520-881'],
  },

  {
    name: 'plotline-licence-key',
    email: {
      fromName: 'Plotline Software',
      fromAddress: 'licences@plotline.example',
      subject: 'Your Plotline licence key',
      receivedAt: '2026-03-02T22:16:00Z',
      html: fromPlainText(`Hello Sam,

Thank you for buying Plotline 4. Here is your licence:

Name:  Sam Whitlock
Key:   PLK7-9QTR-22XM-04HV

Open Plotline, choose Help > Enter licence, and paste it in. It works on two computers and doesn't expire.

Keep this email. We can look your key up again, but it takes us a day or two.

Plotline Software`),
    },
    expect: { box: 'inbox', codes: [], store: 'Plotline Software' },
    traps: ['PLK7-9QTR-22XM-04HV'],
  },

  {
    name: 'chirrup-code-to-take-your-number-away',
    email: {
      fromName: 'Chirrup Mobile',
      fromAddress: 'noreply@mail.chirrup.example',
      subject: 'Your switching code',
      receivedAt: '2026-12-01T12:12:00Z',
      text: `Hi Sam, sorry to see you go.

Your switching code (PAC) is CHP482913. Give it to your new network and they'll move 07700 900417 over, usually by the next working day.

The code is valid for 30 days. There's nothing to pay to leave.`,
    },
    expect: { box: 'inbox', codes: [], store: 'Chirrup Mobile' },
    traps: ['CHP482913'],
  },

  {
    name: 'tax-office-new-message',
    email: {
      fromName: 'Tax Online',
      fromAddress: 'no-reply@taxonline-gov.example',
      subject: 'You have a new message about your tax',
      receivedAt: '2026-08-12T03:30:00Z',
      text: `Dear Customer

You have a new message in your online tax account.

Sign in to read it. For your security we do not say what it is about in this email, and there are no links or attachments.

Reference 7731/SA/0418`,
    },
    expect: { box: 'inbox', codes: [] },
    traps: ['7731/SA/0418'],
  },
];
