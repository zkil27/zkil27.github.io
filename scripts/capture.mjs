// Dev-only capture tool: drives an installed Chromium (Chrome, Edge or Brave) with real device emulation.
// usage: node scripts/capture.mjs [--mobile] [--desktop] [--motion] [--pages=/,/work] [--out=.impeccable/review]
// Requires `npm run dev` on :4321 (scenes are isolated with the dev-only ?solo= param).
import puppeteer from 'puppeteer-core';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? true];
  }),
);
const BASE = args.base ?? 'http://localhost:4321';
const OUT = args.out ?? '.impeccable/review';
const PAGES = (args.pages ?? '/,/work,/work/kyna-ops,/about,/404').split(',');
// first installed Chromium wins; override with --browser=<path>
const BROWSER =
  args.browser ??
  [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',
  ].find((p) => existsSync(p));
const modes = [];
if (args.mobile || !args.desktop) modes.push({ name: 'm', viewport: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } });
if (args.desktop || !args.mobile) modes.push({ name: 'd', viewport: { width: 1440, height: 900, deviceScaleFactor: 1 } });
mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: BROWSER,
  headless: 'new',
  // an isolated profile so a running Edge (or a pending update) can't absorb the launch
  userDataDir: join(process.env.TEMP ?? '.', `lt-capture-${process.pid}`),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check'],
});
const report = { overflow: [], smallTargets: [], shots: [] };
const slug = (p) => (p === '/' ? 'home' : p.replace(/\//g, '')) || 'home';

async function settle(page, ms = 1400) {
  await page.evaluate(() => document.fonts.ready);
  await new Promise((r) => setTimeout(r, ms));
  // wait for the 3D stage if this scene uses it
  await page
    .waitForFunction(() => !document.querySelector('[data-3d]') || document.querySelector('.stage3d.is-on') || document.documentElement.classList.contains('no-3d'), { timeout: 15000 })
    .catch(() => {});
  await new Promise((r) => setTimeout(r, 600));
}

for (const mode of modes) {
  const page = await browser.newPage();
  await page.setViewport(mode.viewport);
  if (mode.viewport.isMobile)
    await page.setUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36');
  if (!args.motion) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);

  for (const p of PAGES) {
    await page.goto(BASE + p, { waitUntil: 'networkidle0' });
    await settle(page, 600);
    // audits on the full page
    const audit = await page.evaluate(() => {
      const small = [];
      document.querySelectorAll('a, button, [role="button"], [tabindex="0"]').forEach((el) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || cs.display === 'none' || r.width === 0) return;
        if (el.closest('[hidden], .mmenu:not(.is-open)')) return;
        if (r.height < 44 || r.width < 44) small.push(`${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 32)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
      });
      return { sw: document.documentElement.scrollWidth, iw: innerWidth, ids: [...document.querySelectorAll('[data-scene]')].map((s) => s.id), small };
    });
    if (audit.sw > audit.iw) report.overflow.push(`${mode.name} ${p}: scrollWidth ${audit.sw} > ${audit.iw}`);
    if (mode.name === 'm') report.smallTargets.push(...audit.small.map((s) => `${p} ${s}`));

    const ids = audit.ids.length ? audit.ids : [null];
    for (const id of ids) {
      const url = id ? `${BASE}${p}${p.includes('?') ? '&' : '?'}solo=${id}` : BASE + p;
      await page.goto(url, { waitUntil: 'networkidle0' });
      await settle(page);
      const file = join(OUT, `${mode.name}-${slug(p)}${id ? '-' + id : ''}.png`);
      await page.screenshot({ path: file, fullPage: !id });
      report.shots.push(file);
    }
    // the mobile menu, open
    if (mode.name === 'm' && p === '/') {
      await page.goto(BASE + '/?solo=john-escueta', { waitUntil: 'networkidle0' });
      await settle(page, 800);
      const opened = await page.$('[data-menu-open]');
      if (opened) {
        await opened.tap();
        await new Promise((r) => setTimeout(r, 900));
        const file = join(OUT, 'm-menu-open.png');
        await page.screenshot({ path: file });
        report.shots.push(file);
      }
    }
  }
  // case file, full page
  await page.goto(BASE + '/work/kyna-ops', { waitUntil: 'networkidle0' });
  await settle(page, 1200);
  const file = join(OUT, `${mode.name}-case-kyna-ops.png`);
  await page.screenshot({ path: file, fullPage: true });
  report.shots.push(file);
  await page.close();
}
await browser.close();
writeFileSync(join(OUT, 'capture-report.json'), JSON.stringify(report, null, 2));
console.log(`shots: ${report.shots.length}`);
console.log(`overflow: ${report.overflow.length ? report.overflow.join('\n  ') : 'none'}`);
console.log(`tap targets < 44px (mobile): ${report.smallTargets.length}`);
report.smallTargets.slice(0, 40).forEach((s) => console.log('  ' + s));
