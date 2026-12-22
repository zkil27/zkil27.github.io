/**
 * Canvas textures drawn on the client:
 *  - placeholder screens until John adds screenshots: the project name in Inter Tight, the year
 *    and role, a soft gradient in the world's colours and a small lavender "placeholder" tag
 *    (the DOM twin is .shot--ph in global.css, so a case hero matches the panel it grew from);
 *  - code panels: a real repo snippet, Shiki-highlighted at build time, drawn line by line so
 *    the shader can type it on (or, with no snippet yet, the project's stack, tagged placeholder);
 *  - the soft contact shadow under light-world panels.
 */
import * as THREE from 'three';
import { HEX } from './worlds';
import type { PanelCfg } from '../../data/flight';

const SANS = '"Inter Tight Variable", "Inter Tight", system-ui, sans-serif';
const MONO = 'ui-monospace, "SF Mono", "Cascadia Code", Consolas, monospace';
export const CODE_BG = '#141418';

let fontsReady: Promise<unknown> | null = null;
export const ensureFonts = () =>
  (fontsReady ??= Promise.all([document.fonts.load(`600 120px ${SANS}`), document.fonts.load(`500 32px ${SANS}`)]).catch(() => {}));

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
}
function toTexture(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function pill(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number) {
  g.font = `600 ${size}px ${SANS}`;
  const w = g.measureText(text).width + size * 1.6;
  const h = size * 1.9;
  g.fillStyle = HEX.lav;
  g.beginPath();
  g.roundRect(x - w, y, w, h, h / 2);
  g.fill();
  g.fillStyle = HEX.fgD;
  g.textBaseline = 'middle';
  g.fillText(text, x - w + size * 0.8, y + h / 2 + 1);
}

export interface Drawn {
  tex: THREE.CanvasTexture;
  canvas: HTMLCanvasElement;
}

/** a placeholder screen, 16:10 (or the given ratio) */
export function placeholderScreen(title: string, meta: string, world: 'design' | 'code', ratio = 1.6): Drawn {
  const W = 1600;
  const H = Math.round(W / ratio);
  const [c, g] = canvas(W, H);
  const dark = world === 'code';
  const bg = dark ? HEX.bgC : HEX.bgD;
  const fg = dark ? HEX.fgC : HEX.fgD;
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, dark ? '#17171b' : '#e6e3dc');
  grad.addColorStop(1, dark ? '#211c30' : '#dcd4f2');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  const pad = Math.round(W * 0.045);
  g.fillStyle = fg;
  g.textBaseline = 'alphabetic';
  let size = 150;
  g.font = `600 ${size}px ${SANS}`;
  (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${-size * 0.05}px`;
  while (g.measureText(title).width > W - pad * 2 && size > 60) {
    size -= 6;
    g.font = `600 ${size}px ${SANS}`;
  }
  g.fillText(title, pad, H - pad - 64);
  (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
  g.font = `500 32px ${SANS}`;
  g.fillStyle = dark ? '#9a978f' : '#5e5c58';
  g.fillText(meta.length > 80 ? `${meta.slice(0, 78)}…` : meta, pad, H - pad);
  pill(g, 'placeholder', W - pad, pad, 26);
  return { tex: toTexture(c), canvas: c };
}

export interface CodeDrawn extends Drawn {
  /** typing layout in uv: top of the first line, line height, line count, left and right of the text */
  type: THREE.Vector4;
  typeX: THREE.Vector2;
}

/** a code panel: file path, then the highlighted lines */
export function codePanel(p: PanelCfg): CodeDrawn {
  const W = 1024;
  const H = Math.round((W * p.h) / p.w);
  const [c, g] = canvas(W, H);
  g.fillStyle = CODE_BG;
  g.fillRect(0, 0, W, H);
  const pad = 52;
  // header: the file it came from (small label in Inter Tight, never mono)
  g.font = `500 22px ${SANS}`;
  g.fillStyle = '#9a978f';
  g.textBaseline = 'middle';
  g.fillText(p.code ? `${p.code.file}` : `${p.slug} · stack`, pad, 54);
  g.fillStyle = 'rgba(236,234,230,.12)';
  g.fillRect(0, 96, W, 2);
  let lines: [string, string][][];
  if (p.code) lines = p.code.lines;
  else {
    pill(g, 'snippet coming soon', W - pad, 34, 18);
    lines = [
      [['// the repo is private; the stack, from the case study', '#9a978f']],
      [
        ['const ', '#f97583'],
        ['stack', '#79b8ff'],
        [' = [', '#eceae6'],
      ],
      ...(p.stack ?? []).map((s): [string, string][] => [
        ['  ', '#eceae6'],
        [`'${s}'`, '#9ecbff'],
        [',', '#eceae6'],
      ]),
      [['];', '#eceae6']],
    ];
  }
  const top = 128;
  const n = Math.max(lines.length, 12);
  const lh = Math.min(40, Math.floor((H - top - 40) / n));
  const fs = Math.round(lh * 0.58);
  g.font = `400 ${fs}px ${MONO}`;
  g.textBaseline = 'middle';
  let maxX = pad;
  lines.forEach((line, i) => {
    let x = pad;
    const y = top + lh * i + lh / 2;
    for (const [text, color] of line) {
      g.fillStyle = color;
      g.fillText(text, x, y);
      x += g.measureText(text).width;
    }
    maxX = Math.max(maxX, Math.min(W - pad / 2, x));
  });
  // long lines fade out at the right edge
  const fade = g.createLinearGradient(W - 90, 0, W, 0);
  fade.addColorStop(0, 'rgba(20,20,24,0)');
  fade.addColorStop(1, CODE_BG);
  g.fillStyle = fade;
  g.fillRect(W - 90, 100, 90, H - 100);
  return {
    tex: toTexture(c),
    canvas: c,
    type: new THREE.Vector4(1, top / H, lh / H, lines.length),
    typeX: new THREE.Vector2(pad / W, maxX / W),
  };
}

let shadow: THREE.CanvasTexture | null = null;
/** a pre-blurred radial contact shadow, shared by every light-world panel */
export function shadowTexture() {
  if (shadow) return shadow;
  // a circle; the floor quad it sits on is wide and shallow, which stretches it into an ellipse
  const [c, g] = canvas(128, 128);
  const r = g.createRadialGradient(64, 64, 2, 64, 64, 62);
  r.addColorStop(0, 'rgba(20,20,22,0.55)');
  r.addColorStop(0.45, 'rgba(20,20,22,0.22)');
  r.addColorStop(1, 'rgba(20,20,22,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  shadow = toTexture(c);
  return shadow;
}
export function releaseShadow() {
  shadow?.dispose();
  shadow = null;
}
