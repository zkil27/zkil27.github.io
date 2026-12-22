/**
 * Site chrome on every page: the header hides on scroll down and returns on scroll up (not on
 * flight pages, where its progress hairline is the map), Cavite clocks, "Start a project" links
 * that scroll to the contact block, and the email that copies on click ("Copied" springs in).
 */
import { scrollToY } from './scroll';

const clockFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Manila' });

export function initChrome() {
  const offs: (() => void)[] = [];
  const flight = !!document.querySelector('[data-flight]') && !document.documentElement.classList.contains('no-flight');
  document.querySelector('[data-header]')?.classList.toggle('hd--flight', flight);

  /* header: hide on the way down, show on the way up */
  const hd = document.querySelector<HTMLElement>('[data-header]');
  if (hd) {
    let last = scrollY;
    let raf = 0;
    const check = () => {
      raf = 0;
      const y = scrollY;
      hd.classList.toggle('is-scrolled', y > 40);
      if (!flight) {
        if (y > last + 6 && y > 160) hd.classList.add('is-hidden');
        else if (y < last - 6 || y < 160) hd.classList.remove('is-hidden');
      }
      last = y;
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(check);
    };
    const onFocus = () => hd.classList.remove('is-hidden');
    addEventListener('scroll', onScroll, { passive: true });
    hd.addEventListener('focusin', onFocus);
    check();
    offs.push(() => {
      removeEventListener('scroll', onScroll);
      hd.removeEventListener('focusin', onFocus);
      cancelAnimationFrame(raf);
    });
  }

  /* Cavite time */
  const tick = () => {
    const t = clockFmt.format(new Date());
    document.querySelectorAll<HTMLElement>('[data-clock]').forEach((c) => (c.textContent = t));
  };
  tick();
  const clock = window.setInterval(tick, 15000);
  offs.push(() => clearInterval(clock));

  /* contact links: scroll to the contact block and put focus on the email (the flight handles its own) */
  const onContact = (e: MouseEvent) => {
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('[data-contact-link]');
    if (!a || e.defaultPrevented) return;
    // on a live flight the camera flies there instead (lib/three/index.ts)
    if (a.hasAttribute('data-fly') && document.documentElement.classList.contains('flight-on')) return;
    const target = document.getElementById('contact');
    if (!target) return;
    e.preventDefault();
    scrollToY(target, () => document.querySelector<HTMLElement>('[data-copy]')?.focus({ preventScroll: true }));
  };
  /* back to the top */
  const onTop = (e: MouseEvent) => {
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('[data-top]');
    if (!a || e.defaultPrevented) return;
    e.preventDefault();
    scrollToY(0, () => document.querySelector<HTMLElement>('#main')?.focus({ preventScroll: true }));
  };
  // capture phase, so these run before the ClientRouter's link handling
  document.addEventListener('click', onContact, true);
  document.addEventListener('click', onTop, true);
  offs.push(() => {
    document.removeEventListener('click', onContact, true);
    document.removeEventListener('click', onTop, true);
  });

  /* the email copies on click and says so */
  const onCopy = async (e: MouseEvent) => {
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('[data-copy]');
    if (!a || !navigator.clipboard || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    try {
      await navigator.clipboard.writeText(a.dataset.copy ?? '');
    } catch {
      location.href = a.href;
      return;
    }
    const pill = a.parentElement?.querySelector<HTMLElement>('[data-copied]');
    const live = a.parentElement?.querySelector<HTMLElement>('[data-copied-live]');
    pill?.classList.add('is-on');
    if (live) live.textContent = 'Email address copied';
    window.setTimeout(() => {
      pill?.classList.remove('is-on');
      if (live) live.textContent = '';
    }, 1800);
  };
  document.addEventListener('click', onCopy);
  offs.push(() => document.removeEventListener('click', onCopy));

  return () => offs.forEach((f) => f());
}
