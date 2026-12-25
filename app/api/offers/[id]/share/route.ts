import { json, route } from '@/lib/server/http.ts';
import { requirePerson } from '@/lib/server/session.ts';
import { shareOffer } from '@/lib/server/share.ts';

/** Posts one of their own codes in the Discord channel. */
export const POST = route(async (request, { id }) => json(await shareOffer(await requirePerson(request), id!)));
