import { GPUTimer, Vector3 } from 'three/webgpu';
import type { Components, Vec3 } from '../engine/contracts.ts';
import { FreeCamera } from '../engine/free-camera.ts';
import type { Game } from '../engine/game.ts';
import { graphics } from '../engine/graphics.ts';
import { teleportPlayer } from '../engine/teleport.ts';

/** How many frames the graph shows and the averages cover: about 4 seconds at 60 fps. */
const FRAMES = 240;
const REFRESH_MS = 250;
const GRAPH_HEIGHT = 64;
/** Frame time at the top of the graph. */
const GRAPH_MS = 50;
const MEGABYTE = 1024 * 1024;
const SLOWEST_SHOWN = 4;

/** From the shared rules in AGENTS.md. */
const BUDGET = {
  frameMs: 1000 / 30,
  lowFps: 25,
  cpuMs: 16,
  gpuMs: 28,
  drawCalls: 1500,
  triangles: 2_500_000,
  gpuMemory: 1.5 * 1024 * MEGABYTE,
  heap: 800 * MEGABYTE,
};

const COLOURS = { good: '#8fd694', slow: '#ffb454', line: 'rgb(255 255 255 / 45%)', label: '#10161a' };

const COMPONENTS: readonly (readonly [kind: keyof Components, label: string])[] = [
  ['transform', 'Placed in the world'],
  ['damageable', 'Can be damaged'],
  ['interactable', 'Can be used'],
  ['drivable', 'Can be driven'],
];

const CSS = `
.dev-panel {
  position: fixed;
  z-index: 1000;
  box-sizing: border-box;
  width: 300px;
  padding: 12px;
  border-radius: 4px;
  background: rgb(16 22 26 / 85%);
  color: #fff;
  font: 13px/1.5 system-ui, sans-serif;
  font-variant-numeric: tabular-nums;
}
.dev-panel[hidden] { display: none; }
.dev-panel canvas { display: block; width: 100%; height: ${String(GRAPH_HEIGHT)}px; }
.dev-panel table { width: 100%; margin-top: 8px; border-collapse: collapse; }
.dev-panel td { padding: 0; }
.dev-panel td + td { text-align: right; }
.dev-panel .limit { color: #b4c0c7; font-weight: 400; }
.dev-panel .over { color: ${COLOURS.slow}; font-weight: 600; }
.dev-panel .heading td { padding-top: 8px; color: #b4c0c7; }
.dev-panel p { margin: 0; }
.dev-panel label { display: block; margin-top: 8px; }
.dev-panel input {
  box-sizing: border-box;
  width: 100%;
  padding: 4px 8px;
  border: 1px solid #8a979e;
  border-radius: 4px;
  background: #10161a;
  color: inherit;
  font: inherit;
}
#dev-stats { top: 16px; left: 16px; }
#dev-camera { top: 16px; right: 16px; }
`;

const CAMERA_KEYS = [
  ['Look', 'Click, then mouse'],
  ['Fly', 'W A S D'],
  ['Up and down', 'Space and Z'],
  ['Fast', 'Left Shift'],
  ['Bring the player here', 'T'],
  ['Leave', 'F4'],
] as const;

/** Chrome and Edge only, and not in TypeScript's own types. */
interface MemoryPerformance extends Performance {
  readonly memory?: { readonly usedJSHeapSize: number };
}

function element<K extends keyof HTMLElementTagNameMap>(
  name: K,
  parent: HTMLElement,
  text = '',
): HTMLElementTagNameMap[K] {
  const created = document.createElement(name);
  created.textContent = text;
  parent.append(created);
  return created;
}

function panel(id: string): HTMLDivElement {
  const created = element('div', document.body);
  created.id = id;
  created.className = 'dev-panel';
  created.hidden = true;
  return created;
}

/** The label and value of one line of the table. */
class Row {
  readonly #value: HTMLTableCellElement;
  readonly #label: HTMLTableCellElement;

  constructor(table: HTMLTableElement, label: string) {
    const row = element('tr', table);
    this.#label = element('td', row, label);
    this.#value = element('td', row);
  }

  /** `limit` is the budget, shown after the value. `over` marks a value that breaks it. */
  set(value: string, limit = '', over = false): void {
    this.#value.textContent = value;
    this.#value.className = over ? 'over' : '';
    if (limit !== '') element('span', this.#value, ` ${limit}`).className = 'limit';
  }

  setLabel(label: string): void {
    this.#label.textContent = label;
  }
}

/** The latest values of something measured every frame. */
class History {
  readonly values = new Float64Array(FRAMES);
  /** Where the next value goes, which is also the oldest one once full. */
  next = 0;
  count = 0;

  add(value: number): void {
    this.values[this.next] = value;
    this.next = (this.next + 1) % FRAMES;
    this.count = Math.min(FRAMES, this.count + 1);
  }

  /** `age` 0 is the newest. */
  at(age: number): number {
    return this.values[(this.next - 1 - age + FRAMES) % FRAMES] ?? 0;
  }

  average(): number {
    let sum = 0;
    for (let i = 0; i < this.count; i++) sum += this.at(i);
    return this.count === 0 ? 0 : sum / this.count;
  }

  /** The average of the highest 1%, at least one value. */
  worst(): number {
    const sorted = this.values.slice(0, this.count).sort();
    const worst = sorted.slice(-Math.max(1, Math.round(this.count / 100)));
    return worst.reduce((sum, value) => sum + value, 0) / Math.max(1, worst.length);
  }

  clear(): void {
    this.next = 0;
    this.count = 0;
  }
}

/** F3: what each frame costs, against the budgets in AGENTS.md. */
class StatsPanel {
  readonly #game: Game;
  readonly #root = panel('dev-stats');
  readonly #canvas = element('canvas', this.#root);
  readonly #table = element('table', this.#root);
  readonly #rows = {
    fps: new Row(this.#table, 'Average fps'),
    low: new Row(this.#table, '1% low fps'),
    cpu: new Row(this.#table, 'CPU'),
    draw: new Row(this.#table, 'CPU, drawing only'),
    gpu: new Row(this.#table, 'GPU'),
    drawCalls: new Row(this.#table, 'Draw calls'),
    triangles: new Row(this.#table, 'Triangles'),
    gpuMemory: new Row(this.#table, 'GPU memory'),
    heap: new Row(this.#table, 'JavaScript heap'),
    state: new Row(this.#table, 'Game state'),
    camera: new Row(this.#table, 'Camera position'),
    player: new Row(this.#table, 'Player position'),
    bodies: new Row(this.#table, 'Physics bodies'),
  };
  readonly #entities: Row;
  readonly #components: readonly Row[];
  readonly #slowest: readonly Row[];
  /** Time per system since the last refresh, in the order they run. */
  readonly #systemMs: Float64Array;
  #framesSinceRefresh = 0;

  readonly #frames = new History();
  readonly #cpu = new History();
  readonly #draw = new History();
  readonly #gpu = new History();
  readonly #timer = new GPUTimer(graphics.renderer);
  #timing = false;
  #lastBegan = 0;
  #lastRefresh = 0;

  constructor(game: Game) {
    this.#game = game;
    this.#heading('Entities');
    this.#entities = new Row(this.#table, 'All');
    this.#components = COMPONENTS.map(([, label]) => new Row(this.#table, label));
    this.#heading('Slowest systems, average');
    this.#systemMs = new Float64Array(game.timings.systems.length);
    this.#slowest = Array.from({ length: SLOWEST_SHOWN }, () => new Row(this.#table, ''));
  }

  toggle(): void {
    this.#root.hidden = !this.#root.hidden;
    this.#frames.clear();
    this.#cpu.clear();
    this.#draw.clear();
    this.#gpu.clear();
    this.#systemMs.fill(0);
    this.#framesSinceRefresh = 0;
    this.#lastBegan = 0;
    this.#lastRefresh = 0;
  }

  begin(): void {
    if (this.#root.hidden) return;
    const now = performance.now();
    if (this.#lastBegan > 0) {
      this.#frames.add(now - this.#lastBegan);
      // The timings are still those of the previous frame, as is the frame time.
      this.#cpu.add(this.#game.timings.total);
      this.#draw.add(this.#game.timings.draw);
    }
    // The systems have already run this frame.
    const { systems } = this.#game.timings;
    for (let i = 0; i < systems.length; i++) {
      this.#systemMs[i] = (this.#systemMs[i] ?? 0) + (systems[i]?.ms ?? 0);
    }
    this.#framesSinceRefresh++;
    this.#lastBegan = now;
    this.#timer.begin();
    this.#timing = true;
  }

  end(): void {
    if (!this.#timing) return;
    this.#timing = false;
    // Null if the browser cannot time the GPU. Reading back can fail if the GPU is lost.
    this.#timer.end().then(
      (result) => {
        if (result) this.#gpu.add(result.delta);
      },
      () => undefined,
    );
    const now = performance.now();
    if (now - this.#lastRefresh < REFRESH_MS) return;
    this.#lastRefresh = now;
    this.#refresh();
  }

  #heading(text: string): void {
    const row = element('tr', this.#table);
    row.className = 'heading';
    element('td', row, text).colSpan = 2;
  }

  #refresh(): void {
    this.#drawGraph();
    if (this.#frames.count === 0) return;

    const rows = this.#rows;
    const average = this.#frames.average();
    const low = 1000 / this.#frames.worst();
    rows.fps.set((1000 / average).toFixed(0), '/ at least 30', average > BUDGET.frameMs);
    rows.low.set(low.toFixed(0), `/ at least ${String(BUDGET.lowFps)}`, low < BUDGET.lowFps);
    const cpu = this.#cpu.average();
    rows.cpu.set(cpu.toFixed(1), `/ ${String(BUDGET.cpuMs)} ms`, cpu > BUDGET.cpuMs);
    rows.draw.set(`${this.#draw.average().toFixed(1)} ms`);
    const gpu = this.#gpu.average();
    rows.gpu.set(
      this.#gpu.count === 0 ? 'Not available' : gpu.toFixed(1),
      `/ ${String(BUDGET.gpuMs)} ms`,
      gpu > BUDGET.gpuMs,
    );

    const { render, memory } = graphics.renderer.info;
    rows.drawCalls.set(
      count(render.drawCalls),
      `/ ${count(BUDGET.drawCalls)}`,
      render.drawCalls > BUDGET.drawCalls,
    );
    rows.triangles.set(
      count(render.triangles),
      `/ ${count(BUDGET.triangles)}`,
      render.triangles > BUDGET.triangles,
    );
    rows.gpuMemory.set(
      megabytes(memory.total),
      `/ ${megabytes(BUDGET.gpuMemory)} MB`,
      memory.total > BUDGET.gpuMemory,
    );
    const heap = (performance as MemoryPerformance).memory?.usedJSHeapSize;
    rows.heap.set(
      heap === undefined ? 'Not available' : megabytes(heap),
      `/ ${megabytes(BUDGET.heap)} MB`,
      heap !== undefined && heap > BUDGET.heap,
    );

    const { world, camera, state } = this.#game;
    rows.state.set(state.current);
    rows.camera.set(coordinates(camera.camera.position));
    const player = world.get(world.player, 'transform');
    rows.player.set(player ? coordinates(player.position) : 'No player yet');
    this.#entities.set(String(world.entityCount));
    rows.bodies.set(String(world.physics.bodies.len()));
    COMPONENTS.forEach(([kind], i) => this.#components[i]?.set(String(world.count(kind))));

    const slowest = this.#game.timings.systems
      .map(({ id }, i) => ({ id, ms: (this.#systemMs[i] ?? 0) / this.#framesSinceRefresh }))
      .sort((a, b) => b.ms - a.ms);
    this.#systemMs.fill(0);
    this.#framesSinceRefresh = 0;
    this.#slowest.forEach((row, i) => {
      const system = slowest[i];
      row.setLabel(system?.id ?? '');
      row.set(system ? `${system.ms.toFixed(2)} ms` : '');
    });
  }

  #drawGraph(): void {
    const canvas = this.#canvas;
    const context = canvas.getContext('2d');
    if (!context) return;
    const { width, height } = canvas.getBoundingClientRect();
    const scale = window.devicePixelRatio;
    canvas.width = width * scale; // Also clears it.
    canvas.height = height * scale;
    context.scale(scale, scale);

    const bar = width / FRAMES;
    for (let age = 0; age < this.#frames.count; age++) {
      const ms = this.#frames.at(age);
      const barHeight = Math.min(1, ms / GRAPH_MS) * height;
      context.fillStyle = ms > BUDGET.frameMs ? COLOURS.slow : COLOURS.good;
      context.fillRect(width - (age + 1) * bar, height - barHeight, bar, barHeight);
    }

    context.font = '11px system-ui, sans-serif';
    for (const fps of [60, 30]) {
      const y = Math.round(height * (1 - 1000 / fps / GRAPH_MS)) + 0.5;
      context.fillStyle = COLOURS.line;
      context.fillRect(0, y, width, 1);
      const label = `${String(fps)} fps`;
      context.fillStyle = COLOURS.label;
      context.fillRect(0, y - 14, context.measureText(label).width + 6, 14);
      context.fillStyle = '#fff';
      context.fillText(label, 3, y - 3);
    }
  }
}

function coordinates({ x, y, z }: Readonly<Vec3>): string {
  return `${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`;
}

function megabytes(bytes: number): string {
  return count(Math.round(bytes / MEGABYTE));
}

function count(value: number): string {
  return value.toLocaleString('en-GB');
}

/** Accepts "x z" or "x y z", with spaces or commas. */
export function parsePosition(text: string, currentHeight: number): Vec3 | undefined {
  const numbers = text.trim().split(/[\s,]+/).map(Number);
  if (!numbers.every(Number.isFinite)) return undefined;
  const [a, b, c] = numbers;
  if (a === undefined || b === undefined || numbers.length > 3) return undefined;
  return c === undefined ? { x: a, y: currentHeight, z: b } : { x: a, y: b, z: c };
}

/** F4: a camera that flies anywhere, and teleporting. */
class CameraPanel {
  readonly #game: Game;
  readonly #root = panel('dev-camera');
  readonly #field: HTMLInputElement;
  readonly #message: HTMLParagraphElement;
  #view: FreeCamera | undefined;
  #leave: (() => void) | undefined;

  constructor(game: Game) {
    this.#game = game;
    element('p', this.#root, 'Free camera').style.fontWeight = '600';
    const keys = element('table', this.#root);
    for (const [does, key] of CAMERA_KEYS) new Row(keys, does).set(key);
    const label = element('label', this.#root, 'Go to x z, or x y z (G)');
    this.#field = element('input', label);
    this.#field.addEventListener('keydown', (event) => {
      if (event.code === 'Enter') this.#go();
    });
    this.#message = element('p', this.#root);
    this.#message.setAttribute('role', 'status');
    this.#message.style.margin = '8px 0 0';
    this.#message.hidden = true;
  }

  get active(): boolean {
    return this.#view !== undefined;
  }

  toggle(): void {
    if (this.#leave) {
      this.#leave();
      this.#leave = undefined;
      this.#view = undefined;
    } else {
      this.#view = new FreeCamera(this.#game.input);
      const popView = this.#game.camera.pushView(this.#view);
      const unblock = this.#game.input.block();
      const { camera } = this.#game.camera;
      const position = camera.position.clone();
      const rotation = camera.quaternion.clone();
      this.#leave = () => {
        popView();
        // For when no other view takes over.
        camera.position.copy(position);
        camera.quaternion.copy(rotation);
        unblock();
      };
    }
    this.#field.blur();
    this.#say('');
    this.#root.hidden = !this.active;
  }

  /** Works while the mouse is held by the game, because only the keyboard moves to the field. */
  focusField(): void {
    this.#field.focus();
    this.#field.select();
  }

  bringPlayer(): void {
    const position = this.#game.camera.camera.getWorldPosition(new Vector3());
    this.#say(teleportPlayer(position) ? 'The player is here.' : 'There is no player yet.');
  }

  #go(): void {
    const position = parsePosition(this.#field.value, this.#game.camera.camera.position.y);
    if (!position) {
      this.#say('Type two or three numbers, for example 5 -60.');
      return;
    }
    this.#view?.moveTo(position);
    this.#field.blur();
    this.#say('');
  }

  #say(text: string): void {
    this.#message.textContent = text;
    this.#message.hidden = text === '';
  }
}

/** Adds the F3 and F4 panels. Call it once the game has started. */
export function installOverlay(game: Game): void {
  element('style', document.head, CSS);
  const stats = new StatsPanel(game);
  const camera = new CameraPanel(game);
  graphics.probe = stats;

  window.addEventListener('keydown', (event) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'F3') stats.toggle();
    else if (event.code === 'F4') camera.toggle();
    else if (!camera.active || event.target instanceof HTMLInputElement) return;
    else if (event.code === 'KeyT') camera.bringPlayer();
    else if (event.code === 'KeyG') camera.focusField();
    else return;
    event.preventDefault(); // F3 would open the browser's search, and G would type a "g".
  });
}
