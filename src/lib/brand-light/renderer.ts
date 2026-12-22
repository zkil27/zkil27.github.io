/**
 * Raw WebGL1 renderer for one brand-light candidate: one full-screen triangle, the energy grid
 * as a texture (the same EnergyField the signature uses). Mirrors createSigRenderer in
 * ../signature/layer.ts.
 */
import type { EnergyField } from '../signature/energy';
import { HEX, rgb01 } from '../palette';
import { fragmentFor } from './candidates';
import { RAMP, type StyleId } from './params';

const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';

export interface LightFrame {
  /** design size (px) and device px per design px */
  w: number;
  h: number;
  dpr: number;
  /** light time (already speed-scaled) and grain clock, seconds */
  t: number;
  clock: number;
  strength: number;
  size: number;
  contrast: number;
  haze: number;
  grain: number;
  light: [number, number];
  /** the wordmark's rect in design px, or null */
  calm: [number, number, number, number] | null;
  p: [number, number];
}

export function createLightRenderer(canvas: HTMLCanvasElement, style: StyleId, opts: { preserve?: boolean } = {}) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: !!opts.preserve });
  if (!gl) return null;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`[brand-light:${style}] ${gl.getShaderInfoLog(s)}`);
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fragmentFor(style)));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'brand-light program');
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const U = (n: string) => gl.getUniformLocation(prog, n);
  const u = {
    view: U('uView'),
    dpr: U('uDpr'),
    t: U('uT'),
    clock: U('uClock'),
    grid: U('uGrid'),
    k: U('uK'),
    size: U('uSize'),
    contrast: U('uContrast'),
    grain: U('uGrain'),
    haze: U('uHaze'),
    light: U('uLight'),
    calm: U('uCalm'),
    p: U('uP'),
  };
  gl.uniform1i(U('uE'), 0);
  RAMP.forEach((hex, i) => gl.uniform3fv(U(`uC${i}`), rgb01(hex)));
  gl.uniform3fv(U('uFg'), rgb01(HEX.fgC));
  let tw = 0;
  let th = 0;

  return {
    render(fr: LightFrame, field: EnergyField) {
      const W = Math.max(1, Math.round(fr.w * fr.dpr));
      const H = Math.max(1, Math.round(fr.h * fr.dpr));
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }
      gl.viewport(0, 0, W, H);
      if (field.dirty) {
        field.dirty = false;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        if (field.gw !== tw || field.gh !== th) {
          tw = field.gw;
          th = field.gh;
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, tw, th, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, field.data);
        } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, tw, th, gl.LUMINANCE, gl.UNSIGNED_BYTE, field.data);
      }
      gl.uniform2f(u.view, fr.w, fr.h);
      gl.uniform1f(u.dpr, fr.dpr);
      gl.uniform1f(u.t, fr.t);
      gl.uniform1f(u.clock, fr.clock);
      gl.uniform2f(u.grid, field.gw, field.gh);
      gl.uniform1f(u.k, fr.strength);
      gl.uniform1f(u.size, fr.size);
      gl.uniform1f(u.contrast, fr.contrast);
      gl.uniform1f(u.grain, fr.grain);
      gl.uniform1f(u.haze, fr.haze);
      gl.uniform2f(u.light, fr.light[0], fr.light[1]);
      gl.uniform4fv(u.calm, fr.calm ?? [0, 0, 0, 0]);
      gl.uniform2f(u.p, fr.p[0], fr.p[1]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      gl.deleteTexture(tex);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
export type LightRenderer = NonNullable<ReturnType<typeof createLightRenderer>>;
