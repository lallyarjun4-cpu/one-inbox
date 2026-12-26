// Builds made-up emails the way real mail programs build them, with all the clutter around the words.

import type { EmailInput } from '../../lib/promo/types.ts';

/** A Wednesday. */
export const RECEIVED = '2026-03-04T09:12:00Z';

const PADDING = '&#847;&zwnj;&nbsp;&#8199;&shy;'.repeat(50);

/** What a mailing service makes: tables in tables, a hidden preview line, a tracking picture. */
export function campaign(p: { preview?: string; logo?: string; body: string; foot?: string }): string {
  const foot = p.foot ?? `<p>You are receiving this email because you signed up at our website.</p><p><a href="https://click.shop.example/u/unsubscribe?id=99">Unsubscribe</a> | <a href="https://click.shop.example/preferences">Email preferences</a> | <a href="https://shop.example/privacy">Privacy policy</a></p>`;
  return `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml"><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8" /><title>Email</title>
<style type="text/css">body{margin:0;padding:0} .code{border:2px dashed #333333;padding:12px} @media only screen and (max-width:600px){.col{width:100%!important}}</style>
<!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]--></head>
<body style="margin:0"><div style="display:none;font-size:1px;max-height:0;overflow:hidden">${p.preview ?? ''}${PADDING}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<!--[if mso]><table width="600"><tr><td><![endif]-->
<table role="presentation" width="600" class="col" cellpadding="0" cellspacing="0">
<tr><td align="right" style="font-size:11px"><a href="https://click.shop.example/view?id=99">View in browser</a></td></tr>
<tr><td align="center"><a href="https://click.shop.example/home"><img src="https://img.shop.example/logo.png" width="180" alt="${p.logo ?? 'Logo'}" /></a></td></tr>
<tr><td style="padding:20px">${p.body}</td></tr>
<tr><td style="font-size:11px;color:#777777">${foot}</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table><img src="https://click.shop.example/o.gif?id=99" width="1" height="1" alt="" /></body></html>`;
}

/** A newer look: divs instead of tables, no preview line. */
export function simple(body: string, foot = ''): string {
  return `<html><head><style>.btn{background:#111;color:#fff}</style></head><body><div class="wrap"><div class="main">${body}</div><div class="foot">${foot}</div></div></body></html>`;
}

export function button(text: string, href = 'https://www.shop.example/sale'): string {
  return `<table role="presentation" cellspacing="0" cellpadding="0"><tr><td bgcolor="#111111" style="border-radius:4px"><a href="${href}" style="display:inline-block;padding:12px 24px;color:#ffffff">${text}</a></td></tr></table>`;
}

/** What a shop's order system sends. */
export function receipt(p: { title: string; intro: string; facts: [string, string][]; rows?: [string, string][]; more?: string; foot?: string }): string {
  const table = (rows: [string, string][]) => `<table width="100%">${rows.map(([a, b]) => `<tr><td><strong>${a}</strong></td><td align="right">${b}</td></tr>`).join('')}</table>`;
  return `<html><body><table width="600"><tr><td><h1>${p.title}</h1><p>${p.intro}</p>${table(p.facts)}${p.rows ? table(p.rows) : ''}${p.more ?? ''}</td></tr><tr><td><small>${p.foot ?? 'Need help? Visit our help centre.'}</small></td></tr></table></body></html>`;
}

/** Somebody typing in Outlook. */
export function typed(...paragraphs: string[]): string {
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office"><head><style><!-- p.MsoNormal {margin:0cm} --></style></head><body lang="EN-GB"><div class="WordSection1">${paragraphs.map((p) => `<p class="MsoNormal"><span style="font-family:Calibri">${p}<o:p></o:p></span></p>`).join('<p class="MsoNormal"><o:p>&nbsp;</o:p></p>')}</div></body></html>`;
}

/** 'Emma Hart <emma@webmail.example>' */
export function mail(from: string, subject: string, body: { html?: string; text?: string; preview?: string }, receivedAt = RECEIVED): EmailInput {
  const m = /^(.*?)\s*<([^>]*)>$/.exec(from);
  return { fromName: m?.[1] ?? '', fromAddress: m?.[2] ?? from, subject, receivedAt, ...body };
}

/**
 * A quick way to write an email down. Lines are split by "|", and "[Shop now]" is a button.
 * `foot`: 'u' for an unsubscribe line, 'v' for "view in browser" as well, '' for neither.
 */
export function quick(from: string, subject: string, lines: string, foot: '' | 'u' | 'v' = '', receivedAt = RECEIVED): EmailInput {
  const body = lines.split('|').map((line) => {
    const link = /^\[(.+)\]$/.exec(line.trim());
    return link ? button(link[1] ?? '', 'https://www.shop.example/go') : `<p>${line.trim()}</p>`;
  });
  const html = foot === 'v' ? campaign({ body: body.join('') }) : simple(body.join(''), foot === 'u' ? '<a href="https://www.shop.example/unsubscribe">Unsubscribe</a> | <a href="https://www.shop.example/privacy">Privacy</a>' : '');
  return mail(from, subject, { html }, receivedAt);
}

/** The same in plain text, with long lines broken the way old mail programs do it. */
export function plain(from: string, subject: string, lines: string, receivedAt = RECEIVED): EmailInput {
  const text = lines
    .split('|')
    .map((line) => line.trim().replace(/(.{58,74})\s+/g, '$1\n'))
    .join('\n\n');
  return mail(from, subject, { text }, receivedAt);
}
