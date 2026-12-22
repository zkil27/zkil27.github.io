/**
 * The field at rest is an exact lattice, so it tiles: one 12 × 20 tile (two brick rows) as SVG.
 * Used for the static fallback (reduced motion, no WebGL) and the downloadable brand tiles.
 */
import { SIG } from './params';
import { HEX } from '../palette';

export type Ground = 'paper' | 'ink' | 'transparent';

/** `dark` picks the ink-ground colours for a transparent tile */
export function restTileSVG({ ground = 'paper', alpha, dark }: { ground?: Ground; alpha?: number; dark?: boolean } = {}) {
  const { sx, sy, unit } = SIG;
  const onInk = ground === 'ink' || (ground === 'transparent' && !!dark);
  const fill = onInk ? HEX.fgC : HEX.fgD;
  const a = alpha ?? (onInk ? SIG.restInk : SIG.restPaper);
  const h = unit / 2;
  const sq = (cx: number, cy: number) => `<rect x="${cx - h}" y="${cy - h}" width="${unit}" height="${unit}"/>`;
  const bg = ground === 'transparent' ? '' : `<rect width="${sx}" height="${sy * 2}" fill="${onInk ? HEX.bgC : HEX.bgD}"/>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${sx}" height="${sy * 2}" viewBox="0 0 ${sx} ${sy * 2}">` +
    bg +
    `<g fill="${fill}" fill-opacity="${a}">${sq(sx / 2, sy / 2)}${sq(0, sy * 1.5)}${sq(sx, sy * 1.5)}</g></svg>`
  );
}

export const svgDataUri = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
