import { json, readBody, route } from '@/lib/server/http.ts';
import { endSession } from '@/lib/server/session.ts';

export const POST = route(async (request) => {
  const { everywhere } = await readBody(request);
  return json({ ok: true }, { headers: { 'set-cookie': await endSession(request, everywhere === true) } });
});
