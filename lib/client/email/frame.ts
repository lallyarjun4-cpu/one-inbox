// Writes the page an email is shown in. It goes into an <iframe sandbox srcdoc> that may not run scripts.
// The policy on its first line says the same again in the browser's own words: load nothing, except
// pictures from where we say. Even something that got past the cleaning would come up against both.

import { themeCss, type Theme } from './theme.ts';

export interface FramePage {
  body: HTMLElement; // cleaned
  css: string; // the email's own, cleaned
  lang: string;
  pictures: boolean; // from the internet
  files: Iterable<string>; // addresses of the email's own pictures
  theme: Theme;
  key: string; // to tell this page from the one before it
}

export function framePolicy(pictures: boolean, files: Iterable<string>): string {
  const from = new Set(['data:']);
  for (const file of files) from.add(file.startsWith('blob:') ? 'blob:' : file.startsWith('data:') ? 'data:' : folderOf(file));
  if (pictures) from.add('https:');
  return `default-src 'none'; img-src ${[...from].join(' ')}; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'`;
}

/** Only this email's attachments, not the whole site: other addresses here do things when they are opened. */
const folderOf = (file: string) => file.replace(/[?#].*$/s, '').replace(/[^/]*$/, '').replace(/[;,\s'"]/g, (char) => `%${char.charCodeAt(0).toString(16)}`);

// Before the email's own styles, which win.
const BEFORE = `
:where(body){color:var(--plain-ink,#111);font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;overflow-wrap:break-word}
:where(body[data-oi-look=own]){background-color:#fff}
:where(a[href]){color:var(--plain-link,#0b57d0)}
:where([data-oi-paper]){background-color:var(--plain-paper,#fff)}
:where(img){border:0}
:where(img:not([width])){max-width:100%}
:where(pre){white-space:pre-wrap}
:where(font[size="1"]){font-size:max(10px,var(--smallest))}
:where(font[size="2"],small){font-size:max(13px,var(--smallest))}
`;

// After them, for what they may not change.
const AFTER = `
[data-oi-look=plain]{--plain-ink:var(--ink);--plain-link:var(--accent);--plain-paper:transparent;--plain-grey:color-mix(in srgb,var(--ink) 70%,var(--sheet))}
[data-oi-look=own]{--plain-ink:initial;--plain-link:initial;--plain-paper:initial;--plain-grey:initial}
body[data-oi-look=own]{border-radius:8px!important}
[data-oi-part=plain]{padding:16px var(--side)!important;overflow-wrap:anywhere}
[data-oi-look=own]>[data-oi-part=plain]{padding:12px 8px!important}
[data-oi-part=plain] :not(table,tbody,thead,tfoot,tr,td,th,col,colgroup,caption){max-width:100%!important}
[data-oi-part=plain] img{height:auto!important}
[data-oi-look=plain] img{background-color:#fff}
[data-oi-part=plain] [data-oi-wide]{display:block!important;width:auto!important;max-width:100%!important;overflow-x:auto!important}
[data-oi-text]{white-space:pre-wrap}
[data-oi-found]{overflow-wrap:anywhere}
details[data-oi-earlier]{display:block!important;margin:16px 0 0!important}
details[data-oi-earlier]>summary{display:inline-block!important;box-sizing:border-box!important;margin:0!important;padding:9px 14px!important;border:0!important;border-radius:999px!important;background:#eceff4!important;color:#3f4757!important;font:500 14px/18px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif!important;text-indent:0!important;letter-spacing:normal!important;list-style:none!important;cursor:pointer!important;-webkit-user-select:none!important;user-select:none!important}
[data-oi-look=plain]>[data-oi-part]>details[data-oi-earlier]>summary,[data-oi-look=plain]>[data-oi-part] details[data-oi-earlier]>summary{background:color-mix(in srgb,var(--ink) 9%,var(--sheet))!important;color:var(--ink)!important}
details[data-oi-earlier]>summary::-webkit-details-marker{display:none!important}
details[data-oi-earlier]>summary:focus-visible{outline:2px solid var(--accent)!important;outline-offset:2px!important}
details[data-oi-earlier]:not([open])>summary>[data-oi-when=open],details[data-oi-earlier][open]>summary>[data-oi-when=closed]{display:none!important}
details[data-oi-earlier]>[data-oi-look]{margin-top:12px!important}
details[data-oi-earlier]>[data-oi-look=own]{padding:10px!important;border-radius:8px!important;background-color:#fff;color:#111}
details[data-oi-earlier]>[data-oi-look]>[data-oi-part=plain]{padding:0!important}
`;

// On the elements themselves, where nothing in the email comes before it. The frame is made as tall as
// what is in it, so nothing in it may be as tall as the frame.
const ROOT =
  'margin:0;padding:0;border:0;width:auto;min-width:0;max-width:none;height:auto;min-height:0;max-height:none;position:static;float:none;display:block;' +
  'visibility:visible;opacity:1;transform:none;direction:ltr;writing-mode:horizontal-tb;color-scheme:light;background:var(--sheet);-webkit-text-size-adjust:100%;text-size-adjust:100%';
const BODY =
  'border:0;width:auto;min-width:0;max-width:none;height:auto;min-height:0;max-height:none;position:static;float:none;display:flow-root;' +
  'visibility:visible;opacity:1;transform:none;writing-mode:horizontal-tb;box-sizing:border-box';

const important = (css: string) => css.replaceAll(';', '!important;') + '!important';
const quote = (text: string) => text.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);

export function framePage({ body, css, lang, pictures, files, theme, key }: FramePage): string {
  const own = body.getAttribute('data-oi-look') === 'own';
  const margin = own ? 'margin:0 calc(var(--side) - 8px)' : 'margin:0;padding:0';
  body.setAttribute('style', `${body.getAttribute('style') ?? ''};${important(`${BODY};${margin}`)}`);
  // Can't happen: css-words.ts never writes a < that could end a <style>. If it ever did, the email goes without.
  const safe = /<[/!a-z]/i.test(css) ? '' : css;
  return (
    `<!DOCTYPE html><html${lang ? ` lang="${quote(lang)}"` : ''} data-oi-page="${quote(key)}" style="${quote(`${important(ROOT)};--smallest:0px;${themeCss(theme).map((pair) => pair.join(':')).join(';')}`)}"><head>` +
    `<meta http-equiv="Content-Security-Policy" content="${quote(framePolicy(pictures, files))}">` +
    '<meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="x-dns-prefetch-control" content="off">' +
    '<meta name="format-detection" content="telephone=no,date=no,address=no,email=no"><title>Email</title>' +
    // Without a target a link would open inside the frame, in place of the email.
    `<base target="_blank"><style>${BEFORE}</style><style>${safe}</style><style>${AFTER}</style></head>${body.outerHTML}</html>`
  );
}
