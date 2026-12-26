// Finds what an email says you can save or get, and puts each deal in a few plain words:
// "20% off your first order", "£10 off orders over £50", "Free delivery", "3 for 2".

import type { Page } from './page.ts';

export type DealKind = 'percent' | 'money' | 'voucher' | 'multibuy' | 'delivery' | 'gift' | 'points' | 'price' | 'sale';

export interface Deal {
  at: number;
  end: number;
  kind: DealKind;
  amount: string; // '20%', '£10' or a few words. Two deals with the same amount are the same offer
  numbers: string[]; // a code such as SPEND50 usually repeats one of these
  headline: string;
  detail: number; // how much more than the amount the headline says. 0: nothing
}

const MAX_DEALS = 300;
const MAX_LOOKED = 1_200; // amounts and phrases looked at. A big flyer has 200
export const MAX_HEADLINE = 60;

// "£10", "$1,250.00", "10€", "10 pounds"
const MONEY = String.raw`(?:[£$€] ?\d{1,3}(?:,\d{3})+(?:\.\d{2})?|[£$€] ?\d{1,6}(?:[.,]\d{2})?|(?<![\d.,£$€])\d{1,5}(?:[.,]\d{2})? ?(?:€|£|(?:eur|gbp|usd|euros?|pounds?|dollars?|quid)\b))(?!\d)`;
const NUMBER_WORDS = 'one|two|three|four|five|six|seven|eight|nine|ten|twelve';

const PERCENT = /(?<![\d.,])(\d{1,3}(?:\.\d{1,2})?) ?(?:%|percent\b|per cent\b|pc\b)/g;
const CASH = new RegExp(MONEY, 'g');

/** "Spend £50 and save " before "£10" */
const SPEND_FIRST = new RegExp(String.raw`\b(?:spend|spending|spent)(?: over| more than| at least| just| a minimum of)? (${MONEY})(?:\+| or more| or over)?,?(?: online| in[- ]store| with us| today| this \w+)?,?(?: and| to| &| -|:)?(?: we'll| you'll| you| we)?(?: (?:save|get|receive|take|enjoy|give|knock))*(?: you| an?| extra| back)* $`);

/** What may stand right before an amount: "up to", "an extra", "save up to". */
const LEAD_IN = /(?:(?<![\w-])(up to|upto|as much as|at least|over) )?(?:(?<![\w-])(?:an?|your|our|the|this|another|with|get|take|enjoy|claim) ){0,6}(?:(?<![\w-])(extra|further|additional|another|flat|massive|huge|whopping|exclusive|special|big|cool|sweet) )?$/;
const SAVING = /\b(?:sav(?:e|es|ing|ings)|slash(?:ed)?|reduced|cut|knock(?:ed|ing)?|drop(?:ped)?|discount|discounts?|reduction)(?: (?:of|by|you|yourself|a|an|another|extra|further|additional|up|to|at|least|over|even|more|as|much|the|is|are|today))* $|\bdiscounts?: $/;

// Where the words after "20% off" stop being about what is cheaper.
const SCOPE_ENDS = new Set(
  (
    'with when using use until till til through thru this today tonight tomorrow now for at ends ending end plus code codes by if ' +
    'online instore in-store before after from during as in to shop click get grab see enter hurry just only because while then than ' +
    'you we i it is are was will can may must that which who and/or or but so don\'t not no valid expires expiring starts starting begins ' +
    'discover explore browse view buy order book claim redeem apply applied automatically auto ends: promo voucher coupon offer deal discount ' +
    'monday tuesday wednesday thursday friday saturday sunday january february march april june july august september october november december ' +
    'mon tue wed thu fri sat sun jan feb mar apr jun jul aug sep sept oct nov dec here there hi hello dear terms t&cs t&c treat yourself ' +
    'last final limited exclusions exclusion excludes excluding excl what why how read learn find take save spend enjoy ready up over off right'
  ).split(' '),
);
// "your next order" but not "20% off everything order now"
const NOUN_TOO = new Set(['order', 'shop', 'book', 'buy', 'take', 'offer', 'deal']);
const BEFORE_NOUN = new Set(['your', 'first', 'next', 'second', 'third', 'entire', 'whole', 'any', 'every', 'a', 'an', 'each', 'online', 'birthday', 'food', 'big', 'weekly']);
const CANT_BE_LAST = new Set(['and', 'our', 'your', 'the', 'a', 'an', 'of', 'all', 'any', 'on', 'every', 'some', 'my', 'its', 'their', 'new', 'more', '&']);
const AFTER_AND = new Set(['get', 'free', 'receive', 'enjoy', 'save', 'we', 'we\'ll', 'you', 'earn', 'an', 'a', 'extra', 'up', 'your', 'double', 'there']);
const ORDER_WORDS = '(?:orders?|purchases?|spends?|shops?|baskets?|bills?|transactions?|bookings?|stays?|meals?|deliver(?:y|ies)|items?|everything|menu|food|groceries)';

const FREE_POST = /\bfree (?:(?:uk|u\.k\.|us|standard|express|next|day|next-day|named|home|worldwide|international|local|same|same-day|tracked|priority|first|class|premium|ground|economy|two-day|2-day|nationwide|mainland|weekend|saturday|evening|click|and|&|collect|returns) ){0,4}(delivery|deliveries|shipping|postage|p&p|p & p)\b/g;
const BUY_GET = new RegExp(String.raw`\b(?:buy|book|order|choose|pick|hire|bring) (?:any )?(${NUMBER_WORDS}|\d{1,2})(?: [a-z][a-z-]*){0,6},? (?:and )?(?:we'll )?get (?:the |your |a |an )?(${NUMBER_WORDS}|\d{1,2}|another|second|2nd|third|3rd|next)(?: one| item| pair)? (free|half[- ]price|half off|(?:for )?(\d{1,2})% off|for (?:just |only )?(?:£1|1p|\$1|€1))`, 'g');
const BOGO = /\bbogo(f?)\b(?: (free|half[- ]price|50% off|\d{1,2}% off))?/g;
const N_FOR_M = new RegExp(String.raw`(?<![\w.,£$€-])(\d{1,2}|${NUMBER_WORDS})[ -]for[ -](?:the price of )?(\d{1,2}|${NUMBER_WORDS})\b(?![%:.,]?\d| ?(?:people|guests|nights?|days?|weeks?|hours?|hrs?|mins?|minutes?|months?|years?|adults|persons?|pm|am|%|off))`, 'g');
const N_FOR_CASH = new RegExp(String.raw`(?<![\w.,£$€-])(?:any )?(\d{1,3}|${NUMBER_WORDS})((?: [a-z]+){0,2}) for (?:only |just )?(${MONEY})`, 'g');
// "6 bottles for the price of 4", "100GB for the price of 20GB"
const FOR_PRICE_OF = new RegExp(String.raw`(?<![\w.,£$€-])(\d{1,3}|${NUMBER_WORDS})((?: ?gb)|(?: [a-z]+){0,2}) for the price of (?:just |only )?(\d{1,3}|${NUMBER_WORDS})(?: ?gb)?\b(?![%.,]?\d)`, 'g');
const STAY_PAY = new RegExp(String.raw`\bstay (?:for )?(\d|${NUMBER_WORDS})(?: nights?)?,?(?: and| but)?(?: only)? pay (?:for )?(?:just |only )?(\d|${NUMBER_WORDS})\b`, 'g');
const SLANG = /(?<![\w£$€.,])(?:an? )?(fiver|tenner|\d{1,2}p)( off\b| discount\b)/g;
const SLANG_CASH: Record<string, string> = { fiver: '£5', tenner: '£10' };
const FRACTION = /(?<![\w£$€.,/])(up to |an extra |extra )?(?:(?:a |an |one[- ])?(third|quarter)|two[- ](thirds)|(1\/[34]|2\/3)|([⅓¼⅔])) off\b/g;
const FRACTIONS: Record<string, [name: string, percent: string]> = {
  third: ['a third', '33%'], quarter: ['a quarter', '25%'], thirds: ['two thirds', '66%'], '1/3': ['1/3', '33%'], '1/4': ['1/4', '25%'], '2/3': ['2/3', '66%'], '⅓': ['a third', '33%'], '¼': ['a quarter', '25%'], '⅔': ['two thirds', '66%'],
};
const HALF_PRICE = /\b(?:half[- ]price|half off|1\/2 price)\b/g;
const POINTS = /\b(?:(double|triple|quadruple|\d{1,2}x|\d{1,2} times)(?: the)?|(\d{1,3}(?:,\d{3})+|\d{2,6}) (?:bonus|extra|free)|(?:earn|collect|get|worth|claim) (?:an extra |up to )?(\d{1,3}(?:,\d{3})+|\d{2,6}))(?: [a-z]+)? points\b/g;
const MONTHS_FREE = new RegExp(String.raw`\b(?:(?:your |the )?(first|next|1st) (?:(\d{1,2}|${NUMBER_WORDS}) )?(months?|box|week|weeks|order|class|classes|delivery|bag|year|session|lesson|issue|visit|coffee|drink|loaf|pizza|pint|round|cut|ride|meal|bottle|case|refill|treatment|film|game|photo|print)(?: is| are)?(?: absolutely| completely)? (?:free|on us|on the house)|(\d{1,2}|${NUMBER_WORDS})(?: whole| full)? (months?|weeks?|days|classes|boxes|issues|nights?|meals) (?:for )?free)\b`, 'g');
const FREE_THING = /\b(?:free|complimentary) ((?:[a-z][a-z'&-]{1,15} ){0,3}?(?:pass|passes|pastry|plant|plants|service|lipstick|lunch|gift|gifts|sample|samples|drink|drinks|coffee|coffees|dessert|desserts|starter|starters|pudding|side|pizza|bottle|tote bag|tote|mug|trial|upgrade|breakfast|glass of [a-z]+|bottle of [a-z]+|candle|book|class|consultation|installation|fitting|returns kit|treat|cake|cookie|doughnut|donut|burger|fries|wine|cocktail|prosecco|set|bag|case|charger|headphones|month|week|box|lunch|meal|kids' meal|entry|parking))\b/g;
/** "a free candle when you spend £40", "free pastry with code X": anything at all, when it says how to get it. */
const FREE_IF = /\b(?:free|complimentary) ((?:[a-z][a-z'-]{2,15} ){0,2}[a-z][a-z'-]{2,15})(?= (?:with (?:every|any|your|all|orders?|code|the code|promo|purchases?|this)|when you|if you|worth|using|on orders|for every|on us)\b)/g;
/** "gluten free", "feel free": nothing is being given away. */
const NOT_GIVEN = /\b(?:gluten|sugar|dairy|fat|caffeine|alcohol|cruelty|tax|duty|risk|hands|stress|hassle|plastic|pain|feel|nut|wheat|toll|rent|debt|smoke|oil|crease|iron|guilt|meat|egg|lactose|carbon|ad|set|be|is|are) $/;
const NOT_A_GIFT = /^(?:to|from|of|for|and|or|time|account|app|returns|cancellation|as|range|spirit|standing|flow|kick|will|with|when|if|delivery|shipping|postage)\b/;
/** "Dessert is on us", "we'll cover the postage" */
const ON_US = /\b(?:(?:your |the |some |a )?(postage|delivery|shipping|dessert|pudding|coffee|tea|drinks?|breakfast|brunch|lunch|dinner|fizz|wine|starters?|sides?|parking|cake|gift[- ]wrap(?:ping)?|treats?|popcorn|snacks?)(?: is| are|'s)? (?:on us|on the house)|we'll (?:cover|pay|pay for) (?:the |your )?(postage|delivery|shipping|parking)|no (postage|delivery|shipping) (?:charges?|fees?|costs?)|upgrade you for (?:free|nothing))\b/g;
const NO_FEE = /\bno (joining|booking|admin|set-?up|sign-?up|activation|service|membership) fees?\b/g;
/** "Switch to us and get £175" */
const SIGN_UP_CASH = new RegExp(String.raw`\b(switch|open an? (?:[a-z]+ ){0,2}account|join|sign up)\b[^.!?\n£$€]{0,50}\b(?:get|earn|claim|receive|bag|pocket)(?: an?| up to| your| a free)? (${MONEY})`, 'g');
const YOURS_WAITING = new RegExp(String.raw`\byour (${MONEY}|\d{1,2}%) (?:is|are) (?:waiting|inside|ready|here|still|going|about to|nearly|almost|yours)`, 'g');
const KIDS_FREE = /\bkids (?:eat|go|stay|travel|get in) (?:for )?free\b/g;
const CASHBACK = /^ ?(?:cash ?back|back in points)\b/;
const FROM_PRICE = new RegExp(String.raw`\b(?:from|for)(?: only| just)? (${MONEY})( ?(?:pp|per person|each|a month|\/month|per month|p\/m|return|one[- ]way|per night|a night))?`, 'g');
const SALE = /\b((?:(?:the|our|a|big|huge|mega|great|annual|biggest|final|final-ever|half-yearly|semi-annual|up|to) ){0,2})((?:summer|winter|spring|autumn|fall|january|new year|black friday|cyber monday|cyber week|boxing day|mid[- ]season|end of season|end of summer|flash|clearance|outlet|warehouse|payday|bank holiday|easter|christmas|weekend|half[- ]term|memorial day|labor day|presidents' day|private|secret|vip|members'?|stock|closing[- ]down|garden|birthday|anniversary) (?:clearance |warehouse |flash |outlet )?(?:sale|clearance|event))\b/g;

const COUNT: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', twelve: '12' };

/** Every deal in the email in the order they appear, the subject's first. */
export function findDeals(page: Page): Deal[] {
  const { low, text } = page;
  const deals: Deal[] = [];
  const add = (at: number, end: number, kind: DealKind, amount: string, headline: string, detail = 0) => {
    if (deals.length < MAX_DEALS) deals.push({ at, end, kind, amount, numbers: `${headline} ${amount}`.match(/(?<![\w-])\d+(?![\w-])/g) ?? [], headline: shorten(headline), detail });
  };

  let looked = 0;
  for (const m of low.matchAll(PERCENT)) {
    if (++looked > MAX_LOOKED) break;
    const n = Number(m[1]);
    if (n < 1 || n > 100) continue;
    const at = m.index;
    let end = at + m[0].length;
    const before = low.slice(Math.max(0, at - 50), at).replace(/\s/g, ' ');
    const after = low.slice(end, end + 130);
    const off = /^ ?-? ?(?:off|discount|less|cheaper|reduction|savings?|markdown)\b|^(?: [a-z'-]+){1,3} discount\b/.exec(after);
    const minus = /(?:^|[\s(:|])- ?$/.test(before) && !/\d\s?-\s?$/.test(before);
    if (!off && !minus && !SAVING.test(before)) {
      if (CASHBACK.test(after)) add(at, end + (CASHBACK.exec(after)?.[0].length ?? 0), 'percent', `${m[1]}% back`, `${m[1]}% cashback`);
      continue;
    }
    if (off) end += off[0].length;
    // "between 20% and 50% off", "20-50% off", "up to 50% off", "an extra 20% off"
    const range = /(?<![\d.,])(\d{1,2}) ?%? ?(?:-|to|and) ?$/.exec(before);
    const lead = LEAD_IN.exec(before);
    const saving = /(up to|as much as|extra|further|additional)[a-z ]* $/.exec(before);
    const upTo = !!lead?.[1] && /up ?to|much/.test(lead[1]) || /up to|as much/.test(saving?.[1] ?? '');
    const extra = /extra|further|additional/.test(lead?.[2] ?? saving?.[1] ?? '');
    const amount = `${range && Number(range[1]) < n ? `${range[1]}-` : ''}${m[1]}%`;
    const prefix = upTo ? (extra ? 'Up to an extra ' : 'Up to ') : extra ? 'Extra ' : '';
    const scope = scopeAfter(page, end);
    add(at - (lead?.[0].length ?? 0), Math.max(end, scope.end), 'percent', `${m[1]}%`, `${prefix}${amount} off${scope.words}`, scope.words ? (scope.strong ? 2 : 1) : 0);
  }

  for (const m of low.matchAll(CASH)) {
    if (++looked > MAX_LOOKED) break;
    const at = m.index;
    let end = at + m[0].length;
    const cash = text.slice(at, end).replace(/\s/g, '').replace(/(?:\.|,)00$/, '').replace(/pounds?$/i, ' pounds');
    const before = low.slice(Math.max(0, at - 70), at).replace(/\s/g, ' ');
    const after = low.slice(end, end + 130);
    const lead = LEAD_IN.exec(before);
    const upTo = /up ?to|much/.test(lead?.[1] ?? '') || /\bup to (?:an extra )?$/.test(before);
    const spend = SPEND_FIRST.exec(before);
    const off = /^ ?-? ?(?:off|discount|reduction|savings?|less|cheaper)\b/.exec(after);
    const voucher = /^(?: (?:e-?gift|gift|shopping|store|reward|rewards|birthday|welcome|thank you|loyalty|free|bonus|in|off|digital|e-))* ?(voucher|e-voucher|coupon|credit|reward|gift card|bonus|to spend|cash ?back)s?\b/.exec(after);
    if (spend && (off || !/^ ?(?:per|a month|gift)/.test(after))) {
      if (off) end += off[0].length;
      add(at - spend[0].length, end, 'money', cash, `${upTo ? 'Up to ' : ''}${cash} off orders over ${asPrinted(page, at - spend[0].length, spend[1] ?? '')}`, 2);
    } else if (off || SAVING.test(before)) {
      if (off) end += off[0].length;
      const scope = scopeAfter(page, end);
      add(at - (lead?.[0].length ?? 0), Math.max(end, scope.end), 'money', cash, `${upTo ? 'Up to ' : ''}${cash} off${scope.words}`, scope.words ? (scope.strong ? 2 : 1) : 0);
    } else if (voucher && !/\b(?:win|worth of|of|bill|balance|order|total)(?: a| an)? $/.test(before)) {
      const word = voucher[1] === 'to spend' ? 'to spend' : (voucher[1] ?? '').replace(/^e-/, '').replace(/^cash ?back$/, 'cashback');
      add(at, end + voucher[0].length, 'voucher', cash, `${cash} ${word}`);
    }
  }

  const each = (pattern: RegExp, use: (m: RegExpExecArray) => void) => {
    for (const m of low.matchAll(pattern)) {
      if (++looked > MAX_LOOKED) break;
      use(m);
    }
  };
  const isKnown = (m: RegExpExecArray) => deals.some((d) => d.at < m.index + m[0].length && d.end > m.index);
  each(BUY_GET, (m) => {
    const what = m[4] ? `${m[4]}% off` : (m[3] ?? '').replace('half-price', 'half price').replace('half off', 'half price');
    add(m.index, m.index + m[0].length, 'multibuy', `${m[1]}+${m[2]} ${what}`, `Buy ${m[1]} get ${m[2]} ${what}`, 1);
  });
  each(BOGO, (m) => add(m.index, m.index + m[0].length, 'multibuy', 'one+one free', m[2] && m[2] !== 'free' ? `Buy one get one ${m[2]}` : 'Buy one get one free', 1));
  each(N_FOR_M, (m) => {
    const [n, k] = [COUNT[m[1] ?? ''] ?? m[1] ?? '', COUNT[m[2] ?? ''] ?? m[2] ?? ''];
    if (Number(n) > Number(k) && Number(n) <= 12 && Number(k) > 0) add(m.index, m.index + m[0].length, 'multibuy', `${n} for ${k}`, `${n} for ${k}`);
  });
  each(N_FOR_CASH, (m) => {
    const n = COUNT[m[1] ?? ''] ?? m[1] ?? '';
    const what = (m[2] ?? '').trim();
    if (n === '1' || /\b(?:only|of|people|just|at|and)\b/.test(what)) return;
    const cash = asPrinted(page, m.index + m[0].length - (m[3] ?? '').length, m[3] ?? '');
    add(m.index, m.index + m[0].length, 'multibuy', `${n} for ${cash}`, `${n}${what ? ` ${what}` : ''} for ${cash}`);
  });
  each(FOR_PRICE_OF, (m) => {
    const [n, k] = [COUNT[m[1] ?? ''] ?? m[1] ?? '', COUNT[m[3] ?? ''] ?? m[3] ?? ''];
    const what = (m[2] ?? '').trimEnd();
    if (Number(n) > Number(k) && Number(k) > 0) add(m.index, m.index + m[0].length, 'multibuy', `${n} for ${k}`, `${n}${what.replace(/ ?gb$/, 'GB')} for the price of ${k}`, 1);
  });
  each(STAY_PAY, (m) => {
    const [n, k] = [COUNT[m[1] ?? ''] ?? m[1] ?? '', COUNT[m[2] ?? ''] ?? m[2] ?? ''];
    if (Number(n) > Number(k)) add(m.index, m.index + m[0].length, 'multibuy', `${n} for ${k}`, `Stay ${n} nights, pay for ${k}`, 1);
  });
  each(SLANG, (m) => {
    const scope = scopeAfter(page, m.index + m[0].length);
    const cash = SLANG_CASH[m[1] ?? ''] ?? m[1] ?? '';
    add(m.index, Math.max(scope.end, m.index + m[0].length), 'money', cash, `${cash} off${scope.words}`, scope.words ? 1 : 0);
  });
  each(FRACTION, (m) => {
    const [name, percent] = FRACTIONS[m[2] ?? m[3] ?? m[4] ?? m[5] ?? ''] ?? ['', ''];
    if (!name) return;
    const scope = scopeAfter(page, m.index + m[0].length);
    const lead = m[1]?.startsWith('up') ? 'Up to ' : m[1] ? 'Extra ' : '';
    add(m.index, Math.max(scope.end, m.index + m[0].length), 'percent', percent, `${lead}${lead ? name : capital(name)} off${scope.words}`, scope.words ? 1 : 0);
  });
  each(HALF_PRICE, (m) => {
    // "half price" on its own is a deal of its own, not the end of "buy one get one half price"
    if (/get (?:one|another|second|2nd|1)(?: one)? $/.test(low.slice(Math.max(0, m.index - 20), m.index))) return;
    const upTo = /up to $/.test(low.slice(Math.max(0, m.index - 6), m.index));
    const scope = scopeAfter(page, m.index + m[0].length);
    add(m.index, Math.max(scope.end, m.index + m[0].length), 'percent', '50%', `${upTo ? 'Up to half' : 'Half'} price${scope.words}`, scope.words ? 1 : 0);
  });
  each(FREE_POST, (m) => {
    const end = m.index + m[0].length;
    const words = m[0].replace(/ (?:and|&) returns/, '').replace(/ (?:and|&) (?=delivery|shipping)/, ' ');
    const over = thresholdAfter(page, end);
    const headline = `${words[0]?.toUpperCase()}${words.slice(1).replace(/\buk\b/, 'UK').replace(/\bus\b/, 'US').replace('deliveries', 'delivery')}`;
    add(m.index, end, 'delivery', 'free delivery', over ? `${headline} on orders over ${over}` : headline, over ? 2 : 0);
  });
  each(POINTS, (m) => {
    const how = m[1] ?? m[2] ?? m[3] ?? '';
    const headline = m[1] ? `${capital(how)} points` : m[2] ? `${how} ${/bonus|extra/.exec(m[0])?.[0] ?? 'free'} points` : `${how} points`;
    add(m.index, m.index + m[0].length, 'points', `${how} points`, headline);
  });
  each(MONTHS_FREE, (m) => {
    const headline = m[1] ? `First ${m[2] ? `${m[2]} ` : ''}${m[3]} free` : `${capital(m[4] ?? '')} ${m[5]} free`;
    add(m.index, m.index + m[0].length, 'gift', headline.toLowerCase(), m[1] === 'next' ? headline.replace('First', 'Next') : headline, 1);
  });
  each(FREE_THING, (m) => {
    const end = m.index + m[0].length;
    const over = low.startsWith(' worth', end) ? null : thresholdAfter(page, end); // "worth £10" is what the gift costs
    add(m.index, end, 'gift', `free ${m[1]}`, `Free ${m[1]}${over ? ` when you spend ${over}` : ''}`, over ? 1 : 0);
  });
  each(FREE_IF, (m) => {
    if (NOT_A_GIFT.test(m[1] ?? '') || NOT_GIVEN.test(low.slice(Math.max(0, m.index - 12), m.index)) || isKnown(m)) return;
    add(m.index, m.index + m[0].length, 'gift', `free ${m[1]}`, `Free ${m[1]}`, 0);
  });
  each(ON_US, (m) => {
    if (isKnown(m)) return;
    const post = [m[1], m[2], m[3]].find((w) => w && /^(?:postage|delivery|shipping)$/.test(w));
    const what = post ?? m[1] ?? m[2] ?? 'upgrade';
    add(m.index, m.index + m[0].length, post ? 'delivery' : 'gift', post ? 'free delivery' : `free ${what}`, `Free ${what}`);
  });
  each(NO_FEE, (m) => add(m.index, m.index + m[0].length, 'gift', `no ${m[1]} fee`, `No ${m[1]} fee`));
  each(SIGN_UP_CASH, (m) => {
    const cash = asPrinted(page, m.index + m[0].length - (m[2] ?? '').length, m[2] ?? '');
    const how = m[1]?.startsWith('open') ? 'open an account' : (m[1] ?? '');
    add(m.index + m[0].length - (m[2] ?? '').length, m.index + m[0].length, 'voucher', cash, `${cash} when you ${how}`, 1);
  });
  each(YOURS_WAITING, (m) => {
    const cash = asPrinted(page, m.index, m[1] ?? '');
    const isPercent = cash.endsWith('%');
    add(m.index, m.index + m[0].length, isPercent ? 'percent' : 'voucher', cash, isPercent ? `${cash} off` : `${cash} to spend`);
  });
  each(KIDS_FREE, (m) => add(m.index, m.index + m[0].length, 'gift', 'kids free', capital(m[0]), 1));
  each(SALE, (m) => add(m.index, m.index + m[0].length, 'sale', m[2] ?? '', capital((m[2] ?? '').replace(/\b(black friday|cyber monday|boxing day|new year|january|easter|christmas|memorial day|labor day|presidents' day|vip)\b/g, title))));
  for (const m of low.slice(0, 1_500).matchAll(FROM_PRICE)) {
    // "Flights from £19": only when it says what, and near the top
    const what = /(?:^|[\s,.!?:|-])((?:[a-z'-]{3,14} ){1,3})$/.exec(low.slice(Math.max(0, m.index - 45), m.index))?.[1]?.trim();
    if (!what || !/\b(?:flights?|breaks?|holidays?|stays?|rooms?|nights?|tickets?|getaways?|cruises?|fares?|trips?|escapes?|seats?|deals?|dinners?|lunch(?:es)?|menus?|memberships?|plans?|phones?|cars?|cottages?|weekends?)\b/.test(what)) continue;
    const cash = asPrinted(page, m.index + m[0].indexOf(m[1] ?? ''), m[1] ?? '');
    const words = what.split(' ').filter((w) => !SCOPE_ENDS.has(w) && !CANT_BE_LAST.has(w)).join(' ');
    if (words) add(m.index, m.index + m[0].length, 'price', cash, `${capital(words)} ${m[0].startsWith('for') ? 'for' : 'from'} ${cash}${m[2] === undefined ? '' : m[2].replace(/^(?=\S)/, m[2].startsWith('pp') || m[2].startsWith('/') ? '' : ' ')}`, 1);
  }

  // "Buy one get one 50% off" is one deal, not two.
  const wholes = deals.filter((d) => d.kind === 'multibuy');
  return deals
    .filter((d) => d.kind === 'multibuy' || !wholes.some((w) => d.at < w.end && d.end > w.at))
    .sort((a, b) => a.at - b.at || b.end - a.end);
}

const THRESHOLD = new RegExp(
  String.raw`^[ ,*]*(?:(?:on|your|all|any|a|an|the|next|first|when|if|you|uk|us|online|for|with|every|off|spend|${ORDER_WORDS}|min\.?|minimum|order|value|total|spending|you're|shop) )*(?:of |over |above |from |more than |worth |at least |exceeding |totalling )*(?:over )?(${MONEY})`,
);

/** "£50" when the deal needs you to spend that much: "off £50", "on orders over £50", "min spend £50". */
function thresholdAfter(page: Page, end: number): string | null {
  const m = THRESHOLD.exec(page.low.slice(end, end + 90));
  if (!m || (m[0].trim() === m[1] && !/^ /.test(m[0]))) return null;
  return asPrinted(page, end + m[0].length - (m[1] ?? '').length, m[1] ?? '');
}

/** The words after "20% off" that say what it is for, ready to put behind it. */
function scopeAfter(page: Page, from: number): { words: string; end: number; strong: boolean } {
  const over = thresholdAfter(page, from);
  if (over) return { words: ` orders over ${over}`, end: from, strong: true };

  const { low, text } = page;
  // In a line where every word starts with a capital, or that is all capitals, they mean nothing.
  const shouting = /[A-Z]\w*$/.test(text.slice(Math.max(0, from - 8), from));
  let end = from;
  const words: string[] = [];
  let sticky = low.slice(from, from + 90);
  let print = text.slice(from, from + 90);
  while (words.length < 6) {
    const m = /^( )([a-z0-9][a-z0-9&'-]*)/.exec(sticky);
    if (!m) break;
    const word = m[2] ?? '';
    const isFirst = words.length === 0;
    if (isFirst && word === 'on') {
      sticky = sticky.slice(m[0].length);
      print = print.slice(m[0].length);
      end += m[0].length;
      continue;
    }
    if (SCOPE_ENDS.has(word) && !(NOUN_TOO.has(word) && BEFORE_NOUN.has((words.at(-1) ?? '').toLowerCase()))) break;
    if (isFirst && (word === 'and' || word === 'on' || word === 'all.' || /^\d/.test(word))) break;
    if (/^(?:and|&)$/.test(words.at(-1) ?? '') && (AFTER_AND.has(word) || /^\d/.test(word))) break;
    words.push(shouting ? word : print.slice(1, m[0].length));
    sticky = sticky.slice(m[0].length);
    print = print.slice(m[0].length);
    end += m[0].length;
  }
  while (words.length > 0 && CANT_BE_LAST.has((words.at(-1) ?? '').toLowerCase())) words.pop();
  const phrase = words.join(' ');
  if (phrase === '' || phrase.length > 42) return { words: '', end: from, strong: false };
  return { words: ` ${phrase}`, end, strong: /\b(?:first|next|second|order|everything|sitewide|site-wide|full[- ]price)\b/i.test(phrase) };
}

function asPrinted(page: Page, near: number, low: string): string {
  const at = page.low.indexOf(low, near);
  const cash = at < 0 ? low : page.text.slice(at, at + low.length);
  return cash.replace(/\s/g, '').replace(/[.,]00$/, '');
}

function shorten(headline: string): string {
  if (headline.length <= MAX_HEADLINE) return headline;
  return headline.slice(0, MAX_HEADLINE + 1).replace(/\s+\S*$/, '');
}

function capital(words: string): string {
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function title(words: string): string {
  return words === 'vip' ? 'VIP' : words.replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/'S\b/g, "'s");
}
