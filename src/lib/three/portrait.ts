/**
 * About: the portrait on a 3D panel (the same panel.ts) in a small inline canvas. It tilts toward
 * the pointer and bends a little with pointer speed. The one 3D moment on the page. Until John's
 * portrait arrives it shows the neutral placeholder.
 */
import * as THREE from 'three';
import { Stage } from './stage';
import { Worlds } from './worlds';
import { Panel } from './panel';
import { ensureFonts, placeholderScreen } from './placeholder';
import { FOV } from '../../data/flight';

export async function mountPortrait(host: HTMLElement) {
  const canvas = host.querySelector<HTMLCanvasElement>('canvas')!;
  const stage = new Stage({ canvas, inline: true, alpha: true });
  const worlds = new Worlds(stage.scene, stage.camera, false, false);
  await ensureFonts();
  const ratio = 4 / 5;
  const W = 4;
  const H = W / ratio;
  const ph = placeholderScreen('Portrait', 'John Ezekiel Escueta · photo coming soon', 'design', ratio);
  const panel = new Panel({ w: W, h: H, home: 0, worlds, tex: ph.tex, texAspect: ratio });
  // the light world lives above the horizon (y = 0); screens below it stay under the surface
  const Y = 10;
  panel.base.set(0, Y, 0);
  stage.scene.add(panel.group);
  const src = host.dataset.src;
  if (src)
    new THREE.TextureLoader().load(src, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      panel.setCover(t, Number(host.dataset.ratio) || ratio);
      stage.wake();
    });
  const fit = () => {
    const tan = Math.tan(((FOV / 2) * Math.PI) / 180);
    const d = Math.max((H * 1.12) / (2 * tan), (W * 1.12) / (2 * tan * (stage.w / stage.h)));
    stage.camera.position.set(0, Y, d);
    stage.camera.lookAt(0, Y, 0);
  };
  fit();
  const offResize = stage.onResizeDo(fit);
  let speed = 0;
  let lx = 0;
  let ly = 0;
  const move = (e: PointerEvent) => {
    const r = host.getBoundingClientRect();
    const x = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2));
    const y = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - 0.5) * 2));
    speed = Math.min(600, speed + Math.hypot(e.clientX - lx, e.clientY - ly) * 2);
    lx = e.clientX;
    ly = e.clientY;
    panel.setHover(true);
    panel.aim(x * 0.6, -y * 0.6);
    stage.wake();
  };
  const leave = () => {
    panel.setHover(false);
    stage.wake();
  };
  addEventListener('pointermove', move, { passive: true });
  document.documentElement.addEventListener('pointerleave', leave);
  panel.u.uReveal.value = 0;
  panel.scale = 0.9;
  const t0 = performance.now();
  const off = stage.add((dt) => {
    speed *= Math.exp(-4 * dt);
    const k = Math.min(1, (performance.now() - t0) / 1200);
    const e = 1 - Math.pow(2, -10 * k);
    panel.u.uReveal.value = e;
    panel.scale = 0.9 + 0.1 * e;
    return panel.update(dt, speed, 0) || k < 1 || speed > 1;
  });
  if (import.meta.env.DEV) (window as unknown as { __portrait: unknown }).__portrait = { panel, stage };
  stage.renderNow();
  host.classList.add('is-on');
  return () => {
    off();
    offResize();
    removeEventListener('pointermove', move);
    document.documentElement.removeEventListener('pointerleave', leave);
    panel.dispose();
    stage.dispose();
  };
}
