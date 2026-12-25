import { json, route } from '@/lib/server/http.ts';
import { readMessage } from '@/lib/server/messages.ts';
import { requirePerson } from '@/lib/server/session.ts';

/** Opens an email. It doesn't mark it as read: the screen asks for that itself. */
export const GET = route(async (request, { id }) => json(await readMessage(await requirePerson(request), id!)));
