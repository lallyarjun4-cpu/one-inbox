/** Puts text on the clipboard. False when the browser doesn't allow it. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers, and pages shown inside another page.
    const field = document.createElement('textarea');
    field.value = text;
    field.readOnly = true;
    field.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px';
    const before = document.activeElement as HTMLElement | null;
    document.body.append(field);
    field.select();
    const worked = document.execCommand('copy');
    field.remove();
    before?.focus({ preventScroll: true });
    return worked;
  }
}
