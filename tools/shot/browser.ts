/** Starts browsers, and opens pages that have `window.__game`. */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core';
import type { Weather } from '../../src/engine/events.ts';
import './expose.ts';
import { installFrames } from './frames.ts';
import { message } from './options.ts';

const SOFTWARE_ARGS = [
  '--enable-unsafe-webgpu',
  '--enable-features=Vulkan',
  '--use-webgpu-adapter=swiftshader',
  '--use-vulkan=swiftshader',
  // Without this the GPU process crashes after a few frames and every shot is blank.
  '--use-angle=swiftshader',
  '--ignore-gpu-blocklist',
];

const LOAD_TIMEOUT = 180_000;
/** How long a page that has reported an error still gets to become ready. */
const ERROR_GRACE = 10_000;

/** Full Chromium drawing on the processor, so shots look the same on every machine. */
export async function launchSoftware(): Promise<Browser> {
  const installed = path.join(process.env.PLAYWRIGHT_BROWSERS_PATH ?? '', 'chromium');
  const missing = !existsSync(chromium.executablePath());
  if (missing && !existsSync(installed)) {
    throw new Error('Chromium is not installed. Run: npx playwright-core install chromium');
  }
  return chromium.launch({
    ...(missing ? { executablePath: installed } : { channel: 'chromium' }),
    headless: true,
    args: SOFTWARE_ARGS,
  });
}

export interface PageOptions {
  url: string;
  size: { width: number; height: number };
  /** Stops the clock and seeds `Math.random`. */
  frozen: boolean;
  seed: number;
  /** Runs before the page opens, to add scripts of its own. They run after `installFrames`. */
  prepare?: (context: BrowserContext) => Promise<void>;
}

export interface OpenPage {
  page: Page;
  /** What the page has reported as errors so far. */
  errors: string[];
}

/** Opens a page and waits until it is ready to draw. The caller closes `page.context()`. */
export async function openGame(browser: Browser, options: PageOptions): Promise<OpenPage> {
  const context = await browser.newContext({ viewport: options.size, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (entry) => {
    if (entry.type() === 'error') errors.push(entry.text());
  });
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`${String(response.status())} ${response.url()}`);
  });

  try {
    await context.addInitScript(installFrames, { frozen: options.frozen, seed: options.seed });
    await options.prepare?.(context);
    await page.goto(options.url);
    const start = Date.now();
    let failing: number | undefined;
    while (!(await page.evaluate(() => window.__game !== undefined))) {
      const now = Date.now();
      if (errors.length > 0) failing ??= now;
      if (now - start > LOAD_TIMEOUT / 3 || (failing !== undefined && now - failing > ERROR_GRACE)) {
        throw new Error('The page did not set window.__game');
      }
      await page.waitForTimeout(100);
    }
    await withTimeout(page.evaluate(() => window.__game?.ready), 'window.__game.ready');
    return { page, errors };
  } catch (error) {
    const said = await page.locator('#status').textContent({ timeout: 1000 }).catch(() => null);
    await context.close();
    const details = [message(error).split('\n')[0], said && `The page says: ${said}`, ...errors];
    throw new Error(`${options.url} did not become ready.\n  ${details.filter(Boolean).join('\n  ')}`, {
      cause: error,
    });
  }
}

/** Returns warnings about anything asked for that the page does not support. */
export async function setConditions(
  page: Page,
  { time, weather }: { time?: number | undefined; weather?: Weather | undefined },
): Promise<string[]> {
  const warnings: string[] = [];
  if (time !== undefined) {
    const done = await page.evaluate((hours) => window.__game?.setTime(hours), time);
    if (!done) warnings.push('This page has no time of day yet, so --time did nothing.');
  }
  if (weather !== undefined) {
    const done = await page.evaluate((name) => window.__game?.setWeather(name), weather);
    if (!done) warnings.push('This page has no weather yet, so --weather did nothing.');
  }
  return warnings;
}

export async function withTimeout<T>(work: Promise<T>, what: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${what} took longer than ${String(LOAD_TIMEOUT / 1000)} s`));
    }, LOAD_TIMEOUT);
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}
