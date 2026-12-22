/**
 * The native cursor stays. A small lavender label with dark text follows it on a spring:
 * "open" over a 3D panel (the flight sends tw:cursor) or a [data-cursor] element, "drag" where
 * rotating is allowed, otherwise nothing. Fine pointers only.
 */
import { Spring, onTick } from './motion-core';

export function initCursorLabel() {
  if (!matchMedia('(pointer: fine)').matches) return () => {};
  const tag = document.createElement('div');
  tag.className = 'clabel';
  tag.setAttribute('aria-hidden', 'true');
  document.body.append(tag);
  const x = new Spring(-100, 420, 34);
  const y = new Spring(-100, 420, 34);
  const s = new Spring(0.6, 320, 20);
  let label = '';
  let fromStage = '';
  let fromDom = '';
  let stop: (() => void) | null = null;
  const run = () => {
    if (stop) return;
    stop = onTick((dt) => {
      x.step(dt);
      y.step(dt);
      s.step(dt);
      tag.style.setProperty('--cx', `${x.value.toFixed(1)}px`);
      tag.style.setProperty('--cy', `${y.value.toFixed(1)}px`);
      tag.style.setProperty('--cs', s.value.toFixed(3));
      if (x.settled && y.settled && s.settled) {
        stop = null;
        return false;
      }
    });
  };
  const show = () => {
    const next = fromDom || fromStage;
    if (next === label) return;
    if (next) {
      if (!label) {
        x.snap(x.target);
        y.snap(y.target);
        s.snap(0.6);
      }
      tag.textContent = next;
      s.target = 1;
    } else s.target = 0.6;
    tag.classList.toggle('is-on', !!next);
    label = next;
    run();
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
    fromDom = (e.target as HTMLElement).closest<HTMLElement>('[data-cursor]')?.dataset.cursor ?? '';
    x.target = e.clientX + 16;
    y.target = e.clientY + 14;
    show();
    if (label) run();
  };
  const onStage = (e: Event) => {
    fromStage = (e as CustomEvent<string>).detail ?? '';
    show();
  };
  const onLeave = () => {
    fromDom = fromStage = '';
    show();
  };
  addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('tw:cursor', onStage);
  document.documentElement.addEventListener('pointerleave', onLeave);
  return () => {
    removeEventListener('pointermove', onMove);
    document.removeEventListener('tw:cursor', onStage);
    document.documentElement.removeEventListener('pointerleave', onLeave);
    stop?.();
    tag.remove();
  };
}
