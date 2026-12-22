/**
 * Case-study motion (DOM, normal Lenis scroll):
 *  - MDX headings rise per line as they enter (the title and section heads use [data-rise]);
 *  - section images sit in a perspective wrapper and tilt from 8° to 0° while scaling 0.94 → 1 as
 *    they scroll into place (scrubbed), and lean toward the pointer (±3°, springs);
 *  - the process strip pins and scroll moves its cards sideways (desktop);
 *  - stats count up once, as tabular numerals;
 *  - pull to continue: the next project's screenshot rises from the bottom edge with overscroll
 *    and at 100% the page navigates into it, the image already full-screen.
 * Reduced motion: none of it; everything is shown at rest and the next link is a plain link.
 */
import { navigate } from 'astro:transitions/client';
import { gsap, ScrollTrigger, rise } from './motion';
import { Spring, onTick, reduced } from './motion-core';
import { getLenis } from './scroll';
import { vt, peekResume } from './vt-state';

export function initCase(root: HTMLElement) {
  const offs: (() => void)[] = [];
  const triggers: ScrollTrigger[] = [];
  const motion = !reduced();

  /* back link: to the flight stop this case was opened from, if any */
  const backLink = root.querySelector<HTMLAnchorElement>('[data-back]');
  const r = peekResume();
  if (backLink && r) backLink.href = r.path;

  if (motion) {
    /* MDX headings */
    root.querySelectorAll<HTMLElement>('.prose h2, .prose h3').forEach((h) => {
      triggers.push(ScrollTrigger.create({ trigger: h, start: 'top 90%', once: true, onEnter: () => rise(h) }));
    });

    /* image tilt into place, and toward the pointer */
    root.querySelectorAll<HTMLElement>('[data-tilt]').forEach((outer) => {
      const inner = outer.querySelector<HTMLElement>('.tilt__in');
      const lean = outer.querySelector<HTMLElement>('.tilt__lean');
      if (!inner) return;
      const tw = gsap.fromTo(
        inner,
        { rotateX: 8, scale: 0.94, transformOrigin: '50% 100%' },
        { rotateX: 0, scale: 1, ease: 'none', scrollTrigger: { trigger: outer, start: 'top bottom', end: 'center 62%', scrub: true } },
      );
      if (tw.scrollTrigger) triggers.push(tw.scrollTrigger);
      if (!lean || !matchMedia('(pointer: fine)').matches) return;
      const rx = new Spring(0, 160, 18);
      const ry = new Spring(0, 160, 18);
      let stop: (() => void) | null = null;
      const run = () => {
        stop ??= onTick((dt) => {
          rx.step(dt);
          ry.step(dt);
          lean.style.transform = `rotateX(${rx.value.toFixed(2)}deg) rotateY(${ry.value.toFixed(2)}deg)`;
          if (rx.settled && ry.settled) {
            stop = null;
            return false;
          }
        });
      };
      const move = (e: PointerEvent) => {
        const b = outer.getBoundingClientRect();
        ry.target = ((e.clientX - b.left) / b.width - 0.5) * 6;
        rx.target = -((e.clientY - b.top) / b.height - 0.5) * 6;
        run();
      };
      const leave = () => {
        rx.target = ry.target = 0;
        run();
      };
      outer.addEventListener('pointermove', move);
      outer.addEventListener('pointerleave', leave);
      offs.push(() => {
        outer.removeEventListener('pointermove', move);
        outer.removeEventListener('pointerleave', leave);
        stop?.();
      });
    });

    /* process: a pinned horizontal strip on wide screens */
    const proc = root.querySelector<HTMLElement>('[data-proc]');
    const track = proc?.querySelector<HTMLElement>('[data-proc-track]');
    if (proc && track) {
      const mm = gsap.matchMedia();
      mm.add('(min-width: 761px)', () => {
        const dist = () => Math.max(0, track.scrollWidth - innerWidth);
        gsap.to(track, {
          x: () => -dist(),
          ease: 'none',
          scrollTrigger: { trigger: proc, start: 'top top', end: () => `+=${dist()}`, pin: true, scrub: 0.6, invalidateOnRefresh: true, anticipatePin: 1 },
        });
      });
      offs.push(() => mm.revert());
    }

    /* numbers count up once */
    root.querySelectorAll<HTMLElement>('[data-count]').forEach((el) => {
      const text = el.textContent ?? '';
      const parts = text.split(/(\d[\d,]*(?:\.\d+)?)/);
      const nums = parts.map((p, i) => (i % 2 ? Number(p.replace(/,/g, '')) : null));
      if (!nums.some((n) => n !== null && n > 0)) return;
      el.setAttribute('aria-label', text);
      const fmt = (n: number, src: string) => (src.includes(',') ? Math.round(n).toLocaleString('en-US') : String(Math.round(n)));
      const draw = (k: number) => {
        el.textContent = parts.map((p, i) => (nums[i] !== null ? fmt(nums[i]! * k, p) : p)).join('');
      };
      draw(0);
      const o = { k: 0 };
      triggers.push(
        ScrollTrigger.create({
          trigger: el,
          start: 'top 88%',
          once: true,
          onEnter: () => gsap.to(o, { k: 1, duration: 1.6, ease: 'expo.out', onUpdate: () => draw(o.k), onComplete: () => (el.textContent = text) }),
        }),
      );
    });
  }

  /* pull to continue */
  const pull = root.querySelector<HTMLElement>('[data-pull]');
  const img = pull?.querySelector<HTMLElement>('[data-pull-img]');
  const next = pull?.querySelector<HTMLAnchorElement>('[data-pull-link]');
  if (pull && img && next && motion) {
    let armed = false;
    let gone = false;
    const go = () => {
      if (gone) return;
      gone = true;
      img.style.setProperty('view-transition-name', `hero-${img.dataset.pullImg}`);
      vt.hero = img.dataset.pullImg ?? null;
      navigate(next.href);
    };
    const st = ScrollTrigger.create({
      trigger: pull,
      start: 'top bottom',
      end: 'bottom bottom',
      onUpdate: (self) => {
        const p = self.progress;
        pull.style.setProperty('--p', p.toFixed(4));
        if (p < 0.9) armed = true;
        if (armed && p >= 0.999) go();
      },
    });
    triggers.push(st);
    const onClick = (e: MouseEvent) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      armed = true;
      const l = getLenis();
      const end = document.documentElement.scrollHeight - innerHeight;
      if (l) l.scrollTo(end, { duration: 0.9, easing: (t: number) => 1 - Math.pow(2, -10 * t), onComplete: go, force: true });
      else go();
    };
    next.addEventListener('click', onClick);
    offs.push(() => next.removeEventListener('click', onClick));
  }

  ScrollTrigger.refresh();
  return () => {
    triggers.forEach((t) => t.kill());
    offs.forEach((f) => f());
  };
}
