/** `npm run shot`: takes pictures of the game without a graphics card. See README.md here. */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import type { Browser } from 'playwright-core';
import type { Weather } from '../../src/engine/events.ts';
import { launchSoftware, openGame, setConditions, withTimeout } from './browser.ts';
import { pick, readCameras } from './cameras.ts';
import { openImages, pngBytes, type Images } from './image.ts';
import { message, parseCount, parsePoint, parseSize, parseTime, parseWeather } from './options.ts';
import type { CameraPose } from './pose.ts';
import { serve } from './server.ts';
import { checkOut } from './worktree.ts';

const HELP = `Takes pictures of the game and saves them in .shots/

  npm run shot -- --cam old-green --time 17:30 --weather rain

  --cam <names>       Cameras from data/cameras.json and data/districts/<id>/cameras.json,
                      separated by commas, or all. Default: old-green
  --pos <x,y,z>       A camera position to use instead of --cam. Needs --target
  --target <x,y,z>    What that camera looks at
  --time <hh:mm>      Time of day
  --weather <name>    rain, clear, brokenCloud, overcast, drizzle, heavyRain, fog or storm
  --page <path>       Page to open, for example "/dev/viewer?asset=bus". Default: the game
  --compare <branch>  Also saves this version next to that branch, usually main
  --steps <n>         Frames to draw before the picture, each 1/60 s. Default: 8
  --size <w>x<h>      Default: 1280x720
  --seed <n>          Seed of Math.random. Default: 1
  --list              Lists the cameras
  --check             Tests the tool on its own scene: not blank, and the same twice`;

const TEST_SCENE = '/tools/shot/scene/index.html';
/** Above this share of a single colour, a picture counts as blank. */
const BLANK = 0.995;
/** Two runs may differ in at most this share of pixels. */
const REPEAT_LIMIT = 0.005;

interface Shot {
  name: string;
  pose: CameraPose;
  time: number | undefined;
  weather: Weather | undefined;
}

interface Setup {
  browser: Browser;
  images: Images;
  size: { width: number; height: number };
  steps: number;
  seed: number;
}

/** Every shot gets a new page, so that the order of the shots cannot change them. */
async function take(setup: Setup, url: string, shot: Shot): Promise<string> {
  const { browser, images, size, steps, seed } = setup;
  const { page, errors } = await openGame(browser, { url, size, seed, frozen: true });
  try {
    for (const warning of await setConditions(page, shot)) console.warn(`  ${warning}`);
    const moved = await withTimeout(
      page.evaluate((pose) => window.__game?.teleport(pose), shot.pose),
      'window.__game.teleport',
    );
    if (!moved) console.warn('  This page has a fixed camera, so the camera did nothing.');

    const png = await withTimeout(
      page.evaluate((count) => {
        const { __frames: frames, __game: game } = window;
        if (!frames || !game) throw new Error('The page has no window.__game');
        frames.hold();
        return frames.capture(count, game.canvas);
      }, steps),
      'Drawing',
    );
    if ((await images.flatness(png)) > BLANK) throw new Error('The picture is blank');
    return png;
  } catch (error) {
    throw new Error([message(error), ...errors].join('\n  '), { cause: error });
  } finally {
    for (const error of new Set(errors)) console.warn(`  Page error: ${error}`);
    await page.context().close();
  }
}

async function check(setup: Setup, url: string): Promise<void> {
  const pose: CameraPose = { position: [0, 6, 34], target: [0, 5, 0] };
  const day: Shot = { name: 'check_day', pose, time: 13, weather: 'clear' };
  const rain: Shot = { name: 'check_rain', pose, time: 17.5, weather: 'heavyRain' };

  const twice = async (shot: Shot): Promise<string> => {
    const [first, second] = await Promise.all([take(setup, url, shot), take(setup, url, shot)]);
    save(shot.name, first);
    const { share, largest } = await setup.images.difference(first, second);
    console.log(
      `  Two runs differ in ${(share * 100).toFixed(3)}% of pixels, by at most ${String(largest)}/255`,
    );
    if (share >= REPEAT_LIMIT) throw new Error(`${shot.name}: two runs of the same shot differ`);
    return first;
  };
  const now = await twice(day);
  await twice(rain);

  // The car moves, so a later frame must differ. If not, the pictures are of an old frame.
  const later = await take({ ...setup, steps: setup.steps + 12 }, url, day);
  const { share } = await setup.images.difference(now, later);
  if (share === 0) throw new Error('A later frame gave the same picture');
}

const output = path.resolve('.shots');

function save(name: string, png: string): void {
  mkdirSync(output, { recursive: true });
  const file = path.join(output, `${name}.png`);
  writeFileSync(file, pngBytes(png));
  console.log(path.relative('.', file));
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      cam: { type: 'string', default: 'old-green' },
      pos: { type: 'string' },
      target: { type: 'string' },
      time: { type: 'string' },
      weather: { type: 'string' },
      page: { type: 'string', default: '/' },
      compare: { type: 'string' },
      steps: { type: 'string', default: '8' },
      size: { type: 'string', default: '1280x720' },
      seed: { type: 'string', default: '1' },
      list: { type: 'boolean', default: false },
      check: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  if (values.help) {
    console.log(HELP);
    return;
  }
  const repo = process.cwd();
  const { cameras } = readCameras(repo);
  if (values.list) {
    console.log(Object.keys(cameras).join('\n'));
    return;
  }

  const time = values.time === undefined ? undefined : parseTime(values.time);
  const weather = values.weather === undefined ? undefined : parseWeather(values.weather);
  const size = parseSize(values.size);
  const steps = parseCount(values.steps, 'steps');
  const seed = parseCount(values.seed, 'seed');
  if ((values.pos === undefined) !== (values.target === undefined)) {
    throw new Error('--pos and --target go together');
  }
  const poses: [string, CameraPose][] =
    values.pos !== undefined && values.target !== undefined
      ? [['custom', { position: parsePoint(values.pos), target: parsePoint(values.target) }]]
      : (values.cam === 'all' ? Object.keys(cameras) : values.cam.split(',')).map((name) => [
          name,
          pick(cameras, 'camera', name),
        ]);
  const suffix = [
    values.page === '/' ? '' : values.page.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, ''),
    values.time?.replace(':', ''),
    weather,
  ].filter(Boolean);
  const shots = poses.map(([name, pose]): Shot => {
    return { name: [name, ...suffix].join('_'), pose, time, weather };
  });

  const browser = await launchSoftware();
  try {
    const images = await openImages(browser);
    const setup: Setup = { browser, images, size, steps, seed };
    const address = (site: string): string =>
      new URL(values.check ? TEST_SCENE : values.page, site).href;

    const site = await serve(repo);
    const pictures: string[] = [];
    try {
      if (values.check) {
        await check(setup, address(site.url));
        return;
      }
      for (const shot of shots) {
        const png = await take(setup, address(site.url), shot);
        save(shot.name, png);
        pictures.push(png);
      }
    } finally {
      await site.close();
    }

    if (values.compare === undefined) return;
    const other = checkOut(repo, values.compare);
    try {
      const otherSite = await serve(other.root, repo);
      try {
        for (const [i, shot] of shots.entries()) {
          const ours = pictures[i];
          if (ours === undefined) continue;
          const theirs = await take(setup, address(otherSite.url), shot);
          const { share } = await images.difference(theirs, ours);
          save(
            `${shot.name}_vs_${values.compare.replace(/[^\w.-]+/g, '-')}`,
            await images.sideBySide(theirs, `${values.compare} (${other.commit})`, ours, 'this version'),
          );
          console.log(`  ${(share * 100).toFixed(2)}% of pixels differ`);
        }
      } finally {
        await otherSite.close();
      }
    } catch (error) {
      // The other branch may be older than the page or the tool. That is not this branch's fault.
      console.warn(`Could not compare with ${values.compare}: ${message(error)}`);
    } finally {
      other.remove();
    }
  } finally {
    await browser.close();
  }
}

try {
  await main();
} catch (error) {
  console.error(`shot: ${message(error)}`);
  process.exitCode = 1;
}
