/**
 * GSAP for DOM type and sequences: ScrollTrigger and SplitText (free since 3.13), synced to
 * Lenis. `rise()` is the one heading entrance on the site: SplitText lines rise from their own
 * masks on expo.out, 70ms apart, then the split is reverted so the markup stays clean.
 * Reduced motion: everything is simply shown.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import type Lenis from 'lenis';
import { reduced } from './motion-core';

gsap.registerPlugin(ScrollTrigger, SplitText);
export { gsap, ScrollTrigger, SplitText };

let linked: Lenis | null = null;
export function linkLenis(lenis: Lenis | null) {
  if (!lenis || linked === lenis) return;
  linked = lenis;
  lenis.on('scroll', ScrollTrigger.update);
}

/** lines rise into place; returns the tween (null when shown at once) */
export function rise(el: HTMLElement, { delay = 0, stagger = 0.07, duration = 1 } = {}) {
  el.classList.add('is-risen');
  if (reduced()) return null;
  const split = SplitText.create(el, { type: 'lines', mask: 'lines', linesClass: 'ln', aria: 'auto' });
  return gsap.from(split.lines, {
    yPercent: 112,
    duration,
    delay,
    stagger,
    ease: 'expo.out',
    onComplete: () => split.revert(),
  });
}

/** every [data-rise] outside the flight overlay rises once as it enters the viewport */
export function initRise(root: ParentNode = document, after: Promise<unknown> = Promise.resolve()) {
  const triggers: ScrollTrigger[] = [];
  let live = true;
  after.then(() => {
    if (!live) return;
    const flying = !document.documentElement.classList.contains('no-flight');
    root.querySelectorAll<HTMLElement>('[data-rise]').forEach((el) => {
      if (el.classList.contains('is-risen')) return;
      if (flying && el.closest('#flight-ui')) return; // the flight rises its own cards
      triggers.push(ScrollTrigger.create({ trigger: el, start: 'top 90%', once: true, onEnter: () => rise(el) }));
    });
  });
  return () => {
    live = false;
    triggers.forEach((t) => t.kill());
  };
}
