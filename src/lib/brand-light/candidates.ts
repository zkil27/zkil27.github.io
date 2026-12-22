/**
 * The five brand-light candidates. Each is one `vec3 shade(vec2 px)` on the shared prelude;
 * every mark stays on the signature's brick lattice and keeps its loose-square rule.
 */
import { PRELUDE } from './light.glsl';
import type { StyleId } from './params';

/** the resting mark on ink: a light square at a whisper of alpha, like the site field */
const REST = /* glsl */ `
vec3 markCol(float L) { return mix(uFg, ramp(0.35 + 0.65 * L), smoothstep(0.02, 0.3, L)); }
float markA(float L) { return mix(0.05, 1.0, smoothstep(0.03, 0.6, L)); }
`;

const HALFTONE = /* glsl */ `
${REST}
vec3 shade(vec2 px) {
  vec3 col = groundAt(lightAt(px));
  float aa = aaw();
  float row0 = floor(px.y / SY);
  for (int dj = -1; dj <= 1; dj++) {
    float j = row0 + float(dj);
    float col0 = cellCol0(px, j);
    for (int di = -1; di <= 1; di++) {
      float i = col0 + float(di);
      vec2 id = vec2(i, j);
      vec2 c = cellC(i, j);
      float L = lightAt(c);
      float pulse;
      vec4 lo = loose(id, c, pulse);
      float side = mix(UNIT, uP.x, smoothstep(0.0, 1.0, L)) * (1.0 + 0.4 * pulse);
      vec2 d = rot(px - (c + lo.yz), lo.w);
      float cov = 1.0 - smoothstep(-aa, aa, boxSd(d, vec2(side * 0.5)));
      if (cov <= 0.0) continue;
      vec3 mc = mix(markCol(L), uC2, lo.x * 0.85);
      float a = max(markA(L), lo.x * 0.8);
      col = mix(col, mc, cov * clamp(a * uK, 0.0, 1.0));
    }
  }
  return col;
}
`;

const STREAK = /* glsl */ `
${REST}
vec3 shade(vec2 px) {
  vec3 col = groundAt(lightAt(px));
  float aa = aaw();
  float row0 = floor(px.y / SY);
  for (int dj = -2; dj <= 2; dj++) {
    float j = row0 + float(dj);
    float col0 = cellCol0(px, j);
    for (int di = -2; di <= 2; di++) {
      float i = col0 + float(di);
      vec2 id = vec2(i, j);
      vec2 c = cellC(i, j);
      float L = lightAt(c);
      float pulse;
      vec4 lo = loose(id, c, pulse);
      // the flow: a slow field of angles around the beam's diagonal
      float th = -0.55 + (vn(c * 0.0035 + vec2(uT * 0.03, -uT * 0.02)) - 0.5) * 2.6 + (vn(c * 0.011 + 7.0) - 0.5) * 0.5;
      float len = UNIT + uP.x * SX * smoothstep(0.08, 0.9, L) + lo.x * 10.0;
      vec2 d = rot(px - (c + lo.yz), th + lo.w);
      float hw = UNIT * 0.5 * (1.0 + 0.3 * L) * (1.0 + 0.4 * pulse);
      float cov = 1.0 - smoothstep(-aa, aa, boxSd(d, vec2(len * 0.5, hw)));
      if (cov <= 0.0) continue;
      // a comet: bright head, fading tail, so the flow has a direction
      float k = clamp(d.x / max(len, 0.001) + 0.5, 0.0, 1.0);
      float tail = mix(0.3, 1.0, k * k);
      vec3 mc = mix(markCol(L), uC2, lo.x * 0.85);
      float a = max(markA(L) * mix(1.0, tail, smoothstep(0.1, 0.5, L)), lo.x * 0.8);
      col = mix(col, mc, cov * clamp(a * uK, 0.0, 1.0));
    }
  }
  return col;
}
`;

const DITHER = /* glsl */ `
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
vec3 shade(vec2 px) {
  vec3 col = groundAt(lightAt(px) * 0.6);
  float aa = aaw();
  float row0 = floor(px.y / SY);
  for (int dj = -1; dj <= 1; dj++) {
    float j = row0 + float(dj);
    float col0 = cellCol0(px, j);
    for (int di = -1; di <= 1; di++) {
      float i = col0 + float(di);
      vec2 id = vec2(i, j);
      vec2 c = cellC(i, j);
      float L = lightAt(c);
      float pulse;
      vec4 lo = loose(id, c, pulse);
      float on = step(bayer4(id) + 0.03, L * uP.y);
      float side = mix(UNIT, uP.x, on) * (1.0 + 0.4 * pulse);
      vec2 d = rot(px - (c + lo.yz), lo.w);
      float cov = 1.0 - smoothstep(-aa, aa, boxSd(d, vec2(side * 0.5)));
      if (cov <= 0.0) continue;
      // two tones only: lavender, and lavender-white in the core
      vec3 lit = mix(uC2, uC3, step(0.78, L));
      vec3 mc = mix(mix(uFg, lit, on), uC2, lo.x * 0.85);
      float a = max(mix(0.05, 1.0, on), lo.x * 0.8);
      col = mix(col, mc, cov * clamp(a * uK, 0.0, 1.0));
    }
  }
  return col;
}
`;

const WOVEN = /* glsl */ `
vec3 shade(vec2 px) {
  float L = lightAt(px);
  // the weave: each lattice cell split in two ribs, alternating over and under
  vec2 cs = vec2(SX, SY) * 0.5 * uP.x;
  vec2 g = px / cs;
  vec2 gi = floor(g);
  vec2 f = fract(g);
  float horiz = step(mod(gi.x + gi.y, 2.0), 0.5);
  float across = mix(f.x, f.y, horiz);
  float alongc = mix(f.y, f.x, horiz);
  float rib = pow(sin(3.14159 * across), 0.6);
  float gap = smoothstep(0.0, 0.14, across) * smoothstep(1.0, 0.86, across);
  float dip = 0.72 + 0.28 * sin(3.14159 * alongc);
  float fib = vn(px * mix(vec2(1.3, 0.12), vec2(0.12, 1.3), horiz) + gi * 7.0);
  float lum = L * (0.3 + 0.8 * rib * gap * dip) * (0.82 + 0.36 * fib);
  vec3 col = mix(groundAt(L), ramp(lum), clamp(uK * (0.35 + 0.65 * smoothstep(0.0, 0.4, L)), 0.0, 1.0));
  // the signature squares surface only when knocked loose
  float aa = aaw();
  float row0 = floor(px.y / SY);
  for (int dj = -1; dj <= 1; dj++) {
    float j = row0 + float(dj);
    float col0 = cellCol0(px, j);
    for (int di = -1; di <= 1; di++) {
      float i = col0 + float(di);
      vec2 id = vec2(i, j);
      vec2 c = cellC(i, j);
      float pulse;
      vec4 lo = loose(id, c, pulse);
      float k = max(lo.x, pulse);
      if (k <= 0.001) continue;
      vec2 d = rot(px - (c + lo.yz), lo.w);
      float cov = 1.0 - smoothstep(-aa, aa, boxSd(d, vec2(UNIT * 0.5 * (1.0 + 0.4 * pulse))));
      col = mix(col, uC3, cov * k * 0.9);
    }
  }
  return col;
}
`;

const PHOSPHOR = /* glsl */ `
float rrect(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
vec3 shade(vec2 px0) {
  // the TV glass: the picture bulges (corners sample inward), the casing frames it
  vec2 uv = px0 / uView;
  vec2 dd = (uv - 0.5) * 2.0;
  float r2 = dot(dd, dd);
  vec2 px = (0.5 + (uv - 0.5) * (1.0 - 0.07 * uP.y * r2)) * uView;
  float m = min(uView.x, uView.y);
  float inset = 0.035 * m;
  float edge = rrect(px0 - uView * 0.5, uView * 0.5 - inset, 0.07 * m);
  vec3 casing = uC0 * 0.6;
  if (edge > 0.0) return casing;
  float L = lightAt(px);
  vec3 col = mix(uC0 * 1.25, ramp(0.2 + L * 0.45), clamp(uHaze * L, 0.0, 1.0));
  float aa = aaw();
  float glow = 0.0;
  float row0 = floor(px.y / SY);
  for (int dj = -1; dj <= 1; dj++) {
    float j = row0 + float(dj);
    float col0 = cellCol0(px, j);
    for (int di = -1; di <= 1; di++) {
      float i = col0 + float(di);
      vec2 id = vec2(i, j);
      vec2 c = cellC(i, j);
      float Lc = lightAt(c);
      float pulse;
      vec4 lo = loose(id, c, pulse);
      vec2 d = rot(px - (c + lo.yz), lo.w);
      float e = max(Lc, lo.x);
      glow += exp(-dot(d, d) / (uP.x * uP.x)) * e;
      float side = UNIT * (1.15 + 0.35 * Lc) * (1.0 + 0.4 * pulse);
      float cov = 1.0 - smoothstep(-aa, aa, boxSd(d, vec2(side * 0.5)));
      if (cov <= 0.0) continue;
      vec3 mc = mix(mix(uFg, ramp(0.45 + 0.55 * Lc), smoothstep(0.02, 0.3, Lc)), uC3, lo.x * 0.7);
      float a = max(mix(0.07, 1.0, smoothstep(0.02, 0.45, Lc)), lo.x * 0.9);
      col = mix(col, mc, cov * clamp(a * uK, 0.0, 1.0));
    }
  }
  col += uC2 * glow * 0.5 * uK;
  // the glass darkens toward its rounded edge
  float vig = smoothstep(-0.12 * m, 0.0, edge);
  col = mix(col, casing, vig * 0.85);
  return col;
}
`;

const BODIES: Record<StyleId, string> = {
  halftone: HALFTONE,
  streak: STREAK,
  dither: DITHER,
  woven: WOVEN,
  phosphor: PHOSPHOR,
};

export function fragmentFor(id: StyleId) {
  return `${PRELUDE}
${BODIES[id]}
void main() {
  vec2 px = dpx();
  vec3 col = grainy(shade(px), px);
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
}
