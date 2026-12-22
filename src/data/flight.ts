/**
 * The camera flight, authored as data. One builder serves the home page (both worlds) and the
 * single-world /design and /code pages (a filter of the same chapters).
 *
 * Units: scroll in vh, space in world units. The horizon is the plane y = 0: the light Design
 * world hangs above it, the dark Code world below. Keys are camera poses at scroll positions;
 * the client threads them on two CatmullRom curves (camera and look-at) and remaps scroll per
 * segment through the key's ease, so the camera rushes between stops and slows at each one.
 *
 * A key's `frame` says what its offsets are relative to, resolved on the client per viewport:
 *  - 'world'    absolute
 *  - 'name'     the hero name's centre, scaled with the name (it is fitted to the screen width)
 *  - 'u'        the counter of the "U" in ESCUETA, scaled with the name
 *  - 'panel:i'  panel i's centre; the camera offset is scaled so the panel fits the viewport
 * Safe on the server and the client: no DOM, no three.
 */
export type World = 'design' | 'code';
export type Mode = 'home' | 'design' | 'code';
export type Vec = [number, number, number];
export type EaseName = 'stop' | 'sine' | 'linear' | 'in' | 'out';
export type Frame = 'world' | 'name' | 'u' | `panel:${number}`;

export interface Key {
  at: number;
  frame: Frame;
  cam: Vec;
  look: Vec;
  /** phones: the look offset that lifts the panel above the bottom-sheet card */
  lookPhone?: Vec;
  /** ease of the segment from this key to the next */
  ease: EaseName;
}
export type StopKind = 'arrival' | 'title' | 'panel' | 'overview' | 'contact';
export interface Stop {
  id: string;
  at: number;
  kind: StopKind;
  world: World;
  label: string;
  panel?: number;
}
export interface TexRef {
  src: string;
  sm: string;
  w: number;
  h: number;
}
export interface PanelCfg {
  id: string;
  slug: string;
  title: string;
  href: string;
  world: World;
  kind: 'ui' | 'code';
  pos: Vec;
  yaw: number;
  w: number;
  h: number;
  stop: string;
  twin: boolean;
  meta: string;
  tex?: TexRef;
  full?: TexRef;
  code?: { file: string; title: string; lines: [string, string][][] };
  stack?: string[];
  /** the UI panel a code panel sits beside */
  pair?: number;
}
export interface WordCfg {
  id: 'name' | 'design' | 'code';
  text: string;
  pos: Vec;
  size: number;
  world: World;
  /** scroll range over which the word turns edge-on as the camera passes */
  turn?: [number, number];
  /** scroll range over which the letters part in depth (the name, as the camera flies through the U) */
  part?: [number, number];
}
export interface Chapter {
  id: 'arrival' | 'through' | 'design' | 'crossing' | 'code' | 'overview' | 'contact';
  start: number;
  len: number;
  world: World;
}
export type Track = [number, number][];
export interface FlightConfig {
  mode: Mode;
  total: number;
  chapters: Chapter[];
  keys: Key[];
  stops: Stop[];
  panels: PanelCfg[];
  words: WordCfg[];
  /** 'camera': the world is the side of the horizon the camera is on; otherwise fixed */
  worldRule: 'camera' | World;
  /** scalar channels keyed in vh: the light/dark split along the horizon, the horizon line, a fog distance scale,
      and the surface's reflection of the Design panels (lib/three/mirror.ts) */
  tracks: { split: Track; line: Track; fog: Track; mirror: Track };
  /** where the progress hairline turns from light to dark (vh) */
  divide: number;
  fly: { home?: number; design?: number; code?: number; contact: number };
  font: string;
}

export interface FlightProject {
  slug: string;
  href: string;
  title: string;
  year: number;
  role: string;
  world: World;
  both: boolean;
  stack: string[];
  cover?: TexRef;
  full?: TexRef;
  second?: TexRef;
  snippet?: { file: string; title: string; lines: [string, string][][] };
}

export const NAME_POS: Vec = [0, 30, 0];
export const FOV = 35;
const UI = { w: 6.4, h: 4 }; // Design panels, 16:10
const UI_C = { w: 5.6, h: 3.5 }; // Code column panels, 16:10
const CODE = { w: 3.9, h: 3.5 };
const DESIGN_TITLE: Vec = [0, 24.5, -30];

/** the stops a world shows: its primaries in order, then the twins of projects whose primary is the other world */
export function worldStops(projects: FlightProject[], world: World) {
  const primary = projects.filter((p) => p.world === world).map((p) => ({ p, twin: false }));
  const twins = projects.filter((p) => p.both && p.world !== world).map((p) => ({ p, twin: true }));
  return [...primary, ...twins];
}
export const stopId = (slug: string, twin: boolean) => `${twin ? 't' : 'p'}-${slug}`;

export function buildFlight(projects: FlightProject[], mode: Mode, font: string): FlightConfig {
  const chapters: Chapter[] = [];
  const keys: Key[] = [];
  const stops: Stop[] = [];
  const panels: PanelCfg[] = [];
  const words: WordCfg[] = [];
  const tracks: FlightConfig['tracks'] = { split: [[0, 0]], line: [[0, 0]], fog: [[0, 1]], mirror: [[0, 0]] };
  const fly: FlightConfig['fly'] = { contact: 0 };
  let at = 0;
  let divide = 0;
  const chapter = (id: Chapter['id'], len: number, world: World) => {
    chapters.push({ id, start: at, len, world });
    const c = at;
    at += len;
    return c;
  };
  const design = mode !== 'code' ? worldStops(projects, 'design') : [];
  const code = mode !== 'design' ? worldStops(projects, 'code') : [];

  /* ── 0 Arrival and 1 Through the name (home only: /design opens on its title, like /code) ── */
  if (mode === 'home') {
    chapter('arrival', 100, 'design');
    keys.push({ at: 0, frame: 'name', cam: [0, 1.4, 24], look: [0, 3.4, 0], ease: 'sine' });
    keys.push({ at: 100, frame: 'name', cam: [0, 0.9, 15.5], look: [0, 1.7, 0], ease: 'in' });
    stops.push({ id: 'arrival', at: 0, kind: 'arrival', world: 'design', label: 'Escueta' });
    // on home the wordmark flies back to the name instead of reloading the page
    if (mode === 'home') fly.home = 0;
    const c1 = chapter('through', 120, 'design');
    keys.push({ at: c1 + 72, frame: 'u', cam: [0, 0, 2.6], look: [0, 0, -12], ease: 'linear' });
    keys.push({ at: c1 + 120, frame: 'u', cam: [0, -0.15, -6], look: [0, -1.2, -26], ease: 'out' });
    words.push({ id: 'name', text: 'ESCUETA', pos: NAME_POS, size: 5.6, world: 'design', part: [c1 + 10, c1 + 100] });
  }

  /* ── 2 Design: a loose, descending S-curve, alternating sides ── */
  if (design.length) {
    const c2 = chapter('design', 80 + 90 * design.length, 'design');
    const tAt = mode === 'design' ? 0 : c2 + 32;
    words.push({ id: 'design', text: 'Design', pos: DESIGN_TITLE, size: 3, world: 'design', turn: [tAt, c2 + 82] });
    // on /design the title opens the page beside the project list, so the camera stands back and
    // to the right, setting the word left of centre and clear of the list
    if (mode === 'design') keys.push({ at: tAt, frame: 'world', cam: [1.3, 25.3, -13.5], look: [1.3, 24.6, -30], ease: 'sine' });
    else keys.push({ at: tAt, frame: 'world', cam: [0, 25.4, -16.5], look: [0, 24.6, -30], ease: 'sine' });
    stops.push({ id: 'design', at: tAt, kind: mode === 'design' ? 'arrival' : 'title', world: 'design', label: 'Design' });
    fly.design = tAt;
    keys.push({ at: c2 + 80, frame: 'world', cam: [-3, 22.6, -31], look: [1.6, 19.5, -46], ease: 'sine' });
    // the curve descends from y 18 to y 5 whatever the stop count, so no panel dips under the surface (y 0)
    const drop = design.length > 1 ? Math.min(6.5, 13 / (design.length - 1)) : 0;
    design.forEach(({ p, twin }, j) => {
      const side = j % 2 === 0 ? 1 : -1;
      const i = panels.length;
      const s = c2 + 80 + 90 * j + 45;
      const id = stopId(p.slug, twin);
      panels.push({
        id: `${id}-ui`,
        slug: p.slug,
        title: p.title,
        href: p.href,
        world: 'design',
        kind: 'ui',
        pos: [side * 3.4, 18 - drop * j, -48 - 15 * j],
        yaw: -side * 0.3,
        ...UI,
        stop: id,
        twin,
        meta: `${p.year} · ${p.role}`,
        tex: twin ? (p.second ?? p.cover) : p.cover,
        full: twin ? undefined : p.full,
      });
      keys.push({ at: s, frame: `panel:${i}`, cam: [-side * 1.1, 0.5, 11.5], look: [-side * 1.7, 0, 0], lookPhone: [0, -2.2, 0], ease: 'stop' });
      stops.push({ id, at: s, kind: 'panel', world: 'design', label: p.title, panel: i });
    });
    divide = at;
  }

  /* ── 3 The surface: level out over the horizon, then dive through it ── */
  const lastD = [...panels].reverse().find((p) => p.world === 'design');
  const PL: Vec = lastD ? lastD.pos : [0, 6, -50];
  const zc = PL[2] - 4;
  if (mode === 'home') {
    const c3 = chapter('crossing', 140, 'design');
    // level just over the water, far enough back to frame the last screen and its reflection (lib/three/mirror.ts)
    keys.push({ at: c3 + 50, frame: 'world', cam: [PL[0] * 0.25, 0.3, PL[2] + 30], look: [PL[0] * 0.6, -0.3, PL[2] - 2], ease: 'sine' });
    keys.push({ at: c3 + 92, frame: 'world', cam: [0, -0.9, PL[2] + 15], look: [0, -4.4, PL[2] - 4], ease: 'sine' });
    tracks.line.push([c3, 0], [c3 + 28, 1], [c3 + 140, 1]);
    // the reflection rises as the camera levels over the surface; it is still there just under it,
    // then dissolves to reveal the Code title it was hanging in front of
    tracks.mirror.push([c3 + 18, 0], [c3 + 48, 1], [c3 + 100, 1], [c3 + 134, 0]);
    // the fog thins while the camera holds back over the water, so the screen it frames stays crisp
    tracks.fog.push([c3 + 15, 1], [c3 + 50, 1.5], [c3 + 100, 1]);
    // the dark half begins where the camera passes y = 0 (about 2/3 of the way between the two keys)
    divide = c3 + 79;
  }

  /* ── 4 Code: a straight, evenly spaced column, each UI panel paired with its code ── */
  if (code.length) {
    const c4 = chapter('code', 80 + 90 * code.length, 'code');
    const tAt = mode === 'code' ? 0 : c4 + 36;
    if (mode === 'home') keys.push({ at: c4, frame: 'world', cam: [0, -5.8, zc + 17], look: [0, -7.6, zc], ease: 'sine' });
    keys.push({ at: tAt, frame: 'world', cam: [-0.4, -7.4, zc + 13], look: [-0.4, -7.6, zc], ease: 'sine' });
    words.push({ id: 'code', text: 'Code', pos: [-0.4, -7.6, zc], size: 3, world: 'code' });
    stops.push({ id: 'code', at: tAt, kind: mode === 'code' ? 'arrival' : 'title', world: 'code', label: 'Code' });
    fly.code = tAt;
    code.forEach(({ p, twin }, j) => {
      const y = -16 - 9 * j;
      const i = panels.length;
      const s = c4 + 80 + 90 * j + 45;
      const id = stopId(p.slug, twin);
      panels.push({
        id: `${id}-ui`,
        slug: p.slug,
        title: p.title,
        href: p.href,
        world: 'code',
        kind: 'ui',
        pos: [-2.2, y, zc],
        yaw: 0,
        ...UI_C,
        stop: id,
        twin,
        meta: `${p.year} · ${p.role}`,
        tex: twin ? (p.second ?? p.cover) : p.cover,
        full: twin ? undefined : p.full,
      });
      panels.push({
        id: `${id}-code`,
        slug: p.slug,
        title: p.title,
        href: p.href,
        world: 'code',
        kind: 'code',
        pos: [-2.2 + UI_C.w / 2 + 0.7 + CODE.w / 2, y, zc],
        yaw: 0,
        ...CODE,
        stop: id,
        twin,
        meta: p.snippet ? p.snippet.file : 'snippet coming soon',
        code: p.snippet,
        stack: p.stack,
        pair: i,
      });
      keys.push({ at: s, frame: `panel:${i}`, cam: [-0.05, 0.15, 16], look: [-0.05, 0, 0], lookPhone: [0, -1.9, 0], ease: 'stop' });
      stops.push({ id, at: s, kind: 'panel', world: 'code', label: p.title, panel: i });
    });
    if (mode === 'home') tracks.line.push([c4 + 40, 1], [c4 + 100, 0]);
  }

  /* ── 5 Overview, then contact ── */
  const top = Math.max(...panels.map((p) => p.pos[1] + p.h / 2));
  const bot = Math.min(...panels.map((p) => p.pos[1] - p.h / 2));
  const zMid = panels.reduce((a, p) => a + p.pos[2], 0) / panels.length;
  const yMid = (top + bot) / 2;
  const D = ((top - bot) / 2 / Math.tan(((FOV / 2) * Math.PI) / 180)) * 1.18;
  const cWorld: World = mode === 'design' ? 'design' : 'code';
  if (mode === 'home') {
    const c5 = chapter('overview', 160, 'code');
    keys.push({ at: c5 + 85, frame: 'world', cam: [0, yMid, zMid + D], look: [0, yMid, zMid], ease: 'sine' });
    keys.push({ at: c5 + 160, frame: 'world', cam: [-2, yMid + 4, zMid + D * 0.8], look: [-2, yMid - 6, zMid], ease: 'sine' });
    stops.push({ id: 'overview', at: c5 + 85, kind: 'overview', world: 'code', label: 'Both worlds' });
    stops.push({ id: 'contact', at: c5 + 160, kind: 'contact', world: 'code', label: 'Contact' });
    tracks.split.push([c5 + 10, 0], [c5 + 70, 1], [c5 + 105, 1], [c5 + 150, 0]);
    tracks.line.push([c5 + 20, 0], [c5 + 70, 1], [c5 + 120, 1], [c5 + 160, 0.5]);
    tracks.fog.push([c5 + 5, 1], [c5 + 75, 4.5]);
    fly.contact = c5 + 160;
  } else {
    const c5 = chapter('contact', 140, cWorld);
    const lift = mode === 'design' ? 2 : -2;
    keys.push({ at: c5 + 140, frame: 'world', cam: [mode === 'design' ? 0 : -2.2, yMid + lift, zMid + D * 1.1], look: [mode === 'design' ? 0 : -2.2, yMid, zMid], ease: 'sine' });
    stops.push({ id: 'contact', at: c5 + 140, kind: 'contact', world: cWorld, label: 'Contact' });
    tracks.fog.push([c5, 1], [c5 + 100, 2.6]);
    fly.contact = c5 + 140;
    divide = mode === 'design' ? at : 0;
  }

  return {
    mode,
    total: at,
    chapters,
    keys: keys.sort((a, b) => a.at - b.at),
    stops: stops.sort((a, b) => a.at - b.at),
    panels,
    words,
    worldRule: mode === 'home' ? 'camera' : mode,
    tracks,
    divide,
    fly,
    font,
  };
}

/* ── Small pure helpers shared by the stage and the page-transition ghost ── */
export const ease: Record<EaseName, (t: number) => number> = {
  linear: (t) => t,
  sine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  // cubic in-out: slow into a stop, a rush through the gap, slow into the next
  stop: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  in: (t) => t * t * t,
  out: (t) => 1 - Math.pow(1 - t, 3),
};

/** a channel's value at scroll position s (smoothstep between keyframes) */
export function sample(track: Track, s: number) {
  if (!track.length) return 0;
  if (s <= track[0][0]) return track[0][1];
  for (let i = 0; i < track.length - 1; i++) {
    const [a, va] = track[i];
    const [b, vb] = track[i + 1];
    if (s <= b) {
      const k = b === a ? 1 : (s - a) / (b - a);
      return va + (vb - va) * k * k * (3 - 2 * k);
    }
  }
  return track[track.length - 1][1];
}

export interface Viewport {
  w: number;
  h: number;
}
export const isPhone = (v: Viewport) => v.w <= 760;
const TAN = Math.tan(((FOV / 2) * Math.PI) / 180);
/** how far a panel stop's camera offset (length `base`) is scaled so the panel fits this viewport:
    about 82vw on phones; on desktops narrower than 16:10 the camera backs off so the card keeps its column */
export function panelFit(v: Viewport, w: number, base: number) {
  const aspect = v.w / v.h;
  if (isPhone(v)) return Math.max(1, w / (0.82 * 2 * TAN * aspect) / base);
  return Math.max(1, 1.6 / aspect);
}
/** phones: fewer lateral swings */
export const lateral = (v: Viewport) => (isPhone(v) ? 0.35 : 1);
/** where a panel sits on phones (lateral swings compressed; code panels stack in front of their UI panel's corner) */
export function panelPos(cfg: FlightConfig, i: number, v: Viewport): Vec {
  const p = cfg.panels[i];
  const L = lateral(v);
  if (p.kind === 'code' && p.pair !== undefined && isPhone(v)) {
    const ui = panelPos(cfg, p.pair, v);
    const u = cfg.panels[p.pair];
    return [ui[0] + u.w * 0.28, ui[1] - u.h * 0.42, ui[2] + 0.8];
  }
  return [p.pos[0] * L, p.pos[1], p.pos[2]];
}
