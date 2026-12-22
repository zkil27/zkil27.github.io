/**
 * The surface reflects the Design world, and the reflection is the code.
 *
 * Every Design panel gets a twin mirrored through the horizon (the plane y = 0). Where the project
 * also hangs in the Code world, the twin shows that project's real snippet (the same lines as its
 * code panel, redrawn at the panel's 16:10), so on the way down to the horizon each screen's
 * reflection is the code behind it. A project with no snippet reflects its screenshot instead.
 *
 * - The twin follows the panel's live pose and bend (it shares uBend, uSize and uReveal), so a
 *   hover tilt or a scroll bend shows in the water too. The mirror flips it top to bottom.
 * - Type only: the code canvas's ground is dropped, and the glyphs are drawn in one hue,
 *   ink-violet on paper and lavender on ink (the brand light's ramp), never syntax colours. The\n *   ground is the one under the surface: while the worlds split near the waterline it is ink.
 * - It breaks into world-space horizontal slivers that shift sideways, more with depth. The
 *   ripple phase is the scroll position, so the water only moves while the visitor scrolls,
 *   like the signature field, and the stage still sleeps when nothing moves.
 * - It fades with depth below the surface and with the fog, and only shows around the crossing
 *   (tracks.mirror in data/flight.ts). Decoration only: the snippets are in the DOM code cards.
 */
import * as THREE from 'three';
import { WORLD_FOG, type Worlds } from './worlds';
import { PANEL_VERT, type Panel } from './panel';
import { CODE_BG, type CodeDrawn } from './placeholder';

/** ink-violet, the second step of the brand light's ramp (lib/brand-light/params.ts) */
const VIOLET = '#2a2140';

const FRAG = /* glsl */ `
uniform sampler2D uTex;
uniform vec4 uCrop;
uniform float uReveal;
uniform float uCode;
uniform float uMirror;
uniform float uPhase;
uniform vec3 uCodeBg;
uniform vec3 uViolet;
uniform vec3 uLav;
uniform vec2 uSize;
${WORLD_FOG}
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vDist;
float hash(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
void main() {
  float depth = -vWorld.y;
  if (depth < 0.0) discard;
  // slivers: world-space bands under the surface, each shifted sideways by the ripple
  float band = floor(depth * 6.5);
  float h = hash(band);
  float shift = sin(band * 1.7 + uPhase + h * 6.2831) * sin(band * 0.37 - uPhase * 0.6);
  float amp = 0.035 + depth * 0.03;
  vec2 uv = vUv;
  uv.x += shift * amp / uSize.x;
  uv.y += sin(vUv.x * 21.0 + uPhase * 1.4 + band) * 0.0018;
  // a few slivers thin out, so the water reads streaky rather than glassy
  float gap = 0.45 + 0.55 * smoothstep(-0.35, 0.55, sin(band * 2.31 + h * 4.0 + uPhase * 0.8));
  float tv = (1.0 - uv.y) * uCrop.z;
  vec2 st = vec2(uCrop.y + uv.x * uCrop.x, 1.0 - tv);
  vec3 t = texture2D(uTex, clamp(st, 0.0, 1.0)).rgb;
  float edge = step(0.0, uv.x) * step(uv.x, 1.0);
  vec3 col;
  float a;
  if (uCode > 0.5) {
    // type only: distance from the code ground is the glyph mask
    float ink = smoothstep(0.05, 0.26, distance(t, uCodeBg));
    // the ground under it: the current world, or the dark side while the worlds split
    col = mix(uViolet, uLav, mix(uWorld, 1.0, uSplit));
    a = ink * 0.9;
  } else {
    col = mix(t, mix(mix(uBgD, uBgC, uWorld), uBgC, uSplit), 0.35);
    a = 0.32;
  }
  float fog = 1.0 - smoothstep(uFogNear, uFogFar, vDist);
  // crisp at the waterline, gone a panel-and-a-half down
  float fade = exp(-depth * 0.11) * (0.55 + 0.45 * smoothstep(0.0, 0.6, depth));
  float wipe = step(1.0 - vUv.y, uReveal);
  float alpha = a * gap * fade * fog * edge * wipe * uMirror;
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}
`;

const FLIP = new THREE.Matrix4().makeScale(1, -1, 1);

export class Mirror {
  readonly mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private own?: THREE.Texture;

  constructor(
    private panel: Panel,
    worlds: Worlds,
    code?: CodeDrawn,
  ) {
    const pu = panel.u;
    this.own = code?.tex;
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        ...worlds.u,
        uBend: pu.uBend,
        uSize: pu.uSize,
        uReveal: pu.uReveal,
        uTex: code ? { value: code.tex } : pu.uTex,
        uCrop: code ? { value: new THREE.Vector4(1, 0, 1, 0) } : pu.uCrop,
        uCode: { value: code ? 1 : 0 },
        uMirror: { value: 0 },
        uPhase: { value: 0 },
        uCodeBg: { value: new THREE.Color(CODE_BG) },
        uViolet: { value: new THREE.Color(VIOLET) },
      },
      vertexShader: PANEL_VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    // its own plane (same segments), so it never shares state with the panel's mesh
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(panel.w, panel.h, 32, 18), this.mat);
    this.mesh.matrixAutoUpdate = false;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** strength 0..1 (tracks.mirror), phase from the scroll position */
  update(strength: number, phase: number) {
    const on = strength > 0.002;
    this.mesh.visible = on;
    if (!on) return;
    this.mat.uniforms.uMirror.value = strength;
    this.mat.uniforms.uPhase.value = phase;
    const g = this.panel.group;
    g.updateMatrixWorld();
    this.mesh.matrix.multiplyMatrices(FLIP, g.matrixWorld);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mat.dispose();
    this.own?.dispose();
  }
}
