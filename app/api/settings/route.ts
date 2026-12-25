import { json, readBody, route } from '@/lib/server/http.ts';
import { changeSettings } from '@/lib/server/me.ts';
import { requirePerson } from '@/lib/server/session.ts';

export const PATCH = route(async (request) => json(await changeSettings(await requirePerson(request), await readBody(request))));
