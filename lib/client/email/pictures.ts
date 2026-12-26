// What becomes of the pictures in an email: shown, held back, or thrown out.

import { nothing, whereIsPicture } from './address.ts';

export interface PictureRules {
  files: ReadonlyMap<string, string>; // the email's own pictures, see filesById
  here: string; // this site's address
  allowed: boolean; // pictures from the internet
}

export interface Shown {
  internet: Set<string>; // pictures that were held back, or loaded because that is allowed
  files: Set<string>; // the email's own pictures that it really uses
}

/** `hidden`: the picture can't be seen, or nearly. Shops put those in to learn who opened the email. */
export function settlePicture(img: Element, hidden: boolean, size: Size, rules: PictureRules, shown: Shown, box: BoxMaker): void {
  const picture = whereIsPicture(img.getAttribute('src') ?? '', rules.files, rules.here);
  const alt = img.getAttribute('alt')?.trim() ?? '';
  if (picture.from === 'email') {
    img.setAttribute('src', picture.url);
    shown.files.add(picture.url);
    return;
  }
  if (hidden || (picture.from === 'nowhere' && !alt)) {
    img.remove();
    return;
  }
  if (picture.from === 'internet') shown.internet.add(picture.url);
  if (picture.from === 'internet' && rules.allowed) {
    img.setAttribute('src', picture.url);
    img.setAttribute('referrerpolicy', 'no-referrer');
    img.setAttribute('decoding', 'async');
  } else {
    img.setAttribute('src', box(alt, size));
    img.setAttribute('data-oi-held', '');
  }
}

export interface Size {
  width: number | null; // px
  height: number | null;
}
export type BoxMaker = (alt: string, size: Size) => string;

// Every different box takes the browser over a millisecond to draw, far more on a phone, and there are
// emails with a thousand pictures. After this many they all share a plain one, which costs nothing.
const MOST_BOXES = 40;
const GREY = '#eceff4';
const PLAIN = picture(`<svg xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="${GREY}"/></svg>`);

export function createBoxMaker(): BoxMaker {
  const made = new Set<string>();
  return (alt, size) => {
    const box = drawBox(alt, size);
    if (!made.has(box) && made.size >= MOST_BOXES) return size.width || size.height ? PLAIN : nothing;
    made.add(box);
    return box;
  };
}

/** A box as big as the picture, with the words the sender gave it. It stays an <img>, so the email's own
 *  styles still place it. Drawn as a picture too: nothing in it can run or load anything. */
export function drawBox(alt: string, { width, height }: Size): string {
  const words = alt.replace(/\s+/g, ' ').slice(0, 300);
  const wide = Math.round(width ?? (words ? Math.min(300, words.length * 8 + 32) : 48));
  const high = Math.round(height ?? (wide <= 64 ? wide : Math.min(160, Math.max(words ? 44 : 0, wide / 4))));
  const fits = words && wide >= 40 && high >= 18;
  const size = Math.round(Math.min(22, Math.max(13, wide / 28))); // a wide one is likely to be shown smaller
  const style =
    'box-sizing:border-box;width:100%;height:100%;display:flex;align-items:center;justify-content:center;padding:2px 6px;overflow:hidden;' +
    `font:${size}px/1.3 system-ui,-apple-system,sans-serif;color:#4a5263;text-align:center;overflow-wrap:anywhere`;
  const text = `<foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml" style="${style}"><div>${escape(words)}</div></div></foreignObject>`;
  return picture(`<svg xmlns="http://www.w3.org/2000/svg" width="${wide}" height="${high}"><rect width="100%" height="100%" fill="${GREY}"/>${fits ? text : ''}</svg>`);
}

function picture(svg: string): string {
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** Halves of characters are taken out too: encodeURIComponent stops at them. */
function escape(words: string): string {
  return words.replace(/[\u0000-\u001F\u007F-\u009F\uFFFE\uFFFF\p{Cs}]/gu, ' ').replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}
