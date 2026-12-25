import { json, route } from '@/lib/server/http.ts';
import { requirePerson } from '@/lib/server/session.ts';
import { syncPerson } from '@/lib/server/sync.ts';

export const maxDuration = 60;

export const POST = route(async (request) => json(await syncPerson(await requirePerson(request))));
