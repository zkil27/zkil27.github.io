/**
 * Text roll and magnetic pull.
 *  - [data-roll]: on hover or focus of the nearest link/button (or [data-roll-host]) the
 *    grotesk word rolls up out of view and the same word in serif italic rolls in from below
 *    (450ms ease-out, CSS in global.css). This only builds the two layers.
 *  - [data-magnetic]: the element leans toward the pointer, at most 6px, on a spring.
 */
import { Spring, onTick, reduced } from './motion-core';

export function initTextRoll(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>('[data-roll]').forEach((el) => {
    if (el.querySelector('.roll')) return;
    const text = el.textContent?.trim();
    if (!text) return;
    const roll = document.createElement('span');
    roll.className = 'roll';
    const a = document.createElement('span');
    a.className = 'roll__a';
    a.textContent = text;
    const b = document.createElement('span');
    b.className = 'roll__b';
    b.textContent = text;
    b.setAttribute('aria-hidden', 'true');
    roll.append(a, b);
    el.replaceChildren(roll);
  });
}

export function initMagnetic(root: ParentNode = document) {
  if (reduced() || !matchMedia('(pointer: fine)').matches) return () => {};
  const offs: (() => void)[] = [];
  root.querySelectorAll<HTMLElement>('[data-magnetic]').forEach((el) => {
    const x = new Spring(0, 220, 18);
    const y = new Spring(0, 220, 18);
    let stop: (() => void) | null = null;
    const run = () => {
      if (stop) return;
      stop = onTick((dt) => {
        x.step(dt);
        y.step(dt);
        el.style.translate = `${x.value.toFixed(2)}px ${y.value.toFixed(2)}px`;
        if (x.settled && y.settled) {
          stop = null;
          return false;
        }
      });
    };
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      const k = 0.22;
      const len = Math.hypot(dx * k, dy * k) || 1;
      const m = Math.min(6, len) / len;
      x.target = dx * k * m;
      y.target = dy * k * m;
      run();
    };
    const leave = () => {
      x.target = y.target = 0;
      run();
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    offs.push(() => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
      stop?.();
    });
  });
  return () => offs.forEach((f) => f());
}
