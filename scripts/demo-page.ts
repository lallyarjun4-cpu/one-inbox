// Puts the demo into one HTML file that opens anywhere, without a server:
//   node scripts/demo-page.ts <where to write it>

import { writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

const target = process.argv[2];
if (!target) throw new Error('Say where to write the page: node scripts/demo-page.ts demo.html');

const { outputFiles } = await build({
  stdin: {
    resolveDir: process.cwd(),
    loader: 'tsx',
    contents: `
      import './app/globals.css';
      import './app/screens.css';
      import { createRoot } from 'react-dom/client';
      import { DemoApp } from './components/DemoApp.tsx';
      createRoot(document.getElementById('app')!).render(<DemoApp />);`,
  },
  bundle: true, minify: true, write: false, outdir: 'out', format: 'iife', target: 'es2022', jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  loader: { '.woff2': 'dataurl', '.woff': 'empty' },
});
const text = (ending: string) => outputFiles.find(({ path }) => path.endsWith(ending))!.text;

// A closing tag inside a script or style would end it early.
const script = text('.js').replace(/<\/(script)/gi, '<\\/$1');
const style = text('.css').replace(/<\/(style)/gi, '<\\/$1');
await writeFile(target, `<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<title>One Inbox demo</title>
<meta name="claude:search" content="A demo of One Inbox, a website that shows several Outlook mailboxes as one inbox and collects promo codes. Open the overview, read made-up emails, copy codes, mark them as used and add a mailbox. A mail app with a yellow coupon for every code.">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<style>${style}</style>
</head>
<body><div id="app"></div><script>${script}</script></body>
</html>
`);
