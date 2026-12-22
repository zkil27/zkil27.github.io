# Design System: Two Worlds

Exact values (timings, uniforms, params, fog ranges) live in the code and its header comments. This file holds the intent and the rules. When the two disagree, the code is the current state and this file is the intent, so ask John which one is right.

## Overview

The site is one fixed 3D scene, and scrolling flies a camera through it. The camera starts on the name "ESCUETA" and flies through the counter of its U into the light **Design** world, where project screens hang as thin panels on a loose descending curve. It then levels out over a horizon and dives through it into the dark **Code** world, where screens hang in a straight column, each beside a real snippet from its repo. Finally it pulls back until both worlds show at once, then settles on contact. Scrolling back flies back.

Inspiration (references only, not copied): carterogunsola.com, patricktischendorf.de, jeppesen.dev, get-daffed.com, chefmasanyc.com, webdesign.kernjosh.com.

## Colour

One attribute, `html[data-world="design"|"code"]`, picks the world. The crossing tweens `--w` (0 light, 1 dark) on `<html>`, and every token is mixed from it with `color-mix` (`src/styles/global.css`), so the DOM and the 3D change together. Any element with `[data-world]` or `[data-scope]` re-mixes the tokens for its subtree.

| Token | Design (light) | Code (dark) |
|---|---|---|
| `--bg` | `#F1EFEA` | `#0B0B0D` |
| `--fg` | `#141416` (16.0:1) | `#ECEAE6` (16.4:1) |
| `--fg-2` | `#5E5C58` (5.81:1) | `#9A978F` (6.74:1) |
| `--line` | `rgba(20,20,22,.12)` | `rgba(236,234,230,.12)` |
| `--accent` | `#B79CFF` lavender in both worlds | |

- On light, lavender is only a fill with dark text (8.07:1), never text (1.98:1). On dark it may be text (8.63:1). `--accent-text` resolves to `--fg` on light and lavender on dark.
- The DOM crosses on a steeper curve than the 3D, so text never sits grey on grey for long.
- The only decorative textures are the TV glass and the signature field.

### TV glass (`src/components/Crt.astro`, `src/lib/three/crt.ts`)

- A thin ink bezel frames the viewport in both worlds. The opening has rounded corners and slightly bowed edges. The page has no visible scrollbar, so the casing runs unbroken to the window's edge (inner scrollers keep theirs). `theme-color` is ink, so the browser chrome reads as casing.
- Only the WebGL picture warps; DOM type stays flat. Pointer picking uses the same warp (`warpNdc`). The fly-into transition takes the warp to 0 so the panel lands flat under its frame-matched image.
- Grain moves only while there is scroll, wheel or pointer input, then holds still. With reduced motion it never moves.
- Never: scanlines, flicker, chromatic split or type-edge grain.
- **Direction for anything TV-like: a well-designed set, not a broken one.** Borrow what a set does (power on, standby, change channel) and how it was designed (Brionvega, Braun, Sony Profeel), never its defects. One TV moment at a time, triggered by the visitor, never looping. Static, colour bars, VHS and CRT-room "OS" portfolios are template territory now, so they stay out.
- **Power on, smoked glass** (Brionvega Black ST/201, whose screen is invisible until the set is on). The first page of a session starts behind dark glass and warms up in CSS from the first paint: 0.5s dark, then 1.1s up. It never waits on a script, any input clears it in 220ms, and it is skipped with reduced motion (`html.tv-boot`, Base.astro head script).
- **Power light.** The wordmark's round dot is the set's power light. In standby (`html.is-standby`, after 90s idle or a long time away) it sinks to ink-violet and comes back on wake with a small spring.
- **Damper wires** (a Trinitron's aperture grille wires). Two static 1px hairlines at a third and two thirds of the glass, 5% ink, light world only, as on the real tubes. These are not scanlines: there are only two, they never move, and they disappear in the dark world.
- Mocked, not built: a control strip on the bottom of the casing (Sony Profeel, Braun), holding the progress line as a tuning scale, the wordmark as the maker's badge with the dot as the power light, and the nav and CTA as the set's controls. See `.impeccable/mocks/control-strip-*.png`.

### Signature field, "Full stop · Snap" (`src/lib/signature/`)

- Small ink squares on a brick lattice, very faint. Ink runs at about half the paper alpha, because light marks on dark read louder. The unit is square on purpose; only the wordmark's dot is round.
- It never moves on its own. Cursor and scroll knock squares loose; as the energy decays they click back one by one. After a few idle seconds the field sinks a little further.
- On the site the field runs as Streak flow (below), at ambient strength.
- It renders in the flight background shader on flight pages and the 404, so 3D panels cover it. Elsewhere it is a fixed canvas behind the page. With reduced motion or no WebGL it becomes a static SVG tile of the rest state.
- `[data-sig-calm]` fades the field under secondary text: intro line, hints, captions, card taglines, meta and links, the case overview, and the About bio and columns.
- `?sig=tune` (dev) has live sliders. `npm run brand` exports the quiet field from `/brand/pattern` into `brand/`.

### Brand light, "Streak flow" (`src/lib/brand-light/`)

The loud version of the signature, for banners, posts, the OG image and wallpapers. The site carries a quiet version of it.

- One slow lavender light falls across ink. Only the signature's own squares draw it, on the same lattice. In the light, squares stretch into short streaks along a slow noise flow, with a bright head and a fading tail. In the dark they are the resting field.
- One hue on a ramp: ink `#0B0B0D` → violet `#2A2140` → lavender `#B79CFF` → lavender-white `#EDE6FF`. On paper the streaks lean ink-violet, because lavender alone washes out on a light ground.
- Wordmark: "Escueta" in Inter Tight 620 (−0.05em), `#ECEAE6`, with the round lavender dot. The light dims under it to keep about 16:1 contrast. On LinkedIn and X it sits on the right, clear of the profile photo.
- `npm run brand -- --style=light [--video] [--q="…"]` renders `/brand/light` into `brand/light/` and copies the OG image to `public/og.png`. Don't edit `public/og.png` by hand. `/brand/lab` still has all five candidates.

## Type

- Inter Tight Variable for everything. Instrument Serif italic for one or two accent words per heading (`<em class="it">`, or `*word*` in content).
- Headings: weight 580, tracking −0.045em, line-height 0.95.
- Code world: numbers use `tabular-nums`; `.label` is Inter Tight 12px, +0.02em. No mono font in the UI. Only the code snippets use the system monospace.
- 3D type (troika SDF) uses the static `@fontsource/inter-tight` 600 WOFF, because troika ignores variable-font axes.

| Token | Size |
|---|---|
| `--t-mega` | 22vw |
| `--t-xl` | clamp(48px, 7vw, 128px) |
| `--t-l` | clamp(32px, 4vw, 64px) |
| `--t-m` | clamp(20px, 1.8vw, 28px) |
| `--t-body` | clamp(16px, 1.05vw, 18px) |
| `--t-s` | 13px |

## Motion

- GSAP (ScrollTrigger, SplitText) drives DOM type and sequences. `motion-core.ts` springs drive pointer values. One render loop, owned by the 3D stage, drives everything 3D.
- Eases: `expo.out` for entrances, `expo.inOut` for camera moves (CSS `--ease-inout`), springs for hover.
- `rise()` (`src/lib/motion.ts`) is the only heading entrance: SplitText lines rise from their own masks, then the split is reverted.
- Every effect has a reduced-motion path (see "No flight").

## The 3D stage (`src/lib/three/`, lazy-loaded)

Each file's header comment describes its role. The rules that cut across files:

- One `WebGLRenderer` on a fixed canvas, aria-hidden. It renders on demand and sleeps when nothing moves; keep it that way.
- Screens, type and background use `toneMapped: false` so they match the DOM tokens exactly.
- `frames.ts` is pure pose math with no three.js, shared by the stage and the back-transition ghost. Keep it free of three.js.
- Panels curve like a curved monitor and bend more with scroll speed, tilt toward the pointer on hover, and wipe in top to bottom. The current stop gets a faint lavender rim in the dark world only. In the light world a panel has a 1px darker rim and a soft floor shadow; in the dark world it is emissive. No frames or handles beyond the rim.

## Chapters (`src/data/flight.ts`)

Lengths are in vh. Keys are camera poses at scroll positions.

| # | Chapter | Length | Notes |
|---|---|---|---|
| 0 | Arrival | 100 | "ESCUETA" fills the width and sits low. The line writes on. |
| 1 | Through the name | 120 | Letters part, staggered out from the U, and the camera flies through the U's counter. |
| 2 | Design | 80 + 90 per stop | Panels alternate sides down an S-curve. |
| 3 | The surface | 140 | The camera levels over the horizon and tips down through it. The world follows the camera's side of the surface, so the crossing is scrubbed and reverses on the way up. |
| 4 | Code | 80 + 90 per stop | A straight column. Each stop pairs the UI panel with a code panel. |
| 5 | Overview → contact | 160 | The camera pulls back until both worlds fill the frame, then settles on contact, dark. |

- **The surface reflects, and the reflection is the code** (`src/lib/three/mirror.ts`, home only). Each Design panel has a twin mirrored through the horizon. Where the project also hangs in the Code world, the twin shows its real snippet, type only, in one hue: ink-violet `#2A2140` on paper, lavender on ink. Otherwise it reflects the screenshot. It follows the panel's pose and bend, breaks into sideways slivers that move only with scroll, and fades with depth and fog. In chapter 3 the camera holds low over the water to frame the last screen above its code, and the reflection dissolves to reveal the Code title (`tracks.mirror`).
- A project's `world` in the content schema is its primary world. A project with both disciplines gets a twin stop in the other world showing `01.webp`, and its card links ("Also in …", "Primary in …") fly between the two.
- `/design` is a Design title intro, chapter 2, then contact, light only (it opens on the Design title, not the name). `/code` is a Code title intro, the column, then contact, dark from the start. Both list their projects as plain links in the first block.
- Detents glide to a nearby stop when scrolling slows. They never block free scrolling and are skipped during touches.

## The overlay (`#flight-ui`)

- Every stop has a real HTML block over the canvas (`data-at`, `data-span`, `data-hold`). Its opacity and lift follow the camera. Focusing a link inside a block glides the flight to that stop. On phones the cards become bottom sheets and the panel lifts above them.
- Header: Design · Code · About and the lavender "Start a project" pill. On flight pages these fly the camera instead of navigating. The active world gets a lavender underline. A progress hairline, split light and dark, has a dot at the camera and is clickable. Each project stop is a small open square on it, stamped solid once the camera has held on that stop (square like the signature's unit; only the camera dot is round).
- **The visit, logged** (`src/lib/visit.ts`): the site keeps track of the visitor the way John's systems track parcels. Projects seen, case studies opened and time here are kept in `sessionStorage` for the tab only and read back in one line above every contact block ("5 of 8 projects seen · 1 case study opened · 3 minutes"). Hidden until a project is seen. On the stacked page a card counts once half of it has been on screen. The header takes the light colours while the worlds are split.
- The cursor label is native, plus a lavender "open" over panels. The CV tab is a slim world-coloured tab on the right edge.

## Transitions

1. **Into a project:** the camera flies at the panel while it unbends and grows to fill the viewport. A frame-matched `<img>` named `hero-<slug>` covers it, and the ClientRouter morphs it into the full-bleed case hero. The title then rises.
2. **Back:** the stop is kept in `sessionStorage` (`tw-resume`). A ghost `hero-<slug>` is placed at the panel's projected rectangle (`frames.ts`), the hero shrinks into it, and the flight resumes at the stop.
3. **Other pages:** the horizon wipe, drawn as a TV changing channel (860ms, `--d-tv`). The old picture collapses top and bottom into one lavender hairline across the middle of the glass, and the new page opens out of that line. The header, CV tab and TV casing hold still. The ground behind is the new page's `--bg`, so nothing dips to black or flashes. Long in-page jumps use the same wipe.
4. **Intro:** once per session, at most 1.8s, skipped on any input. Letters assemble from scattered depth, the line writes on, and the camera eases in.
5. **Pull to continue:** at the end of a case study the next screenshot rises with overscroll and navigates with transition 1 at 100%. The "Next project" link does the same.

## No flight (reduced motion or no WebGL)

`html.no-flight` is the default in the markup. The head script removes it only when motion is allowed and a WebGL probe succeeds. `?noflight` forces it on, and `html[data-flight-off]` plus a console line give the reason. Every overlay block then stacks as a normal page: light sections, then dark, with static screenshots and HTML snippets. Transitions become a 200ms crossfade. Case pages drop the tilt, pin, count-up and pull, and the next link is a plain link.

## Case study

The page takes its project's world colours. In order:

1. Hero: full-bleed screenshot, title (`--t-xl`), tagline (`--t-m`), and Role · Year · For · Stack.
2. Body: MDX in a 62ch column, headings rise per line.
3. A pull quote in Instrument Serif italic.
4. Gallery: images tilt and scale in on scroll, lean toward the pointer, and open in the lightbox.
5. Process: a pinned horizontal strip with big numerals.
6. "From the repo": real snippets with file and line numbers, plus the GitHub link when the repo is public.
7. Stats that count up once.
8. The contact footer.
9. Pull to continue.

## Do's and don'ts

### Do

- Replace placeholders with real screenshots as John supplies them. Until then, keep placeholders honest and labelled.
- Keep lavender the only accent, and use it as a fill on light.
- Animate transforms, opacity and uniforms. Keep the flight render-on-demand.
- Put every piece of content in the DOM, in reading order. The canvas is decoration.

### Don't

- Don't bring back anything on the "Never bring back" list below.
- Don't put lavender text on light, or `--fg-2` on lavender.
- Don't block free scrolling, flash, or strobe. The crossing is scrubbed, never a flash.
- Don't fabricate screenshots, snippets, metrics, testimonials or logos.

## Decision log

- **2026-11-30: Riso zine rejected; Two Worlds adopted.** John found the risograph zine "kinda ugly and not clear". Kept from it: lavender `#B79CFF`, the hero name "ESCUETA" only, the content collection, `motion-core.ts`, Lenis, the ClientRouter and the CV tab. The riso build is backed up at `C:\dev\realportfolio-riso-backup.zip`.

  **Never bring back:** the dandelion or seeds; corner-handle "rig" boxes; dot or particle clouds; busy grids in the hero; stationery props; riso effects; the snap reel and mono corner-label UI.
- **2026-11-30: the 3D name uses the static Inter Tight 600 WOFF**, not the variable WOFF2. troika renders a variable font's default instance and can't select weight 600.
- **2026-11-30: code snippets are real and verbatim** (`src/data/snippets/*.json`, with repo path and line numbers).
- **2026-11-30: media lives in `src/assets/media/`**, so Astro can produce WebP textures at build time.
- **2026-12-01: signature field "Full stop · Snap" adopted.** About 20 candidates were rejected first: themed metaphors (waterline, marbling, guilloché, blinds, filings, commit signal), hairline marks ("kinda ugly"), and moiré, emboss and reaction-diffusion ("not subtle enough"). John wanted an abstract mark with no theme, "there but it disappears if you don't pay attention", usable on banners. It is a fixed lattice you can disturb, not a particle cloud, so the dot-cloud ban still stands.
- **2026-12-02: TV glass adopted, quiet version.** A louder pass with type-edge grain was rejected.
- **2026-12-22: three signature moves added** to make the site its own: the surface reflection as code, the TV channel-change wipe, and the visit log with stamped stops. A half-finished "ink on twos" pass (outlines, screentone fog, speed lines; its `lib/ink.ts` and `lib/three/ink.ts` were never written, which broke the flight) was rolled back to keep the site running. Its state before the rollback is in `C:\dev\realportfolio-pre-ideas-backup.zip`.
- **2026-12-03: brand light "Streak flow" adopted.** At banner size the quiet field disappeared, and John wanted a mark for LinkedIn. Grainy gradient blobs are everywhere on Awwwards, so the light is drawn only with John's own lattice squares. John chose Streak flow from five candidates in `/brand/lab`; it replaced the paper Snap OG. The same day he asked for it on the site too, at ambient strength, with calm zones under secondary text. Loud outside the site, quiet on it.
