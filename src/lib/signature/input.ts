/** Pointer and scroll into the energy field. `onInput` runs on every event (wake a loop, reset the idle fade). */
import type { EnergyField } from './energy';

export function attachInput(field: EnergyField, onInput: () => void) {
  const move = (e: PointerEvent) => {
    field.pointer(e.clientX, e.clientY);
    onInput();
  };
  const leave = () => field.leave();
  let lastY = scrollY;
  const scroll = () => {
    const y = scrollY;
    field.scroll(y - lastY, innerHeight);
    lastY = y;
    onInput();
  };
  addEventListener('pointermove', move, { passive: true });
  document.documentElement.addEventListener('pointerleave', leave);
  addEventListener('scroll', scroll, { passive: true });
  return () => {
    removeEventListener('pointermove', move);
    document.documentElement.removeEventListener('pointerleave', leave);
    removeEventListener('scroll', scroll);
  };
}
