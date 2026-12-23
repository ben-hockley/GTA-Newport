import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const at = (f) => import(pathToFileURL(path.resolve(f)).href);
const { openGame, launchSoftware } = await at('tools/shot/browser.ts');
const { serve } = await at('tools/shot/server.ts');
const soft = process.argv.includes('--software');
const size = soft ? { width: 320, height: 180 } : { width: 1920, height: 1080 };
const site = await serve(process.cwd());
let browser;
if (soft) browser = await launchSoftware();
else for (const channel of ['chrome', 'msedge']) { try { browser = await chromium.launch({ channel, headless: false }); break; } catch { /* next */ } }
const hook = () => {
  window.__made = [];
  const P = GPUDevice.prototype;
  for (const n of ['createRenderPipeline', 'createRenderPipelineAsync', 'createComputePipeline', 'createTexture']) {
    const o = P[n];
    P[n] = function (d) { window.__made.push(n.replace('create', '') + ':' + (d.label || JSON.stringify(d.size) + d.format)); return o.call(this, d); };
  }
};
for (const preset of ['medium', 'high']) {
  const newContext = browser.newContext.bind(browser);
  const wrapped = new Proxy(browser, { get: (t, k) => {
    if (k === 'newContext') return async (o) => { const c = await newContext(o); await c.addInitScript(hook); return c; };
    if (k === 'newPage') return async (o) => { const c = await newContext(o); await c.addInitScript(hook); return c.newPage(); };
    const v = t[k]; return typeof v === 'function' ? v.bind(t) : v;
  } });
  const { page, errors } = await openGame(wrapped, { url: new URL('/dev/lighting?view=street&panel=0&time=21&weather=heavyRain&graphics=' + preset, site.url).href, size, frozen: false, seed: 1 });
  const out = await page.evaluate(({ lap, warm }) => new Promise((done) => {
    const all = []; const slow = []; let first; let last; let settle = 0; const tasks = [];
    new PerformanceObserver((l) => { for (const e of l.getEntries()) tasks.push([Math.round(e.startTime - (first ?? 0) - warm), Math.round(e.duration)]); }).observe({ type: 'longtask' });
    window.__frames.before = (now) => {
      first ??= now;
      const t = now - first - warm;
      if (last !== undefined && t > 0) {
        const ms = now - last; all.push([t, ms]);
        if (ms > 50) slow.push({ t: Math.round(t), ms: Math.round(ms), x: Math.round(-60 + 60 * ((t % lap) / lap)), made: window.__made.slice(0, 12), settle: Math.round(settle) });
      }
      window.__made.length = 0; settle = 0; last = now;
      if (t >= lap * 2) { window.__frames.before = null; done({ slow: slow.slice(0, 40), tasks: tasks.filter(([s]) => s > 0).slice(0, 40), laps: [0, 1].map((n) => { const f = all.filter(([a]) => Math.floor(a / lap) === n).map(([, m]) => m).sort((a, b) => b - a); const low = f.slice(0, Math.max(1, Math.floor(f.length / 100))); const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length; return { frames: f.length, fps: +(1000 / mean(f)).toFixed(1), low1: +(1000 / mean(low)).toFixed(1), worst: f.slice(0, 10).map(Math.round) }; }) }); return; }
      const x = -60 + 60 * (Math.max(t, 0) % lap) / lap;
      const s = performance.now();
      void window.__game.teleport({ position: [x, 1.7, -156.4], target: [x + 40, 3.4, -162] });
      settle += performance.now() - s;
    };
  }), { lap: soft ? 40000 : 12000, warm: 8000 });
  console.log(preset, JSON.stringify({ laps: out.laps, tasks: out.tasks, errors: [...new Set(errors)].slice(0, 3) }));
  for (const s of out.slow) console.log('  ', JSON.stringify(s));
  await page.context().close();
  if (soft) break;
}
await browser.close(); await site.close(); process.exit(0);
