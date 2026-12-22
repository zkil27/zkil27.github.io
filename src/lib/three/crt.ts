/**
 * The TV picture pass: the 3D picture bulges very slightly, as if seen through a tube's glass.
 *
 * The scene renders into a linear half-float target, then one full-screen triangle draws it back
 * with a barrel warp. The warp only magnifies outward from the centre (it samples inward), so it
 * never reads outside the picture; the outermost ~3.5% is pushed under the bezel (Crt.astro).
 * All scene materials are toneMapped: false, so the colour space conversion here is the only one.
 *
 * `amount` (0..1) is the warp strength. The fly-into-a-project hand-off tweens it to 0 so the
 * panel lands exactly under its frame-matched <img>; at 0 the pass is skipped entirely.
 * No grain, scanlines or vignette here: the grain lives in the DOM layer, the same on every page.
 */
import * as THREE from 'three';

/** warp strength at amount = 1: edge midpoints sample ~3.5% inward */
export const CRT_K = 0.07;

/**
 * The warp in NDC (-1..1), for pointer picking: the screen point `v` shows the scene at the
 * returned point. Mirrors the shader exactly (uv = ndc / 2, aspect-corrected radius).
 */
export function warpNdc(v: THREE.Vector2, amount: number, aspect: number) {
  if (amount < 0.001) return v;
  const dx = v.x * 0.5;
  const dy = v.y * 0.5;
  const r2 = (dx * dx * aspect * aspect + dy * dy) / (0.25 * (aspect * aspect + 1)) * 0.5;
  const s = 1 - CRT_K * amount * r2;
  return v.set(v.x * s, v.y * s);
}

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;
const FRAG = /* glsl */ `
uniform sampler2D tPic;
uniform float uAmount;
uniform float uAspect;
varying vec2 vUv;
void main() {
  vec2 d = vUv - 0.5;
  // radius measured round, not oval, then normalised so the corners sit at r2 = 0.5
  vec2 a = vec2(d.x * uAspect, d.y);
  float r2 = dot(a, a) / (0.25 * (uAspect * uAspect + 1.0)) * 0.5;
  vec2 uv = 0.5 + d * (1.0 - ${CRT_K.toFixed(3)} * uAmount * r2);
  gl_FragColor = vec4(texture2D(tPic, uv).rgb, 1.0);
  #include <colorspace_fragment>
}
`;

export class CrtPass {
  /** warp strength, 0 (flat, pass skipped) .. 1 */
  amount = 1;
  private rt: THREE.WebGLRenderTarget;
  private quad: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private cam = new THREE.Camera();

  constructor(private renderer: THREE.WebGLRenderer) {
    this.rt = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      colorSpace: THREE.LinearSRGBColorSpace,
      depthBuffer: true,
      samples: 4,
    });
    this.mat = new THREE.ShaderMaterial({
      uniforms: { tPic: { value: this.rt.texture }, uAmount: { value: 1 }, uAspect: { value: 1 } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad = new THREE.Mesh(geo, this.mat);
    this.quad.frustumCulled = false;
  }

  setSize(w: number, h: number, dpr: number) {
    this.rt.setSize(Math.round(w * dpr), Math.round(h * dpr));
    this.mat.uniforms.uAspect.value = w / h;
  }

  render(scene: THREE.Scene, camera: THREE.Camera) {
    const r = this.renderer;
    if (this.amount < 0.001) {
      r.setRenderTarget(null);
      r.render(scene, camera);
      return;
    }
    this.mat.uniforms.uAmount.value = this.amount;
    r.setRenderTarget(this.rt);
    r.render(scene, camera);
    r.setRenderTarget(null);
    r.render(this.quad, this.cam);
  }

  dispose() {
    this.rt.dispose();
    this.mat.dispose();
    this.quad.geometry.dispose();
  }
}
