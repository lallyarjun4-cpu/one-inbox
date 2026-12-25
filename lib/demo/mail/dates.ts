// The demo is dated from the moment it is opened, so a sale that "ends tomorrow" always does.
// Days and months are spelled out here rather than by the browser, whose own wording varies.

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const [SUN, MON, TUE, WED, THU, FRI, SAT] = [0, 1, 2, 3, 4, 5, 6] as const;

/** Minutes since a clock time some days ago: daysAgo(now, 3, '07:40'). */
export function daysAgo(now: Date, days: number, time: string): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  const then = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, hours, minutes);
  return Math.floor((now.getTime() - then.getTime()) / 60_000);
}

/** The day so many days later. Noon, so that the clocks changing cannot move it to another day. */
export const plus = (day: Date, days: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate() + days, 12);

/** Whole days from one date to another, whatever the time of day. */
export const daysBetween = (from: Date, to: Date) =>
  Math.round((Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) - Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) / 86_400_000);

/** The first Tuesday, say, at least so many days later. */
export function next(from: Date, day: number, atLeast = 1): Date {
  const first = plus(from, atLeast);
  return plus(first, (day - first.getDay() + 7) % 7);
}

/** This day, or the first one after it when an office would be open. */
export function officeDay(day: Date): Date {
  const date = `${day.getDate()}/${day.getMonth() + 1}`;
  const shut = day.getDay() === SUN || day.getDay() === SAT || ['25/12', '26/12', '1/1'].includes(date);
  return shut ? officeDay(plus(day, 1)) : day;
}

export const weekday = (d: Date) => DAYS[d.getDay()]!;
export const month = (d: Date) => MONTHS[d.getMonth()]!;
export const dayMonth = (d: Date) => `${d.getDate()} ${month(d)}`; // 3 January
export const long = (d: Date) => `${weekday(d)} ${dayMonth(d)}`; // Sunday 3 January
export const full = (d: Date) => `${dayMonth(d)} ${d.getFullYear()}`; // 3 January 2027
export const short = (d: Date) => `${weekday(d).slice(0, 3)} ${d.getDate()} ${month(d).slice(0, 3)}`; // Sun 3 Jan
export const slashes = (d: Date) => [d.getDate(), d.getMonth() + 1].map((n) => String(n).padStart(2, '0')).join('/') + `/${d.getFullYear()}`; // 03/01/2027
export const clock = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; // 14:05

/** 3rd */
export function nth(d: Date): string {
  const n = d.getDate();
  const ending = n > 3 && n < 21 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${ending}`;
}

/** A day the way somebody writing on `sent` would put it: tomorrow, Sunday, or Sunday 3 January. */
export function when(sent: Date, day: Date, today = 'today'): string {
  const gap = daysBetween(sent, day);
  if (gap === 0) return today;
  if (gap === 1) return 'tomorrow';
  return gap > 1 && gap < 7 ? weekday(day) : long(day);
}

export type Season = 'winter' | 'spring' | 'summer' | 'autumn';
export const season = (d: Date): Season => (['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'] as const)[d.getMonth()]!;

/** Starts a sentence or a subject line. */
export const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
