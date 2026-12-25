import { backFromMicrosoft } from '@/lib/server/connect.ts';
import { route } from '@/lib/server/http.ts';

export const GET = route(backFromMicrosoft);
