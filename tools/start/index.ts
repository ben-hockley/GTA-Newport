/** `npm start`: builds the game if something has changed, serves it on this computer only, and opens the browser. */
import path from 'node:path';
import { build, preview } from 'vite';
import { fingerprint, isBuilt, markBuilt } from './fresh.ts';

const ROOT = path.resolve(import.meta.dirname, '../..');
/** As in `npm run dev`: saved games belong to the address, port included. */
const PORT = 5173;
const ADDRESS = `http://localhost:${String(PORT)}/`;

/** `--no-open` leaves the browser alone. */
const opens = !process.argv.includes('--no-open');

async function isTaken(): Promise<boolean> {
  try {
    await fetch(ADDRESS, { signal: AbortSignal.timeout(2000) });
    return true;
  } catch {
    return false;
  }
}

async function start(): Promise<void> {
  if (await isTaken()) {
    console.error(`Something is running at ${ADDRESS} already, probably the game in another window.\nUse that one, or stop it with Ctrl+C and run npm start again.`);
    process.exitCode = 1;
    return;
  }
  const print = fingerprint(ROOT);
  if (!isBuilt(ROOT, print)) {
    console.log('Building the game. This takes a moment, and only happens after a change.');
    await build({ root: ROOT, logLevel: 'error' });
    markBuilt(ROOT, print);
  }
  await preview({ root: ROOT, logLevel: 'error', preview: { port: PORT, strictPort: true, open: opens } });
  console.log(`\nGTA Port City is running at ${ADDRESS}\nIf no browser opens, or it is not Chrome or Edge, open that address there yourself.\nLeave this window open while you play. Ctrl+C stops the game.`);
}

try {
  await start();
} catch (error) {
  console.error(`The game could not start: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
