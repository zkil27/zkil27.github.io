/**
 * The signature field inside a 3D stage's background (flight pages and the 404). The field is
 * drawn by the background shader in worlds.ts, so 3D panels and type cover it naturally.
 * Input wakes the stage; the stage stays awake only while squares are loose. Between bursts
 * the throttled breath clock renders single frames while the stage sleeps.
 */
import * as THREE from 'three';
import type { Stage } from './stage';
import type { Worlds } from './worlds';
import { EnergyField } from '../signature/energy';
import { SigClock, throttledLoop } from '../signature/breath';
import { attachInput } from '../signature/input';
import { idleMul, readCalm, syncSigParams } from '../signature/glsl';
import { SIG } from '../signature/params';

export function attachSignature(stage: Stage, worlds: Worlds, canvas: HTMLCanvasElement): () => void {
  const u = worlds.sig;
  const field = new EnergyField();
  const clock = new SigClock();
  let tex: THREE.DataTexture | null = null;
  const calm = () => document.querySelector('[data-sig-calm]') !== null;
  let hasCalm = calm();

  const size = () => {
    if (field.resize(stage.w, stage.h) || !tex) {
      tex?.dispose();
      tex = new THREE.DataTexture(field.data, field.gw, field.gh, THREE.RedFormat, THREE.UnsignedByteType);
      tex.minFilter = tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      u.uSigE.value = tex;
    }
    u.uSigView.value[0] = stage.w;
    u.uSigView.value[1] = stage.h;
    u.uSigGrid.value[0] = field.gw;
    u.uSigGrid.value[1] = field.gh;
    u.uSigDpr.value = stage.dpr;
    hasCalm = calm();
  };
  const sync = () => {
    syncSigParams(u);
    u.uSigT.value = clock.t;
    u.uSigIdle.value = idleMul(clock.idle);
    if (hasCalm) readCalm(u);
    if (tex && field.dirty) {
      field.dirty = false;
      tex.needsUpdate = true;
    }
  };
  size();
  sync();
  const offResize = stage.onResizeDo(size);
  const offInput = attachInput(field, () => {
    clock.poke();
    stage.wake();
  });
  const offUpdate = stage.add((dt) => {
    const busy = field.step(dt);
    clock.tick();
    sync();
    return busy;
  });
  const offBreath = throttledLoop(() => {
    const fading = clock.tick();
    if (stage.awake || !(SIG.breath || fading)) return;
    sync();
    stage.renderNow();
  }, canvas);

  return () => {
    offBreath();
    offUpdate();
    offInput();
    offResize();
    tex?.dispose();
    u.uSigE.value = null;
  };
}
