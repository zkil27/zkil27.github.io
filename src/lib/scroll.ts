/**
 * Lenis. One instance lives across ClientRouter page swaps. The wheel is smoothed on fine
 * pointers; touch keeps native scrolling (syncTouch off), but Lenis still runs the programmatic
 * glides (flight detents, fly-to links) everywhere. Off with reduced motion.
 */
import Lenis from 'lenis';
import { reduced, expoOut } from './motion-core';
import { wipeJump } from './jump';
import { linkLenis } from './motion';

let lenis: Lenis | null = null;

export function initScroll() {
  if (reduced()) return null;
  if (!lenis) lenis = new Lenis({ autoRaf: true, lerp: 0.1, wheelMultiplier: 1, syncTouch: false });
  else lenis.resize();
  lenis.start();
  linkLenis(lenis);
  return lenis;
}

export const getLenis = () => lenis;

/** pause wheel smoothing while a modal is open */
export function lockScroll(on: boolean) {
  if (!lenis) return;
  if (on) lenis.stop();
  else lenis.start();
}

/** scroll to a y position (or an element, or the document end), then run `done` */
export function scrollToY(y: number | 'end' | HTMLElement, done?: () => void) {
  const max = document.documentElement.scrollHeight - innerHeight;
  const top = y === 'end' ? max : typeof y === 'number' ? Math.min(max, Math.max(0, y)) : Math.min(max, y.getBoundingClientRect().top + scrollY);
  if (lenis) {
    const l = lenis;
    const dist = top - scrollY;
    // far away: cut behind the horizon wipe to just short of it, then settle the last stretch
    if (Math.abs(dist) > innerHeight * 1.5) {
      const start = top - Math.sign(dist) * innerHeight * 0.4;
      const j = wipeJump(() => {
        l.scrollTo(start, { immediate: true, force: true });
        scrollTo(0, start);
      });
      if (j) {
        j.ready.then(() => l.scrollTo(top, { duration: 1, easing: expoOut, force: true, onComplete: () => done?.() }));
        return;
      }
    }
    l.scrollTo(top, { duration: 1.2, onComplete: () => done?.() });
    return;
  }
  const smooth = !reduced();
  window.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' });
  if (!done) return;
  if (!smooth) return done();
  let t = 0;
  const end = () => {
    clearTimeout(t);
    removeEventListener('scrollend', end);
    done();
  };
  addEventListener('scrollend', end, { once: true });
  t = window.setTimeout(end, 1400);
}
