import { sendAttachment } from '@/lib/server/attachments.ts';
import { route } from '@/lib/server/http.ts';
import { requirePerson } from '@/lib/server/session.ts';

export const GET = route(async (request, { id, attachmentId }) => sendAttachment(await requirePerson(request), id!, attachmentId!));
