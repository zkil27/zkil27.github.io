/**
 * The disturbance under the signature field: a coarse CPU grid (16px cells) that the pointer
 * and scroll pour energy into. Each step it diffuses a little and decays (0.95 per 60fps frame),
 * and it is uploaded as an 8-bit texture. It reports busy only while something is still loose,
 * so the render-on-demand loops can sleep.
 */
import { SIG } from './params';

export class EnergyField {
  gw = 0;
  gh = 0;
  data = new Uint8Array(1);
  /** set after a step or resize; whoever uploads the texture clears it */
  dirty = true;
  private E = new Float32Array(1);
  private E2 = new Float32Array(1);
  private live = false;
  private px = NaN;
  private py = NaN;
  private band = 0;

  /** returns true when the grid's dimensions changed (the texture must be recreated) */
  resize(w: number, h: number) {
    const gw = Math.ceil(w / SIG.cell) + 1;
    const gh = Math.ceil(h / SIG.cell) + 1;
    if (gw === this.gw && gh === this.gh) return false;
    this.gw = gw;
    this.gh = gh;
    this.E = new Float32Array(gw * gh);
    this.E2 = new Float32Array(gw * gh);
    this.data = new Uint8Array(gw * gh);
    this.dirty = true;
    return true;
  }

  /** add a soft blob of energy at (x, y) CSS px */
  inject(x: number, y: number, amt: number, rad = 3) {
    if (amt <= 0 || !this.gw) return;
    const ci = Math.floor(x / SIG.cell);
    const cj = Math.floor(y / SIG.cell);
    for (let b = -rad; b <= rad; b++) {
      const j = cj + b;
      if (j < 0 || j >= this.gh) continue;
      for (let a = -rad; a <= rad; a++) {
        const i = ci + a;
        if (i < 0 || i >= this.gw) continue;
        const k = j * this.gw + i;
        this.E[k] = Math.min(1.5, this.E[k] + amt * Math.exp(-(a * a + b * b) / (rad * 0.9)));
      }
    }
    this.live = true;
  }

  pointer(x: number, y: number) {
    const sp = Number.isNaN(this.px) ? 0 : Math.hypot(x - this.px, y - this.py);
    this.px = x;
    this.py = y;
    if (sp > 0) this.inject(x, y, Math.min(0.45, sp * 0.018));
  }

  leave() {
    this.px = NaN;
  }

  /** scroll pours a band across the grid that sweeps with the scroll position */
  scroll(delta: number, viewH: number) {
    if (!delta || !this.gw) return;
    this.band += Math.abs(delta) * 0.25;
    const span = viewH + 60;
    const j0 = Math.floor(((this.band % span) - 30) / SIG.cell);
    const a = Math.min(0.3, Math.abs(delta) * 0.004);
    for (let b = -1; b <= 1; b++) {
      const j = j0 + b;
      if (j < 0 || j >= this.gh) continue;
      const w = b ? 0.5 : 1;
      for (let i = 0; i < this.gw; i++) {
        const k = j * this.gw + i;
        this.E[k] = Math.min(1.5, this.E[k] + a * w);
      }
    }
    this.live = true;
  }

  /** write the current energy to `data` without advancing (a frozen moment, for stills) */
  bake() {
    for (let k = 0; k < this.data.length; k++) this.data[k] = Math.min(255, this.E[k] * 255);
    this.dirty = true;
  }

  /** advance; true while anything is still loose */
  step(dt: number) {
    if (!this.live) return false;
    const n = Math.max(1, Math.min(3, Math.round(dt * 60)));
    const { gw, gh } = this;
    let max = 0;
    for (let s = 0; s < n; s++) {
      const E = this.E;
      const E2 = this.E2;
      max = 0;
      for (let j = 0; j < gh; j++)
        for (let i = 0; i < gw; i++) {
          const k = j * gw + i;
          const e = E[k];
          const nb = (i > 0 ? E[k - 1] : e) + (i < gw - 1 ? E[k + 1] : e) + (j > 0 ? E[k - gw] : e) + (j < gh - 1 ? E[k + gw] : e);
          const v = (e * 0.6 + nb * 0.1) * 0.95;
          E2[k] = v;
          if (v > max) max = v;
        }
      this.E = E2;
      this.E2 = E;
    }
    if (max < 0.01) {
      this.E.fill(0);
      this.data.fill(0);
      this.live = false;
    } else for (let k = 0; k < this.data.length; k++) this.data[k] = Math.min(255, this.E[k] * 255);
    this.dirty = true;
    return this.live;
  }
}
