/**
 * GLSL for the signature field, shared by the flight background (worlds.ts, via three) and the
 * raw WebGL layer (layer.ts). Stateless per pixel: each square's loose amount comes from the
 * energy texture at its lattice centre and its own hashed threshold, so squares snap home one
 * by one as the energy decays, and the "click" is a short scale bump just below the threshold.
 *
 * With SIG.light on, the field also carries the brand light, Streak flow (sigLight below).
 *
 * sigField(px, w) takes CSS px (y down) and the local world (0 paper, 1 ink) and returns
 * vec2(alpha, tint): the square's coverage times its alpha, and how far it leans to lavender.
 */
import { SIG } from './params';

const f = (n: number) => n.toFixed(4);

export const SIG_GLSL = /* glsl */ `
uniform sampler2D uSigE;
uniform vec2 uSigView;
uniform vec2 uSigGrid;
uniform float uSigDpr;
uniform vec4 uSigAlpha;
uniform float uSigIdle;
uniform float uSigT;
uniform vec4 uSigBreath;
uniform float uSigK;
uniform vec4 uSigCalm[8];
uniform vec4 uSigLight;
uniform vec4 uSigLightG;

float sigH(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float sigVN(vec2 p) {
  vec2 i = floor(p);
  vec2 u = fract(p);
  u = u * u * (3.0 - 2.0 * u);
  return mix(mix(sigH(i), sigH(i + vec2(1.0, 0.0)), u.x), mix(sigH(i + vec2(0.0, 1.0)), sigH(i + 1.0), u.x), u.y);
}
float sigCalm(vec2 c) {
  float k = 1.0;
  for (int n = 0; n < 8; n++) {
    vec4 r = uSigCalm[n];
    if (r.z <= 0.0) continue;
    vec2 d = max(max(r.xy - c, c - (r.xy + r.zw)), 0.0);
    k = min(k, clamp(length(d) / 24.0, 0.0, 1.0));
  }
  return k;
}
/** the fragment's CSS px position, y down */
vec2 sigPx() {
  vec2 p = gl_FragCoord.xy / uSigDpr;
  return vec2(p.x, uSigView.y - p.y);
}
/**
 * Streak flow, the brand light (uSigLight.x on): one slow lavender light drifting across the
 * viewport. In it the squares stretch along a slow flow into comet streaks and lean lavender;
 * in the dark they are the resting Snap field. Light and flow are sampled once per fragment
 * (they change over hundreds of px, so a streak keeps its shape).
 */
float sigLight(vec2 px) {
  float H = min(uSigView.x, uSigView.y);
  vec2 q = px / H;
  vec2 L0 = uSigLightG.xy * uSigView / H;
  float s = uSigLightG.z;
  float t = uSigT * uSigLightG.w;
  vec2 dir = vec2(0.8499, -0.5269);
  vec2 nrm = vec2(-dir.y, dir.x);
  vec2 r = q - L0;
  float along = dot(r, dir);
  float bend = (sigVN(vec2(along * 0.9 + t * 0.021, 3.1)) - 0.5) * 0.7;
  float d = dot(r, nrm) + bend + 0.12 * sin(t * 0.043);
  float beam = exp(-d * d / (0.05 * s * s)) * exp(-along * along / (1.2 * s * s + 0.4));
  vec2 e1 = (q - (L0 + vec2(0.35 * sin(t * 0.031), 0.18 * cos(t * 0.027)) * s)) * vec2(0.75, 1.0);
  vec2 e2 = (q - (L0 + vec2(-0.55 + 0.25 * cos(t * 0.023), 0.3 + 0.12 * sin(t * 0.037)) * s)) * vec2(0.9, 1.0);
  float L = 1.0 - (1.0 - 0.9 * beam) * (1.0 - exp(-dot(e1, e1) / (0.1 * s * s))) * (1.0 - 0.55 * exp(-dot(e2, e2) / (0.07 * s * s)));
  L *= 0.82 + 0.36 * sigVN(q * vec2(2.2, 3.4) + vec2(t * 0.04, -t * 0.03));
  return pow(clamp(L, 0.0, 1.0), 1.3);
}
float sigFlow(vec2 px) {
  float t = uSigT * uSigLightG.w;
  return -0.55 + (sigVN(px * 0.0035 + vec2(t * 0.03, -t * 0.02)) - 0.5) * 2.6 + (sigVN(px * 0.011 + 7.0) - 0.5) * 0.5;
}
vec2 sigField(vec2 px, float w) {
  const float SX = ${f(SIG.sx)};
  const float SY = ${f(SIG.sy)};
  const float HALF = ${f(SIG.unit / 2)};
  const float CELL = ${f(SIG.cell)};
  // uSigAlpha: rest paper, rest ink, loose paper, loose ink; uSigIdle multiplies the rest (idle fade)
  float rest = mix(uSigAlpha.x, uSigAlpha.y, w);
  float loose = mix(uSigAlpha.z, uSigAlpha.w, w);
  float restA = rest * uSigIdle;
  float aa = 0.7 / uSigDpr;
  float ph = uSigT / max(uSigBreath.x, 0.1);
  float breath = 0.5 - 0.5 * cos(6.2831853 * ph);
  bool lit = uSigLight.x > 0.5;
  float Lp = lit ? sigLight(px) : 0.0;
  float on = smoothstep(0.08, 0.9, Lp);
  float th = lit ? sigFlow(px) * on : 0.0;
  float lightA = mix(uSigLight.y, uSigLight.z, w) * smoothstep(0.03, 0.6, Lp);
  // half the streak length; the 5 x 3 lattice search below reaches about 13px along a streak
  float hl = HALF + 0.5 * min(uSigLight.w, 1.2) * SX * on;
  float row0 = floor(px.y / SY);
  vec2 outv = vec2(0.0);
  for (int dj = -1; dj <= 1; dj++) {
    float j = row0 + float(dj);
    float off = mod(j, 2.0) * 0.5 * SX;
    float col0 = floor((px.x - off) / SX);
    for (int di = -2; di <= 2; di++) {
      float i = col0 + float(di);
      vec2 id = vec2(i, j);
      vec2 c = vec2(i * SX + off + SX * 0.5, j * SY + SY * 0.5);
      float E = texture2D(uSigE, c / (uSigGrid * CELL)).r;
      float h1 = sigH(id);
      float h2 = sigH(id + vec2(17.3, 5.1));
      float h3 = sigH(id + vec2(3.7, 41.9));
      float h4 = sigH(id + vec2(29.1, 13.7));
      float thr = 0.15 + 0.5 * h1;
      float q = smoothstep(thr, thr + 0.25, E);
      float pulse = smoothstep(thr - 0.08, thr - 0.03, E) * (1.0 - smoothstep(thr - 0.03, thr, E));
      vec2 o = vec2(h2 * 2.0 - 1.0, h3 * 2.0 - 1.0) * vec2(${f(SIG.offX)}, ${f(SIG.offY)}) * q;
      float ang = (h4 * 2.0 - 1.0) * ${f(SIG.turn)} * q + th;
      vec2 d = px - (c + o);
      float cs = cos(ang);
      float sn = sin(ang);
      d = vec2(cs * d.x + sn * d.y, -sn * d.x + cs * d.y);
      float hx = hl + (lit ? 3.0 * q * on : 0.0);
      vec2 qd = abs(d) - vec2(hx, HALF * (1.0 + 0.3 * Lp)) * (1.0 + 0.4 * pulse);
      float sd = length(max(qd, 0.0)) + min(max(qd.x, qd.y), 0.0);
      float cov = 1.0 - smoothstep(-aa, aa, sd);
      if (cov <= 0.0) continue;
      float tint = 0.0;
      float a = 0.0;
      if (lit) {
        // a comet: bright head, fading tail, so the flow has a direction
        float k = clamp(d.x / (2.0 * hx) + 0.5, 0.0, 1.0);
        float tail = mix(1.0, mix(0.3, 1.0, k * k), on);
        // ink-violet on paper (lavender alone washes out on a light ground), lavender on ink
        tint = Lp * mix(0.5, 0.92, w);
        a = restA + lightA * tail;
      } else {
        if (uSigBreath.z > 0.5) {
          float n = sigVN(c * vec2(0.0045, 0.0065) + vec2(ph * 0.35, -ph * 0.22)) * 0.7
                  + sigVN(c * vec2(0.011, 0.013) + vec2(-ph * 0.5, ph * 0.3)) * 0.3;
          tint = smoothstep(0.45, 0.85, n) * (0.35 + 0.65 * breath) * uSigBreath.y * 2.0;
        }
        a = restA + tint * mix(0.09, 0.02, w);
      }
      if (uSigBreath.w > 0.5) tint = max(tint, 0.9 * q + 0.6 * pulse);
      tint = min(tint, 1.0);
      a += (loose - restA) * q + mix(0.03, 0.01, w) * pulse;
      a = cov * clamp(a * uSigK * sigCalm(c), 0.0, 1.0);
      if (a > outv.x) outv = vec2(a, tint);
    }
  }
  return outv;
}
`;

/** plain uniform values (three accepts arrays for vec uniforms; the raw layer reads them directly) */
export interface SigUniforms {
  [k: string]: { value: unknown };
  uSigE: { value: unknown };
  uSigView: { value: number[] };
  uSigGrid: { value: number[] };
  uSigDpr: { value: number };
  uSigAlpha: { value: number[] };
  uSigIdle: { value: number };
  uSigT: { value: number };
  uSigBreath: { value: number[] };
  uSigK: { value: number };
  uSigCalm: { value: Float32Array };
  uSigLight: { value: number[] };
  uSigLightG: { value: number[] };
}

export function createSigUniforms(): SigUniforms {
  const u: SigUniforms = {
    uSigE: { value: null },
    uSigView: { value: [1, 1] },
    uSigGrid: { value: [1, 1] },
    uSigDpr: { value: 1 },
    uSigAlpha: { value: [0, 0, 0, 0] },
    uSigIdle: { value: 1 },
    uSigT: { value: 0 },
    uSigBreath: { value: [9, 0, 0, 0] },
    uSigK: { value: 1 },
    uSigCalm: { value: new Float32Array(32) },
    uSigLight: { value: [0, 0, 0, 0] },
    uSigLightG: { value: [0.5, 0.5, 1, 1] },
  };
  syncSigParams(u);
  return u;
}

/** copy the tunable params into the uniforms (cheap; called every render) */
/** the idle clock (1 active, 0 idle) as the multiplier on the resting alpha */
export const idleMul = (idle: number) => SIG.idleRest + (1 - SIG.idleRest) * idle;

export function syncSigParams(u: SigUniforms) {
  const a = u.uSigAlpha.value;
  a[0] = SIG.restPaper;
  a[1] = SIG.restInk;
  a[2] = SIG.loosePaper;
  a[3] = SIG.looseInk;
  const b = u.uSigBreath.value;
  b[0] = SIG.breathCycle;
  b[1] = SIG.breathAmount;
  b[2] = SIG.breath ? 1 : 0;
  b[3] = SIG.flush ? 1 : 0;
  u.uSigK.value = SIG.strength;
  const l = u.uSigLight.value;
  l[0] = SIG.light ? 1 : 0;
  l[1] = SIG.lightPaper;
  l[2] = SIG.lightInk;
  l[3] = SIG.lightLen;
  const g = u.uSigLightG.value;
  g[0] = SIG.lightX;
  g[1] = SIG.lightY;
  g[2] = SIG.lightSize;
  g[3] = SIG.lightSpeed;
}

/** up to 8 [data-sig-calm] rects, in viewport CSS px, where the squares fade out */
export function readCalm(u: SigUniforms, root: ParentNode = document) {
  const out = u.uSigCalm.value;
  out.fill(0);
  const els = root.querySelectorAll<HTMLElement>('[data-sig-calm]');
  let n = 0;
  for (const el of els) {
    if (n >= 8) break;
    const block = el.closest<HTMLElement>('.fl-block');
    if (block && block.style.opacity !== '' && Number(block.style.opacity) < 0.05) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.bottom < 0 || r.top > innerHeight) continue;
    out.set([r.left, r.top, r.width, r.height], n * 4);
    n++;
  }
}
