#!/usr/bin/env node
// Kuvakaappaus- ja tilaharness (sovitettu threejs-skills/living-diorama/scripts/shot.mjs:stä).
// node scripts/shot.mjs --port 5201 --out shots [--wait 3000] [--size 1280x720] [--eval "js"] [--sw] "<query1>" "<query2>" ...
// Tulostaa per kuva JSON-rivin: {file, qs, consoleErrors, pageErrors, state, evalResult}
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const o = { port: 5201, out: 'shots', wait: 3000, size: '1280x720', eval: null, gpu: true, qs: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--sw') { o.gpu = false; continue; }
    if (a === '--noautoplay') { o.noautoplay = true; continue; }
    if (a.startsWith('--')) {
      const k = a.slice(2), v = argv[++i];
      if (k === 'port' || k === 'wait') o[k] = Number(v);
      else o[k] = v;
    } else o.qs.push(a);
  }
  if (!o.qs.length) o.qs.push('');
  return o;
}

function findChromium() {
  const bases = [path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright'), path.join(os.homedir(), '.cache', 'ms-playwright')];
  for (const base of bases) {
    if (!fs.existsSync(base)) continue;
    const dirs = fs.readdirSync(base).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
    for (const d of dirs) {
      for (const sub of [
        'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
        'chrome-mac/Chromium.app/Contents/MacOS/Chromium',
        'chrome-mac-arm64/Chromium.app/Contents/MacOS/Chromium',
        'chrome-mac/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
        'chrome-linux64/chrome', 'chrome-linux/chrome',
      ]) {
        const p = path.join(base, d, sub);
        if (fs.existsSync(p)) return p;
      }
    }
  }
  const sys = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  if (fs.existsSync(sys)) return sys;
  throw new Error('chromiumia ei löytynyt');
}

const sanitize = (s) => (s || 'default').replace(/[^a-zA-Z0-9=._-]+/g, '_').replace(/=/g, '-').slice(0, 90);

const opt = parseArgs(process.argv.slice(2));
const [w, h] = opt.size.split('x').map(Number);
fs.mkdirSync(path.resolve(root, opt.out), { recursive: true });
const server = await createServer({ root, server: { port: opt.port, strictPort: true }, logLevel: 'error' });
await server.listen();
const args = opt.gpu ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', opt.noautoplay ? '--autoplay-policy=user-gesture-required' : '--autoplay-policy=no-user-gesture-required'] : ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await chromium.launch({ executablePath: findChromium(), headless: true, args });
try {
  for (const qs of opt.qs) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    const consoleErrors = [], pageErrors = [];
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 300)); });
    page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 300)));
    const q = qs.startsWith('?') ? qs : `?${qs}`;
    await page.goto(`http://localhost:${opt.port}/${q}`, { waitUntil: 'load' });
    await page.waitForTimeout(opt.wait);
    let evalResult = null;
    if (opt.eval) {
      try { evalResult = await page.evaluate(opt.eval); } catch (e) { evalResult = String(e).slice(0, 300); }
      await page.waitForTimeout(500);
    }
    const file = path.join(opt.out, `${sanitize(qs)}${opt.eval ? '_e' : ''}.png`);
    await page.screenshot({ path: path.resolve(root, file) });
    const state = await page.evaluate(() => window.__game?.state?.()).catch(() => null);
    console.log(JSON.stringify({ file, qs, consoleErrors, pageErrors, state, evalResult }));
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
