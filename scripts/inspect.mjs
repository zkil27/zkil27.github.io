// Dev-only interaction probe for the tactility pass: stage state, console errors, press-to-x-ray,
// title-object lift, monitor views, reduced motion. usage: node scripts/inspect.mjs [--base=...] [--out=...]
import puppeteer from 'puppeteer-core';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
const BASE = args.base ?? 'http://localhost:4321';
const OUT = args.out ?? '.impeccable/review-tactility/probe';
mkdirSync(OUT, { recursive: true });
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
const browser = await puppeteer.launch({
  executablePath: exe,
  headless: 'new',
  userDataDir: join(process.env.TEMP ?? '.', `lt-probe-${process.pid}`),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars'],
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const report = {};
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const shot = (n) => page.screenshot({ path: join(OUT, `${n}.png`) });

// 1. specimen: natural render, then press-and-hold x-ray, then release
await page.goto(`${BASE}/?solo=specimen`, { waitUntil: 'networkidle0' });
await page.waitForFunction(() => document.querySelector('.stage3d.is-on') || document.documentElement.classList.contains('no-3d'), { timeout: 20000 }).catch(() => {});
await wait(1800);
report.stage = await page.evaluate(() => ({ no3d: document.documentElement.classList.contains('no-3d'), on: !!document.querySelector('.stage3d.is-on'), fallbackShown: getComputedStyle(document.querySelector('.scene__fallback') ?? document.body).display }));
await shot('specimen-natural');
await page.mouse.move(980, 420);
await page.mouse.down();
await wait(700);
report.revealHeld = await page.evaluate(() => (window.__stage ? window.__stage.reveal : null));
await shot('specimen-xray-held');
await page.mouse.up();
await wait(1200);
report.revealReleased = await page.evaluate(() => (window.__stage ? window.__stage.reveal : null));
await shot('specimen-released');

// 2. title object: rest, then hover lift
await page.goto(`${BASE}/code?solo=kyna-ops`, { waitUntil: 'networkidle0' });
await wait(1800);
const ob = await page.$('[data-object]');
report.objRest = await page.evaluate((el) => ({ lift: el.style.getPropertyValue('--lift'), x: el.style.getPropertyValue('--x'), op: getComputedStyle(el).opacity }), ob);
await shot('title-rest');
await page.hover('.title');
await wait(500);
report.objLifted = await page.evaluate((el) => ({ lift: el.style.getPropertyValue('--lift'), rot: el.style.getPropertyValue('--rot') }), ob);
await shot('title-lifted');
await page.mouse.move(10, 880);
await wait(1400);
report.objLanded = await page.evaluate((el) => ({ lift: el.style.getPropertyValue('--lift'), rot: el.style.getPropertyValue('--rot') }), ob);

// 3. monitor views on the object footage
await page.goto(`${BASE}/code?solo=kyna-ops-trace`, { waitUntil: 'networkidle0' });
await wait(2200);
report.monitor = {};
for (const v of ['source', 'xray', 'mask']) {
  if (v !== 'source') {
    await page.click('[data-mode-toggle]');
    await wait(900);
  }
  report.monitor[v] = await page.evaluate(() => ({ label: document.querySelector('[data-mode-label]').textContent, blobs: document.querySelector('[data-stat="blobs"]').textContent, locked: document.querySelector('[data-stat="locked"]').textContent }));
  const fig = await page.$('[data-monitor]');
  await fig.screenshot({ path: join(OUT, `monitor-${v}.png`) });
}

// 4. contrast: ink on every stock, computed in the page
await page.goto(`${BASE}/code`, { waitUntil: 'networkidle0' });
report.contrast = await page.evaluate(() => {
  const lin = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const Y = (s) => { const [r, g, b] = s.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ink = Y('rgb(14,12,20)');
  return ['waybill', 'airmail', 'receipt', 'signal', 'kraft', 'clinic'].map((n) => {
    const d = document.createElement('div');
    d.style.background = `var(--stock-${n})`;
    document.body.append(d);
    const bg = getComputedStyle(d).backgroundColor;
    d.remove();
    return { n, bg, ratio: +((Y(bg) + 0.05) / (ink + 0.05)).toFixed(2) };
  });
});
report.anatomyGrounds = await page.evaluate(() => [...document.querySelectorAll('.s-anat')].map((s) => `${s.id}: ${getComputedStyle(s).backgroundColor}`));

// 5. reduced motion: objects at rest, x-ray swaps without crossfade
await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
await page.goto(`${BASE}/code?solo=kyna-ops`, { waitUntil: 'networkidle0' });
await wait(900);
report.reducedObj = await page.evaluate(() => { const el = document.querySelector('[data-object]'); return { lift: el.style.getPropertyValue('--lift') || '0', op: getComputedStyle(el).opacity }; });
await page.hover('.title');
await wait(120);
report.reducedObjHover = await page.evaluate(() => document.querySelector('[data-object]').style.getPropertyValue('--lift') || '0');
await page.goto(`${BASE}/?solo=specimen`, { waitUntil: 'networkidle0' });
await page.waitForFunction(() => document.querySelector('.stage3d.is-on'), { timeout: 20000 }).catch(() => {});
await wait(800);
await page.mouse.move(980, 420);
await page.mouse.down();
await wait(40);
report.reducedReveal = await page.evaluate(() => (window.__stage ? window.__stage.reveal : null));
await page.mouse.up();
await shot('reduced-specimen');

report.errors = errors;
console.log(JSON.stringify(report, null, 2));
await browser.close();
