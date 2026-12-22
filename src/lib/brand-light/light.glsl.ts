/**
 * The shared prelude for every brand-light candidate: uniforms, noise, the colour ramp, the
 * light field, the signature's loose-square rule, and grain.
 *
 * Units are design px (y down): the frame's own size, e.g. 1584 × 396 for the LinkedIn banner.
 * uDpr maps them to device pixels, so a thumbnail and the full export show the same picture.
 */
import { LATTICE } from './params';

const f = (n: number) => n.toFixed(4);

export const PRELUDE = /* glsl */ `
precision highp float;
uniform vec2 uView;
uniform float uDpr;
uniform float uT;
uniform float uClock;
uniform sampler2D uE;
uniform vec2 uGrid;
uniform float uK;
uniform float uSize;
uniform float uContrast;
uniform float uGrain;
uniform float uHaze;
uniform vec2 uLight;
uniform vec4 uCalm;
uniform vec2 uP;
uniform vec3 uC0;
uniform vec3 uC1;
uniform vec3 uC2;
uniform vec3 uC3;
uniform vec3 uFg;

const float SX = ${f(LATTICE.sx)};
const float SY = ${f(LATTICE.sy)};
const float UNIT = ${f(LATTICE.unit)};
const float CELL = ${f(LATTICE.cell)};

float hh(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vn(vec2 p) {
  vec2 i = floor(p);
  vec2 u = fract(p);
  u = u * u * (3.0 - 2.0 * u);
  return mix(mix(hh(i), hh(i + vec2(1.0, 0.0)), u.x), mix(hh(i + vec2(0.0, 1.0)), hh(i + 1.0), u.x), u.y);
}
vec2 rot(vec2 d, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(c * d.x + s * d.y, -s * d.x + c * d.y);
}
float boxSd(vec2 d, vec2 h) {
  vec2 q = abs(d) - h;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
}
/** the fragment in design px, y down */
vec2 dpx() {
  vec2 p = gl_FragCoord.xy / uDpr;
  return vec2(p.x, uView.y - p.y);
}
float aaw() { return 0.7 / uDpr; }

/** ink → deep violet → lavender → lavender-white */
vec3 ramp(float x) {
  x = clamp(x, 0.0, 1.0);
  vec3 c = mix(uC0, uC1, smoothstep(0.0, 0.32, x));
  c = mix(c, uC2, smoothstep(0.28, 0.74, x));
  return mix(c, uC3, smoothstep(0.74, 1.0, x));
}

/** the light dims under the wordmark so the type keeps its contrast */
float calmAt(vec2 c) {
  if (uCalm.z <= 0.0) return 1.0;
  vec2 d = max(max(uCalm.xy - c, c - (uCalm.xy + uCalm.zw)), 0.0);
  return mix(0.14, 1.0, smoothstep(0.0, 0.2 * uView.y, length(d)));
}

/**
 * One slow light: a soft diagonal beam that bends on low-frequency noise, and two wide lobes
 * drifting around it. Periods are 20s and up; nothing in it is fast. Returns 0..1.
 */
float lightAt(vec2 px) {
  float H = uView.y;
  float asp = uView.x / H;
  vec2 q = px / H;
  vec2 L0 = uLight * vec2(asp, 1.0);
  float s = uSize;
  float t = uT;
  vec2 dir = normalize(vec2(1.0, -0.62));
  vec2 nrm = vec2(-dir.y, dir.x);
  vec2 r = q - L0;
  float along = dot(r, dir);
  float bend = (vn(vec2(along * 0.9 + t * 0.021, 3.1)) - 0.5) * 0.7;
  float d = dot(r, nrm) + bend + 0.12 * sin(t * 0.043);
  float beam = exp(-d * d / (0.05 * s * s)) * exp(-along * along / (1.2 * s * s + 0.25 * asp));
  vec2 c1 = L0 + vec2(0.35 * sin(t * 0.031), 0.18 * cos(t * 0.027)) * s;
  vec2 c2 = L0 + vec2(-0.55 + 0.25 * cos(t * 0.023), 0.3 + 0.12 * sin(t * 0.037)) * s;
  vec2 e1 = (q - c1) * vec2(0.75, 1.0);
  vec2 e2 = (q - c2) * vec2(0.9, 1.0);
  float l1 = exp(-dot(e1, e1) / (0.1 * s * s));
  float l2 = 0.55 * exp(-dot(e2, e2) / (0.07 * s * s));
  float L = 1.0 - (1.0 - 0.9 * beam) * (1.0 - l1) * (1.0 - l2);
  L *= 0.82 + 0.36 * vn(q * vec2(2.2, 3.4) + vec2(t * 0.04, -t * 0.03));
  L = pow(clamp(L, 0.0, 1.0), uContrast);
  return L * calmAt(px);
}

/** the ink ground with a faint glow of the light in it */
vec3 groundAt(float L) {
  return mix(uC0, ramp(0.2 + L * 0.45), clamp(uHaze * L, 0.0, 1.0));
}

/**
 * The signature's rule, unchanged: the energy at a square's centre knocks it loose past its own
 * hashed threshold, and it clicks home as the energy decays. Returns (loose, offX, offY, turn);
 * pulse is the click's scale bump.
 */
vec4 loose(vec2 id, vec2 c, out float pulse) {
  float E = texture2D(uE, c / (uGrid * CELL)).r;
  float thr = 0.15 + 0.5 * hh(id);
  float q = smoothstep(thr, thr + 0.25, E);
  pulse = smoothstep(thr - 0.08, thr - 0.03, E) * (1.0 - smoothstep(thr - 0.03, thr, E));
  vec2 o = vec2(hh(id + vec2(17.3, 5.1)) * 2.0 - 1.0, hh(id + vec2(3.7, 41.9)) * 2.0 - 1.0) * vec2(7.0, 5.0) * q;
  float ang = (hh(id + vec2(29.1, 13.7)) * 2.0 - 1.0) * 0.8 * q;
  return vec4(q, o, ang);
}

/** the brick lattice: centre of cell (i, j) */
vec2 cellC(float i, float j) {
  float off = mod(j, 2.0) * 0.5 * SX;
  return vec2(i * SX + off + SX * 0.5, j * SY + SY * 0.5);
}
float cellCol0(vec2 px, float j) {
  return floor((px.x - mod(j, 2.0) * 0.5 * SX) / SX);
}

/** grain that only moves while the clock moves (held still for stills and reduced motion) */
vec3 grainy(vec3 col, vec2 px) {
  float g = hh(floor(px * uDpr) + floor(uClock * 12.0) * vec2(17.1, 9.7)) - 0.5;
  return col + g * uGrain * 0.085;
}
`;
