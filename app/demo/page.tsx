import type { Metadata } from 'next';
import { DemoApp } from '../../components/DemoApp.tsx';

export const metadata: Metadata = { title: 'One Inbox demo' };

export default function Page() {
  return <DemoApp />;
}
