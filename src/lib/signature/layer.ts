/**
 * The signature field on pages without the 3D stage (About, case studies), and the renderer the
 * brand page uses. Raw WebGL1 on one full-screen triangle, no three.js.
 *
 * The page layer is a fixed canvas at z-index -1 (above the html background, under all content)
 * that ignores the pointer. It renders on demand: a full-rate loop only while squares are loose,
 * plus the throttled breath clock.
 */
import { SIG_GLSL, createSigUniforms, idleMul, readCalm, syncSigParams, type SigUniforms } from './glsl';
import { EnergyField } from './energy';
import { SigClock, throttledLoop } from './breath';
import { attachInput } from './input';
import { HEX, rgb01 } from '../palette';
import { SIG } from './params';

const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FS = /* glsl */ `
precision highp float;
${SIG_GLSL}
uniform vec3 uInk;
uniform vec3 uLav;
uniform float uW;
uniform vec4 uGround;
void main() {
  vec2 s = sigField(sigPx(), uW);
  vec3 c = mix(uInk, uLav, s.y);
  // premultiplied "over" onto an optional ground (transparent on the site, a fill on the brand page)
  gl_FragColor = vec4(c * s.x + uGround.rgb * uGround.a * (1.0 - s.x), s.x + uGround.a * (1.0 - s.x));
}
`;

export interface SigFrame {
  /** CSS px size and device pixel ratio of the canvas */
  w: number;
  h: number;
  dpr: number;
  /** 0 paper, 1 ink */
  world: number;
  /** breath time in seconds */
  t: number;
  /** 1 active, 0 idle-faded */
  idle: number;
  /** fill the ground (brand page); null keeps the canvas transparent */
  ground?: string | null;
}

export function createSigRenderer(canvas: HTMLCanvasElement, opts: { preserve?: boolean } = {}) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: !!opts.preserve });
  if (!gl) return null;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'signature shader');
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'signature program');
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
  const L = (n: string) => gl.getUniformLocation(prog, n);
  const loc2 = {
    view: L('uSigView'),
    grid: L('uSigGrid'),
    dpr: L('uSigDpr'),
    alpha: L('uSigAlpha'),
    idle: L('uSigIdle'),
    t: L('uSigT'),
    breath: L('uSigBreath'),
    k: L('uSigK'),
    calm: L('uSigCalm'),
    light: L('uSigLight'),
    lightG: L('uSigLightG'),
    ink: L('uInk'),
    lav: L('uLav'),
    w: L('uW'),
    ground: L('uGround'),
  };
  gl.uniform1i(L('uSigE'), 0);
  const u = createSigUniforms();
  let tw = 0;
  let th = 0;

  return {
    gl,
    u,
    /** upload the energy grid if it changed */
    upload(field: EnergyField) {
      if (!field.dirty) return;
      field.dirty = false;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      if (field.gw !== tw || field.gh !== th) {
        tw = field.gw;
        th = field.gh;
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, tw, th, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, field.data);
      } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, tw, th, gl.LUMINANCE, gl.UNSIGNED_BYTE, field.data);
    },
    render(fr: SigFrame, field: EnergyField) {
      const W = Math.round(fr.w * fr.dpr);
      const H = Math.round(fr.h * fr.dpr);
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }
      gl.viewport(0, 0, W, H);
      this.upload(field);
      syncSigParams(u);
      const ink = rgb01(fr.world >= 0.5 ? HEX.fgC : HEX.fgD);
      const g = fr.ground ? [...rgb01(fr.ground), 1] : [0, 0, 0, 0];
      gl.uniform2f(loc2.view, fr.w, fr.h);
      gl.uniform2f(loc2.grid, field.gw, field.gh);
      gl.uniform1f(loc2.dpr, fr.dpr);
      gl.uniform4fv(loc2.alpha, u.uSigAlpha.value);
      gl.uniform1f(loc2.idle, idleMul(fr.idle));
      gl.uniform1f(loc2.t, fr.t);
      gl.uniform4fv(loc2.breath, u.uSigBreath.value);
      gl.uniform1f(loc2.k, u.uSigK.value);
      gl.uniform4fv(loc2.calm, u.uSigCalm.value);
      gl.uniform4fv(loc2.light, u.uSigLight.value);
      gl.uniform4fv(loc2.lightG, u.uSigLightG.value);
      gl.uniform3fv(loc2.ink, ink);
      gl.uniform3fv(loc2.lav, rgb01(HEX.lav));
      gl.uniform1f(loc2.w, fr.world);
      gl.uniform4fv(loc2.ground, g);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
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
export type SigRenderer = NonNullable<ReturnType<typeof createSigRenderer>>;
export type { SigUniforms };

const pageDpr = () => Math.min(devicePixelRatio || 1, innerWidth <= 760 ? 1.25 : 1.5);

/** mount the fixed page layer; returns its cleanup */
export function mountSigLayer(canvas: HTMLCanvasElement): () => void {
  const html = document.documentElement;
  let r: SigRenderer | null = null;
  try {
    r = createSigRenderer(canvas);
  } catch (err) {
    console.warn('[signature] WebGL layer failed; using the static tile', err);
  }
  if (!r) {
    html.classList.add('sig-static');
    return () => html.classList.remove('sig-static');
  }
  const rr = r;
  const field = new EnergyField();
  const clock = new SigClock();
  let raf = 0;
  let last = 0;
  let calmEls = document.querySelectorAll('[data-sig-calm]').length > 0;
  const frame = (): SigFrame => ({
    w: innerWidth,
    h: innerHeight,
    dpr: pageDpr(),
    world: html.dataset.world === 'code' ? 1 : 0,
    t: clock.t,
    idle: clock.idle,
  });
  const draw = () => {
    if (calmEls) readCalm(rr.u);
    rr.render(frame(), field);
  };
  // full rate only while squares are loose
  const tick = (now: number) => {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const busy = field.step(dt);
    clock.tick();
    draw();
    if (busy) raf = requestAnimationFrame(tick);
  };
  const wake = () => {
    clock.poke();
    if (raf || document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  };
  const resize = () => {
    field.resize(innerWidth, innerHeight);
    calmEls = document.querySelectorAll('[data-sig-calm]').length > 0;
    draw();
  };
  resize();
  addEventListener('resize', resize);
  const offInput = attachInput(field, wake);
  // the breath (and the idle fade) between bursts of input
  const offBreath = throttledLoop(() => {
    const fading = clock.tick();
    if (!raf && (SIG.breath || fading)) draw();
  }, canvas);
  html.classList.add('sig-on');
  return () => {
    cancelAnimationFrame(raf);
    offInput();
    offBreath();
    removeEventListener('resize', resize);
    rr.dispose();
    html.classList.remove('sig-on');
  };
}
