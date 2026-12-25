// Cookies only this site can read or set, and that no script on the page can see.

import { siteOrigin } from './http.ts';

/** On https the browser itself makes sure a `__Host-` cookie was set by exactly this address.
 *  Browsers refuse that on http, which only happens on http://localhost. */
function fullName(request: Request, name: string): { name: string; secure: boolean } {
  const secure = siteOrigin(request).startsWith('https://');
  return { name: secure ? `__Host-${name}` : name, secure };
}

export function readCookie(request: Request, name: string): string | null {
  const wanted = fullName(request, name).name;
  for (const pair of (request.headers.get('cookie') ?? '').split(';')) {
    const at = pair.indexOf('=');
    if (at > 0 && pair.slice(0, at).trim() === wanted) return pair.slice(at + 1).trim() || null;
  }
  return null;
}

/** Lax, not Strict: coming back from Microsoft has to bring it along. Zero seconds clears it. */
export function writeCookie(request: Request, name: string, value: string, seconds: number): string {
  const full = fullName(request, name);
  return `${full.name}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; SameSite=Lax${full.secure ? '; Secure' : ''}`;
}
