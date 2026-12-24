// Headless test runner: node tests/run.mjs [qa] [soak] [smoke] [--root=dist] [--matches=6] [--shots=dir]
//   qa     gameplay checks (tests/qa.js) against the source tree
//   soak   full simulated matches, checking world invariants every tick (tests/soak.js)
//   smoke  boots the page like a visitor would, with real input, and fails on any error or off-site request
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { serve } from './server.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) || `=${d}`).split('=')[1];
const suites = args.filter((a) => !a.startsWith('--'));
if (!suites.length) suites.push('qa', 'soak', 'smoke');
const root = opt('root', path.join(import.meta.dirname, '..')), shots = opt('shots', '');
if (shots) fs.mkdirSync(shots, { recursive: true });

const server = await serve(root);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
const fail = (m) => { failed++; console.log('  FAIL', m); };

async function open(query = '', viewport = { width: 1280, height: 720 }) {
  const page = await browser.newPage({ viewport });
  const errors = [], offsite = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  page.on('request', (r) => { if (!r.url().startsWith(server.url) && !/^(data|blob):/.test(r.url())) offsite.push(r.url()); });
  const t = Date.now();
  await page.goto(server.url + query);
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 90000 });
  return { page, errors, offsite, boot: Date.now() - t };
}

// hold the current frame while capturing: a software renderer can't draw and be photographed at once
async function shot(page, name) {
  if (!shots) return;
  const t = Date.now();
  // reading a pixel back blocks until every queued frame is finished
  await page.evaluate(() => { window.__osr.setDrawing(false); const gl = window.__osr.G.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); });
  const drained = Date.now() - t;
  await page.screenshot({ path: `${shots}/${name}.png`, timeout: 60000 });
  console.log(`  ${name}.png: GPU idle after ${drained} ms, captured in ${Date.now() - t - drained} ms`);
  await page.evaluate(() => window.__osr.setDrawing(true));
}

const run = {
  async qa() {
    const { page, errors } = await open();
    await page.evaluate(() => { import('./tests/qa.js'); });
    try { await page.waitForFunction(() => window.__qa, null, { timeout: 300000 }); } catch { fail('QA did not finish: ' + errors.join(' | ')); return page; }
    const lines = (await page.evaluate(() => window.__qa)).split('\n');
    for (const l of lines) if (l.startsWith('FAIL')) fail(l.slice(5));
    for (const e of errors) fail('page error: ' + e);
    console.log(`  ${lines.filter((l) => l.startsWith('PASS')).length}/${lines.length} checks passed`);
    return page;
  },
  async soak() {
    const { page, errors } = await open(`?soak=${opt('matches', 6)}`);
    const r = await page.evaluate(async () => { await import('./tests/soak.js'); return window.__soak; });
    console.log(`  ${r.ticks} ticks in ${r.ms} ms; players alive every 30 s:\n    ${r.curve.join('\n    ')}`);
    // matches are random: tolerate a stray stuck bot or a single squeeze, never a pattern
    const allow = (k) => (k.startsWith('bot stuck') ? Math.ceil(r.curve.length * 0.75) : k === 'actor inside collider' ? 1 : 0);
    for (const [k, n] of Object.entries(r.issues)) { const msg = `${k} ×${n}\n      ${r.examples[k].join('\n      ')}`; if (n <= allow(k)) console.log('  note', msg); else fail(msg); }
    for (const e of errors) fail('page error: ' + e);
    return page;
  },
  async smoke() {
    const { page, errors, offsite, boot } = await open('', { width: 800, height: 450 }); // CI draws in software: keep the pixel count down
    const gpu = await page.evaluate(() => [window.__osr.gpuName, window.__osr.quality]);
    console.log(`  ${gpu[0]}: Auto picked ${gpu[1]}`);
    if (/swiftshader|llvmpipe/i.test(gpu[0]) && gpu[1] !== 'low') fail('Auto graphics should start on Low without a GPU');
    await shot(page, 'menu');
    await page.click('#play');
    await page.waitForFunction(() => window.__osr.G.phase === 'bus');
    await page.waitForTimeout(1500);
    await page.keyboard.press('Space');
    await page.waitForFunction(() => window.__osr.G.player.mode !== 'bus', null, { timeout: 20000 }).catch(() => fail('Space did not leave the bus'));
    const drawn = await page.evaluate(() => window.__osr.G.renderer.info.render.calls);
    await shot(page, 'drop');
    if (drawn < 10) fail(`only ${drawn} draw calls: scene is not rendering`);
    for (const e of errors) fail('page error: ' + e);
    for (const u of offsite) fail('off-site request: ' + u);
    console.log(`  playable in ${boot} ms, ${drawn} draw calls`);
    return page;
  },
};
for (const s of suites) {
  if (!run[s]) { fail(`unknown suite ${s}`); continue; }
  console.log(s);
  try { const page = await run[s](); await page.close(); } catch (e) { fail(`${s} crashed: ${e.message}`); }
}
await browser.close(); server.close();
console.log(failed ? `${failed} failure(s)` : 'all good');
process.exit(failed ? 1 : 0);
