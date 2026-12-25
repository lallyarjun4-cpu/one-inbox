import { route } from '@/lib/server/http.ts';
import { leaveForDiscord } from '@/lib/server/login.ts';

export const GET = route(leaveForDiscord);
