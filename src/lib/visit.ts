/**
 * The site keeps track of the visit, the way John's systems keep track of parcels and emails:
 * which projects the visitor has seen (a flight stop reached and held, or its card half on
 * screen on the stacked page), which case studies they opened, and how long they have been here.
 *
 * Kept in sessionStorage for this tab only and never sent anywhere. It is read back as one line
 * above every contact block ([data-log], Contact.astro) and, on flight pages, stamped on the
 * progress hairline (lib/three/index.ts). Nothing shows until a project has been seen.
 */
const KEY = 'tw-visit';
interface Visit {
  t0: number;
  seen: string[];
  opened: string[];
}

let visit: Visit | null = null;
const listeners = new Set<(slug: string) => void>();

function load(): Visit {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Visit | null;
    if (v && typeof v.t0 === 'number' && Array.isArray(v.seen) && Array.isArray(v.opened)) return v;
  } catch {
    /* storage off or corrupt: start a fresh visit */
  }
  return { t0: Date.now(), seen: [], opened: [] };
}
const get = () => (visit ??= load());
function save() {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(get()));
  } catch {
    /* private mode: the visit still counts for this page */
  }
}

export const hasSeen = (slug: string) => get().seen.includes(slug);

/** returns true the first time a project is seen */
export function markSeen(slug: string) {
  const v = get();
  if (v.seen.includes(slug)) return false;
  v.seen.push(slug);
  save();
  render();
  listeners.forEach((f) => f(slug));
  return true;
}

function markOpened(slug: string) {
  const v = get();
  markSeen(slug);
  if (v.opened.includes(slug)) return;
  v.opened.push(slug);
  save();
  render();
}

/** called with the slug each time a project is seen for the first time */
export function onSeen(f: (slug: string) => void) {
  listeners.add(f);
  return () => listeners.delete(f);
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
function duration(ms: number) {
  const m = Math.floor(ms / 60000);
  return m < 1 ? 'under a minute' : plural(m, 'minute', 'minutes');
}

/** write the line into every [data-log] on the page */
export function render() {
  const v = get();
  document.querySelectorAll<HTMLElement>('[data-log]').forEach((el) => {
    const out = el.querySelector<HTMLElement>('[data-log-t]');
    if (!out || !v.seen.length) {
      el.hidden = true;
      return;
    }
    const total = Number(el.dataset.total) || v.seen.length;
    const parts = [`${Math.min(v.seen.length, total)} of ${total} projects seen`];
    if (v.opened.length) parts.push(plural(v.opened.length, 'case study opened', 'case studies opened'));
    parts.push(duration(Date.now() - v.t0));
    out.textContent = parts.join(' · ');
    el.hidden = false;
  });
}

export function initVisit() {
  const offs: (() => void)[] = [];
  get();
  save();
  // a case page: this project was opened
  const hero = document.querySelector<HTMLElement>('[data-case] [data-hero]');
  if (hero?.dataset.hero) markOpened(hero.dataset.hero);
  // the stacked page (reduced motion or no WebGL): a card counts once half of it has been on screen.
  // With the flight on, the flight marks its stops instead (lib/three/index.ts).
  if (document.documentElement.classList.contains('no-flight') && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          const stop = (e.target as HTMLElement).dataset.stop;
          if (stop) markSeen(stop.slice(2));
          io.unobserve(e.target);
        }),
      { threshold: 0.5 },
    );
    document.querySelectorAll('.fl-card[data-stop]').forEach((c) => io.observe(c));
    offs.push(() => io.disconnect());
  }
  render();
  const t = window.setInterval(render, 20000);
  offs.push(() => clearInterval(t));
  return () => offs.forEach((f) => f());
}
