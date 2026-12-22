/**
 * Router hooks for page changes.
 *  - Into a project from the flight: the flight flies the camera until the panel fills the
 *    screen, puts a frame-matched <img> of the same screenshot over it named hero-<slug>, and
 *    navigates; the case hero carries the same name, so the swap is invisible (html.vt-hero).
 *  - Pull to the next project: the risen next screenshot is named hero-<next>, same morph.
 *  - Back from a project to the flight: the case hero shrinks into a ghost placed exactly where
 *    the panel will be drawn at its stop (frames.ts math, no three.js); the flight resumes there
 *    and fades the ghost out once the real panel renders.
 *  - Everything else: the horizon wipe (html.vt-wipe), a TV changing channel: the old picture
 *    collapses into one lavender hairline across the middle, and the new page opens out of it
 *    (860ms, CSS in global.css). The world colours flip with the new page.
 *  - Reduced motion: a 200ms crossfade (CSS).
 * Astro replaces <html>'s attributes on swap, so the classes this site keeps there are carried.
 */
import { reduced } from './motion-core';
import { vt, peekResume } from './vt-state';
import { nameScale, panelRectAtStop } from './three/frames';
import type { FlightConfig } from '../data/flight';

const CASE = /^\/work\/([^/]+)\/?$/;
const KEEP = /^(js|has-motion|lenis.*)$/;
let mode: 'hero' | 'wipe' = 'wipe';
let back: { slug: string; stop: string } | null = null;
const supportsVT = () => typeof document !== 'undefined' && 'startViewTransition' in document;
const onScreen = (el: Element | null): el is HTMLElement => {
  if (!(el instanceof HTMLElement)) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.bottom > innerHeight * 0.5 && r.top < innerHeight * 0.5;
};

function ghost(doc: Document, slug: string, stop: string) {
  const data = doc.getElementById('flight-data');
  if (!data) return;
  const cfg = JSON.parse(data.textContent ?? '{}') as FlightConfig;
  const v = { w: innerWidth, h: innerHeight };
  const r = panelRectAtStop(cfg, stop, v, { s: nameScale(cfg, v), u: [0, 0, 0] });
  if (!r) return;
  const p = cfg.panels[r.panel];
  let el: HTMLElement;
  if (p.tex) {
    const img = doc.createElement('img');
    img.src = v.w <= 760 ? p.tex.sm : p.tex.src;
    img.alt = '';
    el = img;
  } else {
    el = doc.createElement('div');
    el.className = 'shot shot--ph';
    el.dataset.scope = p.world;
    el.innerHTML = `<span class="shot__tag">placeholder</span><span class="shot__name"></span><span class="shot__sub"></span>`;
    el.querySelector('.shot__name')!.textContent = p.title;
    el.querySelector('.shot__sub')!.textContent = p.meta;
  }
  // full screen, framed like the end of the fly-in: the flight starts filled by this panel and pulls back out
  el.classList.add('fl-ghost');
  el.setAttribute('aria-hidden', 'true');
  if (p.tex && p.tex.h > p.tex.w / (p.w / p.h)) el.style.objectPosition = '50% 0%';
  el.style.setProperty('view-transition-name', `hero-${slug}`);
  doc.body.append(el);
  // fail-safe: never leave it over the page
  setTimeout(() => el.isConnected && el.remove(), 6000);
}

/**
 * Into a flight page, the wipe would reveal an empty stage: the flight only mounts after the swap
 * (three.js, fonts, the first render). The new page is live under the wipe, so the wipe waits at
 * its first frame (the old page held) until the flight has drawn (tw:flight-ready), then runs.
 * Capped, so a slow or failed flight never strands the old page.
 */
function holdForFlight(t: ViewTransition) {
  t.ready
    .then(() => {
      if (document.documentElement.classList.contains('flight-ready')) return;
      const anims = document.getAnimations().filter((a) => (a.effect as KeyframeEffect | null)?.pseudoElement?.startsWith('::view-transition'));
      if (!anims.length) return;
      anims.forEach((a) => a.pause());
      let done = false;
      const go = () => {
        if (done) return;
        done = true;
        clearTimeout(cap);
        document.removeEventListener('tw:flight-ready', onReady);
        anims.forEach((a) => a.play());
      };
      // one frame after the flag, so the first render is painted before the wipe moves
      const onReady = () => requestAnimationFrame(go);
      const cap = window.setTimeout(go, 1800);
      document.addEventListener('tw:flight-ready', onReady);
    })
    .catch(() => {});
}

export function initTransitions() {
  document.addEventListener('astro:before-preparation', (e) => {
    mode = 'wipe';
    back = null;
    if (!supportsVT() || reduced()) {
      vt.hero = null;
      return;
    }
    const to = e.to.pathname;
    const from = e.from.pathname.match(CASE)?.[1];
    if (vt.hero) mode = 'hero';
    else if (e.sourceElement instanceof HTMLElement && e.sourceElement.closest('[data-pull]')) {
      const img = document.querySelector<HTMLElement>('[data-pull-img]');
      if (img) {
        img.style.setProperty('view-transition-name', `hero-${img.dataset.pullImg}`);
        mode = 'hero';
      }
    } else if (from) {
      const r = peekResume();
      const hero = document.querySelector<HTMLElement>(`[data-hero="${from}"]`);
      const norm = (p: string) => p.replace(/\/$/, '') || '/';
      if (r && norm(r.path) === norm(to) && r.stop.slice(2) === from && onScreen(hero)) {
        back = { slug: from, stop: r.stop };
        mode = 'hero';
      } else hero?.style.setProperty('view-transition-name', 'none');
    }
  });
  document.addEventListener('astro:before-swap', (e) => {
    const html = document.documentElement;
    const next = e.newDocument.documentElement;
    next.classList.add(...[...html.classList].filter((c) => KEEP.test(c)));
    next.classList.toggle('no-flight', html.classList.contains('no-flight'));
    const animated = html.classList.contains('has-motion') && supportsVT();
    if (animated) {
      const cls = mode === 'hero' ? 'vt-hero' : 'vt-wipe';
      next.classList.add(cls);
      if (mode === 'wipe' && e.newDocument.querySelector('[data-flight]') && !html.classList.contains('no-flight')) holdForFlight(e.viewTransition);
      vt.finished = e.viewTransition.finished.catch(() => {});
      vt.finished.then(() => document.documentElement.classList.remove('vt-hero', 'vt-wipe'));
    } else vt.finished = Promise.resolve();
    vt.hero = null;
  });
  document.addEventListener('astro:after-swap', () => {
    if (back && !document.documentElement.classList.contains('no-flight')) ghost(document, back.slug, back.stop);
    back = null;
  });
}
