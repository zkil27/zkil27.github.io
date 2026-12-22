/**
 * Image lightbox. Clicking an image's open button flies a copy of it from its place to the
 * centre of the screen (FLIP) over a dimmed background. No borders. Esc, the close button or a
 * click anywhere flies it back. Focus returns to the button that opened it.
 */
import { reduced } from './motion-core';
import { lockScroll } from './scroll';
const INOUT = 'cubic-bezier(0.87, 0, 0.13, 1)';
const OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';

export function initLightbox(root: ParentNode = document) {
  const items = [...root.querySelectorAll<HTMLElement>('[data-lightbox]')];
  if (!items.length) return () => {};
  const dlg = document.createElement('dialog');
  dlg.className = 'lb';
  dlg.setAttribute('aria-label', 'Image viewer');
  dlg.innerHTML = '<div class="lb__veil"></div><button class="lb__close" type="button">Close</button><figure class="lb__fig"></figure><p class="lb__cap"></p>';
  document.body.append(dlg);
  const veil = dlg.querySelector<HTMLElement>('.lb__veil')!;
  const fig = dlg.querySelector<HTMLElement>('.lb__fig')!;
  const cap = dlg.querySelector<HTMLElement>('.lb__cap')!;
  let source: HTMLElement | null = null;
  let opener: HTMLElement | null = null;
  let busy = false;
  const flip = (from: DOMRect, to: DOMRect) => ({
    transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`,
  });
  const open = (item: HTMLElement, btn: HTMLElement) => {
    const shot = item.querySelector<HTMLElement>('.shot');
    if (!shot || busy) return;
    busy = true;
    source = shot;
    opener = btn;
    const first = shot.getBoundingClientRect();
    const ratio = shot.offsetWidth / shot.offsetHeight;
    const w = Math.min(innerWidth * 0.9, innerHeight * 0.82 * ratio);
    const h = w / ratio;
    const clone = shot.cloneNode(true) as HTMLElement;
    clone.style.removeProperty('view-transition-name');
    clone.style.width = '100%';
    clone.style.height = '100%';
    clone.querySelectorAll('img').forEach((i) => {
      i.loading = 'eager';
      i.sizes = '90vw';
    });
    fig.replaceChildren(clone);
    Object.assign(fig.style, { width: `${w}px`, height: `${h}px`, left: `${(innerWidth - w) / 2}px`, top: `${(innerHeight - h) / 2}px` });
    cap.textContent = item.dataset.caption ?? '';
    cap.hidden = !item.dataset.caption;
    dlg.showModal();
    lockScroll(true);
    shot.style.visibility = 'hidden';
    if (reduced()) {
      busy = false;
      return;
    }
    const last = fig.getBoundingClientRect();
    fig.animate([flip(first, last), { transform: 'none' }], { duration: 700, easing: OUT });
    veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, easing: 'ease' });
    cap.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 400, fill: 'backwards' });
    window.setTimeout(() => (busy = false), 700);
  };
  const close = () => {
    if (!dlg.open || busy || !source) return;
    busy = true;
    const target = source.getBoundingClientRect();
    const now = fig.getBoundingClientRect();
    const finish = () => {
      source!.style.visibility = '';
      dlg.close();
      lockScroll(false);
      fig.replaceChildren();
      busy = false;
      opener?.focus({ preventScroll: true });
    };
    if (reduced()) return finish();
    veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, easing: 'ease', fill: 'forwards' });
    cap.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: 'forwards' });
    fig.animate([{ transform: 'none' }, flip(target, now)], { duration: 560, easing: INOUT, fill: 'forwards' }).finished.then((a) => {
      finish();
      a.cancel();
      veil.getAnimations().forEach((x) => x.cancel());
      cap.getAnimations().forEach((x) => x.cancel());
    });
  };
  const onOpen = (e: MouseEvent) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-lightbox-open]');
    const item = btn?.closest<HTMLElement>('[data-lightbox]');
    if (btn && item) open(item, btn);
  };
  const onCancel = (e: Event) => {
    e.preventDefault();
    close();
  };
  root.addEventListener('click', onOpen as EventListener);
  dlg.addEventListener('click', close);
  dlg.addEventListener('cancel', onCancel);
  return () => {
    root.removeEventListener('click', onOpen as EventListener);
    if (source) source.style.visibility = '';
    lockScroll(false);
    dlg.remove();
  };
}
