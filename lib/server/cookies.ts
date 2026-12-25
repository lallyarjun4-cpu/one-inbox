// Cookies only this site can read or set, and that no script on the page can see.

import { siteOrigin } from './http.ts';

/** On https the browser itself makes sure a `__Host-` cookie was set by exactly this address.
 *  Browsers refuse that on http, which only happens on http://localhost. */
function prefix(request: Request): string {
  return siteOrigin(request).startsWith('https://') ? '__Host-' : '';
}

export function readCookie(request: Request, name: string): string | null {
  return all(request).find((cookie) => cookie.name === prefix(request) + name)?.value || null;
}

/** The names that start like this, oldest first: browsers send them in that order. */
export function cookieNames(request: Request, start: string): string[] {
  const host = prefix(request);
  return all(request)
    .filter((cookie) => cookie.name.startsWith(host + start))
    .map((cookie) => cookie.name.slice(host.length));
}

/** Lax, not Strict: coming back from Discord or Microsoft has to bring it along. Zero seconds clears it. */
export function writeCookie(request: Request, name: string, value: string, seconds: number): string {
  const host = prefix(request);
  return `${host}${name}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; SameSite=Lax${host ? '; Secure' : ''}`;
}

function all(request: Request): { name: string; value: string }[] {
  return (request.headers.get('cookie') ?? '').split(';').flatMap((pair) => {
    const at = pair.indexOf('=');
    return at > 0 ? [{ name: pair.slice(0, at).trim(), value: pair.slice(at + 1).trim() }] : [];
  });
}
