/**
 * The 3D stage: one WebGLRenderer on a canvas, a PerspectiveCamera (fov 35) and a scene.
 * It owns the only animation loop for everything 3D and renders on demand: subscribers return
 * true while something moves (camera, hover, tween); after a few quiet frames the loop stops
 * until wake() is called (scroll, pointer, resize). Paused while the tab is hidden.
 * Full-screen stages can draw through the TV picture pass (crt.ts).
 * DPR is capped at 1.5, 1.25 on phones. sRGB output, ACES tone mapping (materials that must
 * match the DOM tokens, the screens, the type and the background, opt out with toneMapped: false).
 */
import * as THREE from 'three';
import { FOV } from '../../data/flight';
import { CrtPass } from './crt';

export type Updater = (dt: number, time: number) => boolean | void;
export interface StageOpts {
  canvas: HTMLCanvasElement;
  /** size to the canvas' parent instead of the window (the About portrait) */
  inline?: boolean;
  alpha?: boolean;
  /** keep rendering every frame (the 404 drift) */
  continuous?: boolean;
  /** draw through the TV picture pass (lib/three/crt.ts): full-screen stages only */
  post?: boolean;
}

export const isPhoneW = () => innerWidth <= 760;

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  /** the TV picture pass, when opted in */
  readonly crt: CrtPass | null = null;
  w = 1;
  h = 1;
  /** seconds the loop has been awake (drives noise without jumps after idling) */
  time = 0;
  private subs = new Set<Updater>();
  private resizers = new Set<() => void>();
  private raf = 0;
  private last = 0;
  private quiet = 0;
  private ro?: ResizeObserver;
  private disposed = false;

  constructor(private opts: StageOpts) {
    this.renderer = new THREE.WebGLRenderer({ canvas: opts.canvas, antialias: true, alpha: !!opts.alpha, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1;
    if (opts.alpha) this.renderer.setClearColor(0x000000, 0);
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 600);
    if (opts.post) this.crt = new CrtPass(this.renderer);
    this.resize();
    if (opts.inline && 'ResizeObserver' in window) {
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(opts.canvas.parentElement ?? opts.canvas);
    } else addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVis);
  }

  get dpr() {
    return Math.min(devicePixelRatio || 1, isPhoneW() ? 1.25 : 1.5);
  }

  private onResize = () => this.resize();
  private onVis = () => {
    if (document.hidden) this.sleep();
    else this.wake();
  };

  resize() {
    const el = this.opts.inline ? (this.opts.canvas.parentElement ?? this.opts.canvas) : null;
    this.w = Math.max(1, el ? el.clientWidth : innerWidth);
    this.h = Math.max(1, el ? el.clientHeight : innerHeight);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.w, this.h, false);
    this.crt?.setSize(this.w, this.h, this.dpr);
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
    this.resizers.forEach((f) => f());
    this.wake();
  }

  onResizeDo(fn: () => void) {
    this.resizers.add(fn);
    return () => this.resizers.delete(fn);
  }

  /** subscribe to the loop; return true from the updater while it is animating */
  add(fn: Updater) {
    this.subs.add(fn);
    this.wake();
    return () => this.subs.delete(fn);
  }

  /** true while the loop is running (a frame is scheduled) */
  get awake() {
    return this.raf !== 0;
  }

  wake() {
    this.quiet = 0;
    if (this.raf || this.disposed || document.hidden) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private sleep() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private frame = (now: number) => {
    this.raf = 0;
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.time += dt;
    let busy = !!this.opts.continuous;
    for (const f of this.subs) if (f(dt, this.time)) busy = true;
    this.draw();
    this.quiet = busy ? 0 : this.quiet + 1;
    // a few extra frames after the last movement so springs land exactly
    if (this.quiet < 4) this.raf = requestAnimationFrame(this.frame);
  };

  /** render one frame now (before the first scroll, after a texture lands) */
  renderNow() {
    this.draw();
  }

  private draw() {
    if (this.crt) this.crt.render(this.scene, this.camera);
    else this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    this.sleep();
    this.subs.clear();
    this.resizers.clear();
    this.ro?.disconnect();
    removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVis);
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      for (const mat of mats) {
        for (const v of Object.values(mat as unknown as Record<string, unknown>)) if (v instanceof THREE.Texture) v.dispose();
        const u = (mat as THREE.ShaderMaterial).uniforms;
        if (u) for (const k in u) if (u[k].value instanceof THREE.Texture) u[k].value.dispose();
        mat.dispose();
      }
    });
    this.crt?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
