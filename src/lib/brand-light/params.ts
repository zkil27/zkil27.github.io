/**
 * Brand light: a slow lavender light drawn only by the signature lattice (the "Full stop · Snap"
 * squares). This is the loud version, for banners, posts and social images. The site keeps the
 * quiet field. Five candidate renderings share one light field and one colour ramp; the lab
 * (/brand/lab) compares them.
 */
import { SIG } from '../signature/params';

/** ink to lavender-white. One hue only: the ramp never leaves lavender's family. */
export const RAMP = ['#0b0b0d', '#2a2140', '#b79cff', '#ede6ff'] as const;

/** the lattice is the signature's lattice, the unit is the signature's square */
export const LATTICE = { sx: SIG.sx, sy: SIG.sy, unit: SIG.unit, cell: SIG.cell };

export type StyleId = 'halftone' | 'streak' | 'dither' | 'woven' | 'phosphor';

export interface Knob {
  key: 'p0' | 'p1';
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
}

export interface StyleDef {
  id: StyleId;
  name: string;
  /** one line: what the mark does */
  rule: string;
  knobs: Knob[];
}

export const STYLES: StyleDef[] = [
  {
    id: 'halftone',
    name: 'Halftone light',
    rule: 'The squares grow and brighten where the light falls. In the dark they are the resting field.',
    knobs: [{ key: 'p0', label: 'Largest square', min: 3, max: 10, step: 0.1, value: 8 }],
  },
  {
    id: 'streak',
    name: 'Streak flow',
    rule: 'In the light, squares stretch into short streaks along a slow flow, like a long exposure.',
    knobs: [{ key: 'p0', label: 'Streak length', min: 0.4, max: 2.5, step: 0.05, value: 1.8 }],
  },
  {
    id: 'dither',
    name: 'Dithered bloom',
    rule: 'Every square is on or off. A 4×4 ordered dither turns the light into lit squares.',
    knobs: [
      { key: 'p0', label: 'Lit square', min: 2.5, max: 8, step: 0.1, value: 4.5 },
      { key: 'p1', label: 'Threshold', min: 0.5, max: 1.6, step: 0.01, value: 1 },
    ],
  },
  {
    id: 'woven',
    name: 'Woven screen',
    rule: 'An over-and-under weave cut on the lattice, with the light seen through it and grain on top.',
    knobs: [{ key: 'p0', label: 'Weave pitch', min: 0.5, max: 2, step: 0.05, value: 1 }],
  },
  {
    id: 'phosphor',
    name: 'Phosphor',
    rule: 'Each square is a lavender phosphor with a soft glow, seen through the site’s TV glass.',
    knobs: [
      { key: 'p0', label: 'Glow radius', min: 1, max: 8, step: 0.1, value: 4 },
      { key: 'p1', label: 'Glass warp', min: 0, max: 2, step: 0.05, value: 1 },
    ],
  },
];

/** shared controls; `speed` scales the light's clock, the rest are uniforms */
export const SHARED = {
  strength: { label: 'Strength', min: 0.3, max: 1.6, step: 0.01, value: 1 },
  size: { label: 'Light size', min: 0.5, max: 2, step: 0.01, value: 1 },
  speed: { label: 'Light speed', min: 0, max: 3, step: 0.05, value: 1 },
  contrast: { label: 'Contrast', min: 0.6, max: 2.5, step: 0.01, value: 1.3 },
  haze: { label: 'Haze', min: 0, max: 1, step: 0.01, value: 0.35 },
  grain: { label: 'Grain', min: 0, max: 1, step: 0.01, value: 0.35 },
  lightX: { label: 'Light position', min: 0, max: 1, step: 0.01, value: -1 },
};
export type SharedKey = keyof typeof SHARED;

/** where the wordmark sits per frame, in design px; the light defaults away from it */
export interface FramePreset {
  id: string;
  label: string;
  w: number;
  h: number;
  /** font size, and the anchor: 'r' right-aligned at x, 'l' left-aligned at x; y is the baseline */
  mark: { size: number; x: number; y: number; align: 'l' | 'r' } | null;
  light: [number, number];
  /** the light is measured in frame heights, so tall frames need it smaller to keep ink around it */
  lightScale: number;
  /** LinkedIn's profile photo covers the lower left of the banner */
  avatar?: { cx: number; cy: number; r: number };
}

export const FRAMES: FramePreset[] = [
  {
    id: 'linkedin',
    label: 'LinkedIn banner',
    w: 1584,
    h: 396,
    mark: { size: 104, x: 1584 - 132, y: 236, align: 'r' },
    light: [0.36, 0.42],
    lightScale: 1,
    avatar: { cx: 200, cy: 396, r: 152 },
  },
  { id: 'post', label: 'Post 1:1', w: 1200, h: 1200, mark: { size: 156, x: 96, y: 1200 - 120, align: 'l' }, light: [0.6, 0.36], lightScale: 0.55 },
  { id: 'og', label: 'OG image', w: 1200, h: 630, mark: { size: 132, x: 88, y: 630 - 96, align: 'l' }, light: [0.64, 0.4], lightScale: 0.78 },
  {
    id: 'x-header',
    label: 'X header',
    w: 1500,
    h: 500,
    mark: { size: 112, x: 1500 - 120, y: 292, align: 'r' },
    light: [0.36, 0.42],
    lightScale: 1,
    avatar: { cx: 160, cy: 500, r: 134 },
  },
  { id: 'github-social', label: 'GitHub social', w: 1280, h: 640, mark: { size: 128, x: 88, y: 640 - 96, align: 'l' }, light: [0.64, 0.4], lightScale: 0.78 },
  { id: 'wallpaper', label: 'Wallpaper', w: 2560, h: 1440, mark: null, light: [0.58, 0.44], lightScale: 0.62 },
];

/** the chosen direction (2026-12-03) */
export const BRAND_STYLE: StyleId = 'streak';
