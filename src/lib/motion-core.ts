/**
 * Motion core. One shared rAF ticker with real dt, AE-style speed curves, physical
 * springs, Lag-CHOP smoothing, shaped stagger and value noise. Everything respects
 * prefers-reduced-motion.
 */

export const reduced = () => typeof window !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ── Curves (t ∈ [0,1] → [0,1]) ───────────────────────────────────── */
export type Ease = (t: number) => number;
export const linear: Ease = (t) => t;
export const expoOut: Ease = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
export const expoIn: Ease = (t) => (t <= 0 ? 0 : Math.pow(2, 10 * t - 10));
export const expoInOut: Ease = (t) =>
  t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2;
export const quartOut: Ease = (t) => 1 - Math.pow(1 - t, 4);
export const quartIn: Ease = (t) => t * t * t * t;
export const cubicInOut: Ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const circInOut: Ease = (t) =>
  t < 0.5 ? (1 - Math.sqrt(1 - Math.pow(2 * t, 2))) / 2 : (Math.sqrt(1 - Math.pow(-2 * t + 2, 2)) + 1) / 2;
export const backOut =
  (s = 1.70158): Ease =>
  (t) =>
    1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);

/** CSS-style cubic bezier, solved by Newton + bisection. */
export function bezier(x1: number, y1: number, x2: number, y2: number): Ease {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sy = (t: number) => ((ay * t + by) * t + cy) * t;
  const dx = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) {
      const e = sx(t) - x;
      const d = dx(t);
      if (Math.abs(e) < 1e-5) return sy(t);
      if (Math.abs(d) < 1e-6) break;
      t -= e / d;
    }
    let lo = 0, hi = 1;
    t = x;
    while (hi - lo > 1e-5) {
      if (sx(t) < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return sy(t);
  };
}

/** CSS token equivalents (keep in sync with global.css). */
export const CSS_EASE = {
  out: 'cubic-bezier(0.16, 1, 0.3, 1)',
  in: 'cubic-bezier(0.7, 0, 0.84, 0)',
  inout: 'cubic-bezier(0.76, 0, 0.24, 1)',
  quart: 'cubic-bezier(0.25, 1, 0.5, 1)',
};
export const TEMPO = { hit: 160, snap: 280, move: 560, glide: 950, drift: 1800 };

/* ── Springs ───────────────────────────────────────────────────────── */
export interface SpringOpts {
  stiffness?: number;
  damping?: number;
  mass?: number;
}

/** Sample a damped spring 0→1 into a CSS linear() easing plus its settle time (ms). */
export function springLinear({ stiffness = 260, damping = 20, mass = 1 }: SpringOpts = {}) {
  const dt = 1 / 240;
  let x = 0, v = 0, t = 0, still = 0;
  const pts: number[] = [];
  while (t < 4) {
    const a = (-stiffness * (x - 1) - damping * v) / mass;
    v += a * dt;
    x += v * dt;
    t += dt;
    pts.push(x);
    if (Math.abs(x - 1) < 0.001 && Math.abs(v) < 0.01) {
      if (++still > 12) break;
    } else still = 0;
  }
  const n = 40;
  const out: string[] = [];
  for (let i = 0; i <= n; i++) out.push((i === n ? 1 : pts[Math.round((i / n) * (pts.length - 1))]).toFixed(3));
  return { easing: `linear(${out.join(', ')})`, duration: Math.round(t * 1000) };
}

let springCache: Record<string, { easing: string; duration: number }> = {};
export function springEase(o: SpringOpts = {}) {
  const k = `${o.stiffness}|${o.damping}|${o.mass}`;
  return (springCache[k] ??= springLinear(o));
}
export const supportsLinear = () => typeof CSS !== 'undefined' && CSS.supports?.('animation-timing-function', 'linear(0, 1)');

/** A live physical spring for interactive values. Step it from a ticker. */
export class Spring {
  value: number;
  target: number;
  velocity = 0;
  constructor(
    v = 0,
    public k = 300,
    public c = 26,
  ) {
    this.value = v;
    this.target = v;
  }
  step(dt: number) {
    if (reduced()) {
      this.value = this.target;
      this.velocity = 0;
      return this.value;
    }
    // sub-step for stability with stiff springs
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const a = -this.k * (this.value - this.target) - this.c * this.velocity;
      this.velocity += a * h;
      this.value += this.velocity * h;
    }
    return this.value;
  }
  get settled() {
    return Math.abs(this.value - this.target) < 0.001 && Math.abs(this.velocity) < 0.01;
  }
  snap(v = this.target) {
    this.value = this.target = v;
    this.velocity = 0;
  }
}

/** Frame-rate-independent exponential smoothing (TouchDesigner Lag/Filter CHOP feel). */
export const damp = (cur: number, target: number, lambda: number, dt: number) =>
  cur + (target - cur) * (1 - Math.exp(-lambda * dt));

/* ── Shared ticker ─────────────────────────────────────────────────── */
type TickFn = (dt: number, now: number) => boolean | void; // return false to unsubscribe
const subs = new Set<TickFn>();
let raf = 0;
let last = 0;
function frame(now: number) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  for (const f of [...subs]) if (f(dt, now) === false) subs.delete(f);
  raf = subs.size ? requestAnimationFrame(frame) : 0;
}
/** Run `fn` every frame until it returns false or the returned stop() is called. */
export function onTick(fn: TickFn) {
  subs.add(fn);
  if (!raf) {
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  return () => subs.delete(fn);
}

/* ── Tweens ────────────────────────────────────────────────────────── */
export interface TweenOpts {
  from?: number;
  to?: number;
  dur: number; // ms
  delay?: number; // ms
  ease?: Ease;
  timeScale?: number;
  onUpdate: (v: number, k: number) => void;
}
export interface Handle {
  finished: Promise<void>;
  cancel(): void;
}
export function tween({ from = 0, to = 1, dur, delay = 0, ease = expoOut, timeScale = 1, onUpdate }: TweenOpts): Handle {
  let stop = () => {};
  let done!: () => void;
  const finished = new Promise<void>((r) => (done = r));
  if (reduced() || dur <= 0) {
    onUpdate(to, 1);
    done();
    return { finished, cancel() {} };
  }
  let t = -delay / timeScale;
  const D = dur / timeScale;
  stop = onTick((dt) => {
    t += dt * 1000;
    if (t < 0) return;
    const k = Math.min(1, t / D);
    onUpdate(from + (to - from) * ease(k), k);
    if (k >= 1) {
      done();
      return false;
    }
  });
  return {
    finished,
    cancel() {
      stop();
      done();
    },
  };
}

/* ── Stagger: offsets shaped by a curve (AE offset ramp) ───────────── */
export type StaggerFrom = 'start' | 'end' | 'center' | 'edges' | 'random' | number;
export function stagger(n: number, { total, from = 'start', ease = linear, seed }: { total: number; from?: StaggerFrom; ease?: Ease; seed?: number }) {
  if (n <= 1) return [0];
  const rnd = rng(seed ?? (Math.random() * 1e9) | 0);
  const order = Array.from({ length: n }, (_, i) => i);
  let d: number[];
  if (from === 'random') {
    for (let i = n - 1; i > 0; i--) {
      const j = (rnd() * (i + 1)) | 0;
      [order[i], order[j]] = [order[j], order[i]];
    }
    d = new Array(n);
    order.forEach((idx, rank) => (d[idx] = rank / (n - 1)));
  } else {
    const c = from === 'center' ? (n - 1) / 2 : from === 'end' ? n - 1 : typeof from === 'number' ? from : 0;
    const dist = order.map((i) => Math.abs(i - c));
    const max = Math.max(...dist) || 1;
    d = dist.map((x) => (from === 'edges' ? 1 - x / max : x / max));
  }
  return d.map((x) => ease(x) * total);
}

/* ── Noise (smooth 1D value noise, TD Noise CHOP feel) ─────────────── */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const hash = (i: number, seed: number) => {
  const x = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
};
/** Smooth noise in [-1,1]. Sum a couple of octaves for organic drift. */
export function noise1(t: number, seed = 0) {
  const i = Math.floor(t);
  const f = t - i;
  const u = f * f * f * (f * (f * 6 - 15) + 10);
  return hash(i, seed) * (1 - u) + hash(i + 1, seed) * u;
}
export const fbm1 = (t: number, seed = 0) => noise1(t, seed) * 0.65 + noise1(t * 2.13, seed + 7) * 0.35;
