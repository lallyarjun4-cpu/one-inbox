// Marketing from clothes, home, beauty, toy, book and garden shops.

import { button, campaign, drip, flyer, flyerText, picture, words } from './markup.ts';
import type { Sample } from './types.ts';

export const promosShops: Sample[] = [
  {
    name: 'pellwick-code-in-button',
    email: {
      fromName: 'Pellwick',
      fromAddress: 'hello@email.pellwick.example',
      subject: '25% off everything. Yes, everything.',
      preview: 'Four days only, new season included. View online WOMEN MEN KIDS',
      receivedAt: '2026-03-19T09:12:00Z',
      html: campaign(
        'Four days only, new season included.',
        `<tr><td align="right" style="padding:8px 24px;font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#777777;"><a href="https://view.email.pellwick.example/?qs=5d1f0c7be2a94410a7c3" style="color:#777777;">View online</a></td></tr>
<tr><td align="center" style="padding:20px 0;"><a href="https://click.email.pellwick.example/?qs=a81f3e6c0b"><img src="https://image.email.pellwick.example/lib/fe3115707164/m/1/logo.png" width="148" alt="Pellwick" style="display:block;" /></a></td></tr>
<tr><td align="center" style="padding:0 0 16px;font-family:Arial,Helvetica,sans-serif;font-size:13px;letter-spacing:1px;"><a href="https://click.email.pellwick.example/?qs=11b0aa" style="color:#333333;text-decoration:none;">WOMEN</a> &nbsp;&nbsp; <a href="https://click.email.pellwick.example/?qs=11b0ab" style="color:#333333;text-decoration:none;">MEN</a> &nbsp;&nbsp; <a href="https://click.email.pellwick.example/?qs=11b0ac" style="color:#333333;text-decoration:none;">KIDS</a></td></tr>
<tr><td><a href="https://click.email.pellwick.example/?qs=90e2d1"><img src="https://image.email.pellwick.example/lib/fe3115707164/m/1/hero_ss26.jpg" width="600" alt="Two people in trench coats on a harbour wall" style="display:block;width:100%;" /></a></td></tr>
<tr><td align="center" class="h1" style="padding:32px 40px 8px;font-family:Georgia,serif;font-size:36px;line-height:42px;color:#1f3b2d;">25% off everything</td></tr>
<tr><td align="center" style="padding:0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;color:#333333;">New season, old favourites, the lot. Four days only, ends midnight Sunday.</td></tr>
<tr><td align="center" style="padding:24px 0 36px;"><table border="0" cellspacing="0" cellpadding="0"><tr><td bgcolor="#1f3b2d"><a href="https://click.email.pellwick.example/?qs=c77d02" style="display:inline-block;padding:14px 34px;font-family:Arial,Helvetica,sans-serif;font-size:15px;letter-spacing:1px;color:#ffffff;text-decoration:none;">USE CODE: PELL25</a></td></tr></table></td></tr>`,
        `25% off applies to full price and sale items, online and in store. Excludes gift cards and alterations. One code per order.<br /><br />You are receiving this because you signed up at pellwick.example. <a href="https://click.email.pellwick.example/?qs=0f0f01">Unsubscribe</a> | <a href="https://click.email.pellwick.example/?qs=0f0f02">Privacy</a><br />Pellwick Ltd, 4 Tannery Yard, Wexcombe WX9 8AG`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['PELL25'],
      headlines: { PELL25: ['25%'] },
      expiresOn: { PELL25: '2026-03-22' },
      store: 'Pellwick',
    },
    traps: ['WX9 8AG'],
  },

  {
    name: 'marlo-thrane-three-tiers-in-a-table',
    email: {
      fromName: 'Marlo & Thrane',
      fromAddress: 'news@marloandthrane.example',
      subject: 'Black Friday: the more you buy, the more you save',
      receivedAt: '2026-11-26T07:30:00Z',
      html: campaign(
        'Up to £35 off, and it starts right now.',
        `<tr><td align="center" bgcolor="#111111" style="padding:28px 0;font-family:'Helvetica Neue',Arial,sans-serif;font-size:26px;letter-spacing:6px;color:#ffffff;">MARLO &amp; THRANE</td></tr>
<tr><td align="center" class="h1" style="padding:36px 32px 6px;font-family:'Helvetica Neue',Arial,sans-serif;font-size:34px;line-height:40px;font-weight:bold;color:#111111;">Black Friday is on</td></tr>
<tr><td align="center" style="padding:0 40px 24px;font-family:'Helvetica Neue',Arial,sans-serif;font-size:16px;line-height:24px;color:#444444;">Coats, boots, knits, the bag you keep going back to look at. Pick your code and go.</td></tr>
<tr><td style="padding:0 32px 20px;">
<table width="100%" border="0" cellspacing="0" cellpadding="0" style="font-family:'Helvetica Neue',Arial,sans-serif;font-size:15px;color:#111111;border:1px solid #dddddd;">
<tr bgcolor="#111111"><th align="left" style="padding:12px 16px;color:#ffffff;">Spend</th><th align="left" style="padding:12px 16px;color:#ffffff;">Save</th><th align="left" style="padding:12px 16px;color:#ffffff;">Code</th></tr>
<tr><td style="padding:12px 16px;border-top:1px solid #dddddd;">&pound;60</td><td style="padding:12px 16px;border-top:1px solid #dddddd;">&pound;10 off</td><td style="padding:12px 16px;border-top:1px solid #dddddd;"><strong>MT10</strong></td></tr>
<tr><td style="padding:12px 16px;border-top:1px solid #dddddd;">&pound;100</td><td style="padding:12px 16px;border-top:1px solid #dddddd;">&pound;20 off</td><td style="padding:12px 16px;border-top:1px solid #dddddd;"><strong>MT20</strong></td></tr>
<tr><td style="padding:12px 16px;border-top:1px solid #dddddd;">&pound;150</td><td style="padding:12px 16px;border-top:1px solid #dddddd;">&pound;35 off</td><td style="padding:12px 16px;border-top:1px solid #dddddd;"><strong>MT35</strong></td></tr>
</table></td></tr>
<tr><td align="center" style="padding:0 40px 30px;font-family:'Helvetica Neue',Arial,sans-serif;font-size:14px;line-height:22px;color:#444444;">Ends 11.59pm, Monday 30 November.<br /><br /><a href="https://www.marloandthrane.example/black-friday?utm_source=email&amp;utm_campaign=BF26_LAUNCH" style="color:#111111;font-weight:bold;">Shop Black Friday</a></td></tr>`,
        `One code per order. Codes can't be used with any other offer. Sent to sam.whitlock@outlook.example. If you'd rather not hear from us, <a href="https://www.marloandthrane.example/email/off?id=7731902">unsubscribe here</a>.<br />Marlo &amp; Thrane, 61 Corn Street, Dunmarsh DM1 3QT`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['MT10', 'MT20', 'MT35'],
      headlines: { MT10: ['£10', '£60'], MT20: ['£20', '£100'], MT35: ['£35', '£150'] },
      expiresOn: { MT10: '2026-11-30', MT20: '2026-11-30', MT35: '2026-11-30' },
      store: 'Marlo & Thrane',
    },
    traps: ['BF26_LAUNCH', 'DM1 3QT'],
  },

  {
    name: 'juniper-rowe-letters-only-code-us-date',
    email: {
      fromName: 'Juniper Rowe',
      fromAddress: 'hello@juniperrowe.example',
      subject: 'Free shipping is back 📦',
      receivedAt: '2027-01-29T15:05:00Z',
      html: drip(
        'No minimum. No catch.',
        `${picture('https://d3k81.cloudfiles.example/company/images/jr-winter-dress.jpg', 'Juniper Rowe')}
${words('<strong>Free shipping, no minimum</strong>', 30)}
${words("Even if it&rsquo;s just socks. Dresses from $58, tees from $24, and we&rsquo;ll cover the postage on every bit of it.")}
${words('Enter <strong>SHIPSHAPE</strong> at checkout')}
${button('https://juniperrowe.example/collections/all?utm_source=drip&utm_medium=email&utm_campaign=Free%20Ship%20Jan', 'Shop the new arrivals')}`,
        `Offer valid through 02/03/2027 at 11:59 PM PT. Contiguous U.S. only. Cannot be combined with other offers.<br><br>No longer want to receive these emails? <a href="https://manage.kmail.example/subscriptions/unsubscribe?a=XkQ2pZ">Unsubscribe</a>.<br>Juniper Rowe 1180 Alder Ave, Suite 210 Portland, OR 97209`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['SHIPSHAPE'],
      headlines: { SHIPSHAPE: ['free'] },
      expiresOn: { SHIPSHAPE: '2027-02-03' },
      store: 'Juniper Rowe',
    },
  },

  {
    name: 'soleford-uk-numeric-date',
    email: {
      fromName: 'Soleford',
      fromAddress: 'club@soleford.example',
      subject: 'Sam, 15% off your next pair',
      receivedAt: '2026-03-24T11:40:00Z',
      html: flyer(
        'A little something for spring',
        `${flyerText('<h1 style="text-align:center;">Spring has sprung.<br>Your trainers haven&#39;t.</h1>')}
${flyerText('<p>Hi Sam,</p><p>It&#39;s been a while since we saw your feet. Have <strong>15% off your next pair</strong> on us, from &pound;35 school-run slip-ons to proper walking boots.</p><p>Use <strong>STEP15</strong> online, or show this email in any of our 14 shops.</p><p>Valid until 03/04/2026.</p>')}
${flyerText('<p style="text-align:center;"><a href="https://soleford.us4.listmail.example/track/click?u=81bd2&amp;id=77e1a&amp;e=3c9" target="_blank">Find your next pair</a></p>')}`,
        `<em>Copyright &copy; 2026 Soleford Shoes, All rights reserved.</em><br>You are receiving this email because you joined the Soleford Club.<br><br>Want to change how you receive these emails?<br>You can <a href="https://soleford.listmail.example/profile?u=81bd2">update your preferences</a> or <a href="https://soleford.listmail.example/unsubscribe?u=81bd2">unsubscribe from this list</a>.`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['STEP15'],
      headlines: { STEP15: ['15%'] },
      expiresOn: { STEP15: '2026-04-03' },
      store: 'Soleford',
    },
  },

  {
    name: 'brindlecub-code-alone-in-a-table-cell',
    email: {
      fromName: 'Brindlecub',
      fromAddress: 'hello@brindlecub.example',
      subject: 'Back to school, 20% lighter',
      receivedAt: '2026-08-17T10:00:00Z',
      html: campaign(
        'Name labels not included, sorry.',
        `<tr><td align="center" style="padding:24px 0 12px;"><img src="https://img.brindlecub.example/e/logo@2x.png" width="170" alt="Brindlecub" /></td></tr>
<tr><td style="padding:12px 40px;font-family:'Trebuchet MS',Arial,sans-serif;font-size:16px;line-height:25px;color:#3a2f28;">Two weeks to go. The shoes don't fit, the bag has a banana in it from July, and the jumper is somewhere in a park. We can help with two of those.</td></tr>
<tr><td align="center" style="padding:16px 40px 28px;">
<table border="0" cellspacing="0" cellpadding="0" style="border:2px dashed #d9822b;">
<tr><td align="center" style="padding:14px 48px 0;font-family:'Trebuchet MS',Arial,sans-serif;font-size:13px;color:#8b7768;">20% off everything for school</td></tr>
<tr><td align="center" style="padding:4px 48px 0;font-family:'Trebuchet MS',Arial,sans-serif;font-size:11px;letter-spacing:2px;color:#8b7768;">YOUR CODE</td></tr>
<tr><td align="center" style="padding:6px 48px 14px;font-family:'Courier New',monospace;font-size:26px;font-weight:bold;color:#3a2f28;">BRINDLE-20</td></tr>
</table></td></tr>
<tr><td align="center" style="padding:0 40px 32px;font-family:'Trebuchet MS',Arial,sans-serif;font-size:14px;color:#3a2f28;"><a href="https://brindlecub.example/school" style="color:#d9822b;">Bags</a> &middot; <a href="https://brindlecub.example/shoes" style="color:#d9822b;">Shoes</a> &middot; <a href="https://brindlecub.example/coats" style="color:#d9822b;">Coats</a></td></tr>`,
        `Valid for 14 days on full price schoolwear, bags and shoes. Not valid on gift vouchers. Brindlecub Ltd, registered in England 09918273. <a href="https://brindlecub.example/preferences">Email preferences</a> &middot; <a href="https://brindlecub.example/stop">Stop these emails</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['BRINDLE-20'],
      headlines: { 'BRINDLE-20': ['20%'] },
      expiresOn: { 'BRINDLE-20': '2026-08-31' },
      store: 'Brindlecub',
    },
    traps: ['09918273'],
  },

  {
    name: 'thistlegarth-code-only-in-the-picture-text',
    email: {
      fromName: 'Thistlegarth Knitwear',
      fromAddress: 'post@thistlegarth.example',
      subject: 'Cosy season is here',
      receivedAt: '2026-10-05T08:00:00Z',
      html: `<html><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"></head><body style="margin:0;background:#efe9e1;">
<table width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center">
<table width="640" cellpadding="0" cellspacing="0" border="0">
<tr><td><a href="https://thistlegarth.example/knitwear"><img src="https://thistlegarth.example/mail/oct/1_top.jpg" width="640" border="0" style="display:block" alt="Cosy season is here. 15% off all knitwear with code COSY15"></a></td></tr>
<tr><td><a href="https://thistlegarth.example/jumpers"><img src="https://thistlegarth.example/mail/oct/2_jumpers.jpg" width="640" border="0" style="display:block" alt="Shop jumpers"></a></td></tr>
<tr><td><a href="https://thistlegarth.example/scarves"><img src="https://thistlegarth.example/mail/oct/3_scarves.jpg" width="640" border="0" style="display:block" alt="Shop scarves"></a></td></tr>
<tr><td align="center" style="font:11px Verdana,sans-serif;color:#7b6f63;padding:14px;">Can't see the pictures? <a href="https://thistlegarth.example/mail/oct">Open this email in your browser</a>. Had enough? <a href="https://thistlegarth.example/mail/leave">Unsubscribe</a>.</td></tr>
</table></td></tr></table></body></html>`,
    },
    expect: {
      box: 'promos',
      codes: ['COSY15'],
      headlines: { COSY15: ['15%'] },
      expiresOn: { COSY15: null },
      store: 'Thistlegarth Knitwear',
    },
  },

  {
    name: 'halden-pike-code-only-in-the-subject',
    email: {
      fromName: 'Halden Pike',
      fromAddress: 'news@mail.haldenpike.example',
      subject: 'HALDEN30 gets you 30% off. Today only.',
      receivedAt: '2026-07-14T16:20:00Z',
      html: drip(
        'Your favorite jeans just got a lot friendlier.',
        `${picture('https://cdn.haldenpike.example/email/0714-hero.jpg', 'A stack of folded jeans')}
${words('Clock&#39;s ticking', 32)}
${words('Every pair. Every wash. Every length, including the ones your brother swears nobody makes anymore.')}
${button('https://haldenpike.example/womens', 'Shop women')}
${button('https://haldenpike.example/mens', 'Shop men')}
${words('Straight Leg $98 &nbsp;|&nbsp; Wide Leg $108 &nbsp;|&nbsp; Trucker Jacket $128', 13)}`,
        `Enter the code from the subject line in the promo box at checkout. Full-price denim only.<br><a href="https://haldenpike.example/unsubscribe">Unsubscribe</a> | <a href="https://haldenpike.example/stores">Find a store</a><br>Halden Pike Denim Co., 455 Mill Rd, Asheville, NC 28801`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['HALDEN30'],
      headlines: { HALDEN30: ['30%'] },
      expiresOn: { HALDEN30: '2026-07-14' },
      store: 'Halden Pike',
    },
  },

  {
    name: 'wickstead-code-only-in-the-link',
    email: {
      fromName: 'Wickstead Linens',
      fromAddress: 'hello@wickstead-linens.example',
      subject: '12% off, already taken care of',
      receivedAt: '2027-02-16T09:30:00Z',
      html: drip(
        'Fresh sheets, smaller number.',
        `${words('<img src="https://cdn.shopfiles.example/s/files/1/0772/wickstead_logo.png" alt="Wickstead Linens" width="180">')}
${words('12% off all bedding', 28)}
${words('Nothing to remember and nothing to type. Your code is already in the button, so tap it and the discount is waiting in your basket. Ends 28 February.')}
${button('https://www.wickstead-linens.example/discount/SLEEPWELL12?redirect=%2Fcollections%2Fbedding&utm_source=newsletter&utm_medium=email&utm_campaign=feb_bedding', 'Take 12% off')}
${words('Stonewashed cotton from &pound;45. Linen from &pound;89.', 14)}`,
        `Wickstead Linens, The Old Laundry, Priory Lane, Wexcombe. <a href="https://www.wickstead-linens.example/account/unsubscribe">Unsubscribe</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['SLEEPWELL12'],
      headlines: { SLEEPWELL12: ['12%'] },
      expiresOn: { SLEEPWELL12: '2027-02-28' },
      store: 'Wickstead Linens',
    },
  },

  {
    name: 'brightlow-code-split-across-spans',
    email: {
      fromName: 'Brightlow Lighting',
      fromAddress: 'team@brightlow.example',
      subject: 'The nights are drawing in',
      receivedAt: '2026-11-30T12:00:00Z',
      html: campaign(
        '20% off lamps, just as it gets dark at four.',
        `<tr><td align="center" style="padding:30px 0 10px;font-family:Futura,'Century Gothic',sans-serif;font-size:24px;color:#222222;">brightlow</td></tr>
<tr><td><img src="https://brightlow.example/m/lamp-corner.jpg" width="600" alt="Reading corner with an arched floor lamp" style="display:block;" /></td></tr>
<tr><td align="center" style="padding:30px 44px 6px;font-family:Futura,'Century Gothic',sans-serif;font-size:28px;line-height:34px;color:#222222;">20% off every lamp until Sunday 6th</td></tr>
<tr><td align="center" style="padding:0 44px 20px;font-family:Arial,sans-serif;font-size:15px;line-height:23px;color:#555555;">Table lamps, floor lamps, the clip-on ones for reading while somebody else sleeps.</td></tr>
<tr><td align="center" style="padding:0 44px 34px;font-family:Arial,sans-serif;font-size:15px;color:#555555;">At the checkout, type<br /><span style="font-size:30px;font-weight:bold;letter-spacing:2px;"><span style="color:#222222;">GLOW</span><span style="color:#d9822b;">20</span></span></td></tr>`,
        `Lamps only, not bulbs or shades sold on their own. Brightlow Lighting Ltd. <a href="https://brightlow.example/u/9f21">Unsubscribe</a> or <a href="https://brightlow.example/p/9f21">change how often we write</a>.`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['GLOW20'],
      headlines: { GLOW20: ['20%'] },
      expiresOn: { GLOW20: '2026-12-06' },
      store: 'Brightlow Lighting',
    },
  },

  {
    name: 'loftmere-winter-sale-no-code-needed',
    email: {
      fromName: 'Loftmere',
      fromAddress: 'offers@loftmere.example',
      subject: 'The Winter Sale is here: up to 40% off sofas',
      receivedAt: '2026-12-27T08:00:00Z',
      html: campaign(
        'Delivered before the end of January.',
        `<tr><td style="padding:18px 24px;"><table width="100%" border="0" cellspacing="0" cellpadding="0"><tr><td><img src="https://media.loftmere.example/logo.gif" width="120" alt="Loftmere" /></td><td align="right" style="font-family:Arial,sans-serif;font-size:12px;"><a href="https://www.loftmere.example/showrooms" style="color:#444444;">Find a showroom</a></td></tr></table></td></tr>
<tr><td align="center" bgcolor="#a3262a" style="padding:36px 20px;font-family:Arial,sans-serif;color:#ffffff;"><span style="font-size:44px;font-weight:bold;">WINTER SALE</span><br /><span style="font-size:20px;">Up to 40% off sofas, beds and tables</span><br /><br /><span style="font-size:14px;">No code needed. Prices are already down.</span></td></tr>
<tr><td style="padding:24px;"><table width="100%" border="0" cellspacing="0" cellpadding="0"><tr>
<td width="50%" valign="top" style="padding:8px;font-family:Arial,sans-serif;font-size:14px;line-height:21px;color:#333333;"><img src="https://media.loftmere.example/p/2207.jpg" width="250" alt="Alder three seater" /><br /><strong>Alder three seater</strong><br />Product code: LM-2207-OAK<br /><strike>&pound;1,299</strike> <strong style="color:#a3262a;">&pound;779</strong></td>
<td width="50%" valign="top" style="padding:8px;font-family:Arial,sans-serif;font-size:14px;line-height:21px;color:#333333;"><img src="https://media.loftmere.example/p/3310.jpg" width="250" alt="Hewn dining table" /><br /><strong>Hewn dining table</strong><br />Product code: LM-3310-SGE<br /><strike>&pound;649</strike> <strong style="color:#a3262a;">&pound;454</strong></td>
</tr></table></td></tr>
<tr><td align="center" style="padding:0 0 30px;"><a href="https://www.loftmere.example/sale" style="display:inline-block;background:#a3262a;color:#ffffff;padding:12px 28px;font-family:Arial,sans-serif;font-size:15px;text-decoration:none;">Shop the sale</a></td></tr>`,
        `Sale ends 9pm Monday 25 January 2027. Was prices charged in all stores for 28 days up to 24 December 2026. 0% interest-free credit available, subject to status. <a href="https://www.loftmere.example/unsub">Unsubscribe</a>`,
      ),
    },
    expect: { box: 'promos', codes: [], store: 'Loftmere' },
    traps: ['LM-2207-OAK', 'LM-3310-SGE'],
  },

  {
    name: 'greenhollow-code-after-a-line-break',
    email: {
      fromName: 'Greenhollow Garden Centre',
      fromAddress: 'news@greenhollow.example',
      subject: 'Get £10 off your garden this May',
      receivedAt: '2026-04-30T06:45:00Z',
      html: flyer(
        'Bedding plants, compost, and a treat from us',
        `${flyerText('<h2>Your garden called. It wants begonias.</h2>')}
${flyerText('<p>The last frosts are nearly behind us, so it is safe (ish) to plant out. Six-packs of bedding are &pound;4.99, three for &pound;12, and peat-free compost is back in the big bags.</p>')}
${flyerText('<p style="text-align:center;font-size:18px;">Save &pound;10 when you spend &pound;75<br>Enter code<br>BLOOM10<br>at the checkout<br>Valid 1-14 May</p>')}
${flyerText('<p>The caf&eacute; is open until 4.30 every day. Dogs welcome on the terrace, and on the sofa if nobody is looking.</p>')}`,
        `Greenhollow Garden Centre, Long Lane, Dunmarsh DM7 2LP. Open Mon-Sat 9-6, Sun 10.30-4.30.<br><a href="https://greenhollow.listmail.example/unsubscribe?u=1b2">Unsubscribe from this list</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['BLOOM10'],
      headlines: { BLOOM10: ['£10', '£75'] },
      expiresOn: { BLOOM10: '2026-05-14' },
      store: 'Greenhollow Garden Centre',
    },
    traps: ['DM7 2LP'],
  },

  {
    name: 'dewberry-same-code-four-times',
    email: {
      fromName: 'Dewberry Skin',
      fromAddress: 'hi@dewberryskin.example',
      subject: '48 hours only: DEWY20 for 20% off',
      preview: 'Use DEWY20 before it dries up. 20% off sitewide',
      receivedAt: '2026-06-02T09:00:00Z',
      html: drip(
        'Use DEWY20 before it dries up.',
        `${picture('https://cdn.dewberryskin.example/k/june-hero.jpg', '20% off with DEWY20')}
${words('20% off sitewide', 30)}
${words('Every cleanser, every serum, every one of those tiny jars you only buy for the jar.')}
${words('Code: <strong>DEWY20</strong>', 20)}
${button('https://dewberryskin.example/shop?utm_campaign=june48', 'Shop with DEWY20')}`,
        `48 hours only. Excludes bundles and gift cards.<br>Dewberry Skin, Studio 6, Mercer Works, Wexcombe<br><a href="https://dewberryskin.example/unsubscribe?t=8812">Unsubscribe</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['DEWY20'],
      headlines: { DEWY20: ['20%'] },
      expiresOn: { DEWY20: '2026-06-04' },
      store: 'Dewberry Skin',
    },
  },

  {
    name: 'saltleaf-lower-case-code',
    email: {
      fromName: 'Tilly from Saltleaf',
      fromAddress: 'tilly@saltleaf.example',
      subject: 'your glow-up discount ends tomorrow',
      receivedAt: '2026-07-30T10:00:00Z',
      html: drip(
        'psst, this one has a clock on it',
        `${words('hey you,', 18)}
${words('quick nudge from me. your 15% off ends tomorrow and i would hate for the good sunscreen to sell out before you got to it.')}
${words('pop <strong>glowup15</strong> in at checkout and the maths does itself.')}
${button('https://saltleaf.example/collections/summer', 'ok fine, show me')}
${words('tilly x')}`,
        `saltleaf botanics ltd, 2 quay cottages, saltmere. too many emails? <a href="https://saltleaf.example/quiet">unsubscribe</a>, no hard feelings.`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['glowup15'],
      headlines: { glowup15: ['15%'] },
      expiresOn: { glowup15: '2026-07-31' },
      store: 'Saltleaf',
    },
  },

  {
    name: 'kettlewick-basket-reminder-with-code',
    email: {
      fromName: 'Kettlewick Electricals',
      fromAddress: 'basket@kettlewick.example',
      subject: 'You left something in your basket',
      receivedAt: '2026-10-30T17:45:00Z',
      html: campaign(
        "It's still here, and it's a bit cheaper.",
        `<tr><td style="padding:22px 28px;border-bottom:3px solid #00629b;font-family:Arial,sans-serif;font-size:22px;font-weight:bold;color:#00629b;">Kettlewick</td></tr>
<tr><td style="padding:26px 28px 6px;font-family:Arial,sans-serif;font-size:20px;color:#222222;">Forget something, Sam?</td></tr>
<tr><td style="padding:0 28px 18px;font-family:Arial,sans-serif;font-size:15px;line-height:22px;color:#444444;">We've kept your basket safe. Buy it before your code runs out and we'll take 5% off.</td></tr>
<tr><td style="padding:0 28px;"><table width="100%" border="0" cellspacing="0" cellpadding="0" style="border:1px solid #dddddd;font-family:Arial,sans-serif;font-size:14px;color:#333333;"><tr><td width="130" style="padding:12px;"><img src="https://cdn.kettlewick.example/p/kw4410b_m.jpg" width="110" alt="" /></td><td style="padding:12px;"><strong>Rapid-boil kettle, 1.7 litre, matt black</strong><br />Model: KW-4410B<br />Qty: 1<br /><strong>&pound;49.99</strong></td></tr></table></td></tr>
<tr><td align="center" style="padding:24px 28px 8px;font-family:Arial,sans-serif;font-size:15px;color:#222222;">Your discount code: <strong>COMEBACK5</strong><br /><span style="font-size:13px;color:#777777;">Expires in 3 days</span></td></tr>
<tr><td align="center" style="padding:8px 28px 32px;"><a href="https://www.kettlewick.example/basket/restore/8f2e77c1" style="display:inline-block;background:#00629b;color:#ffffff;padding:12px 30px;font-family:Arial,sans-serif;font-size:15px;text-decoration:none;">Go to my basket</a></td></tr>`,
        `Prices and stock can change. You're getting this because you added an item to your basket while signed in. <a href="https://www.kettlewick.example/comms">Turn off basket reminders</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['COMEBACK5'],
      headlines: { COMEBACK5: ['5%'] },
      expiresOn: { COMEBACK5: '2026-11-02' },
      store: 'Kettlewick Electricals',
    },
    traps: ['KW-4410B'],
  },

  {
    name: 'otterby-basket-reminder-no-code',
    email: {
      fromName: 'Otterby',
      fromAddress: 'hello@otterby.example',
      subject: 'Still thinking it over?',
      receivedAt: '2026-02-11T19:20:00Z',
      html: drip(
        'Your basket is saved, but the last few are going.',
        `${words('Still thinking it over?', 26)}
${words('Good things take time. This one is nearly out of time, though: there are only 3 left in your size.')}
${picture('https://cdn.otterby.example/p/ob88213-tan.jpg', 'Tan leather satchel')}
${words('<strong>The Hollis satchel, tan</strong><br>Item OB-88213-TAN &middot; One size<br>&pound;145.00')}
${button('https://otterby.example/cart/c/9d1ab?utm_source=basket', 'Finish checking out')}
${words('Free UK returns for 60 days. Klarity Pay available.', 13)}`,
        `Otterby Ltd, 9 Saddler Row, Dunmarsh. <a href="https://otterby.example/unsub/9d1ab">Unsubscribe</a>`,
      ),
    },
    expect: { box: 'promos', codes: [], store: 'Otterby' },
    traps: ['OB-88213-TAN'],
  },

  {
    name: 'fieldmoor-back-in-stock',
    email: {
      fromName: 'Fieldmoor',
      fromAddress: 'updates@fieldmoor.example',
      subject: 'Back in stock: the Ridgeline jacket',
      receivedAt: '2026-09-16T08:15:00Z',
      html: campaign(
        'You asked, so we made more.',
        `<tr><td align="center" style="padding:24px;"><img src="https://img.fieldmoor.example/logo-dark.png" width="140" alt="Fieldmoor" /></td></tr>
<tr><td><img src="https://img.fieldmoor.example/fm0412/moss-1200.jpg" width="600" alt="Ridgeline jacket in moss" style="display:block;" /></td></tr>
<tr><td style="padding:26px 36px 4px;font-family:Verdana,Arial,sans-serif;font-size:22px;color:#28342b;">The Ridgeline is back</td></tr>
<tr><td style="padding:0 36px 14px;font-family:Verdana,Arial,sans-serif;font-size:14px;line-height:23px;color:#4c574f;">It sold out in nine days last autumn. Three-layer, taped seams, a hood that actually turns with your head. Now in moss and slate, sizes XS to 3XL. When this run's gone, it's gone until spring.</td></tr>
<tr><td style="padding:0 36px 14px;font-family:Verdana,Arial,sans-serif;font-size:13px;color:#4c574f;">Style FM-0412 &nbsp;|&nbsp; &pound;185</td></tr>
<tr><td style="padding:6px 36px 34px;"><a href="https://fieldmoor.example/ridgeline" style="background:#28342b;color:#ffffff;padding:12px 26px;font-family:Verdana,Arial,sans-serif;font-size:14px;text-decoration:none;display:inline-block;">Get yours</a></td></tr>`,
        `You asked us to tell you when this was back. We've now taken you off that list. <a href="https://fieldmoor.example/email-settings">Email settings</a>`,
      ),
    },
    expect: { box: 'promos', codes: [], store: 'Fieldmoor' },
    traps: ['FM-0412'],
  },

  {
    name: 'lumi-lane-new-in-no-code',
    email: {
      fromName: 'Lumi Lane',
      fromAddress: 'hello@lumilane.example',
      subject: 'New in: linen for long lunches',
      receivedAt: '2026-10-21T23:30:00Z',
      html: drip(
        'Forty new pieces just landed.',
        `${picture('https://lumilane.example/cdn/oct/linen-1.jpg', 'Woman in a rust linen dress')}
${words('New in', 34)}
${words("Summer's nearly here and we've been busy. Forty new pieces just landed, all breathable, all the colour of something you'd eat at the beach.")}
${button('https://lumilane.example/collections/new-in', 'Shop new in')}
${words('The Coogee wrap dress &nbsp; $149<br>The Mango short &nbsp; $79<br>The Salt shirt &nbsp; $99', 15)}
${words('Free shipping Australia-wide over $100. Pay in four at checkout, no interest.', 13)}`,
        `Lumi Lane Pty Ltd, ABN 11 222 333 444, Brunswick VIC. We acknowledge the Traditional Owners of the land on which we work. <a href="https://lumilane.example/unsubscribe">Unsubscribe</a>`,
      ),
    },
    expect: { box: 'promos', codes: [], store: 'Lumi Lane' },
    traps: ['11 222 333 444'],
  },

  {
    name: 'averill-stone-triple-points-weekend',
    email: {
      fromName: 'Averill & Stone Rewards',
      fromAddress: 'rewards@email.averillstone.example',
      subject: 'Triple points this weekend, just for members',
      receivedAt: '2026-09-11T12:00:00Z',
      html: campaign(
        "That's 3 points for every £1.",
        `<tr><td bgcolor="#2b2250" style="padding:20px 28px;font-family:Georgia,serif;font-size:22px;color:#ffffff;">Averill &amp; Stone <span style="font-size:13px;font-family:Arial,sans-serif;">Rewards</span></td></tr>
<tr><td style="padding:12px 28px;font-family:Arial,sans-serif;font-size:12px;color:#777777;border-bottom:1px solid #eeeeee;">Sam Whitlock &nbsp;|&nbsp; Member no. 6331 0042 7718 &nbsp;|&nbsp; 412 points</td></tr>
<tr><td align="center" style="padding:36px 28px 8px;font-family:Georgia,serif;font-size:32px;color:#2b2250;">Triple points this weekend</td></tr>
<tr><td align="center" style="padding:0 48px 20px;font-family:Arial,sans-serif;font-size:15px;line-height:23px;color:#444444;">Homeware, beauty, the food hall, all of it. Scan your card in store, or enter <strong>3XPOINTS</strong> when you check out online.</td></tr>
<tr><td align="center" style="padding:0 28px 34px;"><a href="https://click.email.averillstone.example/r/?id=h51f2,a9" style="color:#2b2250;font-family:Arial,sans-serif;font-weight:bold;">Start shopping</a></td></tr>`,
        `Excludes gift cards, travel money and the opticians. Points are added within 7 days. To stop getting Rewards emails, <a href="https://click.email.averillstone.example/u/?id=h51f2">update your contact preferences</a>.`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['3XPOINTS'],
      headlines: { '3XPOINTS': ['points'] },
      expiresOn: { '3XPOINTS': '2026-09-13' },
    },
    traps: ['6331 0042 7718'],
  },

  {
    name: 'paperlark-birthday-one-off-code',
    email: {
      fromName: 'Paperlark',
      fromAddress: 'birthdays@paperlark.example',
      subject: 'Happy birthday Sam! 🎂 Something from us',
      receivedAt: '2026-12-18T07:00:00Z',
      html: flyer(
        'Cake not included. We did ask.',
        `${flyerText('<h1 style="text-align:center;">Happy birthday, Sam</h1>')}
${flyerText('<p style="text-align:center;">Another year, another notebook you&#39;re saving for something important. Have 15% off whatever you like, and please, write in it this time.</p>')}
${flyerText('<table align="center" border="0" cellpadding="0" cellspacing="0" style="background-color:#FBE9E7;border-collapse:collapse;"><tbody><tr><td style="padding:18px 40px;font-size:22px;font-weight:bold;text-align:center;">BDAY-4HX9R</td></tr></tbody></table>')}
${flyerText('<p style="text-align:center;font-size:13px;">Your birthday code is just for you, works once and is valid for 30 days.</p>')}`,
        `Paperlark Stationery, 18 Inkhorn Passage, Wexcombe<br><a href="https://paperlark.listmail.example/unsub?u=77">Unsubscribe</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['BDAY-4HX9R'],
      headlines: { 'BDAY-4HX9R': ['15%'] },
      expiresOn: { 'BDAY-4HX9R': '2027-01-17' },
      store: 'Paperlark',
    },
  },

  {
    name: 'dewberry-give-ten-get-ten-own-code',
    email: {
      fromName: 'Dewberry Skin',
      fromAddress: 'hi@dewberryskin.example',
      subject: 'Give £10, get £10',
      receivedAt: '2026-04-15T11:00:00Z',
      html: drip(
        'Your friends will thank you. So will we.',
        `${words('Give &pound;10, get &pound;10', 32)}
${words("You've bought from us three times now, so we're fairly sure you like us. Tell a friend: they get &pound;10 off their first order over &pound;30, and as soon as it ships we'll put &pound;10 in your account.")}
${words('Your code to share with friends:<br><strong style="font-size:24px;">SAM-W4821</strong>')}
${button('https://dewberryskin.example/refer?ref=SAM-W4821', 'Send it to a friend')}
${words('How it works: 1. Share your code. 2. They use it on their first order. 3. You both get &pound;10.', 13)}`,
        `You can't use your own code on your own order (we did think of that). <a href="https://dewberryskin.example/refer/terms">Terms</a> | <a href="https://dewberryskin.example/unsubscribe?t=8812">Unsubscribe</a>`,
      ),
    },
    expect: { box: 'promos', codes: [], store: 'Dewberry Skin' },
    traps: ['SAM-W4821'],
  },

  {
    name: 'saltleaf-a-friend-sent-you-ten-pounds',
    email: {
      fromName: 'Saltleaf Botanics',
      fromAddress: 'friends@saltleaf.example',
      subject: 'Jess has sent you £10 off',
      receivedAt: '2026-05-20T13:00:00Z',
      html: drip(
        'She says you need the face oil.',
        `${words('Jess thinks you&rsquo;d like us', 28)}
${words('&ldquo;Honestly just get the face oil&rdquo; &mdash; Jess')}
${words('Here&rsquo;s &pound;10 off your first order over &pound;30. Use this code within 14 days:')}
${words('<span style="border:1px solid #222;padding:10px 24px;font-family:Courier,monospace;font-size:20px;">JESS-T77QP</span>')}
${button('https://saltleaf.example/?friend=1', 'Have a look around')}`,
        `We've only emailed you this once, because Jess asked us to. We won't email again unless you sign up.<br>Saltleaf Botanics Ltd, 2 Quay Cottages, Saltmere`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['JESS-T77QP'],
      headlines: { 'JESS-T77QP': ['£10', '£30'] },
      expiresOn: { 'JESS-T77QP': '2026-06-03' },
      store: 'Saltleaf Botanics',
    },
  },

  {
    name: 'fieldmoor-early-access-until-thursday',
    email: {
      fromName: 'Fieldmoor',
      fromAddress: 'updates@fieldmoor.example',
      subject: "You're in early. 30% off starts now",
      preview: 'Everybody else has to wait for Friday.',
      receivedAt: '2026-11-24T08:00:00Z',
      html: campaign(
        'Everybody else has to wait for Friday.',
        `<tr><td align="center" style="padding:24px;"><img src="https://img.fieldmoor.example/logo-dark.png" width="140" alt="Fieldmoor" /></td></tr>
<tr><td align="center" bgcolor="#28342b" style="padding:44px 36px;font-family:Verdana,Arial,sans-serif;color:#ffffff;">
<table border="0" cellspacing="0" cellpadding="0" width="100%"><tr><td align="center" style="font-size:13px;letter-spacing:3px;color:#c9d6cc;">EARLY ACCESS</td></tr>
<tr><td align="center" style="font-size:36px;line-height:44px;color:#ffffff;">30% off<br />the whole hill</td></tr>
<tr><td align="center" style="padding-top:16px;font-size:14px;line-height:22px;color:#ffffff;">Tents, boots, waterproofs, that stove. Enter VIP30 at the till or online.<br />Until Thursday, 11.59pm.</td></tr></table></td></tr>
<tr><td align="center" style="padding:28px;"><a href="https://fieldmoor.example/early" style="background:#d2552f;color:#ffffff;padding:14px 32px;font-family:Verdana,Arial,sans-serif;font-size:14px;text-decoration:none;display:inline-block;">I'm going in</a></td></tr>`,
        `For Fieldmoor account holders. Not to be shared, though we can't really stop you. <a href="https://fieldmoor.example/email-settings">Email settings</a> | <a href="https://fieldmoor.example/email-stop">Unsubscribe</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['VIP30'],
      headlines: { VIP30: ['30%'] },
      expiresOn: { VIP30: '2026-11-26' },
      store: 'Fieldmoor',
    },
  },

  {
    name: 'juniper-rowe-welcome-code-no-end-date',
    email: {
      fromName: 'Juniper Rowe',
      fromAddress: 'hello@juniperrowe.example',
      subject: 'Welcome to the family (here’s 10% off)',
      receivedAt: '2026-05-06T18:44:00Z',
      html: drip(
        'Thanks for signing up!',
        `${picture('https://d3k81.cloudfiles.example/company/images/welcome-porch.jpg', '')}
${words('Hi there, neighbor', 28)}
${words("We&rsquo;re Juniper Rowe: small batches, natural fibers, pockets in everything. Since 2014 we&rsquo;ve made clothes in Portland for people who&rsquo;d rather be outside.")}
${words('To say thanks for joining, take <strong>10% off your first order</strong> with code <strong>HELLO-JR10</strong>.')}
${button('https://juniperrowe.example/collections/best-sellers', 'Shop best sellers')}
${words('Got a question? Just hit reply. A real person named Dot will get back to you.', 14)}`,
        `No longer want to receive these emails? <a href="https://manage.kmail.example/subscriptions/unsubscribe?a=XkQ2pZ">Unsubscribe</a>.<br>Juniper Rowe 1180 Alder Ave, Suite 210 Portland, OR 97209`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['HELLO-JR10'],
      headlines: { 'HELLO-JR10': ['10%'] },
      expiresOn: { 'HELLO-JR10': null },
      store: 'Juniper Rowe',
    },
  },

  {
    name: 'averill-stone-free-tote',
    email: {
      fromName: 'Averill & Stone',
      fromAddress: 'news@email.averillstone.example',
      subject: 'A free tote bag? Go on then',
      receivedAt: '2026-06-24T10:10:00Z',
      html: campaign(
        'When you spend £40 on beauty.',
        `<tr><td bgcolor="#2b2250" style="padding:20px 28px;font-family:Georgia,serif;font-size:22px;color:#ffffff;">Averill &amp; Stone</td></tr>
<tr><td><img src="https://click.email.averillstone.example/img/tote.jpg" width="600" alt="Striped canvas tote bag full of lemons" style="display:block;" /></td></tr>
<tr><td style="padding:28px 36px;font-family:Arial,sans-serif;font-size:15px;line-height:24px;color:#333333;"><strong style="font-family:Georgia,serif;font-size:24px;color:#2b2250;">Free tote bag when you spend &pound;40 on beauty</strong><br /><br />Big enough for a towel, a book and a questionable amount of picnic. Add it to your basket and enter promotional code TOTEBAG, or just ask at any beauty counter. While stocks last, one each.</td></tr>
<tr><td style="padding:0 36px 34px;"><a href="https://click.email.averillstone.example/r/?id=h60a1" style="color:#2b2250;font-family:Arial,sans-serif;font-weight:bold;">Shop beauty</a></td></tr>`,
        `Averill &amp; Stone plc, 1 High Row, Dunmarsh DM1 1AA. <a href="https://click.email.averillstone.example/u/?id=h60a1">Unsubscribe</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['TOTEBAG'],
      headlines: { TOTEBAG: ['free', 'tote'] },
      expiresOn: { TOTEBAG: null },
      store: 'Averill & Stone',
    },
    traps: ['DM1 1AA'],
  },

  {
    name: 'soleford-second-pair-half-price',
    email: {
      fromName: 'Soleford',
      fromAddress: 'club@soleford.example',
      subject: 'Two feet, two pairs 👟👟',
      receivedAt: '2026-08-20T08:05:00Z',
      html: flyer(
        'Buy one, get one half price',
        `${flyerText('<h1 style="text-align:center;">Buy one, get one half price</h1>')}
${flyerText('<p>One pair for the week, one for the weekend. Mix men&#39;s, women&#39;s and kids&#39;, and the cheaper pair is half price.</p><p>Online: use code <strong>PAIRUP</strong>. In our shops: just bring both boxes to the till.</p><p>Until 31st Aug.</p>')}
${flyerText('<p style="text-align:center;"><a href="https://soleford.us4.listmail.example/track/click?u=81bd2&amp;id=90c1f&amp;e=3c9">Pair up</a></p>')}`,
        `<em>Copyright &copy; 2026 Soleford Shoes, All rights reserved.</em><br>You can <a href="https://soleford.listmail.example/profile?u=81bd2">update your preferences</a> or <a href="https://soleford.listmail.example/unsubscribe?u=81bd2">unsubscribe from this list</a>.`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['PAIRUP'],
      headlines: { PAIRUP: ['half price'] },
      expiresOn: { PAIRUP: '2026-08-31' },
      store: 'Soleford',
    },
  },

  {
    name: 'pellwick-cyber-monday-ends-tonight',
    email: {
      fromName: 'Pellwick',
      fromAddress: 'hello@email.pellwick.example',
      subject: 'LAST DAY. Cyber Monday ends tonight.',
      receivedAt: '2026-11-30T07:00:00Z',
      html: campaign(
        '35% off, and then it really is over.',
        `<tr><td align="center" style="padding:20px 0;"><img src="https://image.email.pellwick.example/lib/fe3115707164/m/1/logo.png" width="148" alt="Pellwick" /></td></tr>
<tr><td align="center" bgcolor="#000000" style="padding:50px 20px 14px;font-family:Arial,Helvetica,sans-serif;font-size:58px;line-height:60px;font-weight:bold;color:#39ff88;">35% OFF</td></tr>
<tr><td align="center" bgcolor="#000000" style="padding:0 20px 50px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#ffffff;">everything online<br />with code <b>CYBER35</b><br /><br /><a href="https://click.email.pellwick.example/?qs=e00d71" style="color:#39ff88;">SHOP WOMEN</a> &nbsp; <a href="https://click.email.pellwick.example/?qs=e00d72" style="color:#39ff88;">SHOP MEN</a></td></tr>
<tr><td align="center" style="padding:18px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#333333;">Order by 2pm on 21 December for Christmas delivery.</td></tr>`,
        `Ends 11.59pm tonight. Online only. Pellwick Ltd, 4 Tannery Yard, Wexcombe WX9 8AG. <a href="https://click.email.pellwick.example/?qs=0f0f01">Unsubscribe</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['CYBER35'],
      headlines: { CYBER35: ['35%'] },
      expiresOn: { CYBER35: '2026-11-30' },
      store: 'Pellwick',
    },
    traps: ['WX9 8AG'],
  },

  {
    name: 'marlo-thrane-boxing-day-into-january',
    email: {
      fromName: 'Marlo & Thrane',
      fromAddress: 'news@marloandthrane.example',
      subject: 'Boxing Day sale + an extra 10% off',
      receivedAt: '2026-12-26T08:00:00Z',
      html: campaign(
        'Slippers on, laptop open.',
        `<tr><td align="center" bgcolor="#111111" style="padding:28px 0;font-family:'Helvetica Neue',Arial,sans-serif;font-size:26px;letter-spacing:6px;color:#ffffff;">MARLO &amp; THRANE</td></tr>
<tr><td align="center" class="h1" style="padding:36px 32px 6px;font-family:'Helvetica Neue',Arial,sans-serif;font-size:34px;line-height:40px;font-weight:bold;color:#b3202c;">The Boxing Day sale</td></tr>
<tr><td align="center" style="padding:0 40px 24px;font-family:'Helvetica Neue',Arial,sans-serif;font-size:16px;line-height:24px;color:#444444;">Up to half price on over 2,000 lines. Then take an <strong>extra 10% off</strong> on top with code <strong>EXTRA10</strong>, until 3 January.</td></tr>
<tr><td align="center" style="padding:0 0 36px;"><a href="https://www.marloandthrane.example/sale" style="display:inline-block;background:#b3202c;color:#ffffff;padding:13px 34px;font-family:'Helvetica Neue',Arial,sans-serif;font-size:15px;text-decoration:none;">Shop the sale</a></td></tr>`,
        `Sale stock is limited and isn't coming back. <a href="https://www.marloandthrane.example/email/off?id=7731902">Unsubscribe here</a>.`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['EXTRA10'],
      headlines: { EXTRA10: ['10%'] },
      expiresOn: { EXTRA10: '2027-01-03' },
      store: 'Marlo & Thrane',
    },
  },

  {
    name: 'averill-stone-long-newsletter-one-code-in-the-middle',
    email: {
      fromName: 'Averill & Stone',
      fromAddress: 'news@email.averillstone.example',
      subject: 'October edit: coats, candles and the new food hall',
      receivedAt: '2026-10-12T06:30:00Z',
      html: campaign(
        "What we're loving this month, floor by floor.",
        `<tr><td bgcolor="#2b2250" style="padding:20px 28px;font-family:Georgia,serif;font-size:22px;color:#ffffff;">Averill &amp; Stone</td></tr>
<tr><td style="padding:10px 28px;font-family:Arial,sans-serif;font-size:12px;color:#555555;border-bottom:1px solid #eeeeee;"><a href="https://click.email.averillstone.example/r/?id=1">Women</a> &nbsp; <a href="https://click.email.averillstone.example/r/?id=2">Men</a> &nbsp; <a href="https://click.email.averillstone.example/r/?id=3">Home</a> &nbsp; <a href="https://click.email.averillstone.example/r/?id=4">Beauty</a> &nbsp; <a href="https://click.email.averillstone.example/r/?id=5">Food</a></td></tr>
<tr><td><img src="https://click.email.averillstone.example/img/oct-coats.jpg" width="600" alt="Three wool coats on a rail" style="display:block;" /></td></tr>
<tr><td style="padding:28px 36px;font-family:Arial,sans-serif;font-size:15px;line-height:24px;color:#333333;"><strong style="font-family:Georgia,serif;font-size:24px;color:#2b2250;">First floor: the coat edit</strong><br /><br />Wool, wadded, waxed, or one of each. Our buyers have been to three mills and one very cold field to find this year's. From &pound;95. The Harcourt (style AS-20771) is back in camel, which sold out by Bonfire Night last time.</td></tr>
<tr><td style="padding:0 36px;"><table width="100%" border="0" cellspacing="0" cellpadding="0"><tr>
<td width="50%" valign="top" style="padding-right:10px;font-family:Arial,sans-serif;font-size:14px;line-height:21px;color:#333333;"><img src="https://click.email.averillstone.example/img/boots.jpg" width="250" alt="Ankle boots" /><br /><strong>Ankle boots</strong><br />Made for puddles. From &pound;79.</td>
<td width="50%" valign="top" style="padding-left:10px;font-family:Arial,sans-serif;font-size:14px;line-height:21px;color:#333333;"><img src="https://click.email.averillstone.example/img/scarves.jpg" width="250" alt="Lambswool scarves" /><br /><strong>Lambswool scarves</strong><br />Made in the Borders. &pound;35 each or two for &pound;60.</td></tr></table></td></tr>
<tr><td style="padding:32px 36px;font-family:Arial,sans-serif;font-size:15px;line-height:24px;color:#333333;"><strong style="font-family:Georgia,serif;font-size:24px;color:#2b2250;">Second floor: home</strong><br /><br />Candles are lit, throws are out, and for the next few days there's 15% off homeware when you use HOME15 online. Offer ends 23:59 on Wednesday 21 October 2026.<br /><br /><a href="https://click.email.averillstone.example/r/?id=6" style="color:#2b2250;font-weight:bold;">Shop home</a></td></tr>
<tr><td style="padding:0 36px;"><table width="100%" border="0" cellspacing="0" cellpadding="0" style="font-family:Arial,sans-serif;font-size:13px;line-height:20px;color:#333333;"><tr>
<td width="33%" valign="top"><img src="https://click.email.averillstone.example/img/throw.jpg" width="164" alt="Checked wool throw" /><br />Checked wool throw<br />AS-31180<br />&pound;65</td>
<td width="33%" valign="top"><img src="https://click.email.averillstone.example/img/candle.jpg" width="164" alt="Fig and smoke candle" /><br />Fig and smoke candle<br />AS-31402<br />&pound;22</td>
<td width="33%" valign="top"><img src="https://click.email.averillstone.example/img/lamp.jpg" width="164" alt="Small brass lamp" /><br />Small brass lamp<br />AS-30077<br />&pound;48</td></tr></table></td></tr>
<tr><td style="padding:32px 36px;font-family:Arial,sans-serif;font-size:15px;line-height:24px;color:#333333;"><strong style="font-family:Georgia,serif;font-size:24px;color:#2b2250;">Third floor: small people</strong><br /><br />Half term starts on Monday 26 October, so we've moved the sofas and put in a den. There's a story every day at 11am, a biscuit afterwards, and a costume rail for Halloween with everything under &pound;20. The skeleton pyjamas glow in the dark, which we're told is the entire point. If you need school shoes measured, book first: the queue last year reached the escalator, and one father read a whole newspaper in it.<br /><br /><a href="https://click.email.averillstone.example/r/?id=8" style="color:#2b2250;font-weight:bold;">Book a shoe fitting</a></td></tr>
<tr><td style="padding:0 36px 32px;font-family:Arial,sans-serif;font-size:15px;line-height:24px;color:#333333;"><strong style="font-family:Georgia,serif;font-size:24px;color:#2b2250;">The menswear question</strong><br /><br />A reader called Desmond wrote in to ask whether brown shoes can be worn with a navy suit. Yes, Desmond. We asked our tailor, Mr Oduya, who has been cutting suits here since 1991, and he put down his chalk to say it twice. His other rules: the last button is for show, nobody has ever regretted a good belt, and a jacket that fits in the shoulder can be mended everywhere else. Alterations start at &pound;12 and take about a week. Made to measure starts at &pound;495, with three fittings, and he'll want to know what you keep in your pockets.</td></tr>
<tr><td bgcolor="#f6f2ff" style="padding:32px 36px;font-family:Arial,sans-serif;font-size:15px;line-height:24px;color:#333333;"><strong style="font-family:Georgia,serif;font-size:24px;color:#2b2250;">Ground floor: beauty masterclass</strong><br /><br />Thursday 22 October, 6pm, with a glass of something. Tickets are &pound;20 and you get it all back against anything you buy on the night. Book at the counter.</td></tr>
<tr><td style="padding:32px 36px;font-family:Arial,sans-serif;font-size:15px;line-height:24px;color:#333333;"><strong style="font-family:Georgia,serif;font-size:24px;color:#2b2250;">Lower ground: the new food hall</strong><br /><br />A proper cheese counter, bread at 8am, and a man called Aldo who has opinions about ham. Christmas hampers can be ordered from 2 November. The big one (hamper H-104) has two cheeses, a whole ham, and a pudding made in Dunmarsh by three sisters who won't tell us what's in it. We've asked every year since 2009.<br /><br />Until then: the soup of the week is celeriac and apple, the sausage rolls come out at 10, 12 and 3, and there are 14 kinds of marmalade. Please don't ask Aldo to pick a favourite. He'll tell you, and you'll miss your train.<br /><br /><a href="https://click.email.averillstone.example/r/?id=7" style="color:#2b2250;font-weight:bold;">See what's cooking</a></td></tr>
<tr><td align="center" bgcolor="#eeeeee" style="padding:20px;font-family:Arial,sans-serif;font-size:13px;line-height:20px;color:#444444;">Dunmarsh store: Mon-Sat 9.30am-7pm, Sun 11am-5pm. Car park postcode for sat nav: DM1 1AB. Call 01632 960 221.</td></tr>`,
        `Averill &amp; Stone plc, 1 High Row, Dunmarsh DM1 1AA. Registered in England 00417702. Prices correct on 12 October 2026. You get this newsletter because you have an Averill &amp; Stone account. <a href="https://click.email.averillstone.example/u/?id=0">Unsubscribe</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['HOME15'],
      headlines: { HOME15: ['15%'] },
      expiresOn: { HOME15: '2026-10-21' },
      store: 'Averill & Stone',
    },
    traps: ['AS-20771', 'AS-31180', 'AS-31402', 'AS-30077', 'H-104', 'DM1 1AB', '00417702'],
  },

  {
    name: 'toe-and-heel-code-only-in-the-small-print',
    email: {
      fromName: 'Toe & Heel Sock Co',
      fromAddress: 'socks@toeandheel.example',
      subject: 'Cold feet?',
      receivedAt: '2026-11-23T16:00:00Z',
      html: `<html><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"><title>Cold feet?</title></head>
<body style="margin:0;padding:0;font-family:Georgia,serif;">
<table width="560" align="center" cellpadding="0" cellspacing="0"><tr><td style="padding:30px 0;text-align:center;font-size:30px;">Cold feet? 10% off all wool socks.</td></tr>
<tr><td style="text-align:center;padding-bottom:30px;"><a href="https://toeandheel.example/wool" style="font-size:18px;color:#7a1f1f;">Warm them up</a></td></tr></table>
<table width="560" align="center" cellpadding="0" cellspacing="0"><tr><td style="border-top:1px solid #cccccc;padding:16px 0;font-size:10px;line-height:15px;color:#999999;">
Terms and conditions: 1. The promoter is Toe &amp; Heel Sock Co Ltd, 40 Darn Street, Dunmarsh DM4 9TR (company number 10448827). 2. This offer gives 10% off any item in the Wool category at toeandheel.example. 3. To redeem, enter promotional code SOCK10 at the checkout. The code must be entered before payment; we are unable to apply it afterwards. 4. Offer valid until 23:59 on 06/12/2026. 5. One use per customer. 6. Not valid on gift subscriptions, sale items or socks already on your feet. 7. Delivery is charged at &pound;2.95, or free on orders over &pound;25. 8. We reserve the right to withdraw this offer at any time. 9. Your statutory rights are not affected. 10. The promoter's decision is final.<br><br>
How we use your data: we hold your name, email address and shoe size. We do not sell any of them. You can ask for a copy or ask us to delete them at any time by writing to privacy@toeandheel.example. Toe &amp; Heel Sock Co Ltd is registered with the data protection regulator, registration ZB118204.<br><br>
You are getting this email because you bought socks from us or ticked the box. <a href="https://toeandheel.example/u">Unsubscribe</a>. Please don't reply to this address, it is only a sock drawer.</td></tr></table>
</body></html>`,
    },
    expect: {
      box: 'promos',
      codes: ['SOCK10'],
      headlines: { SOCK10: ['10%'] },
      expiresOn: { SOCK10: '2026-12-06' },
      store: 'Toe & Heel Sock Co',
    },
    traps: ['DM4 9TR', '10448827', 'ZB118204'],
  },

  {
    name: 'saltleaf-flash-sale-emoji-subject',
    email: {
      fromName: 'Saltleaf Botanics',
      fromAddress: 'news@saltleaf.example',
      subject: '⚡️⚡️ 6 HOURS LEFT ⚡️⚡️ 40% OFF',
      receivedAt: '2026-05-14T17:00:00Z',
      html: drip(
        '⏰ tick tock',
        `${words('⏰ FLASH SALE ⏰', 30)}
${words('<span style="font-size:52px;font-weight:bold;">40% OFF</span><br>the entire site')}
${words('👉 <strong>FLASH40</strong> 👈', 24)}
${words('Ends at midnight tonight. Like, actually.')}
${button('https://saltleaf.example/collections/all', 'GO GO GO')}`,
        `Can't be used with other offers. <a href="https://saltleaf.example/quiet">Unsubscribe</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['FLASH40'],
      headlines: { FLASH40: ['40%'] },
      expiresOn: { FLASH40: '2026-05-14' },
      store: 'Saltleaf Botanics',
    },
  },

  {
    name: 'tumbledown-toys-giveaway',
    email: {
      fromName: 'Tumbledown Toys',
      fromAddress: 'play@tumbledowntoys.example',
      subject: 'WIN a year of toys (yes, a whole year) 🎉',
      receivedAt: '2026-06-08T09:00:00Z',
      html: flyer(
        'One lucky playroom. Twelve parcels.',
        `${flyerText('<h1>Win a year of toys</h1><p>We&#39;re five! To celebrate, one of you will win a parcel worth &pound;50 every month for a year.</p>')}
${flyerText('<p><strong>To enter:</strong></p><ol><li>Follow us on Flockr</li><li>Tag two friends under our birthday post</li><li>Pop your email in at the link below</li></ol><p><a href="https://tumbledowntoys.example/win">Enter now</a></p>')}
${flyerText('<p>Closes at midnight on 30 June. While you&#39;re there, have a look at the new wooden train sets, from &pound;24.</p>')}`,
        `UK residents aged 18 or over. No purchase necessary. One entry per person. Winner picked at random and told by 7 July 2026. <a href="https://tumbledowntoys.listmail.example/unsub">Unsubscribe</a>`,
      ),
    },
    expect: { box: 'promos', codes: [], store: 'Tumbledown Toys' },
  },

  {
    name: 'fable-quill-voucher-number-at-the-till',
    email: {
      fromName: 'Fable & Quill Books',
      fromAddress: 'readers@fableandquill.example',
      subject: 'Your £5 reader reward has arrived',
      receivedAt: '2026-11-02T10:30:00Z',
      html: campaign(
        "You've earned it, one chapter at a time.",
        `<tr><td align="center" style="padding:30px 0 10px;font-family:'Times New Roman',serif;font-size:28px;color:#40210f;">Fable &amp; Quill</td></tr>
<tr><td style="padding:10px 40px 20px;font-family:'Times New Roman',serif;font-size:17px;line-height:26px;color:#40210f;">Dear Sam,<br /><br />You've collected enough stamps for a reward. Take &pound;5 off when you spend &pound;30 in any of our shops: show this voucher at the till, on your phone or on paper.</td></tr>
<tr><td align="center" style="padding:0 40px 24px;"><table border="0" cellspacing="0" cellpadding="0" style="border:1px solid #40210f;"><tr><td align="center" style="padding:20px 30px 6px;font-family:'Times New Roman',serif;font-size:30px;color:#40210f;">&pound;5 OFF</td></tr><tr><td align="center" style="padding:0 30px;"><img src="https://fableandquill.example/bc/9826004177332190.png" width="280" height="70" alt="" /></td></tr><tr><td align="center" style="padding:6px 30px 20px;font-family:Arial,sans-serif;font-size:14px;color:#40210f;">Voucher number 9826004177332190<br />Valid until 31/12/2026</td></tr></table></td></tr>`,
        `One voucher per visit. Can't be exchanged for cash or used on book tokens. <a href="https://fableandquill.example/emails">Change what we send you</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['9826004177332190'],
      headlines: { '9826004177332190': ['£5', '£30'] },
      expiresOn: { '9826004177332190': '2026-12-31' },
      store: 'Fable & Quill Books',
    },
  },

  {
    name: 'framewell-us-code-starting-with-a-number',
    email: {
      fromName: 'Framewell Eyewear',
      fromAddress: 'specs@e.framewell.example',
      subject: 'See the savings: 40% off frames',
      receivedAt: '2026-12-08T14:30:00Z',
      html: campaign(
        'Your eyes. Our discount.',
        `<tr><td align="center" style="padding:22px;font-family:Arial,sans-serif;font-size:24px;font-weight:bold;color:#0a7d7a;">framewell</td></tr>
<tr><td align="center" style="padding:10px 30px;font-family:Arial,sans-serif;font-size:34px;line-height:40px;color:#222222;">40% off all frames</td></tr>
<tr><td align="center" style="padding:0 40px 16px;font-family:Arial,sans-serif;font-size:15px;line-height:23px;color:#555555;">Got vision benefits left? They don't roll over. Frames start at $59 and that's before the discount.</td></tr>
<tr><td align="center" style="padding:0 40px 30px;"><table border="0" cellspacing="0" cellpadding="0"><tr><td style="padding:12px 20px;border:1px solid #0a7d7a;font-family:Arial,sans-serif;font-size:15px;color:#0a7d7a;">Coupon code: <b>40FRAMES</b></td><td bgcolor="#0a7d7a" style="padding:12px 20px;"><a href="https://e.framewell.example/c/9921/shop" style="font-family:Arial,sans-serif;font-size:15px;color:#ffffff;text-decoration:none;">Shop frames</a></td></tr></table></td></tr>`,
        `Coupon expires 12/31/26. Lenses and exams not included. Not valid with insurance in all states.<br />Framewell Eyewear Inc., 88 Lakeshore Blvd, Madison, WI 53703 | <a href="https://e.framewell.example/unsub">Unsubscribe</a> | <a href="https://e.framewell.example/privacy">Privacy</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['40FRAMES'],
      headlines: { '40FRAMES': ['40%'] },
      expiresOn: { '40FRAMES': '2026-12-31' },
      store: 'Framewell Eyewear',
    },
  },

  {
    name: 'paperlark-preview-padding',
    email: {
      fromName: 'Paperlark',
      fromAddress: 'hello@paperlark.example',
      subject: 'New diaries. Same good intentions.',
      preview: 'It’s 2027 in here already.',
      receivedAt: '2026-10-09T07:15:00Z',
      html: flyer(
        `It&#8217;s 2027 in here already.${'&#847;&zwnj;&nbsp;&#8199;&shy;'.repeat(80)}`,
        `${flyerText('<h2>The 2027 diaries have landed</h2><p>Day to a page, week to view, and one for people who only ever write in January.</p>')}
${flyerText('<p>Order early and get <strong>&pound;4 off any diary</strong>. Just add NOTED4 in the promo box when you pay. Ends Weds 14 Oct.</p><p><a href="https://paperlark.example/diaries">See the diaries</a></p>')}`,
        `Paperlark Stationery, 18 Inkhorn Passage, Wexcombe<br><a href="https://paperlark.listmail.example/unsub?u=77">Unsubscribe</a>`,
      ),
    },
    expect: {
      box: 'promos',
      codes: ['NOTED4'],
      headlines: { NOTED4: ['£4'] },
      expiresOn: { NOTED4: '2026-10-14' },
      store: 'Paperlark',
    },
  },

  {
    name: 'copperfin-final-markdowns-no-code',
    email: {
      fromName: 'Copperfin Swim',
      fromAddress: 'waves@copperfin.example',
      subject: 'Final sale: extra markdowns just taken 🌊',
      receivedAt: '2026-08-31T13:10:00Z',
      html: drip(
        'Up to 70% off. Sizes are going fast.',
        `${picture('https://copperfin.example/e/aug31.jpg', 'Swimsuits drying on a fence')}
${words('Up to 70% off', 36)}
${words('Summer&rsquo;s last call. We just took another cut on over 200 styles, and once they&rsquo;re gone, they&rsquo;re gone. All final sale markdowns shown in cart.')}
${button('https://copperfin.example/sale', 'Shop final sale')}
${words('One-pieces from $29<br>Rash guards from $19<br>Board shorts from $22', 15)}`,
        `Final sale items can't be returned or exchanged. Copperfin Swim LLC, PO Box 4471, Wilmington, NC 28402. <a href="https://copperfin.example/unsubscribe">Unsubscribe</a>`,
      ),
    },
    expect: { box: 'promos', codes: [], store: 'Copperfin Swim' },
  },

  {
    name: 'prairie-oak-price-drop-no-code',
    email: {
      fromName: 'Prairie & Oak Home',
      fromAddress: 'alerts@prairieoak.example',
      subject: 'Price drop on something you viewed',
      receivedAt: '2026-01-13T20:05:00Z',
      html: campaign(
        'The Alder side table is now $89.',
        `<tr><td style="padding:22px 28px;font-family:Arial,sans-serif;font-size:20px;color:#5b4632;">Prairie &amp; Oak</td></tr>
<tr><td style="padding:0 28px 12px;font-family:Arial,sans-serif;font-size:22px;color:#222222;">Good timing. The price just dropped.</td></tr>
<tr><td style="padding:0 28px 24px;"><table width="100%" border="0" cellspacing="0" cellpadding="0"><tr><td width="200"><img src="https://img.prairieoak.example/sku/PO-77140.jpg" width="190" alt="Alder side table" /></td><td style="font-family:Arial,sans-serif;font-size:15px;line-height:24px;color:#333333;"><strong>Alder side table, walnut</strong><br />SKU: PO-77140<br /><span style="text-decoration:line-through;color:#999999;">$129.00</span> <span style="color:#b3202c;font-weight:bold;">$89.00</span><br />Ships free<br /><br /><a href="https://prairieoak.example/p/alder-side-table" style="background:#5b4632;color:#ffffff;padding:10px 22px;text-decoration:none;">Buy now</a></td></tr></table></td></tr>
<tr><td style="padding:0 28px 30px;font-family:Arial,sans-serif;font-size:14px;color:#555555;">You may also like: <a href="https://prairieoak.example/lamps">table lamps</a>, <a href="https://prairieoak.example/rugs">rugs under $200</a>, <a href="https://prairieoak.example/sale">everything on sale</a>.</td></tr>`,
        `Prices and availability may change. Prairie &amp; Oak Home, 2100 Grain St, Omaha, NE 68102. <a href="https://prairieoak.example/unsubscribe">Unsubscribe</a>`,
      ),
    },
    expect: { box: 'promos', codes: [], store: 'Prairie & Oak Home' },
    traps: ['PO-77140'],
  },
];
