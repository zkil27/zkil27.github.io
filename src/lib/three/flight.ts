/**
 * The camera flight. Scroll in, camera pose out.
 *  - Path: a CatmullRomCurve3 through the keys' camera positions, and a second one through
 *    their look-at points (src/data/flight.ts). Key k sits at curve parameter k/(n-1).
 *  - Non-linear mapping: scroll (vh) is damped (λ 6) so the camera trails it with weight, then
 *    remapped per segment through that segment's ease, so the camera rushes through the gaps
 *    between stops and slows as it reaches each panel.
 *  - Detents: once scroll speed has stayed under a threshold for 140ms and the position is within
 *    0.6 of a stop's half-width, Lenis glides to the stop (0.9s, expo.out). Free scrolling is
 *    never blocked. ←/→ and PageUp/PageDown jump stop to stop.
 *  - Camera life: pointer sway on springs (±1.2° yaw and pitch), a slow noise drift (about
 *    0.15°), and a bank proportional to path curvature × speed, so turns feel flown.
 */
import * as THREE from 'three';
import type Lenis from 'lenis';
import { Spring, damp, fbm1, expoOut } from '../motion-core';
import { ease, isPhone, type FlightConfig, type Viewport } from '../../data/flight';
import { resolveKey, type NameFrame } from './frames';

const DEG = Math.PI / 180;
const expoInOut = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2);
export { expoInOut };

export class Flight {
  /** damped scroll position (vh) and the raw one */
  s = 0;
  raw = 0;
  /** speed of the damped position, vh/s */
  speed = 0;
  /** pushes the camera back from its look point (the intro eases in from 15% farther) */
  back = 0;
  /** while flying into a panel the camera is driven directly */
  hold: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;
  readonly look = new THREE.Vector3();
  private posC!: THREE.CatmullRomCurve3;
  private lookC!: THREE.CatmullRomCurve3;
  private at: number[] = [];
  private pxPerVh = 1;
  private sway = { x: new Spring(0, 40, 11), y: new Spring(0, 40, 11) };
  private bank = new Spring(0, 30, 10);
  private quiet = 0;
  private snapped = true;
  private glideUntil = 0;
  private touching = false;
  private phone = false;
  private tA = new THREE.Vector3();
  private tB = new THREE.Vector3();
  private offs: (() => void)[] = [];

  constructor(
    readonly cfg: FlightConfig,
    readonly camera: THREE.PerspectiveCamera,
    private track: HTMLElement,
    private lenis: () => Lenis | null,
  ) {
    const kd = (e: KeyboardEvent) => this.onKey(e);
    const ts = () => (this.touching = true);
    const te = () => (this.touching = false);
    addEventListener('keydown', kd);
    addEventListener('touchstart', ts, { passive: true });
    addEventListener('touchend', te, { passive: true });
    addEventListener('touchcancel', te, { passive: true });
    this.offs.push(() => {
      removeEventListener('keydown', kd);
      removeEventListener('touchstart', ts);
      removeEventListener('touchend', te);
      removeEventListener('touchcancel', te);
    });
  }

  /** (re)build the curves for this viewport and name layout */
  build(v: Viewport, name: NameFrame) {
    this.phone = isPhone(v);
    const poses = this.cfg.keys.map((k) => resolveKey(this.cfg, k, v, name));
    this.posC = new THREE.CatmullRomCurve3(
      poses.map((p) => new THREE.Vector3(...p.cam)),
      false,
      'centripetal',
    );
    this.lookC = new THREE.CatmullRomCurve3(
      poses.map((p) => new THREE.Vector3(...p.look)),
      false,
      'centripetal',
    );
    this.at = this.cfg.keys.map((k) => k.at);
    this.measure();
  }

  measure() {
    this.pxPerVh = this.track.offsetHeight / (this.cfg.total + 100) || innerHeight / 100;
  }

  readScroll() {
    this.raw = Math.min(this.cfg.total, Math.max(0, scrollY / this.pxPerVh));
    return this.raw;
  }

  /** jump the damped position to the scroll position (resume, first frame) */
  snap() {
    this.readScroll();
    this.s = this.raw;
    this.speed = 0;
  }

  /** scroll (vh) → curve parameter */
  param(s: number) {
    const a = this.at;
    const n = a.length;
    if (n < 2) return 0;
    if (s <= a[0]) return 0;
    if (s >= a[n - 1]) return 1;
    let k = 0;
    while (k < n - 2 && s >= a[k + 1]) k++;
    const span = a[k + 1] - a[k] || 1;
    const local = ease[this.cfg.keys[k].ease]((s - a[k]) / span);
    return (k + local) / (n - 1);
  }

  pose(s: number, pos: THREE.Vector3, look: THREE.Vector3) {
    const t = this.param(s);
    this.posC.getPoint(t, pos);
    this.lookC.getPoint(t, look);
    return t;
  }

  pointer(nx: number, ny: number) {
    if (this.phone) return;
    this.sway.y.target = -nx * 1.2 * DEG;
    this.sway.x.target = ny * 1.2 * DEG;
  }

  stopPx(at: number) {
    return at * this.pxPerVh;
  }

  /** glide the scroll to a position (vh) */
  goTo(at: number, duration = 0.9, easing: (t: number) => number = expoOut) {
    const y = this.stopPx(at);
    const l = this.lenis();
    // a time guard, not a completion flag: an interrupted glide never reports completion
    this.glideUntil = performance.now() + duration * 1000 + 120;
    this.snapped = true;
    if (l) l.scrollTo(y, { duration, easing, force: true });
    else scrollTo({ top: y, behavior: 'smooth' });
  }

  private stopIndex(dir: 1 | -1) {
    const stops = this.cfg.stops;
    const s = this.raw;
    if (dir > 0) return stops.findIndex((st) => st.at > s + 2);
    for (let i = stops.length - 1; i >= 0; i--) if (stops[i].at < s - 2) return i;
    return -1;
  }

  private onKey(e: KeyboardEvent) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target as HTMLElement;
    if (t.closest('input, textarea, select, [contenteditable], dialog[open]')) return;
    const dir = e.key === 'ArrowRight' || e.key === 'PageDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'PageUp' ? -1 : 0;
    if (!dir) return;
    const i = this.stopIndex(dir as 1 | -1);
    if (i < 0) return;
    e.preventDefault();
    this.goTo(this.cfg.stops[i].at, 1.1, expoInOut);
  }

  private detents(dt: number, rawVel: number) {
    if (this.gliding || this.touching || this.hold) {
      this.quiet = 0;
      return;
    }
    if (rawVel > 20) this.snapped = false;
    if (rawVel < 4) this.quiet += dt;
    else this.quiet = 0;
    if (this.snapped || this.quiet < 0.14) return;
    const stops = this.cfg.stops;
    let best = -1;
    let bestD = Infinity;
    stops.forEach((st, i) => {
      const d = Math.abs(this.raw - st.at);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    this.snapped = true;
    if (best < 0 || bestD < 0.4) return;
    const prev = stops[best - 1]?.at ?? -Infinity;
    const next = stops[best + 1]?.at ?? Infinity;
    const at = stops[best].at;
    const half = Math.min(at - prev, next - at, 120) / 2;
    if (bestD <= 0.6 * half) this.goTo(at, 0.9, expoOut);
  }

  /** advance one frame; returns true while the camera is still moving */
  update(dt: number, time: number) {
    const before = this.raw;
    this.readScroll();
    const rawVel = dt > 0 ? Math.abs(this.raw - before) / dt : 0;
    this.detents(dt, rawVel);
    const prevS = this.s;
    this.s = damp(this.s, this.raw, 6, dt);
    if (Math.abs(this.s - this.raw) < 0.01) this.s = this.raw;
    this.speed = dt > 0 ? Math.abs(this.s - prevS) / dt : 0;
    const cam = this.camera;
    let roll = 0;
    if (this.hold) {
      cam.position.copy(this.hold.pos);
      this.look.copy(this.hold.look);
      cam.lookAt(this.look);
      cam.updateMatrixWorld();
      return true;
    }
    const t = this.pose(this.s, cam.position, this.look);
    if (this.back) cam.position.sub(this.look).multiplyScalar(1 + this.back).add(this.look);
    // bank: how fast the horizontal heading turns along the path, times how fast we travel it
    if (!this.phone) {
      const e = 0.002;
      this.posC.getTangent(Math.min(1, t + e), this.tB);
      this.posC.getTangent(Math.max(0, t - e), this.tA);
      const turn = Math.atan2(this.tA.x * this.tB.z - this.tA.z * this.tB.x, this.tA.x * this.tB.x + this.tA.z * this.tB.z) / (2 * e);
      roll = Math.max(-6 * DEG, Math.min(6 * DEG, -turn * this.speed * 0.0009));
    }
    this.bank.target = roll;
    this.bank.step(dt);
    this.sway.x.step(dt);
    this.sway.y.step(dt);
    cam.lookAt(this.look);
    const drift = this.phone ? 0 : 0.15 * DEG;
    cam.rotateY(this.sway.y.value + fbm1(time * 0.09, 3) * drift);
    cam.rotateX(this.sway.x.value + fbm1(time * 0.08, 11) * drift);
    cam.rotateZ(this.bank.value);
    cam.updateMatrixWorld();
    const settled = this.s === this.raw && this.sway.x.settled && this.sway.y.settled && this.bank.settled;
    return !settled || this.gliding;
  }

  private get gliding() {
    return performance.now() < this.glideUntil;
  }

  dispose() {
    this.offs.forEach((f) => f());
  }
}
