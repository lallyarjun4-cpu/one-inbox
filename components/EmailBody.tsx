// Placeholder until the real viewer lands: only the words, no formatting.
import type { Attachment } from '../lib/types.ts';

export interface EmailBodyProps {
  html: string; // straight from the sender, not safe
  attachments: Attachment[]; // for pictures inside the email: <img src="cid:..."> matches contentId
  pictures: boolean; // true: load pictures from the internet
  onHeldBack(count: number): void; // how many internet pictures were held back
}

export function EmailBody({ html }: EmailBodyProps) {
  return <p style={{ padding: 16 }}>{new DOMParser().parseFromString(html, 'text/html').body.textContent}</p>;
}
