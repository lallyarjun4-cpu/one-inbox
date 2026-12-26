// A very long email is cut before anything else happens to it, or cleaning and laying it out would keep a
// phone busy for seconds. The rest comes when somebody asks for it.

const FIRST = { tags: 6_000, letters: 120_000 }; // about 40 pages, or 200 kB of a shop's HTML
const WHOLE = { tags: 50_000, letters: 1_000_000 };

export function cutLong(html: string, whole: boolean): { text: string; isCut: boolean } {
  const most = whole ? WHOLE : FIRST;
  if (html.length < most.tags) return { text: html, isCut: false };
  let tags = 0;
  let letters = 0;
  for (let at = 0; at < html.length; ) {
    const open = html.indexOf('<', at);
    const words = (open < 0 ? html.length : open) - at;
    if (letters + words > most.letters) return { text: html.slice(0, at + most.letters - letters), isCut: true };
    if (open < 0) break;
    if (++tags > most.tags) return { text: html.slice(0, open), isCut: true };
    letters += words;
    at = endOf(html, open);
  }
  return { text: html, isCut: false };
}

/** Where the words go on. A picture written out inside a tag costs nothing, however long it is. */
function endOf(html: string, open: number): number {
  const start = html.slice(open, open + 7).toLowerCase();
  const close = start.startsWith('<!--') ? '-->' : start.startsWith('<style') ? '</' : '>';
  const end = html.indexOf(close, open + 4);
  // Never closed: what follows is words to a browser, or nothing. Count it, to be safe.
  return end < 0 ? open + 1 : end + (close === '</' ? 0 : close.length);
}
