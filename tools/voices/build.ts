/**
 * Speaks the lines of `data/barks/`, and puts the clips of each voice into one file. `npm run assets` calls this. It
 * needs Python 3.11 or 3.12 and FFmpeg, and installs the speech model into `.cache/`.
 *
 * Speech takes about half a minute a line on one core, so clips whose line has not changed are taken from the
 * committed files.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { CACHE, rawFolder, ROOT, sha256 } from '../assets/manifest.ts';
import type { Occasion } from '../../src/engine/barks.ts';
import type { VoicesEntry } from '../assets/schema.ts';
import casting from './casting.json' with { type: 'json' };
import { type ClipPlace, type Line, OCCASIONS, VOICE_NAMES, type VoiceIndex, type VoiceName, VOICES } from './lines.ts';

/** Raise this to speak every line again, such as after a change to `speak.py` that can be heard. */
const SPEAKS = 1;
const FOLDER = path.join(CACHE, 'voices');
const VENV = path.join(CACHE, 'chatterbox-0.1.7');
const PYTHON = path.join(VENV, process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const HERE = path.join(ROOT, 'tools/voices');

const linesOf = (voice: VoiceName): { about: Occasion; line: Line }[] =>
  (Object.entries(VOICES[voice].lines) as [Occasion, readonly Line[]][]).flatMap(([about, lines]) => lines.map((line) => ({ about, line })));

interface Take {
  readonly text: string;
  readonly reference: string;
  /** The voice that says it first, for lines in Welsh. */
  readonly welsh?: string;
  /** How much feeling is in it: 0.5 is calm. */
  readonly exaggeration: number;
  /** How closely it follows the text. Less makes shouting slower and clearer. */
  readonly guidance: number;
  readonly seed: number;
}

function takeOf(voice: VoiceName, about: Occasion, { text, english }: Line): Take {
  const { reference, welsh } = casting[voice];
  const loud = OCCASIONS[about].loud === true;
  // Any number will do, as long as it stays the same.
  const seed = Number.parseInt(sha256(text).slice(0, 6), 16);
  return { text, reference, ...(english === undefined ? {} : { welsh }), exaggeration: loud ? 0.95 : 0.6, guidance: loud ? 0.3 : 0.4, seed };
}

/** Changes when any line has to be spoken again, or is new or gone. */
export const takeNames = (): string[] =>
  VOICE_NAMES.flatMap((voice) => linesOf(voice).map(({ about, line }) => nameOf(takeOf(voice, about, line))));

const nameOf = (take: Take): string => sha256(JSON.stringify([SPEAKS, take])).slice(0, 12);

function run(command: string, args: readonly string[]): boolean {
  return spawnSync(command, args, { stdio: 'inherit' }).status === 0;
}

function prepare(): void {
  const done = path.join(VENV, 'ready');
  if (existsSync(done)) return;
  const check = ['-c', 'import sys; sys.exit(sys.version_info[:2] not in ((3, 11), (3, 12)))'];
  const found = [...(process.env.PYTHON ? [[process.env.PYTHON]] : []), ['python3.12'], ['python3.11'], ['py', '-3.12'], ['py', '-3.11'], ['python3'], ['python']]
    .find(([command = '', ...args]) => spawnSync(command, [...args, ...check], { stdio: 'ignore' }).status === 0);
  if (!found) throw new Error('Speech needs Python 3.11 or 3.12. Install it from python.org, or set PYTHON to its path.');
  console.log('Installing Chatterbox into .cache/. This happens once and takes a few minutes. Its models are another 4 GB.');
  const [command = '', ...args] = found;
  const pip = ['-m', 'pip', 'install', '--quiet', '--disable-pip-version-check'];
  const ready = run(command, [...args, '-m', 'venv', '--clear', VENV])
    // Without the parts for graphics cards, which are several times as large.
    && run(PYTHON, [...pip, 'torch==2.6.0', 'torchaudio==2.6.0', '--index-url', 'https://download.pytorch.org/whl/cpu'])
    && run(PYTHON, [...pip, '-r', path.join(HERE, 'requirements.txt')]);
  if (!ready) throw new Error('could not install Chatterbox');
  writeFileSync(done, '');
}

async function speak(takes: ReadonlyMap<string, Take>, archives: string): Promise<void> {
  const missing = [...takes].filter(([name]) => !existsSync(path.join(FOLDER, `${name}.wav`)));
  if (missing.length === 0) return;
  prepare();
  console.log(`Speaking ${String(missing.length)} lines.`);
  const job = path.join(FOLDER, 'job.json');
  writeFileSync(job, JSON.stringify({ archives, takes: missing.map(([name, take]) => ({ ...take, out: path.join(FOLDER, `${name}.wav`) })) }));
  const child = spawn(PYTHON, ['-W', 'ignore', path.join(HERE, 'speak.py'), job], { stdio: ['ignore', 'inherit', 'inherit'] });
  const code = await new Promise<number | null>((resolve, reject) => {
    child.once('error', reject);
    child.once('close', resolve);
  });
  if (code !== 0) throw new Error('tools/voices/speak.py failed');
}

function encode(name: string): { data: Uint8Array; seconds: number } {
  const file = path.join(FOLDER, `${name}.wav`);
  const { error, status, stdout, stderr } = spawnSync('ffmpeg', [
    '-v', 'error', '-i', file, '-fflags', '+bitexact', '-flags:a', '+bitexact', '-map_metadata', '-1',
    '-c:a', 'libopus', '-application', 'voip', '-b:a', '32k', '-f', 'ogg', '-',
  ], { maxBuffer: 2 ** 26 });
  if (error) throw new Error('FFmpeg is needed to build voices. Install it from https://ffmpeg.org/download.html', { cause: error });
  if (status !== 0) throw new Error(`FFmpeg failed: ${stderr.toString()}`);
  // 16 bits for each of 24,000 samples a second, after 44 bytes of header.
  return { data: new Uint8Array(stdout), seconds: Math.round((readFileSync(file).length - 44) / 480) / 100 };
}

/** What was built before, or nothing. */
function readBefore(folder: string): VoiceIndex {
  const file = path.join(folder, 'index.json');
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as VoiceIndex : {};
}

export async function buildVoices(asset: VoicesEntry): Promise<Map<string, Uint8Array>> {
  mkdirSync(FOLDER, { recursive: true });
  const folder = path.join(ROOT, asset.output);
  const before = readBefore(folder);
  const cast = VOICE_NAMES.map((voice) => {
    const pack = path.join(folder, `${voice}.bin`);
    const old = existsSync(pack) ? readFileSync(pack) : undefined;
    const clips = linesOf(voice).map(({ about, line }) => {
      const take = takeOf(voice, about, line);
      const name = nameOf(take);
      const place = before[voice]?.[line.text];
      const kept = old && place?.[3] === name ? { data: new Uint8Array(old.subarray(place[0], place[0] + place[1])), seconds: place[2] } : undefined;
      return { take, name, kept };
    });
    return { voice, clips };
  });
  await speak(new Map(cast.flatMap(({ clips }) => clips.flatMap(({ take, name, kept }) => (kept ? [] : [[name, take] as const])))), rawFolder(asset));

  const files = new Map<string, Uint8Array>();
  const index: Record<string, Record<string, ClipPlace>> = {};
  for (const { voice, clips } of cast) {
    const places: Record<string, ClipPlace> = (index[voice] = {});
    const parts: Uint8Array[] = [];
    let start = 0;
    for (const { take, name, kept } of clips) {
      const { data, seconds } = kept ?? encode(name);
      places[take.text] = [start, data.length, seconds, name];
      parts.push(data);
      start += data.length;
    }
    files.set(`${voice}.bin`, new Uint8Array(Buffer.concat(parts)));
  }
  // A line for each clip, so that a change to one is easy to see.
  const text = JSON.stringify(index, null, 1).replace(/\[\s+([^\]]+?)\s+\]/g, (_, list: string) => `[${list.replace(/\s+/g, ' ')}]`);
  files.set('index.json', new TextEncoder().encode(`${text}\n`));
  return files;
}
