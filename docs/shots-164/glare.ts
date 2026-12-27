// Temporary, for the laptop only; removed before merging. Run from a checkout with node_modules:
//   node docs/shots-164/glare.ts <root of the version to show> <tag> <output folder>
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { openGame } from '../../tools/shot/browser.ts';
import { serve } from '../../tools/shot/server.ts';
const sharp = createRequire(import.meta.url)('sharp');
const [root, tag, out] = process.argv.slice(2) as [string, string, string];
mkdirSync(out, { recursive: true });
const site = await serve(path.resolve(root), process.cwd());
let browser: any;
for (const channel of ['msedge', 'chrome']) { try { browser = await chromium.launch({ channel, headless: false }); break; } catch { /* the next */ } }
const { page } = await openGame(browser, { url: site.url, size: { width: 1600, height: 840 }, seed: 1, frozen: true });
const rad = Math.PI / 180;
const view = (x: number, y: number, z: number, time: number): any => ({ time, position: [x, y, z], target: [x + Math.sin(26 * rad) * 20, y - 20 * Math.tan(9.2 * rad), z + Math.cos(26 * rad) * 20], fov: 60 });
const setUp = (v: any, dirt: number): Promise<unknown> => page.evaluate(async ({ v, dirt }: any) => {
  const w = window as any;
  const { vehicles } = await import('/src/engine/vehicles.ts' as string);
  const { visuals } = await import('/src/vehicles/visual/visuals.ts' as string);
  if (w.__bus) vehicles.remove(w.__bus.entity);
  await w.__game.setTime(v.time); await w.__game.setWeather('clear'); await w.__game.teleport(v);
  w.__frames.hold();
  w.__bus = vehicles.spawn('double-decker', { x: 59.5, y: -0.15, z: 184.5 }, Math.atan2(-4.68, -21.36));
  await w.__frames.step(30);
  const look = visuals.of(w.__bus); if (look) look.dirt = dirt;
  await w.__frames.step(20);
}, { v, dirt });
/** White share of the picture, in percent, leaving out the top 35% where the sky is. */
const shot = async (v: any, n: number): Promise<{ v: any; png: Buffer; white: number }> => {
  const url: string = await page.evaluate(async ({ v, n }: any) => { const w = window as any; await w.__game.setTime(v.time); await w.__game.teleport(v); return w.__frames.capture(n, w.__game.canvas); }, { v, n });
  const png = Buffer.from(url.split(',')[1]!, 'base64');
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let white = 0;
  for (let i = Math.floor(info.height * 0.35) * info.width; i < info.width * info.height; i++) if (Math.min(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]) >= 250) white++;
  return { v, png, white: (white / info.width / info.height) * 100 };
};
for (const dirt of [0.12, 0.001]) {
  let best: Awaited<ReturnType<typeof shot>>[] = [];
  const list: number[] = [];
  await setUp(view(54, 5, 171.8, 10.2), dirt);
  for (const time of [9.6, 10.2, 10.8, 11.2, 11.6]) for (let y = 4.4; y < 8.6; y += 0.06) {
    const s = await shot(view(54, y, 171.8, time), 2);
    list.push(s.white);
    best = [...best, s].sort((a, b) => b.white - a.white).slice(0, 3);
  }
  for (const [i, s] of best.entries()) {
    const still = await shot(s.v, 60);
    writeFileSync(path.join(out, `${tag}-dirt${dirt}-${i}.png`), s.png);
    writeFileSync(path.join(out, `${tag}-dirt${dirt}-${i}-still.png`), still.png);
    console.log(tag, 'dirt', dirt, 'best', i, 'time', s.v.time, 'height', s.v.position[1].toFixed(2), 'white', s.white.toFixed(3), 'still', still.white.toFixed(3));
  }
  console.log(tag, 'dirt', dirt, 'views', list.length, 'median white', list.sort((a, b) => a - b)[list.length >> 1]!.toFixed(3));
}
await browser.close(); await site.close(); process.exit(0);
