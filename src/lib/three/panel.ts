/**
 * One project screen: a 32×18-segment plane with a ShaderMaterial.
 *  uTex     the screenshot (or a placeholder / code canvas), cover-cropped to the panel
 *  uBend    the panel curves around its vertical axis like a curved monitor, edges toward the
 *           viewer. 0.06 at rest; rises with scroll velocity and returns on a spring
 *  uHover   tilt toward the pointer, a 4% lift, and uScroll pans down a tall full-page shot
 *  uReveal  entrance: a vertical wipe with a soft edge (the group also scales 0.4 → 1, expo.out)
 *  uWorld   0 light, 1 dark (shared); uHome is the panel's own world, used while the worlds split
 *  uActive  the current stop: a faint lavender rim, dark world only
 *  uType    code panels: lines type on (progress, top, line height, count in uv)
 * Light world: a 1px darker rim, a soft key light, a contact shadow on an invisible floor.
 * Dark world: the image is emissive. No frames or handles beyond the rim.
 * Fully transparent fragments are discarded so they never write depth.
 */
import * as THREE from 'three';
import { Spring, damp } from '../motion-core';
import { WORLD_FOG, type Worlds } from './worlds';
import { shadowTexture, CODE_BG } from './placeholder';

/** the bend, shared with the panel's reflection (mirror.ts) */
export const PANEL_VERT = /* glsl */ `
uniform float uBend;
uniform vec2 uSize;
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vDist;
void main() {
  vUv = uv;
  vec3 p = position;
  vec3 n = vec3(0.0, 0.0, 1.0);
  float hw = uSize.x * 0.5;
  float a = uBend * 1.5707963;
  if (a > 0.0001) {
    // wrap x onto an arc of the same length; the edges come toward the viewer
    float th = (p.x / hw) * a;
    float r = hw / a;
    p.x = sin(th) * r;
    p.z += (1.0 - cos(th)) * r;
    n = vec3(-sin(th), 0.0, cos(th));
  }
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vWorld = wp.xyz;
  vNormalW = normalize(mat3(modelMatrix) * n);
  vec4 mv = viewMatrix * wp;
  vDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const FRAG = /* glsl */ `
uniform sampler2D uTex;
uniform vec4 uCrop;
uniform float uScroll;
uniform float uReveal;
uniform float uHome;
uniform float uActive;
uniform float uOpacity;
uniform vec4 uType;
uniform vec2 uTypeX;
uniform vec3 uCodeBg;
uniform vec3 uLightDir;
uniform vec3 uLav;
${WORLD_FOG}
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vDist;
void main() {
  float w = mix(uWorld, uHome, uSplit);
  // cover crop; a tall screenshot shows its top window and pans down with uScroll
  float tv = (1.0 - vUv.y) * uCrop.z + uScroll * (1.0 - uCrop.z);
  vec2 st = vec2(uCrop.y + vUv.x * uCrop.x, 1.0 - tv);
  vec3 col = texture2D(uTex, st).rgb;
  if (uType.w > 0.5) {
    float y = 1.0 - vUv.y;
    float line = floor((y - uType.y) / uType.z);
    float lp = clamp(uType.x * (uType.w + 1.0) - line, 0.0, 1.0);
    float shown = line < 0.0 ? 1.0 : step(vUv.x, mix(uTypeX.x, uTypeX.y, lp)) * step(0.0001, lp);
    col = mix(uCodeBg, col, shown);
  }
  // light: a soft key light across the bend; dark: emissive
  float lam = 0.9 + 0.1 * max(dot(normalize(vNormalW), uLightDir), 0.0);
  col *= mix(lam, 1.0, w);
  vec2 fw = max(fwidth(vUv), vec2(1e-5));
  vec2 d = min(vUv, 1.0 - vUv) / fw;
  float e = min(d.x, d.y);
  col = mix(col, col * 0.6, (1.0 - smoothstep(0.0, 1.0, e)) * (1.0 - w));
  col = mix(col, uLav, (1.0 - smoothstep(0.6, 2.2, e)) * uActive * w);
  col = worldFog(col, vWorld, vDist);
  float soft = 0.14;
  float m = 1.0 - smoothstep(uReveal * (1.0 + soft) - soft, uReveal * (1.0 + soft), 1.0 - vUv.y);
  // a screen on the far side of the surface stays under it unless the worlds are split
  float side = step(0.0, vWorld.y);
  float camSide = 1.0 - step(0.5, uWorld);
  float here = mix(1.0 - abs(side - camSide), 1.0, uSplit);
  float alpha = m * uOpacity * here;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}
`;

export interface PanelInit {
  w: number;
  h: number;
  home: 0 | 1;
  worlds: Worlds;
  tex: THREE.Texture;
  texAspect: number;
  shadow?: boolean;
  type?: { type: THREE.Vector4; typeX: THREE.Vector2 };
}

export class Panel {
  readonly group = new THREE.Group();
  readonly mesh: THREE.Mesh;
  readonly shadow?: THREE.Mesh;
  readonly u: Record<string, THREE.IUniform>;
  readonly base = new THREE.Vector3();
  readonly hover = new Spring(0, 170, 20);
  readonly tiltX = new Spring(0, 150, 17);
  readonly tiltY = new Spring(0, 150, 17);
  readonly bend = new Spring(0.06, 90, 12);
  /** 0 → its authored yaw, 1 → square to the camera at its stop */
  face = 0;
  yaw = 0;
  faceYaw = 0;
  /** entrance scale, 0.4 → 1 */
  scale = 1;
  /** entrance wipe, 0 → 1 (tween this, not the uniform) */
  reveal = 1;
  /** layout size multiplier (phones shrink the code panel that stacks on its UI panel) */
  fit = 1;
  revealed = false;
  /** while flying into it: no tilt, no bend, no lift */
  locked = false;
  hovered = false;
  pointer = new THREE.Vector2();
  private scrollT = 0;
  private cover: { tex: THREE.Texture; aspect: number };
  private full?: { tex: THREE.Texture; aspect: number };
  private shadowMat?: THREE.MeshBasicMaterial;
  /** the last pose drawn, so an unchanged pose skips the uniform writes */
  private drawn: number[] = [];
  private live: number[] = [];

  constructor(readonly init: PanelInit) {
    const { w, h, worlds } = init;
    this.u = {
      ...worlds.u,
      uTex: { value: init.tex },
      uCrop: { value: new THREE.Vector4(1, 0, 1, 0) },
      uScroll: { value: 0 },
      uBend: { value: 0.06 },
      uSize: { value: new THREE.Vector2(w, h) },
      uHover: { value: 0 },
      uReveal: { value: 1 },
      uHome: { value: init.home },
      uActive: { value: 0 },
      uOpacity: { value: 1 },
      uType: { value: init.type?.type ?? new THREE.Vector4(1, 0, 1, 0) },
      uTypeX: { value: init.type?.typeX ?? new THREE.Vector2(0, 1) },
      uCodeBg: { value: new THREE.Color(CODE_BG) },
    };
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h, 32, 18),
      new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: PANEL_VERT, fragmentShader: FRAG, transparent: true, toneMapped: false, side: THREE.DoubleSide }),
    );
    this.group.add(this.mesh);
    this.cover = { tex: init.tex, aspect: init.texAspect };
    this.crop(this.cover.aspect);
    if (init.shadow) {
      this.shadowMat = new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, toneMapped: false, opacity: 0 });
      this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.25, w * 0.42), this.shadowMat);
      this.shadow.rotation.x = -Math.PI / 2;
      this.shadow.renderOrder = -1;
    }
  }

  get w() {
    return this.init.w;
  }
  get h() {
    return this.init.h;
  }
  get texture() {
    return this.cover.tex;
  }

  /** cover-crop a texture of this aspect (w/h) onto the panel */
  private crop(aspect: number) {
    const pa = this.w / this.h;
    const c = this.u.uCrop.value as THREE.Vector4;
    if (aspect >= pa) c.set(pa / aspect, (1 - pa / aspect) / 2, 1, 0);
    else c.set(1, 0, Math.min(1, aspect / pa), 0);
  }

  setCover(tex: THREE.Texture, aspect: number) {
    const old = this.cover.tex;
    this.cover = { tex, aspect };
    if (this.u.uTex.value === old) {
      this.u.uTex.value = tex;
      this.crop(aspect);
    }
    old.dispose();
  }
  setFull(tex: THREE.Texture, aspect: number) {
    this.full = { tex, aspect };
  }

  setHover(on: boolean) {
    if (this.hovered === on) return;
    this.hovered = on;
    this.hover.target = on && !this.locked ? 1 : 0;
    if (on && this.full) {
      this.u.uTex.value = this.full.tex;
      this.crop(this.full.aspect);
    }
    if (!on) {
      this.tiltX.target = 0;
      this.tiltY.target = 0;
    }
  }

  /** pointer in panel uv, centred: -0.5..0.5 */
  aim(x: number, y: number) {
    this.tiltX.target = this.locked ? 0 : y;
    this.tiltY.target = this.locked ? 0 : x;
  }

  /** returns true while anything on it is still moving; draw false holds the last pose */
  update(dt: number, speed: number, world: number, draw = true) {
    this.bend.target = this.locked ? 0 : 0.06 + Math.min(0.32, speed * 0.0016);
    const moving = !(this.hover.settled && this.tiltX.settled && this.tiltY.settled && this.bend.settled);
    this.hover.step(dt);
    this.tiltX.step(dt);
    this.tiltY.step(dt);
    this.bend.step(dt);
    const hv = this.hover.value;
    // hover scroll: pan down a tall screenshot over 7s, ease back when the pointer leaves
    let scrolling = false;
    if (this.full && this.u.uTex.value === this.full.tex) {
      if (this.hovered && !this.locked) this.scrollT = Math.min(1, this.scrollT + dt / 7);
      else this.scrollT = damp(this.scrollT, 0, 5, dt);
      scrolling = this.hovered ? this.scrollT < 1 : this.scrollT > 0.001;
      if (!this.hovered && this.scrollT <= 0.001) {
        this.scrollT = 0;
        this.u.uScroll.value = 0;
        this.u.uTex.value = this.cover.tex;
        this.crop(this.cover.aspect);
      }
    }
    const s = this.scrollT;
    const L = this.live;
    L[0] = hv;
    L[1] = Math.max(0, this.bend.value);
    L[2] = s < 0.5 ? 2 * s * s : 1 - Math.pow(-2 * s + 2, 2) / 2;
    L[3] = this.tiltX.value;
    L[4] = this.tiltY.value;
    L[5] = this.face;
    L[6] = this.scale * this.fit;
    L[7] = this.reveal;
    L[8] = world;
    L[9] = this.base.x;
    L[10] = this.base.y;
    L[11] = this.base.z;
    L[12] = this.yaw;
    L[13] = this.faceYaw;
    const D = this.drawn;
    let stale = D.length !== L.length;
    for (let i = 0; !stale && i < L.length; i++) stale = Math.abs(L[i] - D[i]) > 1e-5;
    if (!stale) return moving || scrolling;
    if (!draw && !this.locked) return true;
    for (let i = 0; i < L.length; i++) D[i] = L[i];
    this.pose();
    return moving || scrolling;
  }

  /** draw the held pose */
  private pose() {
    const [hv, bend, scroll, tx, ty, face, sc, reveal, world] = this.drawn;
    this.u.uHover.value = hv;
    this.u.uBend.value = bend;
    if (this.full && this.u.uTex.value === this.full.tex) this.u.uScroll.value = scroll;
    this.u.uReveal.value = reveal;
    const g = this.group;
    g.position.set(this.base.x, this.base.y + this.h * 0.04 * hv, this.base.z + 0.25 * hv);
    g.rotation.set(-tx * 0.16 * hv, this.yaw + (this.faceYaw - this.yaw) * face + ty * 0.22 * hv, 0, 'YXZ');
    g.scale.setScalar(sc * (1 + 0.04 * hv));
    if (this.shadow && this.shadowMat) {
      const light = 1 - world;
      this.shadow.position.set(this.base.x, this.base.y - this.h / 2 - 1.15, this.base.z + 0.2);
      this.shadow.scale.set(sc * (1 + 0.12 * hv), sc * (1 + 0.12 * hv), 1);
      this.shadowMat.opacity = 0.45 * light * reveal * (1 - 0.35 * hv);
      this.shadow.visible = this.shadowMat.opacity > 0.002;
    }
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.cover.tex.dispose();
    this.full?.tex.dispose();
    this.shadow?.geometry.dispose();
    this.shadowMat?.dispose();
  }
}
