// The first pass over an email: DOMPurify throws out everything that isn't words, pictures, links, lists
// and tables. rewrite.ts then goes over what is left with rules of our own.

import createPurifier from 'dompurify';

const TAGS = (
  'html head body #text a abbr acronym address area article aside b bdi bdo big blockquote br caption center cite code col colgroup ' +
  'dd del dfn dir div dl dt em figcaption figure font footer h1 h2 h3 h4 h5 h6 header hr i img ins kbd li main map mark menu nav nobr ' +
  'ol p pre q rp rt ruby s samp section small span strike strong sub sup table tbody td tfoot th thead time tr tt u ul var wbr'
).split(' ');

const ATTRIBUTES = (
  'align alt background bgcolor border cellpadding cellspacing class clear color cols colspan coords dir face height hidden href hspace id ' +
  'lang name noshade nowrap role rowspan scope shape size span src start style text title type usemap valign value vspace width'
).split(' ');

// These go with everything in them. What is inside any other tag we don't know stays, without the tag.
const WITH_CONTENTS = (
  'script style title template noscript noembed noframes iframe frameset object embed applet svg math annotation-xml foreignobject ' +
  'select textarea datalist plaintext xmp xml o:officedocumentsettings w:worddocument'
).split(' ');

const CONFIG = {
  ALLOWED_TAGS: TAGS,
  ALLOWED_ATTR: ATTRIBUTES,
  FORBID_CONTENTS: WITH_CONTENTS,
  ALLOW_DATA_ATTR: false, // our own marks are data-oi..., so nobody else may have any
  ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|tel:|cid:|data:image\/|[^a-z]|[a-z+.-]+(?:[^a-z+.:-]|$))/i,
  // Ids stay as they are, the email's own styles need them. Only a name can stand in the way of the
  // document's own properties, and rewrite.ts leaves those on maps alone.
  SANITIZE_DOM: false,
  WHOLE_DOCUMENT: true,
  RETURN_DOM: true as const,
};

let purifier: ReturnType<typeof createPurifier> | null = null;
let sheets: string[] = [];

export interface Purified {
  body: HTMLElement;
  sheets: string[]; // what stood in its <style> tags
  lang: string;
}

/** Null when it can't be done here, and then nothing of the email may be shown as HTML. */
export function purify(html: string): Purified | null {
  if (!purifier) {
    purifier = createPurifier(window);
    purifier.addHook('uponSanitizeElement', (node) => {
      if (node.nodeName === 'STYLE') collect(node as Element);
    });
  }
  // DOMPurify hands back what it was given in a browser it doesn't know.
  if (!purifier.isSupported) return null;
  sheets = [];
  const page = purifier.sanitize(html, CONFIG) as HTMLElement;
  const body = page.querySelector<HTMLElement>(':scope > body');
  return body && { body, sheets, lang: page.getAttribute('lang') ?? '' };
}

function collect(style: Element): void {
  if (!/^(?:|text\/css)$/i.test(style.getAttribute('type')?.trim() ?? '')) return;
  const media = style.getAttribute('media')?.trim();
  const css = style.textContent ?? '';
  sheets.push(media && !/^(?:all|screen)$/i.test(media) ? `@media ${media}{${css}}` : css);
}
