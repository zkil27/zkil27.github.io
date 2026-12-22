/**
 * Pure pose math, no three.js: resolve a flight key's frame into a camera position and look-at
 * point for a viewport, and project a panel at its stop to a screen rectangle. Shared by the
 * stage (flight.ts) and the page-transition ghost (transitions.ts), so the ghost a case hero
 * shrinks into lands exactly where the 3D panel will be drawn.
 */
import { FOV, isPhone, lateral, panelFit, panelPos, type FlightConfig, type Key, type Vec, type Viewport } from '../../data/flight';

export interface NameFrame {
  /** the name group's scale (fitted to the viewport width) */
  s: number;
  /** the U's counter in the name's own space */
  u: Vec;
}
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
const len = (a: Vec) => Math.hypot(a[0], a[1], a[2]);
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: Vec) => mul(a, 1 / (len(a) || 1));

/** the name's natural width at scale 1 is unknown until troika lays it out; this is close */
export const NAME_W_GUESS = 23.2;
/** fit the name to 94% of the view width from the arrival distance */
export function nameScale(cfg: FlightConfig, v: Viewport, naturalW = NAME_W_GUESS) {
  const k0 = cfg.keys.find((k) => k.frame === 'name');
  const dist = k0 ? Math.abs(k0.cam[2]) : 24;
  const visW = 2 * dist * Math.tan(((FOV / 2) * Math.PI) / 180) * (v.w / v.h);
  return (0.94 * visW) / naturalW;
}

export function resolveKey(cfg: FlightConfig, key: Key, v: Viewport, name: NameFrame): { cam: Vec; look: Vec } {
  const word = cfg.words.find((w) => w.id === 'name');
  const N: Vec = word ? word.pos : [0, 30, 0];
  const L = lateral(v);
  if (key.frame === 'world') return { cam: [key.cam[0] * L, key.cam[1], key.cam[2]], look: [key.look[0] * L, key.look[1], key.look[2]] };
  // the name scales to the screen; the camera keeps its distance, so the name always fills the width
  if (key.frame === 'name') return { cam: add(N, key.cam), look: add(N, key.look) };
  if (key.frame === 'u') {
    const U = add(N, mul(name.u, name.s));
    return { cam: add(U, mul(key.cam, name.s)), look: add(U, mul(key.look, name.s)) };
  }
  const i = Number(key.frame.split(':')[1]);
  const P = panelPos(cfg, i, v);
  const k = panelFit(v, cfg.panels[i].w, len(key.cam));
  const off: Vec = [key.cam[0] * L, key.cam[1], key.cam[2]];
  return { cam: add(P, mul(off, k)), look: add(P, isPhone(v) && key.lookPhone ? key.lookPhone : key.look) };
}

/** the yaw that squares a panel to a camera position */
export const faceYaw = (P: Vec, cam: Vec) => Math.atan2(cam[0] - P[0], cam[2] - P[2]);

/** a panel's screen rectangle (CSS px) when the camera rests at its stop */
export function panelRectAtStop(cfg: FlightConfig, stopId: string, v: Viewport, name: NameFrame) {
  const stop = cfg.stops.find((s) => s.id === stopId);
  if (!stop || stop.panel === undefined) return null;
  const i = stop.panel;
  const key = cfg.keys.find((k) => k.frame === `panel:${i}`);
  if (!key) return null;
  const { cam, look } = resolveKey(cfg, key, v, name);
  const P = panelPos(cfg, i, v);
  const p = cfg.panels[i];
  const yaw = faceYaw(P, cam);
  const right: Vec = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const f = norm(sub(look, cam));
  const r = norm(cross(f, [0, 1, 0]));
  const u = cross(r, f);
  const tan = Math.tan(((FOV / 2) * Math.PI) / 180);
  const aspect = v.w / v.h;
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    const c = add(add(P, mul(right, (sx * p.w) / 2)), [0, (sy * p.h) / 2, 0]);
    const d = sub(c, cam);
    const z = dot(d, f);
    const nx = dot(d, r) / (z * tan * aspect);
    const ny = dot(d, u) / (z * tan);
    const px = ((nx + 1) / 2) * v.w;
    const py = ((1 - ny) / 2) * v.h;
    x0 = Math.min(x0, px);
    x1 = Math.max(x1, px);
    y0 = Math.min(y0, py);
    y1 = Math.max(y1, py);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, slug: p.slug, panel: i };
}
