import { handleInteraction } from '@/lib/server/bot.ts';

// Discord posts here, from Discord's own servers, not from a browser: it proves itself with a signature,
// so this one route does its own checking instead of the same-site guard the other routes use.
export async function POST(request: Request): Promise<Response> {
  try {
    return await handleInteraction(request);
  } catch {
    return new Response('error', { status: 500 });
  }
}
