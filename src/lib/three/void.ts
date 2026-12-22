/**
 * 404: the dark world with nothing in it but the horizon. The camera drifts slowly along the
 * line (a gentle rise and fall, a little yaw and roll from noise), so the empty line breathes.
 */
import { Stage } from './stage';
import { Worlds } from './worlds';
import { fbm1 } from '../motion-core';

export async function mountVoid(host: HTMLElement) {
  const canvas = host.querySelector<HTMLCanvasElement>('canvas.stage')!;
  const stage = new Stage({ canvas, continuous: true, post: true });
  const worlds = new Worlds(stage.scene, stage.camera, false);
  worlds.set(1, 0, 1, 1);
  const cam = stage.camera;
  const off = stage.add((_dt, t) => {
    const x = t * 0.6;
    const y = -1.6 + Math.sin(t * 0.21) * 0.35;
    cam.position.set(x, y, 0);
    cam.lookAt(x - 6, y + 2.2 + fbm1(t * 0.07, 5) * 0.5, -60);
    cam.rotateZ(fbm1(t * 0.05, 9) * 0.02);
    cam.updateMatrixWorld();
    return true;
  });
  stage.renderNow();
  document.documentElement.classList.add('flight-ready');
  return () => {
    off();
    stage.dispose();
    document.documentElement.classList.remove('flight-ready');
  };
}
