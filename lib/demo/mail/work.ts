// Tenterhook, Alex's upholstery workshop: customers, suppliers, bills.

import { typed, type Write } from './html.ts';
import { ROSALIND } from './people.ts';

export const enquiry: Write = () => ({
  from: ROSALIND, subject: 'Two wing chairs, one with whippet damage',
  html: typed(`
Hello,

I found your card on the noticeboard at the farm shop. I have two wing chairs that were my grandmother's. The frames are sound, but one has a spring coming through and the other has been lived in by a whippet.

Could you tell me roughly what it costs to have a chair like this recovered, and how long you would need them for? I'd love to keep the buttons if that's possible.

Photos attached. I can bring them over in the car, one at a time.

Kind regards,
Rosalind Quaye`),
  attachments: [
    { name: 'chair 1 spring.jpg', contentType: 'image/jpeg', size: 2_418_006 },
    { name: 'chair 2 whippet.jpg', contentType: 'image/jpeg', size: 3_102_553 },
  ],
});
