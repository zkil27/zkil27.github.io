// Dev-only: transfer weight per page (cache off) and which object/specimen assets load when.
// usage: node scripts/netweight.mjs <base-url>   (run against `astro preview` for real numbers)
import puppeteer from 'puppeteer-core';
const BASE = process.argv[2] ?? 'http://localhost:4321';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', userDataDir: process.env.TEMP + '/lt-net', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const path of ['/', '/code', '/work/kyna-ops']) {
  const p = await b.newPage();
  await p.setViewport({ width: 1440, height: 900 });
  const cdp = await p.createCDPSession();
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  const urls = new Map();
  let total = 0;
  cdp.on('Network.responseReceived', (e) => urls.set(e.requestId, e.response.url));
  cdp.on('Network.loadingFinished', (e) => {
    total += e.encodedDataLength;
    const u = urls.get(e.requestId);
    if (u && /objects|specimen/.test(u)) console.log('   ', (e.encodedDataLength / 1024).toFixed(1).padStart(6), 'KB', u.replace(BASE, ''));
  });
  await p.goto(BASE + path, { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 2500));
  console.log(path, 'initial load', (total / 1024).toFixed(0), 'KB');
  if (path === '/code') {
    for (let i = 0; i < 6; i++) {
      await p.evaluate(() => scrollBy(0, innerHeight));
      await new Promise((r) => setTimeout(r, 900));
    }
    console.log(path, 'after scrolling 6 scenes', (total / 1024).toFixed(0), 'KB');
  }
  await p.close();
}
await b.close();
