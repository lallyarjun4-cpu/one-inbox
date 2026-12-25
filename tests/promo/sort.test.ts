// Inbox or promos? Many short emails, most of them near the line.

import { describe, expect, it } from 'vitest';
import { readPromos } from '../../lib/promo/index.ts';
import type { EmailInput } from '../../lib/promo/types.ts';
import { quick } from './mail.ts';

const promos: EmailInput[] = [
  // sales and discounts
  quick('Tidewell Swim <hello@tidewellswim.example>', 'Our summer sale starts now', 'Up to 60% off suits, towels and goggles.|[Shop the sale]|While stocks last.', 'v'),
  quick('Bramble & Finch <news@brambleandfinch.example>', 'Psst... prices just dropped', 'We have marked down 200 more styles.|[See what is reduced]', 'u'),
  quick('Copperpot Cookware <team@copperpot.example>', 'A little something for the weekend', 'Take a fiver off any pan. No code needed.|[Shop pans]', 'u'),
  quick('Hollow Oak Furniture <offers@hollowoak.example>', 'Your invitation to our VIP evening', 'Join us on Thursday for bubbles and 20% off everything in store.|[Save my place]', 'v'),
  quick('Volta Electricals <deals@mail.volta.example>', 'Deal of the day: 55" TV for £349', 'Was £499, now £349. Today only.|[Buy now]', 'v'),
  quick('Moss Street Market <hello@mossstreet.example>', 'BOGOF on all plants', 'Buy one, get one free on houseplants until Sunday.|[Pick your plants]', 'u'),
  quick('Lantern Toys <hi@lanterntoys.example>', 'Cyber Monday is LIVE', 'Half price board games, puzzles and more.|[Shop deals]', 'v'),
  quick('Pine & Paper <hello@pineandpaper.example>', 'Buy more, save more', '2 notebooks: 10% off. 3 notebooks: 20% off. 4 or more: 30% off.|[Start shopping]', 'u'),
  quick('Saltmarsh Knitwear <hello@saltmarsh.example>', 'Last chance to save', 'The winter sale closes at midnight.|[Shop knitwear]', 'u'),
  quick('Bluebird Optics <hello@bluebirdoptics.example>', 'Free second pair, for a limited time', 'Order your glasses this month and your second pair is on us.|[Browse frames]', 'v'),
  quick('Trellis Garden Centre <info@trellisgarden.example>', 'Compost: 3 bags for £12', 'Stock up for spring. Also in store: bedding plants from £4.99.|[Find your store]', 'u'),
  quick('Amber Lane <hello@amberlane.example>', 'Members get 15% off tonight', 'Sign in and the discount is waiting for you at checkout.|[Shop now]', 'v'),
  quick('Cedar & Salt <offers@cedarandsalt.example>', 'Boxing Day deals have landed', 'Save on candles, throws and glassware.|[Shop now]', 'v', '2026-12-26T08:00:00Z'),
  // new things
  quick('Halcyon Shoes <news@halcyonshoes.example>', 'Meet the Dune', 'Our lightest trainer yet. Made for warm days and long walks.|[Discover the Dune]', 'v'),
  quick('Tide & Thread <hello@tideandthread.example>', 'The linen edit', 'Shirts, dresses and trousers in twelve soft colours.|[Shop linen]', 'v'),
  quick('Ember Kitchen <hello@emberkitchen.example>', 'Just landed: the cast iron range', 'Six new pans, made in Sheffield.|[Explore the range]', 'u'),
  quick('Fable Books <shop@fablebooks.example>', 'Out today: The Lighthouse Year', 'Marta Bell is back with her best book yet. Signed copies while they last.|[Order your copy]', 'u'),
  quick('Pocket Synth <news@pocketsynth.example>', 'Introducing the PS-4', 'Four voices, one pocket. Pre-orders are open and ship in April.|[Pre-order now]', 'v'),
  quick('Clover Baby <hello@cloverbaby.example>', 'Gifts for new arrivals', 'Blankets, bibs and the softest bear we make.|[Shop gifts]', 'v'),
  quick('Marlow Menswear <news@news.marlow.example>', '5 ways to wear a denim jacket', 'Over a hoodie. Under a coat. With everything.|Denim jacket, £85|[Shop denim]', 'v'),
  quick('Gather Coffee <hello@gathercoffee.example>', 'New beans: Ethiopia Guji', 'Peach, jasmine and a lot of sweetness. Roasted on Tuesdays.|[Buy a bag]', 'u'),
  quick('Petal & Stem <hello@petalandstem.example>', "Mother's Day is on 15 March", 'Make her day with a hand-tied bunch, delivered free.|[Choose her flowers]', 'v'),
  // basket and browsing reminders
  quick('Halcyon Shoes <news@halcyonshoes.example>', 'Forget something?', 'Your bag is waiting: Dune trainer, size 6, £110.|[Go to checkout]', 'u'),
  quick('Volta Electricals <hello@mail.volta.example>', 'Still looking for a washing machine?', 'Here are the ones you viewed, and a few others we think you will like.|[View all]', 'v'),
  quick('Amber Lane <hello@amberlane.example>', 'Your wishlist is on sale', 'Two things you saved are now cheaper.|[See my wishlist]', 'v'),
  quick('Skylark Air <offers@skylarkair.example>', 'Still thinking about Lisbon?', 'Fares from £24 each way. Seats are filling up.|[Continue booking]', 'v'),
  // points, rewards, friends, prizes
  quick('Greengate Foods <rewards@greengate.example>', 'Your new vouchers are here', 'You have £6 in vouchers to spend by 31 May.|[See my vouchers]', 'v'),
  quick('Ember Kitchen <hello@emberkitchen.example>', "You've unlocked a reward", 'Thanks for being a regular. Enjoy a free spatula with your next order.|[Claim my reward]', 'u'),
  quick('Bean There <club@beanthere.example>', 'Double stars all week', 'Collect twice the stars on every drink until Friday.|[Find a cafe]', 'u'),
  quick('Halcyon Shoes <news@halcyonshoes.example>', 'Refer a friend and get £15', 'They get £15 off, and so do you.|[Get my link]', 'u'),
  quick('Tidewell Swim <hello@tidewellswim.example>', 'WIN a year of swimming', 'Tell us your favourite pool to be in with a chance.|[Enter now]', 'v'),
  quick('Moss Street Market <hello@mossstreet.example>', 'Our birthday, your presents', 'We are 10! Open a present each day this week.|[Open today’s present]', 'u'),
  // software, services and memberships
  quick('Quillpad <hello@quillpad.example>', 'Get 3 months of Quillpad Plus on us', 'Unlimited notes, on every device.|[Start free trial]', 'u'),
  quick('Tunewell <news@tunewell.example>', 'Come back to Premium for £4.99', 'Ad-free music, offline. Offer ends 20 March.|[Get Premium]', 'u'),
  quick('Pixelpop Games <news@pixelpop.example>', 'Spring sale: 2,000 games from 99p', 'Grab a bargain before 18 March.|[Browse the sale]', 'v'),
  quick('Linguapal <hello@linguapal.example>', 'Unlock every lesson, half price', 'Go Plus today and pay £29.99 for the year.|[Upgrade]', 'u'),
  quick('Nimbus Mobile <offers@nimbusmobile.example>', 'Double data on all SIM-only plans', '40GB for the price of 20GB. £10 a month.|[See plans]', 'v'),
  quick('Rowan Insurance <hello@rowaninsurance.example>', 'Could you pay less for your pet insurance?', 'New customers save 15% when they buy online.|[Get a quote]', 'u'),
  quick('Ashdown Bank <news@email.ashdownbank.example>', 'Switch to us and get £175', 'Move your main account by 30 April and we will give you £175.|[Switch now]', 'v'),
  quick('Harbour Fitness <hello@harbourfitness.example>', 'New year, no joining fee', 'Join in January and train free until February.|[Join today]', 'u', '2026-01-02T08:00:00Z'),
  // eating, travelling, going out
  quick('Dough & Co <hello@doughandco.example>', 'Kids eat free all half-term', 'One free kids meal with every main.|[Book your table]', 'u'),
  quick('The Copper Kettle <hello@copperkettle.example>', "Mother's Day afternoon tea, £28 a head", 'Scones, sandwiches and a glass of fizz. Tables are going fast.|[Reserve a table]', 'u'),
  quick('Harbour Hotels <news@e.harbourhotels.example>', 'Stay 3 nights, pay for 2', 'Sunday to Thursday, all through March.|[Book a break]', 'v'),
  quick('Coastline Cruises <hello@coastlinecruises.example>', 'Norway in June from £899pp', 'Seven nights, full board. Low deposit of £50.|[View dates]', 'v'),
  quick('Fernbank Theatre <news@fernbanktheatre.example>', 'On sale now: The Winter Garden', 'Tickets from £15. Members book first.|[Book tickets]', 'v'),
  quick('Stagehand Tickets <news@stagehand.example>', 'Just announced: The Paper Moons', 'On tour this autumn. Tickets go on sale Friday at 9am.|[Set a reminder]', 'v'),
  quick('Nomad Trails <hello@nomadtrails.example>', 'Where will you go next?', 'Walking holidays in Madeira, Slovenia and the Azores, from £620.|[See all trips]', 'v'),
  quick('Speedy Curry <hello@speedycurry.example>', 'Hungry? 25% off tonight', 'Order before 9pm and we will bring it round.|[Order now]', 'u'),
  // American shops
  quick('Pinecrest Shoes <deals@mail.pinecrestshoes.example>', "It's here: our Memorial Day event", 'Take an extra 30% off sale styles. Free shipping over $50.|[SHOP NOW]', 'v', '2026-05-22T13:00:00Z'),
  quick('Bluebonnet Home <hello@bluebonnethome.example>', 'Your $10 reward expires soon', 'Use it in store or online by 3/31.|[Redeem]', 'v'),
  quick('Maple Street Pets <woof@maplestreetpets.example>', 'Autoship and save 35% today', 'Set up your first Autoship and save on food, treats and litter.|[Start saving]', 'v'),
  quick('Redwood Outfitters <news@redwoodoutfitters.example>', 'New Arrivals Are In', 'Fresh flannels, just in time for fall.|[Shop Men]|[Shop Women]', 'v', '2026-09-08T13:00:00Z'),
];

const inbox: EmailInput[] = [
  // orders, deliveries, returns
  quick('Halcyon Shoes <orders@halcyonshoes.example>', 'Order confirmed', 'Thank you, Sam. We have your order and will email you when it ships.|Dune trainer, size 6, £110.00|Order total: £110.00|You might also like: Dune sandal, £65|[Shop sandals]', 'u'),
  quick('Tidewell Swim <hello@tidewellswim.example>', 'Good news, your goggles are on their way', 'Royal Post will deliver them on Friday.|Tracking number: TW4419028GB|[Track my order]', 'u'),
  quick('Volta Electricals <noreply@volta.example>', 'Your delivery slot: Thursday 5 March, 8am to 12pm', 'We will text you when the driver is an hour away.|[Change my slot]'),
  quick('Copperpot Cookware <team@copperpot.example>', 'We have received your return', 'We will check it over and refund you within 5 days.|Save 10% on your next pan with PAN10.|[Shop pans]', 'u'),
  quick('Bramble & Finch <news@brambleandfinch.example>', 'Sorry, your order is delayed', 'The oak lamp is taking longer than we hoped. It should reach you by 12 March.', 'u'),
  quick('Marketplace Lane <noreply@marketplacelane.example>', 'Your item has sold!', 'Well done. Post the vintage clock by Friday.|Sale price: £35.00|[Print label]', 'u'),
  quick('Fable Books <shop@fablebooks.example>', 'How was your order?', 'You bought The Lighthouse Year on 20 February. Would you leave a review?|[Write a review]', 'u'),
  quick('Gather Coffee <hello@gathercoffee.example>', 'Your next box ships tomorrow', 'Ethiopia Guji, 250g. Want to skip or swap? Do it before 8pm tonight.|[Manage my subscription]', 'u'),
  quick('Greengate Foods <orders@greengate.example>', 'Your shopping arrives tomorrow, 6pm to 7pm', '42 items, £86.20. You can change your order until 11pm.|We could not find: oat milk 1L.|[Edit order]', 'u'),
  quick('Pinecrest Shoes <orders@pinecrestshoes.example>', 'Your order has shipped', 'Order #PS-55210|Arriving Mon, Mar 9|[Track package]|Rate your purchase and get 10% off your next pair.', 'u'),
  // bookings and reminders
  quick('Dough & Co <bookings@doughandco.example>', 'See you on Saturday!', 'Your table for 4 is booked for Saturday 7 March at 7pm.|[Change or cancel]', 'u'),
  quick('Skylark Air <noreply@skylarkair.example>', 'Time to check in for Lisbon', 'Your flight SK412 leaves on Thursday at 09:40. Add a bag now and save 20%.|[Check in]', 'u'),
  quick('Fernbank Festival <tickets@fernbankfestival.example>', 'Important information for this weekend', 'Gates open at noon on Friday. Bring your e-ticket and photo ID. No glass.', 'u'),
  quick('Harbour Fitness <hello@harbourfitness.example>', "You're booked: Spin, Wednesday 18:30", 'Cancel at least 2 hours before to avoid a £3 fee.|[Cancel booking]', 'u'),
  quick('Curl & Co Hair <hello@curlandco.example>', 'Reminder: cut and colour with Jo, Friday 2pm', 'Please arrive 5 minutes early.|Bring a friend and you both get 20% off.'),
  quick('Coastline Cars <reservations@coastlinecars.example>', 'Car hire voucher: Lisbon, 14 March', 'Print this voucher and show it at the desk.|Voucher number: CC-8841920|Pick-up: Lisbon Airport, 13:30'),
  quick('Kite & Key Cycles <workshop@kiteandkey.example>', 'Your bike is ready', 'The service is done and it rides like new. We are open until 6pm. £65 to pay.'),
  quick('Stagehand Tickets <noreply@stagehand.example>', 'The Paper Moons: show moved to 12 October', 'Your tickets are still valid. If you cannot make the new date you can ask for a refund by 30 March.', 'u'),
  quick('Nomad Trails <hello@nomadtrails.example>', '3 weeks until Madeira', 'Your balance of £410 is due on 10 March. Here is your packing list.|[Pay balance]', 'u'),
  // money
  quick('Brightspark Energy <noreply@brightspark.example>', 'Time to send us a meter reading', 'It only takes a minute and keeps your bills right.|[Submit reading]', 'u'),
  quick('Ashdown Bank <alerts@ashdownbank.example>', 'You have gone into your overdraft', 'Your balance is -£12.40. Pay in before 11.45pm to avoid charges.'),
  quick('Ashdown Bank <noreply@email.ashdownbank.example>', 'Changes to your savings rate', 'From 1 April the rate on your Easy Saver goes from 3.1% to 2.9%.|[Read more]', 'u'),
  quick('Tunewell <no-reply@tunewell.example>', 'Your receipt from Tunewell', 'Premium, monthly: £10.99|Paid with Visa ending 4471|Try the family plan and save 40%.', 'u'),
  quick('Paydrop <service@paydrop.example>', 'You sent £24.00 to Tom Reeve', 'It will show on your statement as PAYDROP.|Transaction ID: 5KX90121AB', 'u'),
  quick('Cobble Design Studio <accounts@cobbledesign.example>', 'Overdue: invoice 0042', 'Hi Sam, a quick nudge that invoice 0042 for £480 was due on 1 March.'),
  quick('Nimbus Mobile <noreply@nimbusmobile.example>', "You've used 80% of your data", 'You have 4GB left until 12 March. Add 10GB for £5.|[Buy data]', 'u'),
  quick('Rowan Insurance <service@rowaninsurance.example>', 'Your home insurance documents', 'Please read these and keep them safe. Policy number: RW-3392011.|[View documents]'),
  quick('Linguapal <billing@linguapal.example>', 'Your free trial ends in 3 days', 'You will be charged £59.99 on 7 March unless you cancel.|[Manage plan]', 'u'),
  quick('Mapleton Water <noreply@mapletonwater.example>', 'Your new Direct Debit', 'We will take £31 on the 1st of each month from April.', ''),
  // accounts and security
  quick('Amber Lane <hello@amberlane.example>', 'Welcome to Amber Lane', 'Your account is ready. Your username is sam@webmail.example.|[Go to my account]'),
  quick('Pixelpop Games <noreply@pixelpop.example>', 'New sign-in from Chrome on Windows', 'Leeds, UK, 4 March, 08:51. If this was you, there is nothing to do.', 'u'),
  quick('Taskly <no-reply@taskly.example>', 'Your code: 118 204', 'Type this in to finish signing in. It works for 10 minutes.'),
  quick('Quillpad <security@quillpad.example>', 'Your password was changed', 'If you did not do this, get in touch straight away.'),
  quick('Chatterbox <no-reply@chatterbox.example>', 'Action needed: your account will be deleted', 'You have not signed in for two years. Sign in by 1 April to keep it.|[Sign in]', 'u'),
  quick('Tunewell <hello@tunewell.example>', 'A change to our prices', 'From May, Premium will cost £11.99 a month. You can cancel at any time.', 'u'),
  // people
  quick('Emma Hart <emma.hart@webmail.example>', 'sofa', 'That sofa we liked is half price at Hollow Oak!! Ends Sunday. Shall we go on Saturday?'),
  quick('Mum <jackie1961@webmail.example>', 'Re: Easter', 'Lovely. I have booked the train, it was only £18 with my railcard. xx'),
  quick('Tom Reeve <tom@reevebuilders.example>', 'Quote for the bathroom', 'Hi Sam,|Good to meet you. The quote is £4,200 including tiles. If you can start in April I can take 5% off.|Tom'),
  quick('Priya Shah <priya.shah@brightwell.example>', 'Q1 pricing deck', 'Hi both,|Slide 6 still says 20% off. Can we make it 15% before the client sees it?|Priya'),
  quick('Lena Fischer <lena@fischer-coaching.example>', 'Your session notes', 'Hi Sam, lovely to talk today. I have attached the notes. Next session is Tuesday at 10.'),
  // work, school, health, council, jobs
  quick('Ashfield Primary School <office@ashfieldprimary.example>', 'Year 4 trip: payment due Friday', 'Dear parents,|Please pay the £12 for the museum trip by Friday 6 March.'),
  quick('Ashfield PTA <pta@ashfieldprimary.example>', 'Summer fair: raffle prizes needed', 'Can you spare a prize? We have a hamper to win and a bouncy castle this year.'),
  quick('NHS Appointments <noreply@appointments.nhs.example>', 'Your appointment has been changed', 'Your new appointment is on 18 March at 11:20, Outpatients B.'),
  quick('Elmbridge Council <noreply@elmbridgecouncil.example>', 'Changes to your bin collection', 'Your next collection is on Saturday 7 March instead of Friday.', 'u'),
  quick('Revenue Service <no-reply@tax.gov.example>', 'You have a new message about your tax', 'Sign in to your account to read it. For your security, we do not put links in emails.'),
  quick('Brightwell HR <hr@brightwell.example>', 'Annual leave: book by 31 March', 'Hi all,|Please book any days you have left before the end of the month.'),
  quick('Marlow Menswear Careers <careers@marlow.example>', 'Your application for Sales Assistant', 'Thank you for applying. We would like to invite you to an interview on Monday.'),
  quick('Jobfinch <alerts@jobfinch.example>', 'Marlow Menswear is hiring in Leeds', '5 new jobs match your search.|Store manager, £32,000|[View jobs]', 'u'),
  // for reading, and notices
  quick('Marta Bell <marta@martabell.example>', 'What I learned from a year without shops', 'Hello friends,|I bought almost nothing last year. Here is how it went.|Continue reading|If you like this letter, forward it to a friend.', 'u'),
  quick('The Daily Chronicle <newsletters@dailychronicle.example>', 'The week in politics', 'Five things to know this morning.|1. The budget: what we expect|2. Trains: a deal is close|[Read the full story]', 'v'),
  quick('Kitchen Notes <hello@kitchennotes.example>', 'Three soups for a cold week', 'This week: leek and potato, tomato and bread, and a very green one.|[Get the recipes]|This issue is sponsored by Copperpot. Use code NOTES15 for 15% off.', 'v'),
  quick('Money Matters Weekly <hello@moneymatters.example>', 'Is a cash ISA still worth it?', 'Rates have dropped. We look at what 4.1% really means for your savings.|Read more|In brief: energy bills, train fares and a warning about fake parcels.', 'v'),
  quick('Chatterbox <notify@chatterbox.example>', 'You have 3 new followers', 'See who they are.|[View followers]', 'u'),
  quick('Neighbourly <no-reply@neighbourly.example>', 'Free sofa on Mill Lane and 6 other posts', 'New in your area today.|Free sofa, must collect|Lost cat: Biscuit|[See all posts]', 'u'),
  quick('Marketplace Lane <noreply@marketplacelane.example>', 'New message about your vintage clock', 'Alex asks: would you take £25 for it?|[Reply]', 'u'),
  quick('Trailtalk Forum <noreply@trailtalk.example>', 'This week on Trailtalk', 'Top posts: Best boots under £100? | Discount code thread | Snow on the tops', 'u'),
  quick('Strideo <hello@strideo.example>', 'You earned a badge: 7-day streak', 'Keep it going, Sam. Tomorrow makes 8.|[See my badges]', 'u'),
  quick('Riverside Animal Rescue <hello@riversiderescue.example>', 'Thank you for your donation', 'Your £20 will feed a dog for two weeks. We will claim Gift Aid.', 'u'),
];

const name = (e: EmailInput) => `${e.subject} (${e.fromName})`;

describe('marketing goes to Promos', () => {
  it.each(promos.map((e) => [name(e), e] as const))('%s', (_, email) => {
    const { box, why } = readPromos(email);
    expect(box).toBe('promos');
    expect(why).toMatch(/^\p{Lu}.{8,110}$/u);
  });
});

describe('real mail stays in the inbox', () => {
  it.each(inbox.map((e) => [name(e), e] as const))('%s', (_, email) => {
    expect(readPromos(email)).toMatchObject({ box: 'inbox', why: null });
  });
});
