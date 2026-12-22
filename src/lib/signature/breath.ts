/**
 * Time for the signature field: the idle fade (after a few seconds without input the field
 * sinks a little further into the paper) and the clock that drives the lavender breath.
 *
 * The breath is the field's one ambient motion, so its loop is throttled (SIG.fps) and pauses
 * while the tab is hidden or the canvas is off-screen.
 */
import { damp } from '../motion-core';
import { SIG } from './params';

export class SigClock {
  idle = 1;
  t = performance.now() / 1000;
  private last = performance.now();
  private lastInput = performance.now();

  poke() {
    this.lastInput = performance.now();
  }

  /** advance; true while the idle fade is still moving */
  tick() {
    const now = performance.now();
    const dt = Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    this.t = now / 1000;
    const target = now - this.lastInput > SIG.idleAfter * 1000 ? 0 : 1;
    const tau = target > this.idle ? SIG.idleIn : SIG.idleOut;
    const prev = this.idle;
    this.idle = damp(this.idle, target, 3 / tau, dt);
    if (Math.abs(this.idle - target) < 0.002) this.idle = target;
    return this.idle !== prev;
  }
}

/** call `fn` at SIG.fps while `el` is on screen and the tab is visible */
export function throttledLoop(fn: () => void, el?: Element) {
  let raf = 0;
  let last = 0;
  let onScreen = true;
  let stopped = false;
  const frame = (now: number) => {
    raf = 0;
    if (now - last >= 1000 / SIG.fps - 2) {
      last = now;
      fn();
    }
    schedule();
  };
  const schedule = () => {
    if (!raf && !stopped && onScreen && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const onVis = () => schedule();
  document.addEventListener('visibilitychange', onVis);
  let io: IntersectionObserver | undefined;
  if (el && 'IntersectionObserver' in window) {
    io = new IntersectionObserver((es) => {
      onScreen = es.some((e) => e.isIntersecting);
      schedule();
    });
    io.observe(el);
  }
  schedule();
  return () => {
    stopped = true;
    cancelAnimationFrame(raf);
    io?.disconnect();
    document.removeEventListener('visibilitychange', onVis);
  };
}
