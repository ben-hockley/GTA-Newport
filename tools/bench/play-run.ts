/** `npm run bench -- --play`: runs the scenes in one browser window and saves the results. */
import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Browser, CDPSession, Page } from 'playwright-core';
import { openGame, setConditions } from '../shot/browser.ts';
import { pick } from '../shot/cameras.ts';
import { message, parseTime, parseWeather } from '../shot/options.ts';
import { serve } from '../shot/server.ts';
import { git } from '../shot/worktree.ts';
import { describeComputer } from './measure.ts';
import { compare, type Cost, COSTS, setCost, shorten, type Short } from './costs.ts';
import { goTo, installPad, play } from './play.ts';
import { describePlay, type PlayResults, type ProcessSeconds, summarisePlay } from './play-report.ts';
import { type FunctionTime, readProfile } from './profile.ts';
import { readScenes } from './scenes.ts';
import { installWatch } from './watch.ts';

export interface PlayOptions {
  names: string[] | undefined;
  seconds: number;
  warmup: number;
  page: string;
  size: { width: number; height: number };
  time: string | undefined;
  weather: string | undefined;
  profile: boolean;
  /** Names of `COSTS` with commas, or `all`. */
  costs: string | undefined;
}

/** By day and on a wet night, which is the hardest. */
const CONDITIONS = [['12:30', 'clear'], ['21:00', 'heavyRain']] as const;

/** Milliseconds for a fixed piece of work. If it changes between runs, the processor was slower and not the game. */
function testProcessor(): number {
  const began = performance.now();
  let sum = 0;
  for (let i = 1; i < 2e7; i++) sum += Math.sqrt(i) / i;
  return sum > 0 ? Math.round((performance.now() - began) * 10) / 10 : 0;
}

async function processSeconds(session: CDPSession): Promise<ProcessSeconds> {
  const { processInfo } = await session.send('SystemInfo.getProcessInfo');
  const total = (type: string): number => processInfo.reduce((sum, each) => sum + (each.type === type ? each.cpuTime : 0), 0);
  return { gpu: total('GPU'), renderer: total('renderer') };
}

async function measureScene(page: Page, session: CDPSession, scene: ReturnType<typeof readScenes>[string], options: PlayOptions): Promise<{ results: PlayResults; rescues: number; functions: FunctionTime[] | undefined }> {
  await page.evaluate(goTo, scene);
  await page.waitForTimeout(options.warmup * 1000);
  const profiler = options.profile ? await page.context().newCDPSession(page) : undefined;
  if (profiler) {
    await profiler.send('Profiler.enable');
    await profiler.send('Profiler.setSamplingInterval', { interval: 500 });
    await profiler.send('Profiler.start');
  }
  const before = await processSeconds(session);
  await page.evaluate(() => window.__watch?.start());
  const rescues = await page.evaluate(play, { scene, seconds: options.seconds });
  const after = await processSeconds(session);
  const recording = await page.evaluate(() => window.__watch?.stop());
  if (!recording) throw new Error('Nothing was recorded');
  const functions = profiler && readProfile((await profiler.send('Profiler.stop')).profile, recording.frames.length);
  await profiler?.detach();
  const processes = { gpu: after.gpu - before.gpu, renderer: after.renderer - before.renderer };
  return { results: summarisePlay(recording, processes), rescues, functions };
}

/** Seconds for one measurement of a cost, and for the picture to settle before it. */
const [COST_SECONDS, SETTLE, SETTLE_SLOW] = [4, 0.7, 6];

async function measureCosts(page: Page, session: CDPSession, wanted: string, dark: boolean): Promise<Cost[]> {
  const names = wanted === 'all' ? Object.keys(COSTS).filter((name) => dark || COSTS[name]?.wet !== true) : wanted.split(',');
  const measure = async (name: string, on: boolean): Promise<Short> => {
    await page.evaluate(setCost, { name, on });
    await page.waitForTimeout((pick(COSTS, 'cost', name).slow === true ? SETTLE_SLOW : SETTLE) * 1000);
    const before = await processSeconds(session);
    await page.evaluate(() => window.__watch?.start());
    await page.waitForTimeout(COST_SECONDS * 1000);
    const recording = await page.evaluate(() => window.__watch?.stop());
    if (!recording) throw new Error('Nothing was recorded');
    return shorten(recording, (await processSeconds(session)).gpu - before.gpu);
  };
  const costs: Cost[] = [];
  for (const name of names) {
    const usual = [await measure(name, false)];
    const without = [await measure(name, true)];
    usual.push(await measure(name, false));
    without.push(await measure(name, true));
    usual.push(await measure(name, false));
    const cost = compare(name, usual, without);
    costs.push(cost);
    console.log(`  ${name.padEnd(22)} saves ${cost.frameMs.toFixed(1).padStart(5)} ms of ${cost.usualMs.toFixed(1)} (±${(cost.spreadMs / 2).toFixed(1)}): main thread ${cost.cpuMs.toFixed(1)}, graphics card ${cost.gpuMs?.toFixed(1) ?? '-'}, graphics process ${cost.gpuProcessMs.toFixed(1)}`);
  }
  return costs;
}

export async function playScenes(repo: string, launch: () => Promise<Browser>, options: PlayOptions): Promise<void> {
  const all = readScenes(repo);
  const names = options.names ?? Object.keys(all);
  const chosen = names.map((name) => [name, pick(all, 'scene', name)] as const);
  const conditions = options.time !== undefined || options.weather !== undefined
    ? [[options.time ?? '12:30', options.weather ?? 'clear'] as const]
    : CONDITIONS;
  const site = await serve(repo);
  try {
    const browser = await launch();
    try {
      const url = new URL(options.page, site.url).href;
      const { page, errors } = await openGame(browser, {
        url, size: options.size, frozen: false, seed: 1,
        prepare: async (context) => {
          await context.addInitScript(installPad);
          await context.addInitScript(installWatch);
        },
      });
      const session = await browser.newBrowserCDPSession();
      // Sound starts with the first click, and a player always has it.
      await page.mouse.click(options.size.width / 2, options.size.height / 2);
      const computer = await page.evaluate(describeComputer);
      const processorMs = [await page.evaluate(testProcessor)];
      const scenes = [];
      for (const [time, weather] of conditions) {
        for (const warning of await setConditions(page, { time: parseTime(time), weather: parseWeather(weather) })) console.warn(warning);
        // The streets take a while to get wet, and lamps to come on.
        await page.waitForTimeout(3000);
        for (const [name, scene] of chosen) {
          const label = `${name} ${time} ${weather}`;
          try {
            if (options.costs !== undefined) {
              await page.evaluate(goTo, { ...scene, action: 'stand' as const });
              await page.waitForTimeout(options.warmup * 1000);
              console.log(label);
              scenes.push({ scene: name, time, weather, costs: await measureCosts(page, session, options.costs, weather !== 'clear') });
              continue;
            }
            const measured = await measureScene(page, session, scene, options);
            scenes.push({ scene: name, time, weather, ...measured });
            console.log(describePlay(label, measured.results) + (measured.rescues > 0 ? `  (car put back ${String(measured.rescues)}x)` : ''));
          } catch (error) {
            console.warn(`${label}: ${message(error)}`);
            errors.push(`${label}: ${message(error)}`);
          }
        }
        processorMs.push(await page.evaluate(testProcessor));
      }
      const report = {
        date: new Date().toISOString(),
        commit: git(repo, 'rev-parse', '--short', 'HEAD'),
        changed: git(repo, 'status', '--porcelain') !== '',
        page: options.page,
        size: `${String(options.size.width)}x${String(options.size.height)}`,
        seconds: options.seconds,
        ...computer,
        cpu: os.cpus()[0]?.model.trim() ?? 'unknown',
        processorMs,
        errors: [...new Set(errors)],
        scenes,
      };
      if (computer.software) console.warn('No graphics card was used, so these speeds mean nothing.');
      if (computer.onBattery) console.warn('The laptop is on battery. Plug it in and run this again.');
      for (const error of report.errors) console.warn(`Page error: ${error}`);
      const file = path.join('.shots', `play-${report.date.replace(/\D/g, '').slice(0, 14)}.json`);
      mkdirSync('.shots', { recursive: true });
      writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`);
      console.log(`Saved in ${file}`);
    } finally {
      await browser.close();
    }
  } finally {
    await site.close();
  }
}
