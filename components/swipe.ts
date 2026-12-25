import { useEffect, useRef, type RefObject } from 'react';

const FAR_ENOUGH = 96;

/** Dragging a row sideways with a finger: left archives, right moves it to the other inbox. The same
 *  things have ordinary buttons too. */
export function useSwipe(row: RefObject<HTMLElement | null>, on: boolean, actions: { left(): void; right(): void }): void {
  const latest = useRef(actions);
  latest.current = actions;

  useEffect(() => {
    const element = row.current;
    if (!element || !on) return;
    let start: { x: number; y: number; id: number } | null = null;
    let dragging = false;
    let distance = 0;

    const show = (x: number) => {
      distance = x;
      element.style.setProperty('--dragged', `${x}px`);
      element.dataset.swipe = x === 0 ? '' : x < 0 ? 'left' : 'right';
      element.toggleAttribute('data-far', Math.abs(x) > FAR_ENOUGH);
    };
    const letGo = () => {
      start = null;
      if (dragging) element.classList.remove('dragging');
      dragging = false;
      show(0);
    };

    const down = (event: PointerEvent) => {
      if (event.pointerType !== 'touch' || !event.isPrimary || event.clientX < 24) return; // the edge is the phone's own Back
      start = { x: event.clientX, y: event.clientY, id: event.pointerId };
    };
    const moveTo = (event: PointerEvent) => {
      if (!start || event.pointerId !== start.id) return;
      const x = event.clientX - start.x;
      const y = event.clientY - start.y;
      if (!dragging) {
        if (Math.abs(x) < 12 || Math.abs(x) < Math.abs(y) * 1.5) return;
        dragging = true;
        element.classList.add('dragging');
        element.setPointerCapture(start.id);
      }
      show(x);
    };
    const up = () => {
      const [far, left] = [dragging && Math.abs(distance) > FAR_ENOUGH, distance < 0];
      const wasDragging = dragging;
      letGo();
      if (wasDragging) element.addEventListener('click', stopClick, { capture: true, once: true });
      setTimeout(() => element.removeEventListener('click', stopClick, { capture: true }), 50);
      if (far) (left ? latest.current.left : latest.current.right)();
    };
    const stopClick = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
    };

    element.addEventListener('pointerdown', down);
    element.addEventListener('pointermove', moveTo);
    element.addEventListener('pointerup', up);
    element.addEventListener('pointercancel', letGo);
    return () => {
      element.removeEventListener('pointerdown', down);
      element.removeEventListener('pointermove', moveTo);
      element.removeEventListener('pointerup', up);
      element.removeEventListener('pointercancel', letGo);
    };
  }, [row, on]);
}
