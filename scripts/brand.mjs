// Brand kit. Two styles:
//   snap (default): the quiet signature field ("Full stop · Snap") on paper and ink, from
//     /brand/pattern and /brand/tile-*.svg, into brand/.
//   light (--style=light): the loud brand light ("Streak flow", lavender through the lattice on
//     ink), from /brand/light, into brand/light/. It also becomes the site's OG image.
// usage: node scripts/brand.mjs [--style=snap|light] [--base=http://localhost:4321] [--out=brand]
//        [--k=1.5] [--q="strength=1.1&p0=2"] [--video]
// Requires `npm run dev` (or `npm run preview`).
// --k (snap) is the field strength; --q (light) passes lab settings through (Copy link in /brand/lab).
// --video records a loop of the live pattern as WebM.
import puppeteer from 'puppeteer-core';
import { mkdirSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? true];
  }),
);
const BASE = args.base ?? 'http://localhost:4321';
const OUT = args.out ?? 'brand';
// a touch above the site's strength: social platforms recompress images and eat faint detail
const K = args.k ?? 1.5;
const BROWSER =
  args.browser ??
  [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',
  ].find((p) => existsSync(p));

const SIZES = [
  { name: 'linkedin', w: 1584, h: 396, wordmark: 1 },
  { name: 'x-header', w: 1500, h: 500, wordmark: 1 },
  { name: 'github-social', w: 1280, h: 640, wordmark: 1 },
  // OG at its exact size: crawlers expect 1200 × 630
  { name: 'og', w: 1200, h: 630, wordmark: 1, scale: 1 },
  { name: 'wallpaper', w: 2560, h: 1440, wordmark: 0, scale: 1 },
];
const GROUNDS = ['paper', 'ink'];
// a frozen mid-snap moment in the right third, so stills show the behaviour
const DISTURB = '0.78,0.42,0.22,0.75';

const STYLE = args.style ?? 'snap';
mkdirSync(OUT, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: BROWSER,
  headless: 'new',
  userDataDir: join(process.env.TEMP ?? '.', `sig-brand-${process.pid}`),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check'],
});
const page = await browser.newPage();
const files = [];

if (STYLE === 'light') {
  const dir = join(OUT, 'light');
  mkdirSync(dir, { recursive: true });
  const extra = args.q ? `&${String(args.q).replace(/^[?&]/, '')}` : '';
  const LIGHT = [
    { f: 'linkedin', w: 1584, h: 396 },
    { f: 'post', w: 1200, h: 1200 },
    { f: 'x-header', w: 1500, h: 500 },
    { f: 'github-social', w: 1280, h: 640 },
    { f: 'og', w: 1200, h: 630, scale: 1 },
    { f: 'wallpaper', w: 2560, h: 1440, scale: 1 },
  ];
  for (const s of LIGHT) {
    await page.setViewport({ width: s.w, height: s.h, deviceScaleFactor: s.scale ?? 2 });
    await page.goto(`${BASE}/brand/light?f=${s.f}${extra}`, { waitUntil: 'networkidle0' });
    await page.waitForFunction('window.__sigReady === true', { timeout: 30000 });
    const file = join(dir, `${s.f}-${s.w}x${s.h}.png`);
    await page.screenshot({ path: file });
    files.push(file);
  }
  if (args.video) {
    await page.setViewport({ width: 1280, height: 640, deviceScaleFactor: 1 });
    await page.goto(`${BASE}/brand/light?f=github-social&live=1&speed=2.5${extra}`, { waitUntil: 'networkidle0' });
    await page.waitForFunction('window.__sigReady === true', { timeout: 30000 });
    const file = join(dir, 'light-loop-1280x640.webm');
    const rec = await page.screencast({ path: file });
    await new Promise((r) => setTimeout(r, 10000));
    await rec.stop();
    files.push(file);
  }
  await browser.close();
  // the loud light is the site's social image (2026-12-03)
  const og = join(dir, 'og-1200x630.png');
  if (existsSync(og)) {
    copyFileSync(og, 'public/og.png');
    files.push('public/og.png');
  }
  console.log(files.map((f) => '  ' + f).join('\n'));
  console.log(`${files.length} files`);
  process.exit(0);
}

for (const s of SIZES)
  for (const ground of GROUNDS) {
    await page.setViewport({ width: s.w, height: s.h, deviceScaleFactor: s.scale ?? 2 });
    const url = `${BASE}/brand/pattern?w=${s.w}&h=${s.h}&ground=${ground}&k=${K}&wordmark=${s.wordmark}&disturb=${DISTURB}`;
    await page.goto(url, { waitUntil: 'networkidle0' });
    await page.waitForFunction('window.__sigReady === true', { timeout: 20000 });
    const file = join(OUT, `${s.name}-${s.w}x${s.h}-${ground}.png`);
    await page.screenshot({ path: file });
    files.push(file);
  }

for (const ground of ['paper', 'ink', 'transparent']) {
  const res = await fetch(`${BASE}/brand/tile-${ground}.svg`);
  const file = join(OUT, `signature-tile-${ground}.svg`);
  writeFileSync(file, await res.text());
  files.push(file);
}

if (args.video) {
  await page.setViewport({ width: 1280, height: 640, deviceScaleFactor: 1 });
  await page.goto(`${BASE}/brand/pattern?w=1280&h=640&ground=paper&k=${K}&wordmark=1&live=1`, { waitUntil: 'networkidle0' });
  await page.waitForFunction('window.__sigReady === true', { timeout: 20000 });
  const file = join(OUT, 'signature-loop-1280x640.webm');
  const rec = await page.screencast({ path: file });
  await new Promise((r) => setTimeout(r, 9000));
  await rec.stop();
  files.push(file);
}

await browser.close();
// public/og.png now comes from the light run (--style=light), so the snap run leaves it alone
console.log(files.map((f) => '  ' + f).join('\n'));
console.log(`${files.length} files`);
