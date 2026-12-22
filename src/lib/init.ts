/**
 * One entry for every client behaviour. Mounts on astro:page-load and tears down on
 * astro:before-swap, so ClientRouter page changes start clean. The heavy parts load lazily:
 * the 3D flight (three.js, troika) only on flight pages with WebGL and motion; the case-study
 * motion only on case pages; the small 3D portrait only on About; the drifting horizon on 404.
 */
import { initTransitions } from './transitions';
import { initScroll } from './scroll';
import { initChrome } from './chrome';
import { initTextRoll, initMagnetic } from './textRoll';
import { initCursorLabel } from './cursorLabel';
import { initLightbox } from './lightbox';
import { initVisit } from './visit';
import { initRise, ScrollTrigger } from './motion';
import { vt } from './vt-state';

let cleanups: (() => void)[] = [];
let gen = 0;

/** run a lazily loaded mount, dropping it if the page changed while it loaded */
function lazy(load: () => Promise<() => void>, onFail?: () => void) {
  const g = gen;
  load()
    .then((destroy) => {
      if (g !== gen) destroy();
      else cleanups.push(destroy);
    })
    .catch((err) => {
      console.warn('[two-worlds] a module failed to start; showing the static page', err);
      onFail?.();
    });
}

function mount() {
  const html = document.documentElement;
  gen++;
  initScroll();
  initTextRoll();
  cleanups.push(initChrome(), initMagnetic(), initCursorLabel(), initLightbox(), initVisit(), initRise(document, vt.finished));

  const flight = document.querySelector<HTMLElement>('[data-flight]');
  if (flight && !html.classList.contains('no-flight'))
    lazy(
      () => import('./three/index').then((m) => m.mountFlight(flight)),
      () => {
        html.classList.remove('flight-on', 'flight-ready', 'is-intro');
        html.classList.add('no-flight');
        html.dataset.flightOff = 'the 3D flight failed to load';
        cleanups.push(initRise(document));
      },
    );
  else html.classList.remove('is-intro');

  const kase = document.querySelector<HTMLElement>('[data-case]');
  if (kase) lazy(() => import('./case').then((m) => m.initCase(kase)));

  const portrait = document.querySelector<HTMLElement>('[data-portrait]');
  if (portrait && !html.classList.contains('no-flight')) lazy(() => import('./three/portrait').then((m) => m.mountPortrait(portrait)));

  const voidEl = document.querySelector<HTMLElement>('[data-void]');
  if (voidEl && !html.classList.contains('no-flight')) lazy(() => import('./three/void').then((m) => m.mountVoid(voidEl)));

  requestAnimationFrame(() => ScrollTrigger.refresh());
}

function unmount() {
  gen++;
  cleanups.forEach((f) => f());
  cleanups = [];
  ScrollTrigger.getAll().forEach((t) => t.kill());
}

initTransitions();
document.addEventListener('astro:page-load', mount);
document.addEventListener('astro:before-swap', unmount);
