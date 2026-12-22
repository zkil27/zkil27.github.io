// Dev-only asset pipeline for the real-object layer and the paper grain tile.
// usage: node scripts/objects.mjs [--only=parcel,tag] [--raw=.impeccable/mocks/objects-raw] [--out=public/objects]
//        node scripts/objects.mjs --set=props [--only=tape-1]   (Studio Table props, see PROPS)
//        node scripts/objects.mjs --set=portrait [--raw=.impeccable/mocks/me-raw]   (John's portrait shot on chroma green)
// Inputs are Figma AI generations on chroma green (see PROMPTS). Requires ffmpeg on PATH.
// Per object it writes <key>.webp (keyed, alpha, 2x display), <key>.shadow.webp (plum alpha
// silhouette, same canvas, offset at runtime along the 315deg light) and <key>.webp.json (prompt sidecar).
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? true];
  }),
);
const RAW = args.raw ?? '.impeccable/mocks/objects-raw';
const OUT = args.out ?? 'public/objects';
const ONLY = args.only ? String(args.only).split(',') : null;
mkdirSync(OUT, { recursive: true });

// true relative scale: every object ships at the same px per real centimetre (2x display)
const PX_PER_CM = 32;
const PAD = 64; // transparent margin so the blurred shadow never clips; object and shadow share it
const PAPER = [0xf4, 0xf3, 0xf8]; // whites grade to the paper token so objects sit on the stock
const PLUM = '0x0E0C14'; // shadows are ink, not black
const MODEL = 'Figma AI gpt-image-2.5-flare';
const KEY_NOTE = 'keyed with ffmpeg chromakey (sampled backdrop), despill, edge lift; whites graded to paper';

const SUFFIX =
  ' Shot from directly overhead as a flat-lay, camera perpendicular to the object. Soft diffused key light from the top-left. The object is isolated and centered with generous empty margin and is fully in frame. Background is a perfectly flat, evenly lit solid chroma-key green (#00B140) backdrop with no gradient, no texture, no floor and no cast shadow on the backdrop. The object itself contains no green. All printed text is fictional and generic: no real brands, no real logos, no watermark. Photorealistic, sharp focus, high resolution.';

const OBJECTS = [
  {
    key: 'parcel',
    project: 'kyna-ops',
    cm: 30,
    prompt:
      "Product photograph of one small brown corrugated cardboard shipping parcel lying flat, with a white thermal-printed shipping waybill label stuck on its top face: a fictional sender and recipient address block in small black print, a generic barcode, a large bold route code 'KYN-04', and a perforated tear-off strip. One strip of clear packing tape runs across the box. Corners slightly worn.",
  },
  {
    key: 'envelope',
    project: 'whalemail',
    cm: 22,
    prompt:
      'Product photograph of one classic airmail envelope lying flat: cream paper with a red and navy-blue diagonal striped airmail border, a fictional postage stamp showing a small whale illustration in the top-right corner with a round black postmark cancellation, a fictional handwritten address in blue ink, and a few soft creases.',
  },
  {
    key: 'receipt',
    project: 'budget-ai',
    cm: 24,
    prompt:
      "Product photograph of one long white thermal paper till receipt lying flat with a gentle natural curl at both ends, serrated torn edges top and bottom, printed in faded grey-black thermal print: a fictional shop name 'CORNER MART', an itemised list of groceries with prices in PHP, a subtotal and a bold total line, and a generic barcode near the bottom.",
  },
  {
    key: 'tag',
    project: 'crowmunity',
    cm: 16,
    prompt:
      "Product photograph of one manila cardstock tag lying flat, the kind used for luggage or evidence, with a reinforced punched eyelet hole at the top and a loose loop of orange string. A printed orange header band reads 'INCIDENT', below it fill-in lines with fictional handwritten details in black marker, one ticked checkbox, and a small printed case number.",
  },
  {
    key: 'coffee',
    project: 'amihan',
    cm: 26,
    prompt:
      "Product photograph of one kraft paper coffee bag lying flat with its top folded down and closed with a tin tie, a plain off-white stamped label reading 'HOUSE BLEND / MEDIUM ROAST / 250 G' in dark brown ink, and a small paper café order ticket tucked under one corner with a fictional handwritten order.",
  },
  {
    key: 'cards',
    project: 'bayanhealth-ds',
    cm: 24,
    suffix: SUFFIX.replace('contains no green.', 'contains no green and no teal.'),
    prompt:
      "Product photograph of a small loosely fanned stack of four printed matte white cards lying flat, like a designer's printed component swatches. Each card shows one simple generic interface component printed in deep navy blue, warm grey and a coral red accent: a rounded button, a text input field with a label, a toggle switch, and a small status badge. Tiny fictional spec labels in the corners. No words longer than one or two generic labels.",
  },
];
const GRAIN_PROMPT =
  'Seamless tileable texture of uncoated cotton rag paper photographed extremely close up, filling the entire frame edge to edge: fine random paper fibres, gentle tooth and very subtle mottling, completely evenly lit with flat light, no vignette, no shadows, no folds, no edges, no objects, no text. Neutral off-white. Uniform detail across the whole frame. Photorealistic macro texture, high resolution.';

function ff(argv, input) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...argv], { input, maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${r.stderr?.toString()}`);
  return r.stdout;
}
function pngSize(file) {
  const b = readFileSync(file); // IHDR: width and height are big-endian at bytes 16 and 20
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}
const hex = (rgb) => '0x' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();

// median of the four corner patches: the generations drift a little from #00B140
function sampleBackdrop(file, w, h) {
  const px = ff(['-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
  const patches = [];
  for (const [x0, y0] of [[8, 8], [w - 40, 8], [8, h - 40], [w - 40, h - 40]])
    for (let y = y0; y < y0 + 32; y += 4) for (let x = x0; x < x0 + 32; x += 4) patches.push((y * w + x) * 3);
  return [0, 1, 2].map((c) => {
    const v = patches.map((i) => px[i + c]).sort((a, b) => a - b);
    return v[v.length >> 1];
  });
}

// chromakey + edge lift: fringe alpha is stretched so it snaps, eroded one px, then softened sub-pixel
const keyChain = (bg) =>
  `format=yuva444p,chromakey=${hex(bg)}:0.13:0.06,format=yuva444p,alphaextract,format=gray,lut=c0='clip((val-48)*255/(220-48)\\,0\\,255)',erosion,gblur=sigma=0.7`;
const gradeChain = `despill=type=green:mix=0.6:expand=0.1,colorchannelmixer=rr=${(PAPER[0] / 255).toFixed(3)}:gg=${(PAPER[1] / 255).toFixed(3)}:bb=${(PAPER[2] / 255).toFixed(3)}`;

function bbox(file, bg, w, h) {
  const a = ff(['-i', file, '-vf', `format=rgba,${keyChain(bg)}`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-']);
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (a[y * w + x] > 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function sidecar(path, prompt, extra = {}) {
  writeFileSync(path, JSON.stringify({ prompt: `${prompt} [${MODEL}; ${KEY_NOTE}]\n`, createdAt: new Date().toISOString(), ...extra }, null, 2) + '\n');
}

// the shadow is derived from the keyed object, so its provenance is the object's prompt plus the bake
function writeShadowSidecar(o, w, h) {
  writeFileSync(
    join(OUT, `${o.key}.shadow.webp.json`),
    JSON.stringify(
      {
        prompt: `${o.prompt + (o.suffix ?? SUFFIX)} [${MODEL}; ${KEY_NOTE}; shadow derived from ${o.key}.webp: alpha silhouette, contact blur 3 + cast blur 22, plum ink ${PLUM}]\n`,
        createdAt: new Date().toISOString(),
        derivedFrom: `${o.key}.webp`,
        size: [w, h],
        light: 315,
      },
      null,
      2,
    ) + '\n',
  );
}
// ── Studio Table props (node scripts/objects.mjs --set=props) ──
// Raw generations go in .impeccable/mocks/props-raw/<key>.png; keyed cut-outs land in
// src/assets/media/props/<key>.webp (Astro then outputs AVIF/WebP) with a prompt sidecar.
// No baked shadow: cut-outs get a CSS drop-shadow on the site.
// props sit on warm paper: whites grade to --card (#FBF9F4), not the old cool stock
const gradeWarm = `colorchannelmixer=rr=0.984:gg=0.976:bb=0.957`;
const PROP_STYLE = 'Overhead flat-lay product photo, soft daylight from top-left, plain chroma green #00B140 background, sharp focus, realistic paper texture, no text, no logos.';
const PROPS = [
  { key: 'tape-1', long: 520, prompt: 'One torn strip of beige masking tape, about 12 cm long, both ends torn and slightly frayed.' },
  { key: 'tape-2', long: 520, prompt: 'One short torn strip of beige masking tape, about 9 cm long, one end torn at an angle.' },
  { key: 'tape-3', long: 520, grade: 'hue=s=0,eq=brightness=0.05:contrast=0.9', prompt: 'One torn strip of translucent matte tape, frosted and slightly cloudy, about 10 cm long.' },
  { key: 'clip', long: 360, prompt: 'One silver paper clip lying flat.' },
  { key: 'pencil', long: 900, prompt: 'One short graphite pencil in natural unpainted wood, sharpened, lying flat.' },
  { key: 'sticky-lav', long: 640, prompt: 'One blank square lavender sticky note with a slightly curled bottom corner.' },
  { key: 'sticky-yel', long: 640, prompt: 'One blank square pale yellow sticky note with a slightly curled bottom corner.' },
  { key: 'card-blank', long: 1100, prompt: 'One blank cream index card, plain, no lines, lying flat.' },
  { key: 'phone', long: 1200, prompt: 'One dark smartphone lying flat, front view, screen off and evenly black.' },
  { key: 'stamp', long: 420, prompt: 'One blank perforated postage stamp in cream paper, empty centre.' },
  { key: 'coffee-ring', long: 900, prompt: 'One faint coffee ring stain on white paper, a thin uneven brown ring.' },
];
// the portrait: keyed the same way, scaled to 1600px tall (2x display)
const PORTRAIT = [{ key: 'portrait', long: 1600, prompt: 'Photograph of John Ezekiel Escueta on chroma green, supplied by John.' }];
if (args.set === 'props' || args.set === 'portrait') {
  const isMe = args.set === 'portrait';
  const raw = args.raw ?? (isMe ? '.impeccable/mocks/me-raw' : '.impeccable/mocks/props-raw');
  const out = args.out ?? (isMe ? 'src/assets/media/me' : 'src/assets/media/props');
  mkdirSync(out, { recursive: true });
  for (const o of isMe ? PORTRAIT : PROPS) {
    if (ONLY && !ONLY.includes(o.key)) continue;
    const src = join(raw, `${o.key}.png`);
    const [w, h] = pngSize(src);
    const bg = sampleBackdrop(src, w, h);
    const b = bbox(src, bg, w, h);
    const scale = o.long / Math.max(b.w, b.h);
    const even = (v) => 2 * Math.round(v / 2);
    const ow = even(b.w * scale), oh = even(b.h * scale);
    ff([
      '-i', src,
      '-filter_complex',
      `[0]format=rgba,split[c][k];[k]${keyChain(bg)}[a];[c]${o.grade ?? gradeWarm},format=rgb24[g];[g][a]alphamerge,crop=${b.w}:${b.h}:${b.x}:${b.y},scale=${ow}:${oh}:flags=lanczos,format=yuva420p`,
      '-frames:v', '1', '-c:v', 'libwebp', '-quality', '86', '-compression_level', '6', join(out, `${o.key}.webp`),
    ]);
    if (!isMe) sidecar(join(out, `${o.key}.webp.json`), `${o.prompt} ${PROP_STYLE}`, { size: [ow, oh], light: 315 });
    console.log(`${o.key.padEnd(11)} bg ${hex(bg)} bbox ${b.w}x${b.h} -> ${ow}x${oh}`);
  }
  process.exit(0);
}

if (args['sidecars-only']) {
  const m = JSON.parse(readFileSync(args.manifest ?? 'src/lib/objects-manifest.json', 'utf8'));
  for (const o of OBJECTS) if (m[o.key] && (!ONLY || ONLY.includes(o.key))) writeShadowSidecar(o, m[o.key].w, m[o.key].h);
  console.log('shadow sidecars written');
  process.exit(0);
}

const manifest = {};
for (const o of OBJECTS) {
  if (ONLY && !ONLY.includes(o.key)) continue;
  const src = join(RAW, `${o.key}.png`);
  const [w, h] = pngSize(src);
  const bg = sampleBackdrop(src, w, h);
  const b = bbox(src, bg, w, h);
  const long = Math.round(o.cm * PX_PER_CM);
  const scale = long / Math.max(b.w, b.h);
  const even = (v) => 2 * Math.round(v / 2); // yuva420p webp needs even dimensions
  const ow = even(b.w * scale), oh = even(b.h * scale);
  const objOut = join(OUT, `${o.key}.webp`), shOut = join(OUT, `${o.key}.shadow.webp`);

  // object: key on the full frame (clean backdrop sample), then crop, scale, pad
  ff([
    '-i', src,
    '-filter_complex',
    `[0]format=rgba,split[c][k];[k]${keyChain(bg)}[a];[c]${gradeChain},format=rgb24[g];[g][a]alphamerge,` +
      `crop=${b.w}:${b.h}:${b.x}:${b.y},scale=${ow}:${oh}:flags=lanczos,pad=${ow + PAD * 2}:${oh + PAD * 2}:${PAD}:${PAD}:color=0x00000000,format=yuva420p`,
    '-frames:v', '1', '-c:v', 'libwebp', '-quality', '84', '-compression_level', '6', objOut,
  ]);
  // shadow: one baked contact (tight, dark) + cast (wide, soft) silhouette in plum.
  // Runtime only moves it along 315deg and changes scale/opacity; no CSS filter.
  ff([
    '-i', objOut,
    '-filter_complex',
    `[0]alphaextract,split[s1][s2];[s1]gblur=sigma=3[c];[s2]gblur=sigma=22[w];` +
      `[c][w]blend=all_expr='clip(A*0.55+B*0.38\\,0\\,255)'[a];` +
      `color=c=${PLUM}:s=${ow + PAD * 2}x${oh + PAD * 2},format=rgb24[p];[p][a]alphamerge,format=yuva420p`,
    '-frames:v', '1', '-c:v', 'libwebp', '-quality', '70', '-compression_level', '6', shOut,
  ]);
  sidecar(join(OUT, `${o.key}.webp.json`), o.prompt + (o.suffix ?? SUFFIX), {
    project: o.project,
    realCm: o.cm,
    pxPerCm: PX_PER_CM,
    pad: PAD,
    size: [ow + PAD * 2, oh + PAD * 2],
    light: 315,
  });
  writeShadowSidecar(o, ow + PAD * 2, oh + PAD * 2);
  manifest[o.key] = { project: o.project, w: ow + PAD * 2, h: oh + PAD * 2, pad: PAD, cm: o.cm };
  console.log(`${o.key.padEnd(9)} bg ${hex(bg)} bbox ${b.w}x${b.h} -> ${ow}x${oh} (+${PAD} pad)`);
}

// ── paper grain: grayscale, 512px, seamless, mostly-white multiply tile ──
if (!ONLY || ONLY.includes('grain')) {
  const src = join(RAW, 'grain.png');
  const [w, h] = pngSize(src);
  const N = Math.min(w, h);
  const g = ff(['-i', src, '-vf', `crop=${N}:${N},format=gray`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-']);
  const f = Float32Array.from(g);
  // flatten low-frequency mottling (a separable box blur at N/16) so the tile can't show a repeat
  const R = N >> 4, lo = new Float32Array(N * N), tmp = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    let s = 0;
    for (let x = -R; x <= R; x++) s += f[y * N + ((x + N) % N)];
    for (let x = 0; x < N; x++) {
      tmp[y * N + x] = s / (2 * R + 1);
      s += f[y * N + ((x + R + 1) % N)] - f[y * N + ((x - R + N) % N)];
    }
  }
  for (let x = 0; x < N; x++) {
    let s = 0;
    for (let y = -R; y <= R; y++) s += tmp[((y + N) % N) * N + x];
    for (let y = 0; y < N; y++) {
      lo[y * N + x] = s / (2 * R + 1);
      s += tmp[((y + R + 1) % N) * N + x] - tmp[((y - R + N) % N) * N + x];
    }
  }
  const hp = f.map((v, i) => v - lo[i]);
  // seamless: blend with a half-rolled copy; the copy owns the borders, the original the centre
  const seam = new Float32Array(N * N);
  const wgt = (t) => Math.sin(Math.PI * t) ** 2; // 0 at the edges, 1 at the centre
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const k = Math.min(wgt(x / N), wgt(y / N));
      const r = hp[((y + N / 2) % N) * N + ((x + N / 2) % N)];
      seam[y * N + x] = hp[y * N + x] * k + r * (1 - k);
    }
  // 2x box downsample to 512, then levels: mean 236, fibres darker, highlights clip to white
  const M = N >> 1, out = Buffer.alloc(M * M);
  let sum = 0, sq = 0;
  const d = new Float32Array(M * M);
  for (let y = 0; y < M; y++)
    for (let x = 0; x < M; x++) {
      const i = 2 * y * N + 2 * x;
      const v = (seam[i] + seam[i + 1] + seam[i + N] + seam[i + N + 1]) / 4;
      d[y * M + x] = v;
      sum += v;
      sq += v * v;
    }
  const mean = sum / (M * M), sd = Math.sqrt(sq / (M * M) - mean * mean) || 1;
  for (let i = 0; i < M * M; i++) out[i] = Math.max(0, Math.min(255, Math.round(236 + ((d[i] - mean) / sd) * 11)));
  ff(['-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${M}x${M}`, '-i', '-', '-c:v', 'libwebp', '-quality', '72', '-compression_level', '6', join(OUT, 'grain.webp')], out);
  writeFileSync(
    join(OUT, 'grain.webp.json'),
    JSON.stringify({ prompt: `${GRAIN_PROMPT} [${MODEL}; grayscale, high-passed at N/16, half-roll seamless blend, 2x downsample, levels mean 236 sd 11]\n`, createdAt: new Date().toISOString(), size: [M, M], use: 'static multiply on paper, lavender and stock grounds' }, null, 2) + '\n',
  );
  console.log(`grain     ${N}px -> ${M}px seamless`);
}
// geometry for the site (src/lib/object-assets.ts imports it; public/ can't be imported)
if (Object.keys(manifest).length && !ONLY) writeFileSync(args.manifest ?? 'src/lib/objects-manifest.json', JSON.stringify(manifest, null, 2) + '\n');
