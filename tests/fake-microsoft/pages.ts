// The two pages people see: pick an account, and something is wrong.
import { escapeHtml } from './html.ts';
import type { SignInError } from './signin.ts';
import type { Mailbox } from './store.ts';

const page = (title: string, inside: string) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
  * { box-sizing: border-box }
  body { margin: 0; min-height: 100vh; padding: 24px 16px; background: #f2f2f2; color: #1b1b1b; font: 16px/1.4 system-ui, sans-serif }
  main { max-width: 440px; margin: 0 auto; padding: 24px; background: #fff; border: 1px solid #ddd; border-radius: 8px }
  h1 { margin: 0 0 4px; font-size: 24px }
  p { margin: 0 0 20px; overflow-wrap: anywhere }
  button { display: block; width: 100%; min-height: 60px; margin: 0 0 10px; padding: 10px 16px; border: 1px solid #8a8a8a; border-radius: 6px; background: #fff; color: inherit; font: inherit; text-align: left; overflow-wrap: anywhere; cursor: pointer }
  button:hover, button:focus-visible { border-color: #0067b8; background: #eef6fc }
  button b, button span { display: block }
  button span { color: #555; font-size: 14px }
  .cancel { margin: 20px 0 0; text-align: center }
</style>
</head>
<body><main>
${inside}
</main></body>
</html>`;

export const pickerPage = (tenant: string, visit: string, people: Mailbox[]) => page('Pick an account', `<h1>Pick an account</h1>
<p>Pretend Microsoft, for tests. Nothing here is real.</p>
<form method="post" action="/${escapeHtml(tenant)}/login">
<input type="hidden" name="visit" value="${visit}">
${people.map(({ email, name }) => `<button name="account" value="${escapeHtml(email)}"><b>${escapeHtml(email)}</b><span>${escapeHtml(name)}</span></button>`).join('\n') || '<p>There are no accounts here yet.</p>'}
<button class="cancel" name="cancel" value="1">Cancel</button>
</form>`);

export const problemPage = (error: SignInError) => page("We can't sign you in", `<h1>We can't sign you in</h1>
<p>Pretend Microsoft, for tests.</p>
<p>${escapeHtml(error.description)}</p>`);
