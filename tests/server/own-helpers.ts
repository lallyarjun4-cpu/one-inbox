import { checkSetup } from '../../lib/server/setup.ts';
import { SITE } from './world.ts';

export const setupStatusFor = () => checkSetup(new Request(SITE, { headers: { host: 'localhost:3000' } }));
