/**
 * The wordmark ("Escueta" and its round lavender dot) drawn onto a 2D canvas over the light, in
 * design px, plus the profile-photo mock the lab shows on social banners. Shared by the lab and
 * the export page, so a preview and its PNG match.
 */
import { HEX } from '../palette';
import type { FramePreset } from './params';

export const FONT = "'Inter Tight Variable', 'Inter Tight', system-ui, sans-serif";
const WORD = 'Escueta';

/** the wordmark's layout in design px: text box, baseline and dot */
export function markLayout(ctx: CanvasRenderingContext2D, fr: FramePreset) {
  if (!fr.mark) return null;
  const { size, x, y, align } = fr.mark;
  ctx.font = `620 ${size}px ${FONT}`;
  (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${-0.05 * size}px`;
  const tw = ctx.measureText(WORD).width;
  const dotR = 0.165 * size;
  const gap = 0.14 * size;
  const total = tw + gap + dotR * 2;
  const x0 = align === 'r' ? x - total : x;
  return { size, x0, y, tw, dotR, gap, total, rect: [x0, y - size * 0.76, total, size * 0.8] as [number, number, number, number] };
}

export function drawMark(ctx: CanvasRenderingContext2D, fr: FramePreset, scale: number) {
  ctx.save();
  ctx.scale(scale, scale);
  const m = markLayout(ctx, fr);
  if (!m) {
    ctx.restore();
    return;
  }
  ctx.fillStyle = HEX.fgC;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillText(WORD, m.x0, m.y);
  ctx.fillStyle = HEX.lav;
  ctx.beginPath();
  ctx.arc(m.x0 + m.tw + m.gap + m.dotR, m.y - m.dotR, m.dotR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawAvatar(ctx: CanvasRenderingContext2D, fr: FramePreset, scale: number) {
  if (!fr.avatar) return;
  const { cx, cy, r } = fr.avatar;
  ctx.save();
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(7,7,8,0.55)';
  ctx.fill();
  ctx.setLineDash([6, 6]);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(236,234,230,0.45)';
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(236,234,230,0.6)';
  ctx.font = `500 15px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('Profile photo', cx, cy - r * 0.35);
  ctx.restore();
}
