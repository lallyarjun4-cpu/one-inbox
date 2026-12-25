// Receipts, orders, parcels, returns and refunds. They stay in the inbox, and some carry a code for
// next time.

import { campaign, fromPlainText, notice, orderLine, orderMail } from './markup.ts';
import type { Sample } from './types.ts';

export const inboxOrders: Sample[] = [
  {
    name: 'wren-wheel-order-with-thank-you-code',
    email: {
      fromName: 'Wren & Wheel Ceramics',
      fromAddress: 'orders@wrenandwheel.example',
      subject: 'Order #1048 confirmed',
      receivedAt: '2026-10-16T19:20:00Z',
      html: orderMail(
        'Wren &amp; Wheel Ceramics',
        'Order #1048',
        `<h2 style="font-weight: normal; font-size: 24px;">Thank you for your purchase!</h2>
<p style="color: #777; line-height: 150%; font-size: 16px;">Hi Sam, I'm wrapping your order now. It should reach you by Tuesday 3 November.</p>
<table class="row" style="width: 100%;">${orderLine('Speckled mug &times; 2', 'Oat', '&pound;44.00')}${orderLine('Serving bowl &times; 1', 'Large / Moss', '&pound;58.00')}</table>
<table class="row subtotal-lines" style="width: 100%; margin-top: 15px; border-top: 1px solid #e5e5e5;"><tr><td>Subtotal</td><td align="right">&pound;102.00</td></tr><tr><td>Shipping</td><td align="right">&pound;4.95</td></tr><tr><td><strong>Total</strong></td><td align="right"><strong>&pound;106.95 GBP</strong></td></tr></table>
<p style="color: #777; line-height: 150%; font-size: 16px;">A small thank you: 10% off your next order with THANKS10.</p>`,
        `If you have any questions, reply to this email or contact me at <a href="mailto:orders@wrenandwheel.example">orders@wrenandwheel.example</a>`,
      ),
    },
    expect: {
      box: 'inbox',
      codes: ['THANKS10'],
      headlines: { THANKS10: ['10%'] },
      expiresOn: { THANKS10: null },
      store: 'Wren & Wheel Ceramics',
    },
    traps: ['#1048'],
  },

  {
    name: 'pellwick-on-its-way-with-next-order-code',
    email: {
      fromName: 'Pellwick',
      fromAddress: 'orders@email.pellwick.example',
      subject: 'Your order is on its way',
      receivedAt: '2026-03-25T15:00:00Z',
      html: campaign(
        'Order PW-7731902 has left our warehouse.',
        `<tr><td align="center" style="padding:20px 0;"><img src="https://image.email.pellwick.example/lib/fe3115707164/m/1/logo.png" width="148" alt="Pellwick" /></td></tr>
<tr><td style="padding:10px 32px;font-family:Arial,Helvetica,sans-serif;font-size:22px;color:#1f3b2d;">It's on its way</td></tr>
<tr><td style="padding:0 32px 16px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#333333;">Hi Sam, order PW-7731902 is with ParcelHare and should be with you on Friday 27 March.<br /><br />Tracking number: <a href="https://click.email.pellwick.example/?qs=trk">PH4829113027GB</a></td></tr>
<tr><td style="padding:0 32px 20px;"><table width="100%" border="0" cellspacing="0" cellpadding="6" style="font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#333333;border-top:1px solid #dddddd;"><tr><td>Trench coat, sage, 12</td><td align="right">&pound;74.25</td></tr><tr><td>Delivery</td><td align="right">Free</td></tr></table></td></tr>
<tr><td align="center" bgcolor="#eef3ef" style="padding:22px 32px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:21px;color:#1f3b2d;"><b>15% off your next order</b><br />Use NEXT15. Valid for 30 days.</td></tr>`,
        `Need to send something back? You have 28 days. <a href="https://click.email.pellwick.example/?qs=ret">Start a return</a>. Pellwick Ltd, 4 Tannery Yard, Wexcombe WX9 8AG`,
      ),
    },
    expect: {
      box: 'inbox',
      codes: ['NEXT15'],
      headlines: { NEXT15: ['15%'] },
      expiresOn: { NEXT15: '2026-04-24' },
      store: 'Pellwick',
    },
    traps: ['PW-7731902', 'PH4829113027GB', 'WX9 8AG'],
  },

  {
    name: 'paperlark-delivered-five-pounds-off-next',
    email: {
      fromName: 'Paperlark',
      fromAddress: 'orders@paperlark.example',
      subject: 'Delivered: order PL-20977',
      receivedAt: '2027-03-03T13:12:00Z',
      html: notice(
        'Paperlark',
        `<h1>Your parcel has arrived</h1>
<p>We left it with your neighbour at number 14. Say hello from us.</p>
<table width="100%" cellpadding="8" cellspacing="0" role="presentation" style="border: 1px solid #eaeaec;"><tr><td>Order</td><td>PL-20977</td></tr><tr><td>Delivered</td><td>3 March 2027, 12:58</td></tr><tr><td>Items</td><td>Dot grid notebook, 2 gel pens</td></tr></table>
<p>Running low already? Take &pound;5 off your next order over &pound;25 with code <strong>ENJOY5</strong>, until 31 March.</p>`,
        `Something wrong with your order? <a href="https://paperlark.example/help">Tell us</a> within 30 days.`,
      ),
    },
    expect: {
      box: 'inbox',
      codes: ['ENJOY5'],
      headlines: { ENJOY5: ['£5', '£25'] },
      expiresOn: { ENJOY5: '2027-03-31' },
      store: 'Paperlark',
    },
    traps: ['PL-20977'],
  },

  {
    name: 'kettlewick-refund-with-a-sorry-code',
    email: {
      fromName: 'Kettlewick Electricals',
      fromAddress: 'service@kettlewick.example',
      subject: 'We’ve refunded your kettle',
      receivedAt: '2026-11-10T14:05:00Z',
      html: notice(
        'Kettlewick',
        `<h1>Your refund is on its way</h1>
<p>Hi Sam,</p>
<p>We've refunded &pound;49.99 to your card ending 4417. It usually shows up within 5 working days, by Tuesday 17 November.</p>
<p>Refund reference: RF-99120<br />Original order: KE-5520184</p>
<p>We're sorry the kettle turned up with no lid. If you give us another go, SORRY10 will take &pound;10 off your next order.</p>`,
        `Kettlewick Electricals, customer service 01632 960 300`,
      ),
    },
    expect: {
      box: 'inbox',
      codes: ['SORRY10'],
      headlines: { SORRY10: ['£10'] },
      expiresOn: { SORRY10: null },
      store: 'Kettlewick Electricals',
    },
    traps: ['RF-99120', 'KE-5520184'],
  },

  {
    name: 'brindlecub-late-parcel-apology',
    email: {
      fromName: 'Brindlecub',
      fromAddress: 'help@brindlecub.example',
      subject: 'Your order is running late, sorry',
      receivedAt: '2026-12-11T09:40:00Z',
      text: `Hi Sam,

Order BC-30418 should have been with you yesterday and it isn't. The courier's sorting centre has been under a foot of snow since Tuesday.

New delivery date: Monday 14 December. You don't need to do anything.

It's not good enough in December, so here's 15% off for next time. The code is OOPS-15 and you can use it any time up to 31 December.

If Monday comes and goes, reply to this and we'll sort it the same day.

Hana
Brindlecub customer care`,
    },
    expect: {
      box: 'inbox',
      codes: ['OOPS-15'],
      headlines: { 'OOPS-15': ['15%'] },
      expiresOn: { 'OOPS-15': '2026-12-31' },
      store: 'Brindlecub',
    },
    traps: ['BC-30418'],
  },

  {
    name: 'noshdash-receipt-with-code-until-sunday',
    email: {
      fromName: 'Nosh Dash',
      fromAddress: 'receipts@noshdash.example',
      subject: 'Your Nosh Dash receipt: Wok Garden',
      receivedAt: '2026-09-29T19:48:00Z',
      html: notice(
        'Nosh Dash',
        `<h1>Thanks for your order, Sam</h1>
<p>Order ND-7719-2204 &middot; 29 September, 20:41</p>
<table width="100%" cellpadding="6" cellspacing="0" role="presentation"><tr><td>1 &times; Salt and pepper squid</td><td align="right">&pound;6.50</td></tr><tr><td>1 &times; Kung pao aubergine</td><td align="right">&pound;9.20</td></tr><tr><td>2 &times; Egg fried rice</td><td align="right">&pound;6.40</td></tr><tr><td>Delivery and service</td><td align="right">&pound;3.48</td></tr><tr><td style="border-top: 1px solid #eaeaec;"><b>Total</b></td><td align="right" style="border-top: 1px solid #eaeaec;"><b>&pound;25.58</b></td></tr></table>
<p>Paid by card ending 4417.</p>
<p style="background-color: #fff3d6; padding: 12px;">Same again? 20% off your next order with <b>AGAIN20</b>. Expires Sunday.</p>`,
        `Something missing? <a href="https://noshdash.example/help">Get help with this order</a>`,
      ),
    },
    expect: {
      box: 'inbox',
      codes: ['AGAIN20'],
      headlines: { AGAIN20: ['20%'] },
      expiresOn: { AGAIN20: '2026-10-04' },
      store: 'Nosh Dash',
    },
    traps: ['ND-7719-2204'],
  },

  {
    name: 'fairacre-till-receipt-coupon-number-with-spaces',
    email: {
      fromName: 'Fairacre',
      fromAddress: 'receipts@email.fairacre.example',
      subject: 'Your receipt from Fairacre Wexcombe',
      receivedAt: '2026-10-05T17:32:00Z',
      html: fromPlainText(`FAIRACRE WEXCOMBE
VAT No GB 482 9913 07

SEMI SKIMMED 2L            1.45
BANANAS LOOSE 0.84KG       0.76
SOURDOUGH 800G             2.60
FARMHOUSE CHEDDAR          3.95
4 ITEMS         TOTAL   GBP 8.76
CONTACTLESS                8.76

05/10/2026 18:29  STORE 0417  TILL 22  TRANS 9981

------------------------------------
GBP 2 OFF your next shop over GBP 20
Coupon number 4411 2093 8876
Valid until 19/10/2026
------------------------------------

Thank you for shopping with us`),
    },
    expect: {
      box: 'inbox',
      codes: ['4411 2093 8876'],
      expiresOn: { '4411 2093 8876': '2026-10-19' },
      store: 'Fairacre',
    },
    traps: ['GB 482 9913 07', 'TRANS 9981'],
  },

  {
    name: 'makerly-order-with-a-note-from-the-seller',
    email: {
      fromName: 'Makerly',
      fromAddress: 'transaction@makerly.example',
      subject: 'You bought “Hand-dyed sock yarn” from PickleAndPip',
      receivedAt: '2026-08-25T20:11:00Z',
      text: `Thanks for your order, Sam!

Receipt #2291044817
Shop: PickleAndPip

  Hand-dyed sock yarn, "Puddle"   x 1   £17.00
  Postage (Tracked 48)                  £3.40
  Order total                           £20.40

Posts to:
Sam Whitlock
Flat 3, 22 Hopper Road
Dunmarsh DM2 6TS

Note from PickleAndPip:
"Hi Sam, thank you so much!! It'll go in the post tomorrow. If you come back for more, REPEAT12 gets you 12% off. Happy knitting, Pip x"

View your order: https://www.makerly.example/your/purchases/2291044817
Makerly Marketplace Ltd`,
    },
    expect: {
      box: 'inbox',
      codes: ['REPEAT12'],
      headlines: { REPEAT12: ['12%'] },
      expiresOn: { REPEAT12: null },
    },
    traps: ['#2291044817', 'DM2 6TS'],
  },

  {
    name: 'soleford-return-received-free-delivery-code',
    email: {
      fromName: 'Soleford',
      fromAddress: 'returns@soleford.example',
      subject: 'We’ve got your return',
      receivedAt: '2026-06-17T10:25:00Z',
      html: notice(
        'Soleford',
        `<h1>Your boots are back with us</h1>
<p>Return number RMA-20418. We'll check them over and refund &pound;85.00 to your original payment method within 3 days.</p>
<p>Did they just not fit? Order another size within 14 days and enter <b>SWAPFREE</b> for free delivery on the new pair.</p>`,
        `Soleford Shoes, returns team. This is a message about your order, so there's no unsubscribe link.`,
      ),
    },
    expect: {
      box: 'inbox',
      codes: ['SWAPFREE'],
      headlines: { SWAPFREE: ['free'] },
      expiresOn: { SWAPFREE: '2026-07-01' },
      store: 'Soleford',
    },
    traps: ['RMA-20418'],
  },

  {
    name: 'averill-stone-ready-to-collect-cafe-code',
    email: {
      fromName: 'Averill & Stone',
      fromAddress: 'orders@email.averillstone.example',
      subject: 'Your order is ready to collect',
      receivedAt: '2026-11-13T11:15:00Z',
      html: campaign(
        'Bring your collection code.',
        `<tr><td bgcolor="#2b2250" style="padding:20px 28px;font-family:Georgia,serif;font-size:22px;color:#ffffff;">Averill &amp; Stone</td></tr>
<tr><td style="padding:24px 28px 10px;font-family:Arial,sans-serif;font-size:15px;line-height:23px;color:#333333;">Hi Sam, your cushion covers are waiting at the collection desk on the second floor. We'll keep them until Friday 27 November.</td></tr>
<tr><td align="center" style="padding:10px 28px 20px;"><table border="0" cellspacing="0" cellpadding="14" style="border:1px solid #2b2250;font-family:Arial,sans-serif;"><tr><td align="center">Collection code<br /><b style="font-size:30px;">4821</b></td><td align="center">Order<br /><b>AS70155320</b></td></tr></table></td></tr>
<tr><td style="padding:0 28px 28px;font-family:Arial,sans-serif;font-size:14px;line-height:22px;color:#333333;">Stop for a coffee while you're in. Show promo code BREW at the caf&eacute; till and it's free.</td></tr>`,
        `Bring photo ID if someone else is collecting. Averill &amp; Stone plc, 1 High Row, Dunmarsh`,
      ),
    },
    expect: {
      box: 'inbox',
      codes: ['BREW'],
      headlines: { BREW: ['free'] },
      store: 'Averill & Stone',
    },
    traps: ['4821', 'AS70155320'],
  },

  {
    name: 'dewberry-order-one-code-for-you-one-for-friends',
    email: {
      fromName: 'Dewberry Skin',
      fromAddress: 'orders@dewberryskin.example',
      subject: 'Order DS-55120 confirmed ✨',
      receivedAt: '2026-01-26T21:03:00Z',
      html: orderMail(
        'Dewberry Skin',
        'Order DS-55120',
        `<h2 style="font-weight: normal; font-size: 24px;">Got it! We're packing your order</h2>
<table class="row" style="width: 100%;">${orderLine('Cloud cleanser', '150ml', '&pound;18.00')}${orderLine('Overnight oil', '30ml', '&pound;32.00')}</table>
<p style="font-size: 16px;"><strong>Total &pound;50.00</strong></p>
<table class="row" style="width: 100%; border-top: 1px solid #e5e5e5;"><tr>
<td width="50%" valign="top" style="padding: 20px 10px 0 0;"><strong>For you</strong><br>10% off your next order<br>NEXT10</td>
<td width="50%" valign="top" style="padding: 20px 0 0 10px;"><strong>For your friends</strong><br>Share your code and they'll get &pound;10 off their first order<br>SAM-K2291</td>
</tr></table>`,
        `Questions? Reply to this email and one of us will get back to you.`,
      ),
    },
    expect: {
      box: 'inbox',
      codes: ['NEXT10'],
      headlines: { NEXT10: ['10%'] },
      expiresOn: { NEXT10: null },
      store: 'Dewberry Skin',
    },
    traps: ['DS-55120', 'SAM-K2291'],
  },

  {
    name: 'harvest-row-us-receipt-with-coupon',
    email: {
      fromName: 'Harvest Row Market',
      fromAddress: 'receipts@harvestrow.example',
      subject: 'Your e-receipt from Harvest Row Market',
      receivedAt: '2026-12-16T23:05:00Z',
      text: `HARVEST ROW MARKET #112
900 E 14TH ST, DES MOINES, IA 50316

12/16/2026  5:02 PM  REG 04  CASHIER: DEB

ORG EGGS 18CT         $6.49
SOURDOUGH             $4.99
COLD BREW 48OZ        $5.79
SUBTOTAL             $17.27
TAX                   $0.00
TOTAL                $17.27
DEBIT ****4417       $17.27

TC# 8841 2207 0093 1126

*** $5 OFF $25 ON YOUR NEXT TRIP ***
COUPON CODE 5OFF25   EXP 01/15/2027

HOW DID WE DO? harvestrow.example/survey`,
    },
    expect: {
      box: 'inbox',
      codes: ['5OFF25'],
      headlines: { '5OFF25': ['$5', '$25'] },
      expiresOn: { '5OFF25': '2027-01-15' },
      store: 'Harvest Row Market',
    },
    traps: ['TC# 8841 2207 0093 1126'],
  },

  {
    name: 'loftmere-order-with-product-codes',
    email: {
      fromName: 'Loftmere',
      fromAddress: 'orders@loftmere.example',
      subject: 'Order confirmation LM-558210',
      receivedAt: '2026-05-11T12:30:00Z',
      html: orderMail(
        'Loftmere',
        'LM-558210',
        `<p style="font-size: 16px; line-height: 150%;">Thank you for your order. We'll ring you a week before delivery to agree a day.</p>
<table class="row" style="width: 100%;">${orderLine('Alder three seater', 'Product code LM-2207-OAK', '&pound;1,299.00')}${orderLine('Fabric care kit', 'Product code LM-0091', '&pound;25.00')}</table>
<p style="font-size: 16px;"><strong>Paid: &pound;1,324.00</strong><br>Deliver to: 22 Hopper Road, Dunmarsh DM2 6TS<br>Estimated delivery: 8 to 10 weeks</p>`,
        `Your customer number is 44718820. Please quote it if you call us on 01632 960 610.`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'Loftmere' },
    traps: ['LM-558210', 'LM-2207-OAK', 'LM-0091', 'DM2 6TS', '44718820'],
  },

  {
    name: 'parcelhare-out-for-delivery-with-pin',
    email: {
      fromName: 'ParcelHare',
      fromAddress: 'tracking@parcelhare.example',
      subject: 'Out for delivery: your Pellwick parcel',
      receivedAt: '2026-03-27T07:55:00Z',
      html: campaign(
        'Your driver is Marek. Expect him between 10:40 and 11:40.',
        `<tr><td bgcolor="#e8501f" style="padding:16px 24px;font-family:Arial,sans-serif;font-size:20px;color:#ffffff;"><b>ParcelHare</b></td></tr>
<tr><td style="padding:24px;font-family:Arial,sans-serif;font-size:15px;line-height:23px;color:#333333;">Your parcel from <b>Pellwick</b> is on the van.<br /><br />Between <b>10:40 and 11:40</b><br />Parcel PH4829113027GB<br /><br />You'll need to give your driver this code: <b style="font-size:24px;">3381</b><br /><br /><a href="https://parcelhare.example/t/PH4829113027GB">Track it or leave it somewhere safe</a></td></tr>`,
        `Please don't reply. Never share your delivery code with anyone except the driver at your door.`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'ParcelHare' },
    traps: ['PH4829113027GB', '3381'],
  },

  {
    name: 'postway-missed-delivery-card-number',
    email: {
      fromName: 'Postway',
      fromAddress: 'no-reply@postway.example',
      subject: 'Sorry we missed you',
      receivedAt: '2026-04-09T13:20:00Z',
      text: `We tried to deliver your parcel today at 12:47 but nobody was in.

Card number: P739-2210-4415

You can collect it from Dunmarsh Delivery Office from 8am tomorrow, or book another day at https://postway.example/redelivery. Bring the card and some ID.

We'll keep it for 18 days.

Postway`,
    },
    expect: { box: 'inbox', codes: [], store: 'Postway' },
    traps: ['P739-2210-4415'],
  },

  {
    name: 'redcart-one-line-parcel-text',
    email: {
      fromName: 'Redcart Couriers',
      fromAddress: 'updates@redcart.example',
      subject: 'RC884213907GB arrives today',
      receivedAt: '2026-07-21T08:02:00Z',
      text: 'Your parcel RC884213907GB arrives today between 13:05 and 14:05. Track: https://redcart.example/t/RC884213907GB',
    },
    expect: { box: 'inbox', codes: [], store: 'Redcart Couriers' },
    traps: ['RC884213907GB'],
  },

  {
    name: 'otterby-returns-code-for-the-label',
    email: {
      fromName: 'Otterby',
      fromAddress: 'returns@otterby.example',
      subject: 'Your returns code',
      receivedAt: '2026-02-24T16:45:00Z',
      html: notice(
        'Otterby',
        `<h1>Here's your returns code</h1>
<p>Pop the satchel back in its box, then show this at any ParcelHare shop. They'll print the label for you.</p>
<table width="100%" cellpadding="0" cellspacing="0" role="presentation"><tr><td align="center" style="background-color: #f4f4f7; padding: 16px;"><strong style="font-size: 26px;">OB7-RET-4419</strong></td></tr></table>
<p>Use it by 10 March. Once it's back we'll refund &pound;145.00.</p>`,
        `Otterby Ltd, 9 Saddler Row, Dunmarsh`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'Otterby' },
    traps: ['OB7-RET-4419'],
  },

  {
    name: 'hostwright-invoice-paid',
    email: {
      fromName: 'Hostwright Billing',
      fromAddress: 'billing@hostwright.example',
      subject: 'Invoice INV-2026-0418 (paid)',
      receivedAt: '2026-04-18T03:00:00Z',
      text: `Dear Sam Whitlock,

This is a receipt for invoice INV-2026-0418.

Starter hosting, 18 April 2026 to 17 April 2027   £47.88
samwhitlock.example renewal, 1 year               £11.99
VAT at 20%                                        £11.97
Total                                             £71.84

Transaction ID: ch_3PqX7Kz2VbN8mT41
Customer ID: 208814

Manage your services: https://my.hostwright.example`,
    },
    expect: { box: 'inbox', codes: [] },
    traps: ['INV-2026-0418', 'ch_3PqX7Kz2VbN8mT41', '208814'],
  },

  {
    name: 'saltleaf-order-with-only-a-code-for-friends',
    email: {
      fromName: 'Saltleaf Botanics',
      fromAddress: 'orders@saltleaf.example',
      subject: 'Thanks for your order, Sam 🌿',
      receivedAt: '2026-05-24T18:37:00Z',
      html: orderMail(
        'Saltleaf Botanics',
        'Order SB20871',
        `<h2 style="font-weight: normal; font-size: 24px;">Your order is confirmed</h2>
<table class="row" style="width: 100%;">${orderLine('Face oil', '50ml', '&pound;36.00')}</table>
<p>We'll email you again when it ships.</p>
<table class="row" style="width: 100%; background: #eef5ea;"><tr><td align="center" style="padding: 24px;"><strong>Give friends 10% off, get &pound;5</strong><br>Your personal code to share:<br><span style="font-size: 22px;">SAMW-GIVES10</span></td></tr></table>`,
        `Saltleaf Botanics Ltd, 2 Quay Cottages, Saltmere`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'Saltleaf Botanics' },
    traps: ['SB20871', 'SAMW-GIVES10'],
  },

  {
    name: 'parcelhare-locker-code',
    email: {
      fromName: 'ParcelHare Lockers',
      fromAddress: 'lockers@parcelhare.example',
      subject: 'Your parcel is in the locker. Code inside',
      receivedAt: '2026-08-13T10:08:00Z',
      html: notice(
        'ParcelHare',
        `<h1>Ready to collect</h1>
<p>Your parcel is in a locker at Fairacre, Weir Street, Wexcombe WX1 4DF.</p>
<p>Enter this code on the screen:</p>
<p style="font-size: 34px; font-weight: bold; letter-spacing: 6px;">884213</p>
<p>You have until 23:59 on Sunday 16 August. After that it goes back to the sender.</p>`,
        `Parcel PH5520917734GB`,
      ),
    },
    expect: { box: 'inbox', codes: [] },
    traps: ['884213', 'WX1 4DF', 'PH5520917734GB'],
  },

  {
    name: 'prairie-oak-us-order-confirmation',
    email: {
      fromName: 'Prairie & Oak Home',
      fromAddress: 'orders@prairieoak.example',
      subject: 'We got your order! (W20418873)',
      receivedAt: '2026-01-14T17:50:00Z',
      html: campaign(
        'Thanks, Sam. Here’s what you ordered.',
        `<tr><td style="padding:22px 28px;font-family:Arial,sans-serif;font-size:20px;color:#5b4632;">Prairie &amp; Oak</td></tr>
<tr><td style="padding:0 28px 16px;font-family:Arial,sans-serif;font-size:15px;line-height:23px;color:#333333;">Thanks, Sam. Your order <b>W20418873</b> is being packed. Estimated arrival: January 20-22.</td></tr>
<tr><td style="padding:0 28px 20px;"><table width="100%" border="0" cellspacing="0" cellpadding="6" style="font-family:Arial,sans-serif;font-size:14px;color:#333333;"><tr><td>Alder side table, walnut (PO-77140)</td><td align="right">$89.00</td></tr><tr><td>Promotional savings</td><td align="right">-$10.00</td></tr><tr><td>Sales tax</td><td align="right">$6.72</td></tr><tr><td><b>Order total</b></td><td align="right"><b>$85.72</b></td></tr></table></td></tr>
<tr><td style="padding:0 28px 26px;font-family:Arial,sans-serif;font-size:14px;line-height:21px;color:#333333;">Ship to: Sam Whitlock, 1417 Tamarack Ln, Lawrence, KS 66044</td></tr>`,
        `Need to change something? You have one hour. <a href="https://prairieoak.example/orders/W20418873">Manage your order</a>`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'Prairie & Oak Home' },
    traps: ['W20418873', 'PO-77140'],
  },

  {
    name: 'fieldmoor-item-cancelled-out-of-stock',
    email: {
      fromName: 'Fieldmoor',
      fromAddress: 'orders@fieldmoor.example',
      subject: 'We’ve had to cancel part of your order',
      receivedAt: '2026-11-28T10:50:00Z',
      html: notice(
        'Fieldmoor',
        `<h1>Sorry, we sold one we didn't have</h1>
<p>The camp stove (style FM-1180) in order FM7004417 went out of stock while you were paying. We've cancelled it and refunded &pound;42.00 today. The rest of your order ships on Monday.</p>
<p>We know that's annoying in sale week. If you'd like us to email you when it's back, <a href="https://fieldmoor.example/notify/1180">tell us here</a>.</p>`,
        `Fieldmoor customer team`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'Fieldmoor' },
    traps: ['FM-1180', 'FM7004417'],
  },

  {
    name: 'app-store-receipt-with-order-id',
    email: {
      fromName: 'Appstead',
      fromAddress: 'no_reply@email.appstead.example',
      subject: 'Your receipt from Appstead',
      receivedAt: '2026-06-03T02:14:00Z',
      html: `<html><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"></head><body><table width="740" cellpadding="0" cellspacing="0" border="0" align="center" style="font-family:'Lucida Grande',Helvetica,Arial,sans-serif;font-size:12px;color:#333333;"><tr><td style="padding:20px 0;font-size:32px;color:#888888;" align="right">Receipt</td></tr>
<tr><td><table width="100%" cellpadding="10" cellspacing="0" border="0" bgcolor="#fafafa"><tr><td><span style="color:#666666;font-size:10px;">APPSTEAD ID</span><br>sam.whitlock@outlook.example</td><td><span style="color:#666666;font-size:10px;">ORDER ID</span><br><a href="https://appstead.example/r/MK7P2XQ9TL">MK7P2XQ9TL</a></td><td><span style="color:#666666;font-size:10px;">DOCUMENT NO.</span><br>288104417203</td></tr></table></td></tr>
<tr><td style="padding:14px 0;"><table width="100%" cellpadding="6" cellspacing="0" border="0"><tr><td>Lingopod: Learn Languages<br><span style="color:#666666;">Lingopod Plus (Monthly), renews 3 July 2026</span></td><td align="right">&pound;8.99</td></tr><tr><td align="right"><b>TOTAL</b></td><td align="right"><b>&pound;8.99</b></td></tr></table></td></tr>
<tr><td style="padding:20px 0;color:#666666;font-size:11px;">To cancel a subscription, open your account settings. Copyright 2026 Appstead Inc.</td></tr></table></body></html>`,
    },
    expect: { box: 'inbox', codes: [], store: 'Appstead' },
    traps: ['MK7P2XQ9TL', '288104417203'],
  },

  {
    name: 'postway-customs-charge-to-pay',
    email: {
      fromName: 'Postway',
      fromAddress: 'no-reply@postway.example',
      subject: 'There’s a charge to pay on your parcel',
      receivedAt: '2026-10-08T09:15:00Z',
      html: notice(
        'Postway',
        `<h1>Your parcel from abroad is here</h1>
<p>There's &pound;12.40 to pay before we can deliver it: &pound;4.40 VAT and an &pound;8.00 handling fee.</p>
<p>Reference: CX4481920GB</p>
<p>Pay at postway.example/charges or at your delivery office by Thursday 29 October, or we'll have to send it back.</p>`,
        `We'll never ask for your card details in an email or a text.`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'Postway' },
    traps: ['CX4481920GB'],
  },

  {
    name: 'bun-barrel-ready-no-code-needed',
    email: {
      fromName: 'Bun & Barrel',
      fromAddress: 'orders@bunandbarrel.example',
      subject: 'Order 88 is ready to pick up',
      receivedAt: '2026-08-08T18:22:00Z',
      text: `Order 88 is ready at Weir Street.

No code needed, just give your name at the hatch. It's hot, so be quick.

2 x Smoky one, 1 x fries, 1 x lemonade
Paid £23.40`,
    },
    expect: { box: 'inbox', codes: [], store: 'Bun & Barrel' },
    traps: ['No code needed', 'Order 88'],
  },

  {
    name: 'wildwater-trust-donation-receipt',
    email: {
      fromName: 'Wildwater Trust',
      fromAddress: 'supporters@wildwatertrust.example',
      subject: 'Thank you for your donation',
      receivedAt: '2026-03-08T11:33:00Z',
      html: notice(
        'Wildwater Trust',
        `<h1>Thank you, Sam</h1>
<p>We've received your gift of &pound;20.00. That's about ten metres of riverbank fenced off so the willows can grow back.</p>
<table width="100%" cellpadding="8" cellspacing="0" role="presentation" style="border: 1px solid #eaeaec;"><tr><td>Receipt number</td><td>WT-88213</td></tr><tr><td>Date</td><td>8 March 2026</td></tr><tr><td>Gift Aid</td><td>Yes, worth an extra &pound;5.00</td></tr></table>
<p>Please keep this email for your tax records.</p>`,
        `Wildwater Trust, registered charity 1099182`,
      ),
    },
    expect: { box: 'inbox', codes: [], store: 'Wildwater Trust' },
    traps: ['WT-88213', '1099182'],
  },

  {
    name: 'plumber-invoice-with-bank-details',
    email: {
      fromName: 'M. Duffield Plumbing',
      fromAddress: 'invoices@paperkite.example',
      subject: 'Invoice INV-0092 from M. Duffield Plumbing',
      receivedAt: '2026-01-21T18:10:00Z',
      html: notice(
        'M. Duffield Plumbing',
        `<h1>Invoice INV-0092</h1>
<p>Hi Sam, here's the invoice for the kitchen tap. Any problems with it give me a ring.</p>
<table width="100%" cellpadding="6" cellspacing="0" role="presentation"><tr><td>Callout and first hour</td><td align="right">&pound;75.00</td></tr><tr><td>Mixer tap, 22mm fittings</td><td align="right">&pound;64.50</td></tr><tr><td><b>Due 4 February</b></td><td align="right"><b>&pound;139.50</b></td></tr></table>
<p>Bank transfer to M Duffield, sort code 00-11-22, account 44718820. Use INV-0092 as the reference please.</p>`,
        `Sent with Paperkite, invoicing for people who'd rather be doing something else`,
      ),
    },
    expect: { box: 'inbox', codes: [] },
    traps: ['INV-0092', '00-11-22', '44718820'],
  },

  {
    name: 'tumbledown-toys-back-order-update',
    email: {
      fromName: 'Tumbledown Toys',
      fromAddress: 'orders@tumbledowntoys.example',
      subject: 'An update on your train set',
      receivedAt: '2026-11-19T12:12:00Z',
      html: fromPlainText(`Hello Sam,

The Big Loop train set (item TT-0660) on order 7741-K is in from the workshop this week. We're expecting to post it on Tuesday 24 November, so it will be with you well before Christmas.

You don't need to do anything. If you'd rather cancel, reply by Monday and we'll refund you in full.

Best wishes,
Ned
Tumbledown Toys, Dunmarsh DM3 8PL`),
    },
    expect: { box: 'inbox', codes: [], store: 'Tumbledown Toys' },
    traps: ['TT-0660', '7741-K', 'DM3 8PL'],
  },
];
