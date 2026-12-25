// How fast one mailbox may be called. Outlook allows an app four requests at once per mailbox, and when
// it asks for a pause every further request makes the pause longer.

const AT_ONCE = 4;

export interface Pace {
  free: number;
  queue: { places: number; go: () => void }[];
  quietUntil: number; // Date.now() time
}

// Kept on globalThis because Next can load this file more than once in the same process.
const held = globalThis as { oneInboxPaces?: Map<string, Pace> };
const paces = (held.oneInboxPaces ??= new Map());

export function paceOf(accountId: string): Pace {
  let pace = paces.get(accountId);
  if (!pace) paces.set(accountId, (pace = { free: AT_ONCE, queue: [], quietUntil: 0 }));
  return pace;
}

/** Waits for a turn, until a moment at most. Answers with the function that gives the places back (call it
 *  when done, whatever happened), or null when it took too long. */
export async function takeTurn(pace: Pace, wanted: number, until: number): Promise<(() => void) | null> {
  const places = Math.min(wanted, AT_ONCE);
  if (pace.queue.length || pace.free < places) {
    const mine = await new Promise<boolean>((resolve) => {
      const waiting = { places, go: () => resolve(true) };
      pace.queue.push(waiting);
      const tooLate = () => {
        const place = pace.queue.indexOf(waiting);
        if (place < 0) return; // it was let in
        pace.queue.splice(place, 1);
        letIn(pace);
        resolve(false);
      };
      setTimeout(tooLate, Math.max(0, until - Date.now())).unref();
    });
    if (!mine) return null;
  } else {
    pace.free -= places;
  }
  let given = false;
  return () => {
    if (given) return;
    given = true;
    pace.free += places;
    letIn(pace);
  };
}

function letIn(pace: Pace): void {
  while (pace.queue[0] && pace.queue[0].places <= pace.free) {
    const next = pace.queue.shift()!;
    pace.free -= next.places;
    next.go();
  }
}
