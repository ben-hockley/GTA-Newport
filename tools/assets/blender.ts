import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { CACHE, ROOT } from './manifest.ts';

const BPY = 'bpy==5.3.1';
const VENV = path.join(CACHE, 'blender-5.3.1');
const PYTHON = path.join(VENV, process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const RUN = path.join(ROOT, 'tools/blender/run.py');

const works = (command: string, args: string[]): boolean =>
  spawnSync(command, args, { stdio: 'ignore' }).status === 0;

function findPython(): string[] {
  const check = ['-c', 'import sys; sys.exit(sys.version_info[:2] != (3, 13))'];
  const candidates = [
    ...(process.env.PYTHON ? [[process.env.PYTHON]] : []),
    ['python3.13'],
    ['py', '-3.13'],
    ['python3'],
    ['python'],
  ];
  for (const [command = '', ...args] of candidates) if (works(command, [...args, ...check])) return [command, ...args];
  throw new Error('Blender scripts need Python 3.13. Install it from python.org, or set PYTHON to its path.');
}

let ready = false;

/** Installs Blender into `.cache/` the first time a script needs it. About 1 GB. */
function prepare(): void {
  if (ready) return;
  if (!existsSync(PYTHON) || !works(PYTHON, ['-c', 'import bpy'])) {
    console.log(`Installing ${BPY} into .cache/. This happens once and takes a few minutes.`);
    mkdirSync(CACHE, { recursive: true });
    const [command = '', ...args] = findPython();
    const steps: [string, string[]][] = [
      [command, [...args, '-m', 'venv', '--clear', VENV]],
      [PYTHON, ['-m', 'pip', 'install', '--quiet', '--disable-pip-version-check', BPY]],
    ];
    for (const [program, options] of steps) {
      if (spawnSync(program, options, { stdio: 'inherit' }).status !== 0) {
        throw new Error(`could not install ${BPY}: "${[program, ...options].join(' ')}" failed`);
      }
    }
  }
  ready = true;
}

/** Runs a script from `tools/blender/` and returns the .glb it made. */
export async function runBlender(id: string, script: string, params: Record<string, unknown>): Promise<string> {
  prepare();
  const output = path.join(CACHE, 'blender', `${id}.glb`);
  mkdirSync(path.dirname(output), { recursive: true });

  const child = spawn(PYTHON, [RUN, path.join(ROOT, script), output, JSON.stringify(params)], {
    cwd: ROOT,
    // Keeps results the same from run to run.
    env: { ...process.env, PYTHONHASHSEED: '0', PYTHONDONTWRITEBYTECODE: '1' },
  });
  let log = '';
  const collect = (chunk: Buffer): void => {
    log += chunk.toString();
  };
  child.stdout.on('data', collect);
  child.stderr.on('data', collect);
  const code = await new Promise<number | null>((resolve, reject) => {
    child.once('error', reject);
    child.once('close', resolve);
  });
  if (code !== 0) throw new Error(`${script} failed:\n${log.trimEnd().split('\n').slice(-25).join('\n')}`);
  return output;
}
