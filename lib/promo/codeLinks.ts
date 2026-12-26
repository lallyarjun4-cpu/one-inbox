// Finds the codes that only a link knows: https://shop.example/?discount=SAVE20

import type { FoundCode } from './codes.ts';
import type { Page } from './page.ts';
import { shapeOf } from './token.ts';
import { NEVER_A_CODE, ORDINARY } from './words.ts';

const MAX_LINKS = 400;

const CODE_IN_LINK =
  /[?&#/;](discount|discounts|discount[-_]?code|coupon|coupons|coupon[-_]?code|promo|promo[-_]?code|promotion[-_]?code|voucher|voucher[-_]?code|offer[-_]?code|apply[-_]?coupon|apply[-_]?discount|gift[-_]?code|redeem|code)[=/]([a-z0-9][a-z0-9_-]{2,30})(?=$|[&#/?;%])/gi;

/**
 * `sells`: whether the text around a place is about paying less. `isOther`: whether it is about a
 * code for something else, such as signing in.
 */
export function codesInLinks(page: Page, found: Map<string, FoundCode>, sells: (from: number, to: number) => boolean, isOther: (from: number, to: number) => boolean): FoundCode[] {
  const codes = new Map<string, FoundCode>();
  for (const link of page.links.slice(0, MAX_LINKS)) {
    if (!/disc|coup|prom|vouch|code|redeem/i.test(link.href)) continue;
    for (const m of unpacked(link.href).matchAll(CODE_IN_LINK)) {
      const name = (m[1] ?? '').toLowerCase();
      const code = m[2] ?? '';
      const low = code.toLowerCase();
      const known = found.get(low);
      if (known) {
        known.href ??= link.href;
        continue;
      }
      const shape = shapeOf(code);
      if (!shape || shape === 'digits' || codes.has(low) || NEVER_A_CODE.has(low) || code.length > 20) continue;
      const end = link.at + link.text.length;
      if (isOther(link.at - 200, end + 200)) continue;
      const isAboutPaying = sells(link.at - 250, end + 250);
      // "?code=" can carry anything, "?discount=" can't.
      const isVague = /^(?:code|promo|redeem|discounts|coupons)$/.test(name);
      const looksMade = shape === 'caps' || /^[a-z]{3,}[-_]?\d{1,3}$/i.test(code);
      if (isVague && (!isAboutPaying || !looksMade)) continue;
      // https://shop.example/discount/new-in is a page, not a code.
      if (shape === 'word' && code === low && (low.includes('-') || low.length > 14 || ORDINARY.has(low))) continue;
      codes.set(low, { code, at: link.at, end, sure: isAboutPaying, href: link.href });
    }
  }
  return [...codes.values()];
}

/** A link that goes through a counting service has the real one packed inside. */
function unpacked(href: string): string {
  let real = href;
  for (let n = 0; n < 2 && /%(?:3d|2f|3f|26)/i.test(real); n++) {
    real = real.replace(/%(3d|2f|3f|26|23)/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))).replace(/%25/g, '%');
  }
  return real;
}
