import { route } from '@/lib/server/http.ts';
import { backFromDiscord } from '@/lib/server/login.ts';

export const GET = route(backFromDiscord);
