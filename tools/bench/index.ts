/** `npm run bench`: measures speed in a normal browser. See tools/shot/README.md. */
import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Browser } from 'playwright-core';
import { launchSoftware, openGame, setConditions } from '../shot/browser.ts';
import { pick, readCameras, sampleRoute } from '../shot/cameras.ts';
import { message, parseCount, parseSize, parseTime, parseWeather } from '../shot/options.ts';
import { serve } from '../shot/server.ts';
import { git } from '../shot/worktree.ts';
import { describeComputer, measure } from './measure.ts';
import { playScenes } from './play-run.ts';
import { summarise } from './report.ts';

const HELP = `Measures the game's speed along a fixed camera route and saves JSON in .shots/

  npm run bench

  --browser <name>  chrome, edge or software. Default: Chrome, or Edge if there is no Chrome.
                    software needs no graphics card. It tests this tool; its speeds mean nothing
  --route <name>    Route from data/cameras.json. Default: streets
  --seconds <n>     Length of the run. Default: the route's own
  --warmup <n>      Seconds to wait at the start of the route first. Default: 5
  --page <path>     Page to open. Default: the game
  --time <hh:mm>    Time of day
  --weather <name>  See npm run shot -- --help
  --size <w>x<h>    Default: 1920x1080

  npm run bench -- --play

  Plays the game in busy places instead of flying past them, with people, traffic and the player.
  Says what each system and each pass on the graphics card costs, and what the slowest frames did.

  --scene <names>   Scenes from tools/bench/scenes.ts, with commas. Default: all of them
  --seconds <n>     Length of each scene. Default: 30
  --costs <names>   Instead stands still and switches parts of the picture off one by one, to say what each
                    costs. Names from tools/bench/costs.ts, with commas, or "all"
  --profile         Also records where the main thread spends its time, which slows it down a little
  --time, --weather Default: first 12:30 and clear, then 21:00 and heavyRain`;

async function launch(name: string | undefined): Promise<Browser> {
  if (name === 'software') return launchSoftware();
  const channels = { chrome: 'chrome', edge: 'msedge' };
  const wanted = name === undefined ? Object.values(channels) : [pick(channels, 'browser', name)];
  for (const channel of wanted) {
    try {
      // The memory flag only makes the heap figure exact.
      return await chromium.launch({ channel, headless: false, args: ['--enable-precise-memory-info'] });
    } catch (error) {
      console.warn(`Could not start ${channel}: ${message(error).split('\n')[0] ?? ''}`);
    }
  }
  throw new Error('No browser started. Install Google Chrome or Microsoft Edge');
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      browser: { type: 'string' },
      route: { type: 'string', default: 'streets' },
      seconds: { type: 'string' },
      warmup: { type: 'string', default: '5' },
      page: { type: 'string', default: '/' },
      time: { type: 'string' },
      weather: { type: 'string' },
      size: { type: 'string', default: '1920x1080' },
      play: { type: 'boolean', default: false },
      scene: { type: 'string' },
      costs: { type: 'string' },
      profile: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  if (values.help) {
    console.log(HELP);
    return;
  }
  const repo = process.cwd();
  if (values.play) {
    await playScenes(repo, () => launch(values.browser), {
      names: values.scene?.split(','),
      seconds: values.seconds === undefined ? 30 : parseCount(values.seconds, 'seconds'),
      warmup: parseCount(values.warmup, 'warmup'),
      page: values.page,
      size: parseSize(values.size),
      time: values.time,
      weather: values.weather,
      profile: values.profile,
      costs: values.costs,
    });
    return;
  }
  const route = pick(readCameras(repo).routes, 'route', values.route);
  const seconds = values.seconds === undefined ? route.seconds : parseCount(values.seconds, 'seconds');
  const warmup = parseCount(values.warmup, 'warmup');
  const size = parseSize(values.size);
  const time = values.time === undefined ? undefined : parseTime(values.time);
  const weather = values.weather === undefined ? undefined : parseWeather(values.weather);

  const site = await serve(repo);
  try {
    const browser = await launch(values.browser);
    try {
      const url = new URL(values.page, site.url).href;
      const { page, errors } = await openGame(browser, { url, size, frozen: false, seed: 1 });
      for (const warning of await setConditions(page, { time, weather })) console.warn(warning);
      console.log(`Measuring for ${String(warmup + seconds)} s. Leave the browser window in front.`);
      const samples = await page.evaluate(measure, {
        poses: sampleRoute(route, 10),
        seconds,
        warmup,
      });
      const computer = await page.evaluate(describeComputer);
      for (const error of new Set(errors)) console.warn(`Page error: ${error}`);
      if (computer.software) console.warn('No graphics card was used, so these speeds mean nothing.');
      if (computer.onBattery) console.warn('The laptop is on battery. Plug it in and run this again.');

      const report = {
        date: new Date().toISOString(),
        commit: git(repo, 'rev-parse', '--short', 'HEAD'),
        changed: git(repo, 'status', '--porcelain') !== '',
        page: values.page,
        route: values.route,
        seconds,
        size: values.size,
        time: values.time ?? null,
        weather: weather ?? null,
        ...computer,
        cpu: os.cpus()[0]?.model.trim() ?? 'unknown',
        results: summarise(samples),
      };
      const json = JSON.stringify(report, null, 2);
      const file = path.join('.shots', `bench-${report.date.replace(/\D/g, '').slice(0, 14)}.json`);
      mkdirSync('.shots', { recursive: true });
      writeFileSync(file, `${json}\n`);
      console.log(`${json}\n\nSaved in ${file}`);
    } finally {
      await browser.close();
    }
  } finally {
    await site.close();
  }
}

try {
  await main();
} catch (error) {
  console.error(`bench: ${message(error)}`);
  process.exitCode = 1;
}
