// Today's date where the server is, as YYYY-MM-DD. Good enough for "has this code expired" on the bot
// side, where there is no browser to ask. The website passes the person's own date instead.
export function today(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
