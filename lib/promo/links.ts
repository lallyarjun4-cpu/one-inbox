// Picks the link to open for an offer: the shop, never the small print at the bottom.

import type { Page } from './page.ts';
import type { EmailLink } from './text.ts';
import { REAL_LINK, SELLING_LINK } from './signs.ts';

const SMALL_PRINT_TEXT =
  /\b(?:unsubscribe|opt[- ]?out|preferences?|privacy|terms|t&cs?|conditions|view (?:this |it )?(?:email |message )?(?:in|online)|browser|web version|online version|contact|help|support|faqs?|customer (?:service|care)|careers|about us|facebook|instagram|twitter|tik ?tok|youtube|pinterest|linkedin|whatsapp|threads|snapchat|app store|google play|download (?:the|our) app|get (?:the|our) app|forward|legal|cookie|manage|update your|my account|sign in|log in|store finder|find a store|returns|delivery information|track|here's why|why did i get this|exclusions|read more|learn more about our)\b/;
const SMALL_PRINT_HREF =
  /unsub|opt-?out|preference|\/privacy|\/terms|view-?in-?browser|viewonline|webversion|view-?online|facebook\.|fb\.me|instagram\.|twitter\.|\/\/x\.com|tiktok\.|youtube\.|youtu\.be|pinterest\.|linkedin\.|whatsapp\.|wa\.me|apps\.apple\.|itunes\.|play\.google\.|\/help|\/support|\/contact|\/careers|\/cookies|\/legal|maps\.google|goo\.gl\/maps|\.(?:png|jpe?g|gif|css|ics|webp)(?:$|\?)/i;

const MAX_URL = 2_000;

/** The useful link closest to a place in the text, looking ahead first. */
export function shopLink(page: Page, from: number, to: number, code: string | null): string | null {
  let best: EmailLink | null = null;
  let bestCost = Infinity;
  const wanted = code?.toLowerCase();
  let looked = 0;
  for (const link of page.links) {
    if (++looked > 600) break;
    if (!isShopLink(link)) continue;
    const text = link.text.toLowerCase();
    const end = link.at + link.text.length;
    let cost = link.at >= to ? link.at - to : end <= from ? (from - end) * 2 + 80 : 0;
    if (wanted && link.href.toLowerCase().includes(wanted)) cost -= 2_000;
    if (!SELLING_LINK.test(text)) cost += text === '' ? 260 : 120;
    if (REAL_LINK.test(text)) cost += 400;
    if (cost < bestCost) {
      best = link;
      bestCost = cost;
    }
  }
  return best?.href ?? null;
}

export function isShopLink(link: EmailLink): boolean {
  if (!/^https?:\/\/[^\s/]+\.[^\s/]+/i.test(link.href) || link.href.length > MAX_URL) return false;
  return !SMALL_PRINT_TEXT.test(link.text.toLowerCase().slice(0, 120)) && !SMALL_PRINT_HREF.test(link.href);
}
