// Times, dates and sizes in words.

const DAY = 86_400_000;

function midnight(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function daysBetween(from: Date, to: Date): number {
  return Math.round((midnight(to) - midnight(from)) / DAY); // rounds away the hour that summer time adds or takes
}

function words(date: Date, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(undefined, options).format(date);
}

/** The heading an email is listed under: Today, Yesterday, Monday, 3 December, November 2025. */
export function dayHeading(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const ago = daysBetween(date, now);
  if (ago <= 0) return 'Today';
  if (ago === 1) return 'Yesterday';
  if (ago < 7) return words(date, { weekday: 'long' });
  if (ago < 31) return words(date, { day: 'numeric', month: 'long' });
  if (date.getFullYear() === now.getFullYear()) return words(date, { month: 'long' });
  return words(date, { month: 'long', year: 'numeric' });
}

/** Next to an email in a list: the time for the last week, the date for older ones. */
export function shortTime(iso: string, now = new Date()): string {
  const date = new Date(iso);
  if (daysBetween(date, now) < 7) return words(date, { hour: 'numeric', minute: '2-digit' });
  return words(date, { day: 'numeric', month: 'short' });
}

/** Where no heading says the day: 14:02, Yesterday, Monday, 3 Dec. */
export function dayOrTime(iso: string, now = new Date()): string {
  const ago = daysBetween(new Date(iso), now);
  if (ago <= 0) return shortTime(iso, now);
  return ago < 7 ? dayHeading(iso, now) : words(new Date(iso), { day: 'numeric', month: 'short' });
}

export function fullTime(iso: string): string {
  return words(new Date(iso), { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export interface LastDay {
  text: string;
  when: 'over' | 'today' | 'soon' | 'later'; // soon: within three days
}

/** 'Ends today', 'Ends tomorrow', 'Ends Sunday', 'Ends 14 January'. Both are YYYY-MM-DD. */
export function lastDay(expiresOn: string, today: string): LastDay {
  const end = new Date(`${expiresOn}T12:00`);
  const left = daysBetween(new Date(`${today}T12:00`), end);
  const date = words(end, { day: 'numeric', month: 'long', ...(Math.abs(left) > 300 ? { year: 'numeric' } : {}) });
  if (left < 0) return { text: `Ended ${date}`, when: 'over' };
  if (left === 0) return { text: 'Ends today', when: 'today' };
  if (left === 1) return { text: 'Ends tomorrow', when: 'soon' };
  if (left < 7) return { text: `Ends ${words(end, { weekday: 'long' })}`, when: left <= 3 ? 'soon' : 'later' };
  return { text: `Ends ${date}`, when: 'later' };
}

export function fileSize(bytes: number): string {
  if (bytes < 1000) return `${bytes} bytes`;
  if (bytes < 1_000_000) return `${Math.round(bytes / 1000)} KB`;
  return `${(bytes / 1_000_000).toFixed(bytes < 10_000_000 ? 1 : 0)} MB`;
}

export function count(number: number, one: string, many: string): string {
  return `${number.toLocaleString()} ${number === 1 ? one : many}`;
}

/** What to call a mailbox: the name the person gave it, or its address. */
export function mailboxName(account: { nickname: string | null; email: string }): string {
  return account.nickname || account.email;
}
