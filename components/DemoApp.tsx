'use client';

import { demoApi } from '../lib/demo/api.ts';
import { App } from './App.tsx';

/** The real screens over made-up mail, all inside the browser. */
export function DemoApp() {
  return <App api={demoApi} />;
}
