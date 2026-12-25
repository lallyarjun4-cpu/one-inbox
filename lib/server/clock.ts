/** Today's date where the day starts last. In Discord nobody tells us where they are, and a code must not
 *  disappear while it still works for them. The website sends the person's own date instead. */
export function earliestToday(now = Date.now()): string {
  return new Date(now - 11 * 60 * 60_000).toISOString().slice(0, 10);
}
