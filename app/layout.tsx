import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import './screens.css';

export const metadata: Metadata = {
  title: 'One Inbox',
  description: 'All your Outlook mail in one inbox, and every promo code in one place.',
  appleWebApp: { capable: true, title: 'One Inbox' },
  formatDetection: { telephone: false, address: false, email: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0f1216' },
  ],
};

// Pages carry a one-off number for their scripts (proxy.ts), so none of them can be made in advance.
export const dynamic = 'force-dynamic';

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-GB">
      <body>{children}</body>
    </html>
  );
}
