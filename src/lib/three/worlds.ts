/**
 * The two worlds in 3D: the background, the fog, the light and the horizon.
 *
 * The background is one full-screen triangle drawn first. Per pixel it casts the view ray and
 * asks which side of the horizon (the plane y = 0) the ray is on far away; with uSplit = 0 the
 * whole screen is the current world's colour, with uSplit = 1 it is light above the horizon and
 * dark below it (the waterline at mid-dive, and the overview where both worlds show at once).
 * The horizon itself is drawn as a single crisp 1px line where the split falls (uLine).
 *
 * Fog: light #F1EFEA from 18 to 60, dark #0B0B0D from 14 to 50, mixed by uWorld and scaled by
 * the fog channel. Screens fog per fragment toward the colour of their own side of the horizon
 * (WORLD_FOG below); troika type uses scene.fog with the mixed colour.
 *
 * DOM sync: html --w gets a steepened copy of uWorld, and data-world flips at 0.5.
 */
import * as THREE from 'three';
import { HEX } from '../palette';
import { SIG_GLSL, createSigUniforms, type SigUniforms } from '../signature/glsl';

export { HEX };
export const FOG = { design: [18, 60], code: [14, 50] } as const;
/** the far distance at which the split asks "which side is this ray on" */
const SPLIT_FAR = 400;

export interface WorldUniforms {
  [k: string]: THREE.IUniform;
  uWorld: THREE.IUniform<number>;
  uSplit: THREE.IUniform<number>;
  uBgD: THREE.IUniform<THREE.Color>;
  uBgC: THREE.IUniform<THREE.Color>;
  uFgD: THREE.IUniform<THREE.Color>;
  uFgC: THREE.IUniform<THREE.Color>;
  uLav: THREE.IUniform<THREE.Color>;
  uFogNear: THREE.IUniform<number>;
  uFogFar: THREE.IUniform<number>;
  uLightDir: THREE.IUniform<THREE.Vector3>;
}

/** GLSL: fog toward the colour of the fragment's own side of the horizon */
export const WORLD_FOG = /* glsl */ `
uniform float uWorld;
uniform float uSplit;
uniform vec3 uBgD;
uniform vec3 uBgC;
uniform float uFogNear;
uniform float uFogFar;

vec3 worldFog(vec3 col, vec3 wpos, float dist) {
  float f = smoothstep(uFogNear, uFogFar, dist);
  vec3 base = mix(uBgD, uBgC, uWorld);
  vec3 side = wpos.y >= 0.0 ? uBgD : uBgC;
  vec3 fc = mix(base, side, uSplit);
  return mix(col, fc, f);
}
`;

const BG_VERT = /* glsl */ `
varying vec2 vNdc;
void main() {
  vNdc = position.xy;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;
const BG_FRAG = /* glsl */ `
uniform mat4 uInvProj;
uniform mat4 uCamWorld;
uniform vec3 uCamPos;
uniform float uWorld;
uniform float uSplit;
uniform float uLine;
uniform vec3 uBgD;
uniform vec3 uBgC;
uniform vec3 uFgD;
uniform vec3 uFgC;
uniform vec3 uLav;
varying vec2 vNdc;
${SIG_GLSL}
vec3 sigSrgb(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
vec3 sigLin(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}
void main() {
  vec4 v = uInvProj * vec4(vNdc, 1.0, 1.0);
  vec3 dir = normalize((uCamWorld * vec4(v.xyz / v.w, 0.0)).xyz);
  float yFar = uCamPos.y + dir.y * ${SPLIT_FAR.toFixed(1)};
  float aa = max(fwidth(yFar), 1e-4);
  float below = smoothstep(aa, -aa, yFar);
  vec3 base = mix(uBgD, uBgC, uWorld);
  vec3 col = mix(base, mix(uBgD, uBgC, below), uSplit);
  // the horizon: one crisp line, ink on light, paper on dark, lavender while the worlds split
  float line = 1.0 - smoothstep(0.35, 1.15, abs(yFar) / aa);
  vec3 ink = mix(mix(uFgD, uFgC, uWorld), uLav, uSplit);
  col = mix(col, ink, line * uLine * mix(0.42, 0.9, uSplit));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

export class Worlds {
  readonly u: WorldUniforms;
  readonly fog = new THREE.Fog(HEX.bgD, FOG.design[0], FOG.design[1]);
  readonly bg: THREE.Mesh;
  /** the signature field's uniforms (lib/three/signature.ts drives them) */
  readonly sig: SigUniforms = createSigUniforms();
  private bgU: Record<string, THREE.IUniform>;
  private dom = -1;
  private flipped: string | null = null;
  private tmp = new THREE.Color();

  constructor(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    private syncDom = true,
    background = true,
  ) {
    const c = (h: string) => new THREE.Color(h);
    this.u = {
      uWorld: { value: 0 },
      uSplit: { value: 0 },
      uBgD: { value: c(HEX.bgD) },
      uBgC: { value: c(HEX.bgC) },
      uFgD: { value: c(HEX.fgD) },
      uFgC: { value: c(HEX.fgC) },
      uLav: { value: c(HEX.lav) },
      uFogNear: { value: FOG.design[0] },
      uFogFar: { value: FOG.design[1] },
      // one key light from the top left; screens shade by it only in the light world
      uLightDir: { value: new THREE.Vector3(-0.45, 0.75, 0.5).normalize() },
    };
    this.bgU = {
      ...this.u,
      ...(this.sig as Record<string, THREE.IUniform>),
      uInvProj: { value: camera.projectionMatrixInverse },
      uCamWorld: { value: camera.matrixWorld },
      uCamPos: { value: camera.position },
      uLine: { value: 0 },
    };
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.bg = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({ uniforms: this.bgU, vertexShader: BG_VERT, fragmentShader: BG_FRAG, depthTest: false, depthWrite: false, toneMapped: false }),
    );
    this.bg.frustumCulled = false;
    this.bg.renderOrder = -1000;
    if (background) {
      scene.add(this.bg);
      scene.fog = this.fog;
    }
  }

  /** world 0..1, split 0..1, line 0..1, fogScale >= 1 */
  set(world: number, split: number, line: number, fogScale = 1) {
    const u = this.u;
    u.uWorld.value = world;
    u.uSplit.value = split;
    this.bgU.uLine.value = line;
    const near = (FOG.design[0] + (FOG.code[0] - FOG.design[0]) * world) * fogScale;
    const far = (FOG.design[1] + (FOG.code[1] - FOG.design[1]) * world) * fogScale;
    u.uFogNear.value = near;
    u.uFogFar.value = far;
    this.fog.near = near;
    this.fog.far = far;
    this.fog.color.copy(u.uBgD.value).lerp(u.uBgC.value, world);
    if (this.syncDom) this.toDom(world);
  }

  /** the fg colour for type in this world (linear, for troika) */
  fg(world: number) {
    return this.tmp.copy(this.u.uFgD.value).lerp(this.u.uFgC.value, world);
  }

  private toDom(world: number) {
    // the DOM crosses on a steeper curve than the 3D, so text never sits grey on grey for long
    const k = Math.min(1, Math.max(0, (world - 0.3) / 0.4));
    const w = Math.round(k * k * (3 - 2 * k) * 1000) / 1000;
    const html = document.documentElement;
    if (w !== this.dom) {
      this.dom = w;
      html.style.setProperty('--w', String(w));
    }
    const name = world >= 0.5 ? 'code' : 'design';
    if (name !== this.flipped) {
      this.flipped = name;
      html.dataset.world = name;
      // theme-color stays ink in both worlds: it matches the TV casing (components/Crt.astro)
      document.dispatchEvent(new CustomEvent('tw:world', { detail: name }));
    }
  }

  releaseDom() {
    document.documentElement.style.removeProperty('--w');
  }
}
