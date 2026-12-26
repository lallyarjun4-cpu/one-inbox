// Which addresses in an email may be used, and for what. The browser's own URL reader does the reading,
// so a trick that hides one address inside another can't make us and the browser disagree.

/** A picture of nothing, one pixel big. */
export const nothing = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

function read(address: string): URL | null {
  const words = address.trim();
  // //shop.example/a.png means "the same way this page came", and www.shop.example has no way at all.
  const whole = /^[\\/]{2}/.test(words) ? `https:${words}` : /^www\./i.test(words) ? `https://${words}` : words;
  try {
    return new URL(whole);
  } catch {
    return null; // "logo.png" would be looked for on this site
  }
}

/** Pages on this very site can do things for whoever is signed in, so no email gets to open one. */
function isHere(url: URL, here: string): boolean {
  const strip = (host: string) => host.replace(/\.$/, '');
  return URL.canParse(here) && strip(url.hostname) === strip(new URL(here).hostname);
}

/** Where a link may go, or null when it has to become plain text. `here`: this site's own address. */
export function safeLink(address: string, here: string): string | null {
  const url = read(address);
  if (!url || !/^(?:https?|mailto|tel):$/.test(url.protocol)) return null;
  return isHere(url, here) ? null : url.href;
}

export type Picture =
  | { from: 'email'; url: string } // came along inside the email
  | { from: 'internet'; url: string }
  | { from: 'nowhere' };

/** Where a picture is. `files`: the email's own pictures by their id, see filesById. */
export function whereIsPicture(address: string, files: ReadonlyMap<string, string>, here: string): Picture {
  const words = address.trim();
  const id = /^cid:(.*)$/is.exec(words)?.[1];
  if (id !== undefined) {
    const file = files.get(plainId(id));
    return file ? { from: 'email', url: file } : { from: 'nowhere' };
  }
  // Only kinds that are nothing but a picture. An svg is a whole page of its own.
  if (/^data:image\/(?:png|jpe?g|gif|webp|avif|bmp|x-icon|vnd\.microsoft\.icon)[;,]/i.test(words)) return { from: 'email', url: words.replace(/\s+/g, '') };
  const url = read(words);
  if (!url || !/^https?:$/.test(url.protocol) || isHere(url, here)) return { from: 'nowhere' };
  url.protocol = 'https:'; // so nobody on the same wifi can see which email is open
  return { from: 'internet', url: url.href };
}

/** The pictures that came with the email, by the name its HTML calls them. */
export function filesById(attachments: readonly { contentId: string | null; url: string }[], here: string): Map<string, string> {
  const files = new Map<string, string>();
  for (const { contentId, url } of attachments) {
    if (!contentId || !URL.canParse(url, here)) continue;
    const whole = new URL(url, here);
    // They are served by this site, or made up in the browser by the demo.
    const ours = whole.origin === new URL(here).origin || whole.protocol === 'blob:' || /^data:image\//i.test(whole.href);
    if (ours && !files.has(plainId(contentId))) files.set(plainId(contentId), whole.href);
  }
  return files;
}

/** <Logo%40Shop> and logo@shop are the same picture. */
function plainId(id: string): string {
  let plain = id.trim();
  try {
    plain = decodeURIComponent(plain);
  } catch {
    // A stray % is part of the name.
  }
  return plain.trim().replace(/^<|>$/g, '').toLowerCase();
}
