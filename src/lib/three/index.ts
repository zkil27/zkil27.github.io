/**
 * The flight page controller (home, /design, /code). Lazy-loaded by init.ts only when WebGL is
 * available and motion is allowed. Wires the stage, the two worlds, the panels, the 3D type,
 * the camera flight, the #flight-ui overlay, the header (fly-to links, progress hairline), the
 * cursor label, the intro, back-resume and the fly-into-a-panel page transition.
 */
import * as THREE from 'three';
import { navigate } from 'astro:transitions/client';
import { Spring, expoOut, damp } from '../motion-core';
import { wipeJump, jumping } from '../jump';
import { gsap, rise } from '../motion';
import { getLenis } from '../scroll';
import { hasSeen, markSeen, onSeen } from '../visit';
import { vt, saveResume, takeResume } from '../vt-state';
import { FOV, isPhone, panelFit, panelPos, sample, type FlightConfig } from '../../data/flight';
import { Stage } from './stage';
import { warpNdc } from './crt';
import { Worlds, HEX } from './worlds';
import { Flight, expoInOut } from './flight';
import { Panel } from './panel';
import { Mirror } from './mirror';
import { Word3D } from './type3d';
import { codePanel, ensureFonts, placeholderScreen, releaseShadow } from './placeholder';
import { faceYaw, nameScale, resolveKey, type NameFrame, NAME_W_GUESS } from './frames';

const TAN = Math.tan(((FOV / 2) * Math.PI) / 180);
const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

interface Block {
  el: HTMLElement;
  at: number;
  span: number;
  hold: string | undefined;
  on: boolean;
  v: number;
}

export async function mountFlight(root: HTMLElement): Promise<() => void> {
  const html = document.documentElement;
  const cfg = JSON.parse(root.querySelector('#flight-data')!.textContent!) as FlightConfig;
  const canvas = root.querySelector<HTMLCanvasElement>('canvas.stage')!;
  const track = root.querySelector<HTMLElement>('.flight-track')!;
  const ui = root.querySelector<HTMLElement>('#flight-ui')!;
  let stage: Stage;
  try {
    stage = new Stage({ canvas, post: true });
  } catch (err) {
    console.warn('[two-worlds] the 3D stage could not start; showing the static page', err);
    html.classList.add('no-flight');
    html.dataset.flightOff = 'the 3D stage could not start';
    return () => {};
  }
  const offs: (() => void)[] = [];
  const on = <K extends keyof WindowEventMap>(t: EventTarget, type: K | string, fn: (e: never) => void, opts?: AddEventListenerOptions) => {
    t.addEventListener(type, fn as EventListener, opts);
    offs.push(() => t.removeEventListener(type, fn as EventListener, opts));
  };
  const cam = stage.camera;
  /** the TV picture pass (crt.ts) */
  const crt = stage.crt;
  const worlds = new Worlds(stage.scene, cam);
  const view = () => ({ w: stage.w, h: stage.h });
  html.classList.add('flight-on');
  await ensureFonts();

  /* ── panels, with placeholders until the screenshots load ── */
  const canvases: (HTMLCanvasElement | null)[] = [];
  const panels = cfg.panels.map((p, i) => {
    let panel: Panel;
    if (p.kind === 'code') {
      const d = codePanel(p);
      panel = new Panel({ w: p.w, h: p.h, home: 1, worlds, tex: d.tex, texAspect: p.w / p.h, type: { type: d.type, typeX: d.typeX } });
      (panel.u.uType.value as THREE.Vector4).x = 0;
      canvases[i] = null;
    } else {
      const d = placeholderScreen(p.title, p.meta, p.world, p.w / p.h);
      panel = new Panel({ w: p.w, h: p.h, home: p.world === 'code' ? 1 : 0, worlds, tex: d.tex, texAspect: p.w / p.h, shadow: p.world === 'design' });
      canvases[i] = d.canvas;
    }
    panel.mesh.userData.i = i;
    panel.reveal = 0;
    panel.u.uReveal.value = 0;
    panel.scale = 0.4;
    stage.scene.add(panel.group);
    if (panel.shadow) stage.scene.add(panel.shadow);
    return panel;
  });

  /* ── the surface: each Design screen mirrored through the horizon, and the reflection is its code ── */
  const mirrors =
    cfg.mode === 'home'
      ? cfg.panels.flatMap((p, i) => {
          if (p.world !== 'design' || p.kind !== 'ui') return [];
          const src = cfg.panels.find((q) => q.kind === 'code' && q.slug === p.slug && q.code);
          const m = new Mirror(panels[i], worlds, src ? codePanel({ ...src, w: p.w, h: p.h }) : undefined);
          stage.scene.add(m.mesh);
          return [m];
        })
      : [];
  const stopById = new Map(cfg.stops.map((s) => [s.id, s]));
  const stopAt = (i: number) => stopById.get(cfg.panels[i].stop)?.at ?? 0;

  /* ── screenshots: per chapter, the current one plus the next ── */
  const loader = new THREE.TextureLoader();
  const loaded = new Set<number>();
  /** resolves once panel i's screenshot is on it (or failed) */
  const covers = new Map<number, Promise<void>>();
  const chapterOf = (s: number) => {
    const i = cfg.chapters.findIndex((c) => s >= c.start && s < c.start + c.len);
    return i < 0 ? cfg.chapters.length - 1 : i;
  };
  const texUrl = (t: { src: string; sm: string }) => (isPhone(view()) ? t.sm : t.src);
  const prep = (t: THREE.Texture) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  let alive = true;
  const loadChapter = (ch: number) => {
    cfg.panels.forEach((p, i) => {
      if (loaded.has(i) || !p.tex) return;
      const c = chapterOf(stopAt(i));
      if (c !== ch && c !== ch + 1) return;
      loaded.add(i);
      covers.set(
        i,
        new Promise<void>((done) =>
          loader.load(
            texUrl(p.tex!),
            (t) => {
              done();
              if (!alive) return t.dispose();
              panels[i].setCover(prep(t), p.tex!.w / p.tex!.h);
              stage.wake();
            },
            undefined,
            () => done(),
          ),
        ),
      );
      if (p.full)
        loader.load(texUrl(p.full), (t) => {
          if (!alive) return t.dispose();
          panels[i].setFull(prep(t), p.full!.w / p.full!.h);
        });
    });
  };

  /* ── 3D type ── */
  const words = new Map<string, Word3D>();
  let nameFrame: NameFrame = { s: nameScale(cfg, view(), NAME_W_GUESS), u: [-0.3, 0.2, 0] };
  const flight = new Flight(cfg, cam, track, getLenis);
  const fontUrl = cfg.font;
  const wordJobs = cfg.words.map(async (wc) => {
    const color = new THREE.Color(wc.world === 'code' ? HEX.fgC : HEX.fgD);
    const w = await Word3D.create(wc.text, wc.size, fontUrl, color);
    if (!alive) return w.dispose();
    w.group.position.set(...wc.pos);
    stage.scene.add(w.group);
    words.set(wc.id, w);
  });

  /* ── layout for this viewport ── */
  const layout = () => {
    const v = view();
    const phone = isPhone(v);
    const name = words.get('name');
    if (name) {
      const u = name.text.indexOf('U');
      const c = name.counter(u >= 0 ? u : Math.floor(name.letters.length / 2));
      nameFrame = { s: nameScale(cfg, v, name.width), u: [c.x, c.y, 0] };
      name.group.scale.setScalar(nameFrame.s);
    }
    flight.build(v, nameFrame);
    cfg.panels.forEach((p, i) => {
      const panel = panels[i];
      const pos = panelPos(cfg, i, v);
      panel.base.set(...pos);
      panel.fit = phone && p.kind === 'code' ? 0.62 : 1;
      panel.yaw = phone ? 0 : p.yaw;
      const key = cfg.keys.find((k) => k.frame === `panel:${p.pair ?? i}`);
      panel.faceYaw = key && p.kind === 'ui' && p.yaw !== 0 ? faceYaw(pos, resolveKey(cfg, key, v, nameFrame).cam) : 0;
    });
    fogFit = panelFit(v, 6.4, 11.5);
    stage.wake();
  };
  let fogFit = 1;
  offs.push(
    stage.onResizeDo(() => {
      layout();
    }),
  );

  /* ── overlay blocks ── */
  const blocks: Block[] = [...ui.querySelectorAll<HTMLElement>('[data-at]')].map((el) => ({
    el,
    at: Number(el.dataset.at),
    span: Number(el.dataset.span ?? 40),
    hold: el.dataset.hold,
    on: false,
    v: -1,
  }));
  const writeOn = [...ui.querySelectorAll<HTMLElement>('[data-writeon] .wo')];
  const visOf = (b: Block, s: number) => {
    let d = s - b.at;
    if (b.hold === 'end' && d > 0) d = 0;
    if (b.hold === 'start' && d < 0) d = 0;
    return 1 - sstep(0.4, 1, Math.abs(d) / b.span);
  };
  const syncBlocks = (s: number) => {
    for (const b of blocks) {
      const v = Math.round(visOf(b, s) * 1000) / 1000;
      if (v === b.v) continue;
      b.v = v;
      b.el.style.opacity = String(v);
      b.el.style.transform = `translate3d(0, ${((1 - v) * 28).toFixed(1)}px, 0)`;
      b.el.classList.toggle('is-live', v > 0.5);
      if (v > 0.6 && !b.on) {
        b.on = true;
        b.el.querySelectorAll<HTMLElement>('[data-rise]').forEach((el, n) => rise(el, { delay: n * 0.08 }));
      } else if (v < 0.04 && b.on) {
        b.on = false;
        b.el.querySelectorAll<HTMLElement>('[data-rise]').forEach((el) => el.classList.remove('is-risen'));
      }
    }
    // the arrival line inks in, word by word, from --fg-2 to --fg
    if (writeOn.length) {
      const p = clamp01(s / 70);
      writeOn.forEach((w, i) => w.style.setProperty('--k', clamp01(p * 1.6 * writeOn.length - i).toFixed(2)));
    }
  };

  /* ── header: progress hairline and the world links ── */
  const header = document.querySelector<HTMLElement>('[data-header]');
  const prog = document.querySelector<HTMLElement>('[data-progress]');
  const pos = prog?.querySelector<HTMLElement>('[data-pos]');
  if (prog) {
    const f = cfg.divide / cfg.total;
    prog.querySelector<HTMLElement>('[data-seg="design"]')?.style.setProperty('--f', String(f));
    prog.querySelector<HTMLElement>('[data-seg="code"]')?.style.setProperty('--f', String(1 - f));
    on(prog, 'click', (e: MouseEvent) => {
      const r = prog.getBoundingClientRect();
      travel(clamp01((e.clientX - r.left) / r.width) * cfg.total);
    });
    // the visit, stamped: a square per project stop, filled once the camera has held on it (lib/visit.ts)
    const ticks: HTMLElement[] = [];
    cfg.stops.forEach((st) => {
      if (st.kind !== 'panel') return;
      const t = document.createElement('span');
      const slug = st.id.slice(2);
      t.className = 'hd__tick';
      t.dataset.slug = slug;
      t.style.left = `${((st.at / cfg.total) * 100).toFixed(3)}%`;
      t.classList.toggle('is-seen', hasSeen(slug));
      prog.insertBefore(t, pos ?? null);
      ticks.push(t);
    });
    offs.push(onSeen((slug) => ticks.forEach((t) => t.dataset.slug === slug && t.classList.add('is-seen'))));
    offs.push(() => ticks.forEach((t) => t.remove()));
  }
  /* long jumps cut behind the horizon wipe and settle the last stretch; neighbouring stops glide */
  function travel(at: number) {
    if (flying || jumping()) return;
    const from = flight.raw;
    const lo = Math.min(from, at) + 2;
    const hi = Math.max(from, at) - 2;
    if (!cfg.stops.some((st) => st.at > lo && st.at < hi)) {
      flight.goTo(at, 1.6, expoInOut);
      return;
    }
    const dir = Math.sign(at - from);
    // approach from the side we come from, never past the neighbouring stop
    const nb = dir > 0 ? cfg.stops.filter((st) => st.at < at - 0.5).pop()?.at : cfg.stops.find((st) => st.at > at + 0.5)?.at;
    const approach = Math.min(40, nb === undefined ? 40 : Math.abs(at - nb) / 2);
    const start = Math.min(cfg.total, Math.max(0, at - dir * approach));
    const j = wipeJump(() => {
      endIntro();
      const y = flight.stopPx(start);
      getLenis()?.scrollTo(y, { immediate: true, force: true });
      scrollTo(0, y);
      flight.snap();
      revealNear(flight.s);
      update(0, stage.time);
      stage.renderNow();
    });
    if (!j) {
      flight.goTo(at, 1.6, expoInOut);
      return;
    }
    j.ready.then(() => {
      if (!alive) return;
      flight.goTo(at, 1.1, expoOut);
      stage.wake();
    });
  }
  const worldLinks = [...document.querySelectorAll<HTMLElement>('[data-world-link]')];
  const markWorld = (name: string) => worldLinks.forEach((a) => a.classList.toggle('is-world', a.dataset.worldLink === name));
  markWorld(html.dataset.world ?? 'design');
  on(document, 'tw:world', (e: CustomEvent<string>) => markWorld(e.detail));
  // capture phase: the ClientRouter's own click listener would otherwise navigate first
  on(document, 'click', (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const t = e.target as HTMLElement;
    const fly = t.closest<HTMLElement>('[data-fly]');
    const flyStop = t.closest<HTMLElement>('[data-fly-stop]');
    const open = t.closest<HTMLAnchorElement>('[data-open]');
    if (fly) {
      const at = cfg.fly[fly.dataset.fly as keyof FlightConfig['fly']];
      if (at === undefined) return; // not in this flight: let the link navigate
      e.preventDefault();
      travel(at);
    } else if (flyStop) {
      const st = stopById.get(flyStop.dataset.flyStop!);
      if (!st) return;
      e.preventDefault();
      travel(st.at);
    } else if (open) {
      const i = Number(open.dataset.open);
      if (!Number.isFinite(i) || !panels[i]) return;
      e.preventDefault();
      flyInto(i, open.href);
    } else if (!t.closest('a, button, input, .fl-block.is-live, [data-header], .cv')) {
      const hit = pick(e.clientX, e.clientY);
      if (hit !== null) {
        e.preventDefault();
        flyInto(hit, cfg.panels[hit].href);
      }
    }
  }, { capture: true });
  // focus moves the flight: tabbing to a card's link brings its stop to the camera
  on(ui, 'focusin', (e: FocusEvent) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-at]');
    if (!b) return;
    const at = Number(b.dataset.at);
    if (Math.abs(flight.raw - at) > 3) flight.goTo(at, 0.9);
  });

  /* ── pointer: camera sway, panel hover, cursor label ── */
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const meshes = panels.map((p) => p.mesh);
  let hovered: number | null = null;
  let lastPick = 0;
  let world = cfg.worldRule === 'code' ? 1 : 0;
  let split = 0;
  const pick = (x: number, y: number): number | null => {
    ndc.set((x / stage.w) * 2 - 1, -(y / stage.h) * 2 + 1);
    // the picture is drawn through the tube's bulge, so pick what is actually under the pointer
    warpNdc(ndc, crt?.amount ?? 0, stage.w / stage.h);
    ray.setFromCamera(ndc, cam);
    const cur = world >= 0.5 ? 1 : 0;
    const live = meshes.filter((_m, i) => panels[i].revealed && cfg.panels[i].kind === 'ui' && (split > 0.5 || (cfg.panels[i].world === 'code' ? 1 : 0) === cur));
    const hit = ray.intersectObjects(live, false)[0];
    if (!hit) return null;
    const i = hit.object.userData.i as number;
    if (hit.uv) panels[i].aim(hit.uv.x - 0.5, hit.uv.y - 0.5);
    return i;
  };
  const setHovered = (i: number | null) => {
    if (i === hovered) return;
    if (hovered !== null) panels[hovered].setHover(false);
    hovered = i;
    if (i !== null) panels[i].setHover(true);
    document.body.style.cursor = i !== null ? 'pointer' : '';
    document.dispatchEvent(new CustomEvent('tw:cursor', { detail: i !== null ? 'open' : '' }));
    stage.wake();
  };
  on(window, 'pointermove', (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
    flight.pointer((e.clientX / stage.w) * 2 - 1, (e.clientY / stage.h) * 2 - 1);
    stage.wake();
    const now = performance.now();
    if (now - lastPick < 40 || flying) return;
    lastPick = now;
    const t = e.target as HTMLElement;
    setHovered(t.closest('.fl-block.is-live, [data-header], .cv') ? null : pick(e.clientX, e.clientY));
  }, { passive: true });
  on(document.documentElement, 'pointerleave', () => {
    flight.pointer(0, 0);
    setHovered(null);
  });
  on(window, 'scroll', () => stage.wake(), { passive: true });

  /* ── into a project: the camera flies at the panel until it fills the viewport ── */
  let flying = false;
  /** where the camera sits when panel i fills the viewport (cover), looking at its centre */
  const filledPos = (i: number) => {
    const p = panels[i];
    const n = new THREE.Vector3(Math.sin(p.faceYaw), 0, Math.cos(p.faceYaw));
    const D = Math.min(p.h / (2 * TAN), p.w / (2 * TAN * (stage.w / stage.h))) * 0.995;
    return p.base.clone().addScaledVector(n, D);
  };

  /* ── back from a project: start filled by its panel (under the case hero's ghost), then pull out ── */
  function holdFilled(i: number) {
    const p = panels[i];
    flying = true;
    p.locked = true;
    p.face = 1;
    flight.hold = { pos: filledPos(i), look: p.base.clone() };
    if (crt) crt.amount = 0;
    ui.style.opacity = '0';
  }
  async function flyOut(i: number, ghost: HTMLElement | null) {
    const p = panels[i];
    const hold = flight.hold;
    if (!hold) return;
    // the screenshot has to be on the panel before the ghost lifts (capped, so a slow image never strands it)
    await Promise.race([covers.get(i) ?? Promise.resolve(), new Promise((r) => setTimeout(r, 1500))]);
    if (!alive) return;
    stage.renderNow();
    ghost?.remove();
    const pos = new THREE.Vector3();
    const look = new THREE.Vector3();
    flight.pose(flight.s, pos, look);
    const tl = gsap.timeline({
      onComplete: () => {
        if (!alive) return;
        flight.hold = null;
        p.locked = false;
        flying = false;
        stage.wake();
      },
    });
    tl.to(hold.pos, { x: pos.x, y: pos.y, z: pos.z, duration: 1.1, ease: 'expo.inOut' }, 0);
    tl.to(hold.look, { x: look.x, y: look.y, z: look.z, duration: 1.1, ease: 'expo.inOut' }, 0);
    tl.to(ui, { opacity: 1, duration: 0.5, ease: 'power2.out', clearProps: 'opacity' }, 0.7);
    if (crt) tl.to(crt, { amount: 1, duration: 1.1, ease: 'expo.inOut' }, 0);
    offs.push(() => tl.kill());
    busyUntil = performance.now() + 1300;
    stage.wake();
  }
  async function flyInto(i: number, href: string) {
    if (flying) return;
    flying = true;
    setHovered(null);
    const pc = cfg.panels[i];
    const p = panels[i];
    saveResume({ path: location.pathname, stop: pc.stop });
    p.locked = true;
    p.setHover(false);
    flight.hold = { pos: cam.position.clone(), look: flight.look.clone() };
    const to = filledPos(i);
    const tl = gsap.timeline();
    tl.to(flight.hold.pos, { x: to.x, y: to.y, z: to.z, duration: 1, ease: 'expo.inOut' }, 0);
    tl.to(flight.hold.look, { x: p.base.x, y: p.base.y, z: p.base.z, duration: 1, ease: 'expo.inOut' }, 0);
    tl.to(p, { face: 1, duration: 0.8, ease: 'expo.inOut' }, 0);
    tl.to(ui, { opacity: 0, duration: 0.35, ease: 'power2.out' }, 0);
    // the tube flattens as the panel squares up, so it lands exactly under its frame-matched image
    if (crt) tl.to(crt, { amount: 0, duration: 1, ease: 'expo.inOut' }, 0);
    busyUntil = performance.now() + 1100;
    stage.wake();
    const img = new Image();
    img.alt = '';
    img.className = 'fl-ghost';
    img.src = pc.tex && loaded.has(i) ? texUrl(pc.tex) : (canvases[i]?.toDataURL('image/webp', 0.92) ?? '');
    if (pc.tex && pc.tex.h > pc.tex.w / (pc.w / pc.h)) img.style.objectPosition = '50% 0%';
    img.style.viewTransitionName = `hero-${pc.slug}`;
    await Promise.all([tl.then(), img.decode().catch(() => {})]);
    if (!alive) return;
    document.body.append(img);
    vt.hero = pc.slug;
    navigate(href);
  }

  /* ── the intro: once per session, at most 1.8s, skipped on any input ── */
  let intro: { springs: Spring[][]; until: number } | null = null;
  const endIntro = () => {
    if (!intro) return;
    intro.springs.forEach((s) => s.forEach((sp) => sp.snap(0)));
    gsap.killTweensOf(flight);
    flight.back = 0;
    gsap.set(writeOn, { opacity: 1, y: 0 });
    intro = null;
    html.classList.remove('is-intro');
    stage.wake();
  };
  const startIntro = (name: Word3D) => {
    try {
      sessionStorage.setItem('tw-intro', '1');
    } catch {}
    const v = view();
    const s = nameFrame.s;
    const halfW = (24 * TAN * (v.w / v.h)) / s;
    const halfH = (24 * TAN) / s;
    const springs = name.letters.map(() => [new Spring(0, 70, 14), new Spring(0, 70, 14), new Spring(0, 60, 13)]);
    springs.forEach((sp, i) => {
      sp[0].snap((Math.random() * 2 - 1) * halfW);
      sp[1].snap((Math.random() * 2 - 1) * halfH);
      sp[2].snap((-40 + Math.random() * 50) / s);
      setTimeout(() => sp.forEach((x) => (x.target = 0)), 90 + i * 70);
    });
    intro = { springs, until: performance.now() + 1800 };
    flight.back = 0.15;
    gsap.to(flight, { back: 0, duration: 1.6, ease: 'expo.out' });
    gsap.fromTo(writeOn, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.9, ease: 'expo.out', stagger: 0.035, delay: 0.45 });
    const skip = () => endIntro();
    for (const t of ['keydown', 'wheel', 'pointerdown', 'touchstart']) on(window, t, skip, { once: true, passive: true });
  };

  /** panels within reach of `s` show fully at once (resume, wipe jumps) */
  const revealNear = (s: number) =>
    panels.forEach((p, i) => {
      if (Math.abs(stopAt(i) - s) < 170) {
        gsap.killTweensOf(p);
        p.revealed = true;
        p.reveal = 1;
        p.u.uReveal.value = 1;
        p.scale = 1;
      }
    });

  /* ── per frame ── */
  let busyUntil = 0;
  let lastCh = -1;
  const typed = new Set<number>();
  const fg = new THREE.Color();
  const update = (dt: number, time: number) => {
    let busy = flight.update(dt, time);
    const s = flight.s;
    const camY = cam.position.y;
    world = cfg.worldRule === 'camera' ? sstep(1.2, -1.2, camY) : cfg.worldRule === 'code' ? 1 : 0;
    split = cfg.worldRule === 'camera' ? Math.max(sample(cfg.tracks.split, s), 1 - sstep(1.6, 4.5, Math.abs(camY))) : 0;
    worlds.set(world, split, sample(cfg.tracks.line, s), sample(cfg.tracks.fog, s) * fogFit);
    const ch = chapterOf(s);
    if (ch !== lastCh) {
      lastCh = ch;
      loadChapter(ch);
    }
    // the stop nearest the camera
    let cur = -1;
    let best = 26;
    cfg.stops.forEach((st, i) => {
      const d = Math.abs(s - st.at);
      if (d < best) {
        best = d;
        cur = i;
      }
    });
    const curStop = cfg.stops[cur];
    // a project counts as seen once the camera holds on its stop, not while it rushes past (lib/visit.ts)
    if (curStop?.kind === 'panel' && best < 10 && flight.speed < 40 && !flying) markSeen(curStop.id.slice(2));
    panels.forEach((p, i) => {
      const at = stopAt(i);
      const d = Math.abs(s - at);
      if (!p.locked) p.face = 1 - sstep(0, 75, d);
      if (!p.revealed && d < 170) {
        p.revealed = true;
        gsap.to(p, { reveal: 1, duration: 1.4, ease: 'expo.out', delay: cfg.panels[i].kind === 'code' ? 0.15 : 0 });
        gsap.to(p, { scale: 1, duration: 1.4, ease: 'expo.out' });
        busyUntil = Math.max(busyUntil, performance.now() + 1600);
      }
      const act = curStop && curStop.id === cfg.panels[i].stop ? 1 : 0;
      const ua = p.u.uActive.value as number;
      p.u.uActive.value = ua + (act - ua) * (1 - Math.exp(-8 * dt));
      if (Math.abs(act - (p.u.uActive.value as number)) > 0.002) busy = true;
      // code lines type on as the panel arrives, and again on the next visit
      if (cfg.panels[i].kind === 'code') {
        const ty = p.u.uType.value as THREE.Vector4;
        if (d < 30 && !typed.has(i)) {
          typed.add(i);
          gsap.fromTo(ty, { x: 0 }, { x: 1, duration: 0.5 + ty.w * 0.07, ease: 'none' });
          busyUntil = Math.max(busyUntil, performance.now() + (0.6 + ty.w * 0.07) * 1000);
        } else if (d > 100 && typed.has(i)) {
          typed.delete(i);
          ty.x = 0;
        }
      }
      if (p.update(dt, flight.speed, world)) busy = true;
    });
    // the reflection follows the poses just set; its ripple phase is the scroll position
    const mir = sample(cfg.tracks.mirror, s);
    mirrors.forEach((m) => m.update(mir, s * 0.06));
    // type
    const name = words.get('name');
    const nc = cfg.words.find((w) => w.id === 'name');
    if (name && nc) {
      name.group.visible = !nc.part || s < nc.part[1] + 40;
      const part = nc.part ? clamp01((s - nc.part[0]) / (nc.part[1] - nc.part[0])) : 0;
      const ui0 = name.text.indexOf('U');
      name.letters.forEach((l, i) => {
        const dI = i - ui0;
        const k = clamp01((part - Math.abs(dI) * 0.05) / 0.75);
        const e = 1 - Math.pow(1 - k, 3);
        const sg = Math.sign(dI);
        l.off.set(sg * (1.4 + Math.abs(dI) * 1.2) * e, 0, (dI % 2 ? 1 : -1) * (2.5 + Math.abs(dI) * 1.6) * e * (dI === 0 ? 0 : 1));
        l.rot.set(0, sg * 0.6 * e, 0);
        if (intro) {
          const sp = intro.springs[i];
          l.off.x += sp[0].step(dt);
          l.off.y += sp[1].step(dt);
          l.off.z += sp[2].step(dt);
        }
      });
      name.apply();
      if (intro) {
        busy = true;
        if (performance.now() > intro.until || intro.springs.every((sp) => sp.every((x) => x.settled && x.target === 0))) endIntro();
      }
    }
    const dw = words.get('design');
    const dc = cfg.words.find((w) => w.id === 'design');
    if (dw && dc?.turn) {
      const [a, b] = dc.turn;
      const app = clamp01((s - (a - 90)) / 90);
      dw.group.visible = s > a - 110 && s < b + 220 && world < 0.6;
      dw.group.rotation.y = sstep(a, b, s) * 1.5;
      dw.letters.forEach((l, i) => {
        const k = clamp01(app * 1.6 - i * 0.1);
        l.off.set(0, 0, -(1 - (1 - Math.pow(1 - k, 3))) * 9);
      });
      dw.apply();
    }
    const cw = words.get('code');
    const cc = cfg.stops.find((st) => st.id === 'code');
    if (cw && cc) {
      const app = clamp01((s - (cc.at - 90)) / 90);
      cw.group.visible = (world > 0.4 || split > 0.3) && s < cc.at + 260;
      cw.letters.forEach((l, i) => {
        const k = cfg.mode === 'code' ? 1 : clamp01(app * 1.6 - i * 0.12);
        l.off.set(0, 0, -(1 - (1 - Math.pow(1 - k, 3))) * 9);
      });
      cw.apply();
      fg.set(HEX.fgC);
      cw.setColor(fg, clamp01(world * 1.5));
    }
    // the header sits in the light half while the worlds are split, so it takes the light colours there
    const scope = split > 0.5 ? 'design' : '';
    if (header && header.dataset.scope !== scope) {
      if (scope) header.dataset.scope = scope;
      else delete header.dataset.scope;
    }
    syncBlocks(s);
    if (pos && prog) pos.style.setProperty('--x', `${((s / cfg.total) * prog.clientWidth).toFixed(1)}px`);
    return busy || performance.now() < busyUntil || flying;
  };

  /* ── go ── */
  await Promise.all(wordJobs).catch(() => {});
  if (!alive) return () => {};
  layout();
  const resume = takeResume(location.pathname);
  const rst = resume ? stopById.get(resume.stop) : undefined;
  if (rst) {
    const y = flight.stopPx(rst.at);
    getLenis()?.scrollTo(y, { immediate: true, force: true });
    scrollTo(0, y);
  }
  flight.snap();
  // panels already in reach show at once on a resume
  if (rst) revealNear(flight.s);
  // back from a project with its hero on screen: open filled by that panel, under the ghost
  const ghost = document.querySelector<HTMLElement>('.fl-ghost');
  const outOf = rst && ghost && rst.panel !== undefined ? rst.panel : null;
  if (outOf !== null) holdFilled(outOf);
  if (import.meta.env.DEV) (window as unknown as { __flight: unknown }).__flight = { flight, cfg, panels, stage };
  offs.push(stage.add(update));
  update(0, 0);
  stage.renderNow();
  html.classList.add('flight-ready');
  document.dispatchEvent(new CustomEvent('tw:flight-ready'));
  const name = words.get('name');
  if (name && html.classList.contains('is-intro') && cfg.mode === 'home' && flight.raw < 2 && !rst) startIntro(name);
  else html.classList.remove('is-intro');
  // the back-transition ghost hands over to the real panel, and the camera pulls back out
  vt.finished.then(() => {
    if (outOf !== null) flyOut(outOf, ghost);
    else
      document.querySelectorAll<HTMLElement>('.fl-ghost').forEach((g) => {
        const a = g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' });
        a.finished.then(() => g.remove());
      });
  });

  return () => {
    alive = false;
    endIntro();
    offs.forEach((f) => f());
    gsap.killTweensOf([flight, ui, ...panels, ...panels.map((p) => p.u.uType.value), ...(crt ? [crt] : [])]);
    flight.dispose();
    words.forEach((w) => w.dispose());
    panels.forEach((p) => p.dispose());
    mirrors.forEach((m) => m.dispose());
    releaseShadow();
    stage.dispose();
    worlds.releaseDom();
    document.body.style.cursor = '';
    document.dispatchEvent(new CustomEvent('tw:cursor', { detail: '' }));
    if (header) delete header.dataset.scope;
    html.classList.remove('flight-on', 'flight-ready', 'is-intro');
  };
}
