// Newsletters written to be read, forums, social networks, job alerts and app notices.

import { drip, notice, words } from './markup.ts';
import type { Sample } from './types.ts';

export const inboxReading: Sample[] = [
  {
    name: 'byte-brief-newsletter-with-a-sponsor',
    email: {
      fromName: 'Byte Brief',
      fromAddress: 'editor@bytebrief.example',
      subject: 'Undersea cables, tiny chips and a very old printer',
      preview: 'Good morning. Today: who fixes the internet when a ship drops an anchor on it.',
      receivedAt: '2026-04-28T05:45:00Z',
      html: drip(
        'Good morning. Today: who fixes the internet when a ship drops an anchor on it.',
        `${words('Byte Brief', 26)}
${words('<div style="text-align:left;"><strong>The people who mend the internet</strong><br>There are about 60 ships in the world that can repair an undersea cable, and last week eleven of them were busy at once. We spoke to a jointer on one of them, who described the work as &ldquo;knitting, in a storm, with glass&rdquo;. Most breaks are caused by fishing gear and anchors, not sharks, though everybody asks about sharks.<br><br>The bigger problem is age. Half the fleet is over 25 years old and replacing it isn&rsquo;t anybody&rsquo;s job. The companies that own the cables share the cost of repairs through a club, a bit like roadside rescue, and the club pays for ships to sit in port and wait. It does not pay for new ships. &ldquo;Everybody agrees it&rsquo;s a problem,&rdquo; says one engineer. &ldquo;Everybody has agreed for fifteen years.&rdquo;<br><br>So what does a repair look like? First you find the break, by sending light down the cable and timing how long the echo takes. Then you sail there, which can take a week. Then you drag a hook along the seabed until you catch a cable the width of a garden hose, two miles down, in the dark. Then you cut out the bad bit, join in a new piece by hand, and lower it back. A good crew does that in a day. A storm can make it a month.<br><br>When it goes wrong, whole countries notice. In March an island in the Pacific lost its only cable and spent nine days on one satellite link, shared between a hospital, a bank and 40,000 people. The hospital went first. The bank went back to paper. The school, we&rsquo;re told, coped very well.</div>')}
${words('<div style="text-align:left;background:#f5f5f5;padding:16px;"><strong>Together with Hostwright</strong><br>Put your side project online before lunch. Byte Brief readers get 20% off their first year with code <strong>BYTES20</strong>. <a href="https://hostwright.example/bytebrief">Take a look</a></div>', 14)}
${words('<div style="text-align:left;"><strong>In other news</strong><br>A chip smaller than a grain of salt can now run for a year on room light. A school in Omaha is still using a printer from 1987, and it still works. Three countries agreed on a plug. A museum has asked anybody with a working 1996 modem to get in touch, not for the modem but for the noise. And the world&rsquo;s largest spreadsheet, according to the people who measure these things, belongs to a dairy.<br><br><strong>Reader question</strong><br>Femi asks why his router has an &ldquo;airing cupboard&rdquo; problem. Femi, it&rsquo;s the hot water tank. Water soaks up the signal, and so do you, a little. Move the router to the hall, up high, away from the fish tank. If that doesn&rsquo;t work, the walls are winning, and you&rsquo;ll want a second box halfway along the house.<br><br><strong>One number</strong><br>99%. That&rsquo;s how much of the traffic between continents goes by cable and not by satellite. We checked it three times because we didn&rsquo;t believe it either.<br><br>That&rsquo;s it. Back on Thursday.<br>Mo and Tamsin</div>')}`,
        `Byte Brief is free, twice a week. <a href="https://bytebrief.example/unsubscribe">Unsubscribe</a> | <a href="https://bytebrief.example/archive">Read past issues</a>`,
      ),
    },
    expect: {
      box: 'inbox',
      codes: ['BYTES20'],
      headlines: { BYTES20: ['20%'] },
      expiresOn: { BYTES20: null },
    },
  },

  {
    name: 'pantry-letter-plain-text-with-a-sponsor',
    email: {
      fromName: 'Odile at The Pantry Letter',
      fromAddress: 'odile@pantryletter.example',
      subject: 'What to do with too many leeks',
      receivedAt: '2027-01-17T08:00:00Z',
      text: `Good morning,

A neighbour left eleven leeks on my step this week, with no note. I think I know who it was and I think it was a cry for help.

LEEKS, SLOWLY
Slice them thicker than feels right. Butter, salt, lid on, lowest heat, forty minutes. Don't stir them much. They're done when they've given up. Eat on toast with a hard cheese and a fried egg, or stir through beans.

What you don't eat today goes in tomorrow's omelette, and the green tops make the best stock there is.

- - -
This letter is paid for by Edge & Anvil, who make the knife I've had for nine years. Readers get 15% off with PANTRY15 at edgeandanvil.example.
- - -

A QUESTION FROM LAST WEEK
Bryony asks if you can freeze cooked rice. You can. Cool it fast, freeze it flat, and heat it until it's properly steaming.

Until next Sunday,
Odile

You get this because you asked for it, which is very kind. Leave any time: https://pantryletter.example/leave`,
    },
    expect: {
      box: 'inbox',
      codes: ['PANTRY15'],
      headlines: { PANTRY15: ['15%'] },
      expiresOn: { PANTRY15: null },
    },
  },

  {
    name: 'history-podcast-letter-letters-only-code',
    email: {
      fromName: 'The Quiet Hour Podcast',
      fromAddress: 'letters@quiethourpod.example',
      subject: 'Episode notes: the winter the river froze',
      receivedAt: '2026-01-15T18:00:00Z',
      html: notice(
        'The Quiet Hour',
        `<h1>Notes for episode 88</h1>
<p>This week we're on the ice in 1814, when Londoners held a fair on the frozen river for four days and somebody walked an elephant across it to prove a point.</p>
<p>The diary Hattie reads from is in the city archive and it's free to look at online. The recipe for frost fair gingerbread is at the end of these notes. It is very hard. That's correct.</p>
<p>Lots of you asked about the printing presses on the ice. Yes, really. They sold cards saying you'd been there, so they were gift shops, basically.</p>
<p style="font-size: 13px; color: #777777;">This episode was supported by Lingopod. Get a free month with code QUIETHOUR at lingopod.example.</p>`,
        `Next week: a lighthouse argument. <a href="https://quiethourpod.example/leave">Stop getting episode notes</a>`,
      ),
    },
    expect: {
      box: 'inbox',
      codes: ['QUIETHOUR'],
      headlines: { QUIETHOUR: ['free'] },
      expiresOn: { QUIETHOUR: null },
    },
  },

  {
    name: 'tent-talk-forum-digest-with-a-code',
    email: {
      fromName: 'Tent Talk Forum',
      fromAddress: 'digest@tenttalk.example',
      subject: '3 new replies in “Best stove under £50?”',
      receivedAt: '2026-06-11T06:00:00Z',
      text: `Tent Talk Forum
Daily digest for samwhit

Best stove under £50?

  gravelbeard: The Fieldmoor one, no contest. Boils a pint in 3 minutes.
  mossy_jo: +1. CAMP10 still gives you 10% off there, I used it this morning
  gravelbeard: nice one

Pitching on slopes, any tips?

  no new replies

Read the topic: https://tenttalk.example/t/88213
You're watching 2 topics. Change your notifications: https://tenttalk.example/me/notify`,
    },
    expect: {
      box: 'inbox',
      codes: ['CAMP10'],
      headlines: { CAMP10: ['10%'] },
      expiresOn: { CAMP10: null },
    },
    traps: ['88213'],
  },

  {
    name: 'slow-sundays-essay',
    email: {
      fromName: 'Ida Marsh from Slow Sundays',
      fromAddress: 'idamarsh@slowsundays.example',
      subject: 'On not finishing things',
      receivedAt: '2026-08-30T07:00:00Z',
      text: `I have a drawer of jumpers with one sleeve.

For years I thought of it as the drawer of failures and opened it as little as possible. This summer I needed the space, so I took everything out and laid it on the bed: eleven projects, eleven sleeves, and for each one I could remember exactly what I'd been thinking about while I made it. My father's operation. The house we didn't buy.

I think we've got finishing wrong. We treat it as the point, and everything before it as the price. But I didn't knit those sleeves to have jumpers. I knitted them to sit still.

I've kept the drawer. I've changed what I call it.

Ida

If somebody sent you this, you can get your own at https://slowsundays.example. It's free, and it comes on Sundays.
Unsubscribe: https://slowsundays.example/u/5520`,
    },
    expect: { box: 'inbox', codes: [] },
  },

  {
    name: 'wexcombe-echo-news-digest',
    email: {
      fromName: 'Wexcombe Echo',
      fromAddress: 'news@wexcombe-echo.example',
      subject: 'Morning headlines: Highway Code changes explained',
      receivedAt: '2026-11-04T06:15:00Z',
      html: drip(
        'Plus the bakery queue that reached the bus station.',
        `${words('Wexcombe Echo', 26)}
${words('<div style="text-align:left;"><strong>What the new Highway Code rules mean for cyclists</strong><br>Rule H4 comes into force on Monday. We asked a driving instructor to explain it in plain English. <a href="https://wexcombe-echo.example/news/hc">Read more</a></div>')}
${words('<div style="text-align:left;"><strong>Bakery queue reaches bus station</strong><br>&ldquo;I only wanted a roll,&rdquo; says man. <a href="https://wexcombe-echo.example/news/roll">Read more</a></div>')}
${words('<div style="text-align:left;"><strong>High Row shops: who&rsquo;s closing, who&rsquo;s opening</strong><br>Three units will be empty by January, but a cheese shop is moving in. <a href="https://wexcombe-echo.example/news/highrow">Read more</a></div>')}`,
        `You get our morning headlines Monday to Saturday. <a href="https://wexcombe-echo.example/newsletters">Unsubscribe or change your newsletters</a>`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'Wexcombe Echo' },
    traps: ['Highway Code', 'H4'],
  },

  {
    name: 'linkwell-job-alert',
    email: {
      fromName: 'Linkwell Jobs',
      fromAddress: 'alerts@linkwell.example',
      subject: '4 new jobs for “studio manager” near Wexcombe',
      receivedAt: '2027-02-09T06:40:00Z',
      html: notice(
        'Linkwell',
        `<h1>4 new jobs match your alert</h1>
<table width="100%" cellpadding="10" cellspacing="0" role="presentation" style="border: 1px solid #eaeaec;">
<tr><td style="border-bottom: 1px solid #eaeaec;"><a href="https://linkwell.example/j/KX2291"><b>Studio Manager</b></a><br />Larkspur Design, Wexcombe. &pound;34,000 to &pound;38,000<br />Job code: KX2291. Closes 26 February</td></tr>
<tr><td style="border-bottom: 1px solid #eaeaec;"><a href="https://linkwell.example/j/KX2304"><b>Office and Studio Lead</b></a><br />Brightlow Lighting, Dunmarsh. &pound;31,500<br />Job code: KX2304. New today</td></tr>
<tr><td><a href="https://linkwell.example/j/KX2310"><b>Production Coordinator</b></a><br />Wexcombe Playhouse. Part time, 10% off tickets for staff<br />Job code: KX2310</td></tr>
</table>
<p><a href="https://linkwell.example/alerts/7731">See all 4 jobs</a></p>`,
        `You set up this alert on 3 January. <a href="https://linkwell.example/alerts/7731/off">Turn it off</a>`,
      ),
    },
    expect: { box: 'inbox', codes: [] },
    traps: ['KX2291', 'KX2304', 'KX2310'],
  },

  {
    name: 'flockr-tagged-in-a-photo',
    email: {
      fromName: 'Flockr',
      fromAddress: 'notify@flockr.example',
      subject: 'Jess Tolliver tagged you in a photo',
      receivedAt: '2026-10-31T22:47:00Z',
      html: notice(
        'Flockr',
        `<p><b>Jess Tolliver</b> tagged you in a photo with Dan Abara and 2 others.</p>
<p>&ldquo;pies: 2 for 1. coats: 1 for 2. never again&rdquo;</p>
<p><a href="https://flockr.example/p/7f31c">See the photo</a></p>`,
        `You're getting this because you use Flockr. <a href="https://flockr.example/settings/email">Unsubscribe from tags</a>`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'Flockr' },
  },

  {
    name: 'code-hosting-review-request',
    email: {
      fromName: 'Priya Raman',
      fromAddress: 'notifications@branchyard.example',
      subject: '[larkspur/playhouse-site] Promo code box ignores lower case (PR #482)',
      receivedAt: '2026-11-24T09:32:00Z',
      text: `@praman requested your review on this pull request.

Fixes the promo code box on the checkout page. Codes typed in lower case came back as "code not valid" even when they were fine, so we now ignore case before looking them up.

Commits
  a91f3c7  Ignore case when looking up a discount code
  5e20bd4  Add tests

3 files changed, 41 additions, 6 deletions

View it on Branchyard: https://branchyard.example/larkspur/playhouse-site/pull/482
You are receiving this because your review was requested. Unsubscribe: https://branchyard.example/n/unsub/88f2`,
    },
    expect: { box: 'inbox', codes: [] },
    traps: ['#482', 'a91f3c7', 'code not valid'],
  },
];
