import { equal } from '@/lib/server/crypto.ts';
import { env } from '@/lib/server/env.ts';
import { json } from '@/lib/server/http.ts';
import { BIGGEST, makesAddresses, receive } from '@/lib/server/own.ts';

export const maxDuration = 30;

/** Mail for the site's own addresses, from docs/mail-worker.js. Without `route`: it doesn't come from a page
 *  of this site. The secret is what counts. The status decides what the sender is told. */
export async function POST(request: Request): Promise<Response> {
  if (!makesAddresses() || !equal(request.headers.get('authorization') ?? '', `Bearer ${env().mailSecret}`)) {
    return json({ result: 'forbidden' }, { status: 403 });
  }
  if (Number(request.headers.get('content-length')) > BIGGEST) return json({ result: 'too big' }, { status: 413 });
  const raw = new Uint8Array(await request.arrayBuffer());
  if (raw.byteLength > BIGGEST) return json({ result: 'too big' }, { status: 413 });
  try {
    const result = await receive(request.headers.get('x-mail-to') ?? '', raw);
    return json({ result }, { status: result === 'unknown' ? 404 : 200 });
  } catch (error) {
    // Only the kind of error: its message can hold a piece of the email.
    console.error(`Receiving an email failed: ${(error as Error)?.name} ${(error as { code?: string })?.code ?? ''}`);
    return json({ result: 'failed' }, { status: 500 });
  }
}
