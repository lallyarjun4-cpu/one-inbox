// Works out the last day an offer can be used from the words in the email and the day it arrived.
//
// Only counts what is said as an end: "ends Sunday", "until 31 December", "48 hours only". Dates of
// events, deliveries and new terms are left alone, and with no end in the email there is no date.

import type { Page } from './page.ts';

export interface LastDay {
  day: string; // YYYY-MM-DD
  at: number; // where in the text it says so
  end: number;
  isExact: boolean; // a calendar date, rather than "ends Sunday" or "3 days left"
}

const DAY = 86_400_000;
const MAX_FOUND = 60;

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const WEEKDAY = '(mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday|s)?|thu(?:rs?(?:day)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)';
const COUNT: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fourteen: 14, thirty: 30,
};
const AMOUNT = `(\\d{1,3}|${Object.keys(COUNT).join('|')})`;
const UNIT = '(hours?|hrs?|h|days?|weeks?|months?|years?)';

// Days people name instead of dating them. The ones that move are worked out below.
const NAMED_DAYS: Record<string, [month: number, day: number]> = {
  'christmas eve': [12, 24], 'christmas day': [12, 25], christmas: [12, 25], 'boxing day': [12, 26], "new year's eve": [12, 31],
  'new years eve': [12, 31], "new year's day": [1, 1], 'new years day': [1, 1], "valentine's day": [2, 14], 'valentines day': [2, 14],
  "st patrick's day": [3, 17], halloween: [10, 31], '4th of july': [7, 4], 'fourth of july': [7, 4], 'july 4th': [7, 4], 'independence day': [7, 4],
};

/** Words that say something stops. What follows is read as a date. */
const ENDS = new RegExp(
  String.raw`\b(?:` +
    [
      String.raw`(?:must |will |all |offers? |sale |it |deal |code |promotion )?end(?:s|ing|ed)?(?: date)?`,
      String.raw`expir(?:es|ing|e|y|ation)(?: date)?`,
      String.raw`exp\.?`,
      String.raw`(?:valid|good|available|redeemable|open|live|runs?|running|on|now|only|active|applies|here|yours|back|save|off)?,? ?(?:from now )?(?:until|till|'til|til|untill|through|thru)`,
      String.raw`valid (?:to|for use by|up to|before|by)`,
      String.raw`clos(?:es|ing)(?: date)?`,
      String.raw`finish(?:es|ing)?`,
      String.raw`(?:runs?|running) out|laps(?:es|ing)|stops(?: working| being valid)?|dies|disappears|vanishes|(?:is|it's|be|are) (?:gone|over|off sale)(?: after)?|comes? to an end|(?:no good|useless|won't work|doesn't work|not valid|dead|invalid) after|wraps up`,
      String.raw`last (?:day|chance|orders?)(?: to \w+)?(?: is|:| -)?`,
      String.raw`deadline(?: is|:| -)?`,
      String.raw`up to and including`,
      String.raw`(?:no|not) later than`,
      String.raw`(?:use|used|redeem|redeemed|book|booked|order|ordered|shop|spend|spent|buy|claim|claimed|purchase|purchased|activate|join|sign up|subscribe|enter|return|upgrade|save|checkout|check out|treat yourself|yours|it|code|online|in store|in-store|order placed|orders placed|made|placed|completed|act|switch|renew|quote|call|reply|register)(?: (?:it|them|yours|this|now|online|in store|today|your \w+|the code|code|yourself|up)){0,4},? (?:by|before)`,
      String.raw`(?:runs?|valid|available|lasts?|live|on|from|between|dates?|period|offer)(?: \w+)?(?=[: ][^.!?\n]{1,34}(?:-| to | and | until | till ))`,
    ].join('|') +
    String.raw`)(?![\w])`,
  'g',
);

/** The other way round: "Sunday 8 March is the last day". The day is read from just before it. */
const IS_THE_END = /(?:,| -)? (?:is|will be|marks) (?:when (?:it|this|the \w+|they|we) (?:ends?|finish(?:es)?|stops?|closes?|expires?|runs? out)|(?:the |your |our |its |a )?(?:very |absolute )?(?:last|final|closing) (?:day|date|chance|call|orders?|night|opportunity)|(?:the |its |your |our )?(?:deadline|cut-?off|end date|expiry(?: date)?|end of (?:it|the (?:offer|sale|deal|promotion))))\b(?! (?:of|for) (?:term|school|the (?:event|festival|show|exhibition|exam)))/g;
const DAY_BEFORE = new RegExp(String.raw`(?<![\w./-])(?:(?:${WEEKDAY},? )?(?:the )?\d{1,2}(?:st|nd|rd|th)?(?: of)? ${MONTH}(?:,? 20\d{2})?|(?:${WEEKDAY},? )?${MONTH} \d{1,2}(?:st|nd|rd|th)?(?:,? 20\d{2})?|\d{1,2}/\d{1,2}(?:/\d{2,4})?|(?:this |next )?${WEEKDAY}(?: (?:the )?\d{1,2}(?:st|nd|rd|th))?|today|tonight|tomorrow)$`);
const NAMES_THE_DAY = /\b(?!today|tonight)[\w/]+ (?:is|will be|marks) (?:the |your |our |its )?(?:very |absolute )?$|\b(?:until|till|before|on) (?:the|its|our) (?:very )?$/;

/** What may stand between "ends" and the date itself. */
const BETWEEN =
  /^(?:[\s,:;(*-]+|(?:on|at|by|is|the|this|coming|in|just|only|of|our|date|for|midnight|midday|noon|night|end|close|business|before|until|from|to|with|sharp|late|early|strictly|latest|and|including|inclusive|gmt|bst|utc|cet|est|edt|et|pst|pdt|pt|cst|ct|local|time|uk|us|\d{1,2}(?:[:.]\d{2}){0,2} ?(?:am|pm|a\.m\.|p\.m\.|hrs?)?|\d{1,2} ?(?:am|pm))(?=[\s,:;.()-]|$))/;

/** "20% off everything, Friday 6 to Sunday 8 March": a stretch of days next to a deal. */
const STRETCH = new RegExp(String.raw`(?<![\w./-])(?:${WEEKDAY} )?(?:the )?\d{1,2}(?:st|nd|rd|th)?(?: ${MONTH})? ?(?:-|to|until|till) ?(?:${WEEKDAY} )?(?:the )?\d{1,2}(?:st|nd|rd|th)? ${MONTH}\b(?: 20\d{2}\b)?`, 'g');

/** These make an end date about something else than the offer. */
const NOT_THE_OFFER =
  /\b(?:deliver(?:y|ed|ies)?|arriv\w*|dispatch\w*|returns?|refunds?|exchange[ds]?|travel(?:ling)?|stays?|check[- ]out|open(?:ing)?|kitchen|trial|subscription|contract|membership|lease|tenancy|warranty|guarantee|renew(?:s|al)?|event|festival|exhibition|show|born|issued|registered|meeting|call|reply within|respond)\b[^.!?\n]{0,40}$/;
/** "Order within 2 hours for next-day delivery" is about the post. */
const NOT_FOR_POST = String.raw`(?! (?:for (?:next|same|free|guaranteed|delivery|dispatch|tomorrow)|to (?:get it|receive|have it|deliver|be delivered)|and get it|of (?:receiving|receipt|delivery)))`;
const ABOUT_TRAVEL = /\b(?:travel|travelling|stays?|visits?|departures?|departing|bookings for|arrivals?|check[- ]?in)(?: [a-z]+){0,2} ?$/;

export function findLastDays(page: Page, receivedAt: string, storeKey = ''): LastDay[] {
  const now = readReceived(receivedAt);
  const { low } = page;
  const monthFirst = isMonthFirst(page, storeKey);
  const found: LastDay[] = [];
  const add = (day: number | null, at: number, end: number, isExact: boolean) => {
    // An end that had already passed when the email arrived isn't about this offer.
    if (day === null || (now && (day < now.day - 2 * DAY || day > now.day + 3_700 * DAY))) return;
    if (found.length < MAX_FOUND) found.push({ day: new Date(day).toISOString().slice(0, 10), at, end, isExact });
  };

  let count = 0;
  for (const m of low.matchAll(ENDS)) {
    if (++count > 400) break;
    const start = m.index;
    const after = start + m[0].length;
    const date = readDate(low.slice(after, after + 110), now, monthFirst, /^(?:by|before)$|(?:by|before)$/.test(m[0]));
    if (!date) continue;
    const lead = low.slice(Math.max(0, start - 60), start);
    if (ABOUT_TRAVEL.test(lead)) continue;
    if (NOT_THE_OFFER.test(lead.slice(Math.max(lead.lastIndexOf('\n'), lead.lastIndexOf('.'), 0))) && !/\b(?:offer|sale|code|voucher|discount|deal|% off|off)\b/.test(lead + m[0])) continue;
    // "Order by 20 December for Christmas delivery" is about the post, not the offer.
    const next = low.slice(after + date.length, after + date.length + 60);
    if (/^[^.!?\n]{0,30}\b(?:for (?:guaranteed |free |standard |next[- ]day )?(?:christmas|xmas|delivery|dispatch)|to (?:get|receive) (?:it|them|your \w+) (?:by|before|in time)|delivery|in time for)\b/.test(next) && /\b(?:order|orders|shop|buy)\b/.test(m[0])) continue;
    add(date.day, start, after + date.length, date.isExact);
  }

  for (const m of low.matchAll(IS_THE_END)) {
    if (++count > 400) break;
    const lead = low.slice(Math.max(0, m.index - 45), m.index);
    const said = DAY_BEFORE.exec(lead);
    const date = said && readDate(said[0], now, monthFirst, false);
    if (said && date) add(date.day, m.index - lead.length + said.index, m.index + m[0].length, date.isExact);
  }

  for (const m of low.matchAll(STRETCH)) {
    if (++count > 400) break;
    const line = low.slice(low.lastIndexOf('\n', m.index) + 1, m.index).slice(-120);
    if (!/\b(?:off|sale|offers?|free|price|code|discount|deals?|save|half|valid|promotion)\b/.test(line) || NOT_THE_OFFER.test(line)) continue;
    const date = readDate(m[0], now, monthFirst, false);
    if (date) add(date.day, m.index, m.index + m[0].length, true);
  }

  if (now) {
    for (const [pattern, day] of SOON) {
      for (const m of low.matchAll(pattern)) {
        // "Sunday is the last day" and "our last day is Sunday" are not about today.
        if (/^(?:last|final) day/.test(m[0]) && (NAMES_THE_DAY.test(low.slice(Math.max(0, m.index - 40), m.index)) || /^(?: to \w+)?(?: is| will be|:) /.test(low.slice(m.index + m[0].length, m.index + m[0].length + 30)))) continue;
        add(day(m, now), m.index, m.index + m[0].length, false);
      }
    }
  }
  // "Ends tonight, Thursday 5 March" is one end said twice, and the date is the surer half.
  return found.filter((d) => d.isExact || !found.some((other) => other.isExact && other.at <= d.at && other.end >= d.end)).sort((a, b) => a.at - b.at);
}

interface Now {
  day: number; // midnight UTC of the day it arrived
  hour: number;
}

type Rule = [pattern: RegExp, day: (m: RegExpExecArray, now: Now) => number | null];

/** Ends that are said without the word "ends". */
const SOON: Rule[] = [
  [/\b(?:today only|only today|tonight only|one day only|1 day only|24-hour only|ends? today|final day|last day|final hours|last few hours|final few hours|last hours|(?<!\d )hours (?:left|to go)|ends? tonight|(?:today|tonight) is (?:your|the) last|last chance (?:today|tonight)|one[- ]day (?:sale|flash|only|offer|event)|just for today|for today only|for one day|midnight tonight|tonight at midnight|by midnight|before midnight|until midnight|till midnight|ends? (?:at )?midnight)\b(?! (?:on |this |of )?(?:to )?(?:order|for|tomorrow|sun|mon|tue|wed|thu|fri|sat|\d|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|next|before))/g, (_, now) => now.day],
  [/\b(?:tomorrow only|(?:today|tonight|now)(?:,? (?:and|&|\+|or|to|until|till|through)|,) tomorrow(?: only| night)?|ends? tomorrow|midnight tomorrow|last day (?:is )?tomorrow|gone tomorrow)\b/g, (_, now) => now.day + DAY],
  [new RegExp(String.raw`\b(?:only|just|last|final|next|the next|for|flash|you have|you've got|you've)(?: only| just| the next| the last| another| the)? ${AMOUNT}[ -]?${UNIT}\b(?: only| left| to go| remaining| sale| flash)?`, 'g'), (m, now) => (isAboutTheOffer(m) ? later(now, m[1], m[2]) : null)],
  [new RegExp(String.raw`\b${AMOUNT}[ -]?${UNIT} (only|left|to go|remaining|remain|sale|flash|offer|deal|event)\b`, 'g'), (m, now) => (/^(?:1|one).?day (?!left|to go|remain)/.test(m[0]) ? now.day : later(now, m[1], m[2]))],
  [new RegExp(String.raw`\b(?:valid|good|lasts?|available|yours|active)(?: for| within)?(?: the| just| only| up to| a full| a| next){0,3} ${AMOUNT}[ -]?${UNIT}\b(?!(?: \w+){0,2} (?:from|after|of) (?:purchase|activation|first use|activating|redeeming|booking|joining|opening|delivery))`, 'g'), (m, now) => later(now, m[1], m[2])],
  [new RegExp(String.raw`\b(?:expir(?:es|ing|e|y)|ends?|ending|runs out|use|redeem|claim|spend|book|order|orders?|buy|shop|check ?out|purchase|upgrade|join|sign up|activate|act|enjoy|must be (?:used|redeemed))(?: \w+){0,3}?(?: in| within)(?: the next| the| just| only| next){0,2} ${AMOUNT}[ -]?${UNIT}\b(?!(?: \w+){0,2} (?:from|after|of) (?:purchase|activation|first use|activating|booking|delivery|joining|registering))${NOT_FOR_POST}`, 'g'), (m, now) => later(now, m[1], m[2])],
  [new RegExp(String.raw`\bexpires ${AMOUNT} ${UNIT} (?:from|after) (?:the date of (?:this email|issue)|date of issue|issue|receipt|receiving|you receive|today|this email|now)\b`, 'g'), (m, now) => later(now, m[1], m[2])],
  [new RegExp(String.raw`\b(?:${WEEKDAY} (?:and|&|to|-|or) )?${WEEKDAY} only\b`, 'g'), (m, now) => nextWeekday(now.day, WEEKDAYS.indexOf((m[2] ?? '').slice(0, 3)))],
  [/\b(?:this|all) weekend(?: only)?\b|\bweekend only\b|\bends? this weekend\b|\bends? of the weekend\b/g, (_, now) => nextWeekday(now.day, 0)],
  [/\b(?:this week only|all this week|ends? this week|end of (?:the|this) week)\b/g, (_, now) => nextWeekday(now.day, 0)],
  [/\b(?:this month only|all this month|ends? this month|(?:end|last day) of (?:the|this) month|all month(?: long)?|month[- ]end)\b/g, (_, now) => monthEnd(now.day, 0)],
  [/\b(?:end|last day) of next month\b/g, (_, now) => monthEnd(now.day, 1)],
  [/\b(?:end|last day) of (?:the|this) year\b/g, (_, now) => Date.UTC(new Date(now.day).getUTCFullYear(), 11, 31)],
  [new RegExp(String.raw`\b(?:end|last day) of ${MONTH}\b(?: (20\d{2}))?`, 'g'), (m, now) => {
    const month = monthNumber(m[1]);
    const year = m[2] ? Number(m[2]) : undefined;
    const today = new Date(now.day);
    const y = year ?? (month < today.getUTCMonth() ? today.getUTCFullYear() + 1 : today.getUTCFullYear());
    return Date.UTC(y, month + 1, 0);
  }],
  [new RegExp(String.raw`\b(?:all (?:through |throughout )?|throughout |during )${MONTH}\b(?! \d)`, 'g'), (m, now) => {
    const month = monthNumber(m[1]);
    return month === new Date(now.day).getUTCMonth() ? monthEnd(now.day, 0) : null;
  }],
];

/** "for 3 days" and "next 24 hours" are said about many things. "Within 30 days" of what? */
function isAboutTheOffer(m: RegExpExecArray): boolean {
  const before = m.input.slice(Math.max(0, m.index - 40), m.index);
  const after = m.input.slice(m.index + m[0].length, m.index + m[0].length + 30);
  if (/^ (?:old|ago|free|trial|return|returns|delivery|money|guarantee|warranty|later|from|after|before|of|or|to (?:deliver|arrive|process|get it|receive)|for (?:next|same|free|guaranteed|delivery|dispatch|tomorrow)|a (?:week|day)|notice|and (?:\d|one|two|three|a half|then|nights?))\b/.test(after)) return false;
  if (/\b(?:trial|return|returns|refund|within|deliver\w*|arrive\w*|lasts?|wear|wash|sleep|warm|open|closed|stay|guarantee|every)\b[^.!?\n]{0,25}$/.test(before)) return false;
  return /\b(?:only|left|to go|remaining|sale|flash|just|last|final|next|you|you've)\b/.test(m[0]);
}

interface FoundDate {
  day: number | null;
  length: number;
  isExact: boolean;
}

/** Reads the date at the start of some text, skipping "midnight on" and the like. */
function readDate(text: string, now: Now | null, monthFirst: boolean, weak: boolean): FoundDate | null {
  let rest = text;
  let skipped = 0;
  let sawMidnight = false;
  for (let i = 0; i < 12; i++) {
    const date = dateAt(rest, now, monthFirst);
    if (date) {
      // "1 to 14 June", "Friday 5 June - Sunday 7 June": the end of a stretch is what counts.
      const more = /^(?:\s*(?:-|to|and|until|till|through|thru)\s*)(?:midnight |11[:.]59 ?pm )?(?:on )?(?:the )?/.exec(rest.slice(date.length));
      if (more) {
        const second = dateAt(rest.slice(date.length + more[0].length), now, monthFirst);
        if (second && second.day !== null) {
          return { ...second, length: skipped + date.length + more[0].length + second.length };
        }
      }
      // "Tonight, Saturday 7 March": the date that is written out wins over the loose word.
      const spelled = date.isExact ? null : /^(?:,? \(?|, ?|\n| - )(?:on |that's |which is |midnight )?/.exec(rest.slice(date.length));
      const written = spelled && dateAt(rest.slice(date.length + spelled[0].length), now, monthFirst);
      if (spelled && written?.isExact && written.day !== null) return { ...written, length: skipped + date.length + spelled[0].length + written.length };
      return date.day === null ? null : { ...date, length: skipped + date.length };
    }
    const filler = BETWEEN.exec(rest);
    if (!filler) break;
    if (filler[0].includes('midnight') || /11[:.]59|23[:.]59/.test(filler[0])) sawMidnight = true;
    rest = rest.slice(filler[0].length);
    skipped += filler[0].length;
  }
  // "Ends at midnight" and "ends 11:59pm" with no day: tonight
  if (sawMidnight && now && !weak && /^[\s.!,;)*|]*(?:$|[^\s\d])/.test(rest) && !/^[\s,]*(?:every|each|daily)/.test(rest)) {
    return { day: now.day, length: skipped, isExact: false };
  }
  return null;
}

const YEAR = String.raw`(?:,? ?(20\d{2})|,? ?'(\d{2}))?(?![\d/])`;
const DAY_MONTH = new RegExp(String.raw`^(?:${WEEKDAY},? ?(?:the )?)?(\d{1,2})(?:st|nd|rd|th)?(?: of)?[ -]?${MONTH}\b\.?-?${YEAR}(?:-?(\d{2})\b(?![:.\d]))?`);
const MONTH_DAY = new RegExp(String.raw`^(?:${WEEKDAY},? ?)?${MONTH}\.? ?(?:the )?(\d{1,2})(?:st|nd|rd|th)?\b(?![:%])${YEAR}`);
// "1 - 14 June", "5th to 7th June": the first number borrows the month of the second
const DAY_ALONE = new RegExp(String.raw`^(?:${WEEKDAY} )?(\d{1,2})(?:st|nd|rd|th)?(?= ?(?:-|to|and|until|till) ?(?:${WEEKDAY} )?(?:the )?\d{1,2}(?:st|nd|rd|th)?(?: of)? ${MONTH}\b)`);
const MONTH_DAY_RANGE = new RegExp(String.raw`^${MONTH}\.? ?(\d{1,2})(?:st|nd|rd|th)? ?(?:-|to|through|thru) ?(\d{1,2})(?:st|nd|rd|th)?\b(?![:%/])${YEAR}`);
const ISO = /^(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/;
const NUMBERS = /^(\d{1,2})([/.-])(\d{1,2})(?:\2(20\d{2}|\d{2}))?(?![\d/%]|[.:-]\d| ?(?:am|pm|a\.m|p\.m)\b)/;
const ORDINAL = new RegExp(String.raw`^(?:${WEEKDAY},? )?(?:the )?(\d{1,2})(?:st|nd|rd|th)\b(?! (?:birthday|anniversary|floor|order|time|century))`);
const NEXT_WEEKDAY = new RegExp(String.raw`^(next |this |this coming |coming )?${WEEKDAY}\b(?! ?(?:-|to) )`);

function dateAt(text: string, now: Now | null, monthFirst: boolean): FoundDate | null {
  const t = text.replace(/[\n\t]/g, ' ');
  let m = ISO.exec(t);
  if (m) return exact(calendar(Number(m[1]), Number(m[2]) - 1, Number(m[3])), m[0]);

  m = NUMBERS.exec(t);
  if (m) {
    let [day, month] = [Number(m[1]), Number(m[3])];
    if (m[2] !== '/' && !m[4]) return null; // "10.30" is a time and "10-20" is anything
    if ((monthFirst && day <= 12) || month > 12) [day, month] = [month, day];
    return exact(withYear(month - 1, day, m[4], now), m[0]);
  }
  m = MONTH_DAY_RANGE.exec(t);
  if (m) return exact(withYear(monthNumber(m[1]), Number(m[3]), m[4] ?? m[5], now), m[0]);
  m = DAY_MONTH.exec(t);
  if (m) return exact(withYear(monthNumber(m[3]), Number(m[2]), m[4] ?? m[5] ?? m[6], now), m[0]);
  m = MONTH_DAY.exec(t);
  if (m) return exact(withYear(monthNumber(m[2]), Number(m[3]), m[4] ?? m[5], now), m[0]);
  m = DAY_ALONE.exec(t);
  if (m) return { day: null, length: m[0].length, isExact: true };
  if (!now) return null;

  m = /^(?:today|tonight|the end of (?:the day|today)|end of (?:the day|today|play|day))\b/.exec(t);
  if (m) return { day: now.day, length: m[0].length, isExact: false };
  m = /^tomorrow\b(?: night| evening)?/.exec(t);
  if (m) return { day: now.day + DAY, length: m[0].length, isExact: false };
  m = ORDINAL.exec(t);
  if (m) return exact(nextDayOfMonth(now.day, Number(m[2])), m[0]);
  m = NEXT_WEEKDAY.exec(t);
  if (m) {
    const weekday = WEEKDAYS.indexOf((m[2] ?? '').slice(0, 3));
    // "Next Sunday" is the one in the week after this one, with weeks starting on Monday.
    const sunday = nextWeekday(now.day, 0);
    const day = m[1] === 'next ' ? nextWeekday(sunday + DAY, weekday) : nextWeekday(now.day, weekday);
    return { day, length: m[0].length, isExact: false };
  }
  m = /^(?:easter |bank holiday |black friday )?(?:the |this )?(?:end of the )?weekend\b/.exec(t);
  if (m && !m[0].includes('easter') && !m[0].includes('bank')) return { day: nextWeekday(now.day, 0), length: m[0].length, isExact: false };
  m = /^(?:the )?(?:end of |last day of )(?:the |this )?(month|week|year)\b/.exec(t);
  if (m) {
    const year = new Date(now.day).getUTCFullYear();
    const day = m[1] === 'month' ? monthEnd(now.day, 0) : m[1] === 'week' ? nextWeekday(now.day, 0) : Date.UTC(year, 11, 31);
    return { day, length: m[0].length, isExact: false };
  }
  m = new RegExp(`^(?:the )?(?:end of |last day of )${MONTH}\\b(?: (20\\d{2}))?`).exec(t);
  if (m) {
    const first = withYear(monthNumber(m[1]), 28, m[2], now);
    return first === null ? null : exact(monthEnd(first, 0), m[0]);
  }
  m = /^(black friday|cyber monday)\b/.exec(t);
  if (m) {
    const day = m[1] === 'black friday' ? 0 : 3;
    const year = new Date(now.day).getUTCFullYear();
    const thisYear = blackFriday(year) + day * DAY;
    return exact(thisYear >= now.day ? thisYear : blackFriday(year + 1) + day * DAY, m[0]);
  }
  m = /^(?:st )?[a-z0-9']+(?: [a-z']+){0,2}/.exec(t);
  for (let name = m?.[0] ?? ''; name; name = name.replace(/ ?[^ ]*$/, '')) {
    const named = Object.hasOwn(NAMED_DAYS, name) ? NAMED_DAYS[name] : undefined;
    if (named) return exact(withYear(named[0] - 1, named[1], undefined, now), name);
  }
  return null;
}

function exact(day: number | null, text: string): FoundDate | null {
  return day === null ? null : { day, length: text.length, isExact: true };
}

/** A date with no year is the next one after the email arrived, or one that has only just passed. */
function withYear(month: number, day: number, year: string | undefined, now: Now | null): number | null {
  if (year) return calendar(Number(year) < 100 ? 2000 + Number(year) : Number(year), month, day);
  if (!now) return null;
  const thisYear = new Date(now.day).getUTCFullYear();
  for (const y of [thisYear - 1, thisYear, thisYear + 1, thisYear + 2, thisYear + 3, thisYear + 4]) {
    const date = calendar(y, month, day);
    if (date !== null && date >= now.day - 2 * DAY) return date;
  }
  return null;
}

/** Null for days that don't exist, such as 31 February. */
function calendar(year: number, month: number, day: number): number | null {
  const date = new Date(Date.UTC(year, month, day));
  return date.getUTCMonth() === month && date.getUTCDate() === day ? date.getTime() : null;
}

function later(now: Now, amount: string | undefined, unit: string | undefined): number | null {
  const n = COUNT[amount ?? ''] ?? Number(amount);
  if (!Number.isFinite(n) || n < 1 || !unit) return null;
  if (unit.startsWith('h')) return n > 240 ? null : now.day + Math.floor((now.hour + n) / 24) * DAY;
  if (unit.startsWith('d')) return n > 400 ? null : now.day + n * DAY;
  if (unit.startsWith('w')) return n > 60 ? null : now.day + n * 7 * DAY;
  const months = unit.startsWith('y') ? n * 12 : n;
  if (months > 60) return null;
  const d = new Date(now.day);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months + 1, 0)).getUTCDate();
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, Math.min(d.getUTCDate(), last));
}

function nextWeekday(from: number, weekday: number): number {
  return from + ((weekday - new Date(from).getUTCDay() + 7) % 7) * DAY;
}

function nextDayOfMonth(from: number, day: number): number | null {
  const d = new Date(from);
  for (let i = 0; i < 4; i++) {
    const date = calendar(d.getUTCFullYear() + Math.floor((d.getUTCMonth() + i) / 12), (d.getUTCMonth() + i) % 12, day);
    if (date !== null && date >= from - 2 * DAY) return date;
  }
  return null;
}

function monthEnd(from: number, monthsLater: number): number {
  const d = new Date(from);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1 + monthsLater, 0);
}

function blackFriday(year: number): number {
  const firstThursday = nextWeekday(Date.UTC(year, 10, 1), 4);
  return firstThursday + 22 * DAY;
}

function monthNumber(name: string | undefined): number {
  return MONTHS.indexOf((name ?? '').slice(0, 3));
}

function readReceived(receivedAt: string): Now | null {
  const text = String(receivedAt ?? '').slice(0, 40);
  // The day as written is the day where it was written, whatever the time zone behind it.
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}))?/.exec(text);
  const day = m ? calendar(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
  if (day !== null) return { day, hour: Math.min(Number(m?.[4] ?? 0), 23) };
  const time = Date.parse(text);
  if (!Number.isFinite(time) || Math.abs(time) > 8e15) return null;
  return { day: Math.floor(time / DAY) * DAY, hour: new Date(time).getUTCHours() };
}

/** 03/04/2026 is 4 March for an American shop and 3 April for everybody else. */
function isMonthFirst(page: Page, storeKey: string): boolean {
  // Another date in the same email that can only be read one way settles it.
  for (const m of page.low.matchAll(/(?<![\d/])(\d{1,2})\/(\d{1,2})\/(?:20)?\d{2}(?![\d/])/g)) {
    if (Number(m[1]) > 12 && Number(m[2]) <= 12) return false;
    if (Number(m[2]) > 12 && Number(m[1]) <= 12) return true;
  }
  if (/[£€]|\bgbp\b|\beur\b|\baud\b|\bnzd\b/.test(page.low) || /\.(?:uk|ie|au|nz|eu|de|fr|es|it|nl|in|za)$/.test(storeKey)) return false;
  return /\$ ?\d|\busd\b|\busa\b|\bunited states\b/.test(page.low) || /\.us$/.test(storeKey) || /\b[A-Z]{2} \d{5}(?:-\d{4})?\b/.test(page.text);
}
