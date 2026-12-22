/**
 * /brand/lab: one large live stage for the chosen candidate, five live thumbnails to choose from,
 * shared sliders plus the candidate's own knobs, and a 2× PNG export with the wordmark.
 */
import { EnergyField } from '../signature/energy';
import { FONT, drawAvatar, drawMark, markLayout } from './mark';
import { createLightRenderer, type LightFrame, type LightRenderer } from './renderer';
import { FRAMES, SHARED, STYLES, type FramePreset, type SharedKey, type StyleId } from './params';

type Knobs = Record<StyleId, [number, number]>;

interface State {
  frame: FramePreset;
  style: StyleId;
  shared: Record<SharedKey, number>;
  knobs: Knobs;
  wm: boolean;
  av: boolean;
}

const THUMB = 1.5;

const defaultKnobs = (): Knobs =>
  Object.fromEntries(STYLES.map((s) => [s.id, [s.knobs[0]?.value ?? 0, s.knobs[1]?.value ?? 0]])) as Knobs;
const defaultShared = () => Object.fromEntries(Object.entries(SHARED).map(([k, s]) => [k, s.value])) as Record<SharedKey, number>;

function readState(): State {
  const q = new URLSearchParams(location.search);
  const frame = FRAMES.find((f) => f.id === q.get('f')) ?? FRAMES[0];
  const style = (STYLES.find((s) => s.id === q.get('s'))?.id ?? 'streak') as StyleId;
  const shared = defaultShared();
  for (const k of Object.keys(SHARED) as SharedKey[]) {
    const v = Number(q.get(k));
    if (q.has(k) && Number.isFinite(v)) shared[k] = v;
  }
  const knobs = defaultKnobs();
  for (const [i, key] of (['p0', 'p1'] as const).entries()) {
    const v = Number(q.get(key));
    if (q.has(key) && Number.isFinite(v)) knobs[style][i] = v;
  }
  return { frame, style, shared, knobs, wm: q.get('wm') !== '0', av: q.get('av') !== '0' };
}

function writeState(s: State) {
  const q = new URLSearchParams();
  q.set('f', s.frame.id);
  q.set('s', s.style);
  for (const [k, v] of Object.entries(s.shared)) if (v !== SHARED[k as SharedKey].value) q.set(k, String(v));
  const def = defaultKnobs()[s.style];
  const kn = s.knobs[s.style];
  if (kn[0] !== def[0]) q.set('p0', String(kn[0]));
  if (kn[1] !== def[1]) q.set('p1', String(kn[1]));
  if (!s.wm) q.set('wm', '0');
  if (!s.av) q.set('av', '0');
  history.replaceState(null, '', `${location.pathname}?${q}`);
}

interface View {
  canvas: HTMLCanvasElement;
  r: LightRenderer | null;
  field: EnergyField;
  style: StyleId;
  /** design size this view renders (the stage: the frame; thumbnails: a true-scale frame of their own) */
  w: number;
  h: number;
}

export function mountLab() {
  const state = readState();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stageEl = document.querySelector<HTMLElement>('[data-stage]')!;
  const over = stageEl.querySelector<HTMLCanvasElement>('.stage__over')!;
  const octx = over.getContext('2d')!;
  const measure = document.createElement('canvas').getContext('2d')!;
  const note = document.querySelector<HTMLElement>('[data-note]')!;
  let tLight = 24;
  let clock = 0;
  let dirty = true;

  const make = (canvas: HTMLCanvasElement, style: StyleId, preserve = false): View => {
    let r: LightRenderer | null = null;
    try {
      r = createLightRenderer(canvas, style, { preserve });
    } catch (err) {
      console.error(err);
    }
    return { canvas, r, field: new EnergyField(), style, w: state.frame.w, h: state.frame.h };
  };

  // stage: swapped for a fresh canvas whenever the style changes (a lost context cannot be reused)
  let stage = make(stageEl.querySelector<HTMLCanvasElement>('.stage__gl')!, state.style, true);
  const setStageStyle = (id: StyleId) => {
    stage.r?.dispose();
    const c = document.createElement('canvas');
    c.className = 'stage__gl';
    c.setAttribute('aria-hidden', 'true');
    stage.canvas.replaceWith(c);
    stage = make(c, id, true);
    stage.field.resize(stage.w, stage.h);
    dirty = true;
  };

  const picks = [...document.querySelectorAll<HTMLButtonElement>('.pick')].map((btn) => {
    const v = make(btn.querySelector('canvas')!, btn.dataset.style as StyleId);
    return { btn, v };
  });

  const calmRect = () => (state.wm ? (markLayout(measure, state.frame)?.rect ?? null) : null);
  const lightPos = (): [number, number] => {
    const lx = state.shared.lightX;
    return lx < 0 ? state.frame.light : [lx, state.frame.light[1]];
  };
  const frameFor = (v: View, dpr: number): LightFrame => {
    const kn = state.knobs[v.style];
    return {
      w: v.w,
      h: v.h,
      dpr,
      t: tLight,
      clock,
      strength: state.shared.strength,
      size: state.shared.size * state.frame.lightScale,
      contrast: state.shared.contrast,
      haze: state.shared.haze,
      grain: state.shared.grain,
      light: lightPos(),
      calm: v === stage ? calmRect() : null,
      p: [kn[0], kn[1]],
    };
  };
  const dprOf = (el: HTMLElement, cap: number) => Math.min(cap, (el.clientWidth / state.frame.w) * (devicePixelRatio || 1));

  const drawOverlay = () => {
    const dpr = dprOf(stageEl, 2);
    const W = Math.round(state.frame.w * dpr);
    const H = Math.round(state.frame.h * dpr);
    if (over.width !== W || over.height !== H) {
      over.width = W;
      over.height = H;
    }
    octx.clearRect(0, 0, W, H);
    if (state.av && state.frame.avatar) drawAvatar(octx, state.frame, dpr);
    if (state.wm) drawMark(octx, state.frame, dpr);
  };

  // ── layout and controls ─────────────────────────────────────────
  const capName = document.querySelector<HTMLElement>('[data-cap-name]')!;
  const capSize = document.querySelector<HTMLElement>('[data-cap-size]')!;
  const capRule = document.querySelector<HTMLElement>('[data-cap-rule]')!;
  const knobsEl = document.querySelector<HTMLElement>('[data-knobs]')!;
  const sharedInputs = [...document.querySelectorAll<HTMLInputElement>('.sliders > .sl input')];
  const fmt = (n: number) => (Math.abs(n) >= 10 ? n.toFixed(1) : n.toFixed(2));

  const showValue = (input: HTMLInputElement) => {
    const out = input.parentElement!.querySelector('output')!;
    out.textContent = input.name === 'lightX' && state.shared.lightX < 0 ? 'auto' : fmt(Number(input.value));
  };

  const layout = () => {
    const { w, h } = state.frame;
    stageEl.style.aspectRatio = `${w} / ${h}`;
    stageEl.style.width = `min(100%, calc(72svh * ${(w / h).toFixed(4)}))`;
    for (const p of picks) (p.btn.querySelector('.pick__frame') as HTMLElement).style.aspectRatio = `${w} / ${h}`;
    stage.w = w;
    stage.h = h;
    stage.field.resize(w, h);
    // thumbnails render near true scale (1.5 design px per css px), so fine textures don't alias into moiré
    for (const p of picks) {
      const el = p.btn.querySelector<HTMLElement>('.pick__frame')!;
      p.v.w = Math.max(160, Math.round(el.clientWidth * THUMB));
      p.v.h = Math.round((p.v.w * h) / w);
      p.v.field.resize(p.v.w, p.v.h);
    }
    const def = STYLES.find((s) => s.id === state.style)!;
    capName.textContent = def.name;
    capSize.textContent = `${state.frame.label} ${w} × ${h}`;
    capRule.textContent = def.rule;
    dirty = true;
  };

  const buildKnobs = () => {
    const def = STYLES.find((s) => s.id === state.style)!;
    knobsEl.replaceChildren(
      ...def.knobs.map((k, i) => {
        const label = document.createElement('label');
        label.className = 'sl sl--style';
        label.innerHTML = `<span class="sl__l"></span><input type="range" /><output class="sl__v"></output>`;
        label.querySelector('.sl__l')!.textContent = k.label;
        const input = label.querySelector('input')!;
        Object.assign(input, { min: String(k.min), max: String(k.max), step: String(k.step), value: String(state.knobs[state.style][i]) });
        input.name = k.key;
        input.addEventListener('input', () => {
          state.knobs[state.style][i] = Number(input.value);
          showValue(input);
          changed();
        });
        showValue(input);
        return label;
      }),
    );
  };

  let writeT = 0;
  const changed = () => {
    dirty = true;
    clearTimeout(writeT);
    writeT = window.setTimeout(() => writeState(state), 250);
  };

  for (const input of sharedInputs) {
    const k = input.name as SharedKey;
    input.value = String(k === 'lightX' && state.shared.lightX < 0 ? state.frame.light[0] : state.shared[k]);
    showValue(input);
    input.addEventListener('input', () => {
      state.shared[k] = Number(input.value);
      showValue(input);
      changed();
    });
  }
  const syncLightInput = () => {
    const input = sharedInputs.find((i) => i.name === 'lightX')!;
    if (state.shared.lightX < 0) input.value = String(state.frame.light[0]);
    showValue(input);
  };

  for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="frame"]')) {
    radio.checked = radio.value === state.frame.id;
    radio.addEventListener('change', () => {
      state.frame = FRAMES.find((f) => f.id === radio.value)!;
      state.shared.lightX = -1;
      syncLightInput();
      layout();
      changed();
    });
  }
  for (const name of ['wm', 'av'] as const) {
    const box = document.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
    box.checked = state[name];
    box.addEventListener('change', () => {
      state[name] = box.checked;
      changed();
    });
  }

  const selectStyle = (id: StyleId) => {
    if (id === state.style) return;
    state.style = id;
    for (const p of picks) p.btn.setAttribute('aria-pressed', String(p.v.style === id));
    setStageStyle(id);
    buildKnobs();
    layout();
    changed();
  };
  for (const p of picks) {
    p.btn.setAttribute('aria-pressed', String(p.v.style === state.style));
    p.btn.addEventListener('click', () => selectStyle(p.v.style));
  }

  document.querySelector('[data-reset]')!.addEventListener('click', () => {
    state.shared = defaultShared();
    state.knobs[state.style] = defaultKnobs()[state.style];
    for (const input of sharedInputs) {
      const k = input.name as SharedKey;
      input.value = String(k === 'lightX' ? state.frame.light[0] : state.shared[k]);
      showValue(input);
    }
    buildKnobs();
    changed();
  });

  document.querySelector('[data-copy]')!.addEventListener('click', async () => {
    writeState(state);
    try {
      await navigator.clipboard.writeText(location.href);
      note.textContent = 'Link copied. It opens these exact settings.';
    } catch {
      note.textContent = 'Could not reach the clipboard. Copy the address bar instead.';
    }
  });

  const download = document.querySelector<HTMLButtonElement>('[data-download]')!;
  download.addEventListener('click', () => {
    if (!stage.r) return;
    download.disabled = true;
    note.textContent = 'Rendering at 2×…';
    requestAnimationFrame(() => {
      // 2×, capped near 6 MP: one huge draw of the streak shader can stall a weak GPU long enough
      // for the browser to reset it and block WebGL on this origin (which drops the site to its static page)
      const scale = Math.min(2, Math.sqrt(6e6 / (state.frame.w * state.frame.h)));
      stage.r!.render(frameFor(stage, scale), stage.field);
      const out = document.createElement('canvas');
      out.width = Math.round(state.frame.w * scale);
      out.height = Math.round(state.frame.h * scale);
      const ctx = out.getContext('2d')!;
      ctx.drawImage(stage.canvas, 0, 0, out.width, out.height);
      if (state.wm) drawMark(ctx, state.frame, scale);
      out.toBlob((blob) => {
        download.disabled = false;
        dirty = true;
        if (!blob) {
          note.textContent = 'The export failed. Try a smaller frame.';
          return;
        }
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `escueta-${state.style}-${state.frame.id}-${out.width}x${out.height}.png`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        note.textContent = `Saved ${a.download}.`;
      }, 'image/png');
    });
  });

  // ── pointer: design px on whichever frame it is over ───────────
  const bindPointer = (el: HTMLElement, view: () => View) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const v = view();
      v.field.pointer(((e.clientX - r.left) * v.w) / r.width, ((e.clientY - r.top) * v.h) / r.height);
      wake();
    });
    el.addEventListener('pointerleave', () => view().field.leave());
  };
  bindPointer(stageEl, () => stage);
  for (const p of picks) bindPointer(p.btn.querySelector('.pick__frame')!, () => p.v);

  // ── loop: the stage at full rate, thumbnails at ~20fps; frozen with reduced motion ──
  let raf = 0;
  let last = performance.now();
  let thumbAcc = 1;
  const speed = () => (reduce ? 0 : state.shared.speed);
  const tick = (now: number) => {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!reduce) {
      tLight += dt * speed();
      clock += dt;
    }
    let busy = !reduce;
    if (stage.field.step(dt)) busy = true;
    if (stage.r) stage.r.render(frameFor(stage, dprOf(stageEl, 2)), stage.field);
    if (dirty) drawOverlay();
    thumbAcc += dt;
    if (thumbAcc >= 0.05 || dirty) {
      thumbAcc = 0;
      for (const p of picks) {
        if (p.v.field.step(dt)) busy = true;
        const el = p.btn.querySelector<HTMLElement>('.pick__frame')!;
        p.v.r?.render(frameFor(p.v, (el.clientWidth / p.v.w) * (devicePixelRatio || 1)), p.v.field);
      }
    }
    dirty = false;
    if (busy && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const wake = () => {
    if (raf || document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  };
  const markDirty = () => {
    dirty = true;
    wake();
  };
  addEventListener('resize', () => {
    layout();
    markDirty();
  });
  document.addEventListener('visibilitychange', wake);
  document.addEventListener('input', markDirty);
  document.addEventListener('change', markDirty);
  document.addEventListener('click', markDirty);

  buildKnobs();
  layout();
  document.fonts.load(`620 100px ${FONT}`).finally(markDirty);
  if (!stage.r) note.textContent = 'WebGL is not available in this browser, so the previews cannot render.';
  markDirty();
}
