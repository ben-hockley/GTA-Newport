/**
 * Measures where a frame's time goes: each system on the main thread, and each pass on the graphics card. Playwright
 * copies `installWatch` into the page as text before the game's code runs, so it uses nothing from outside its body.
 */
/* eslint-disable @typescript-eslint/unbound-method -- every one of them is called with its own `this` again */
import type { World } from '../../src/engine/contracts.ts';
import type { SystemRegistry } from '../../src/engine/registry.ts';
import '../shot/frames.ts';

/** What one frame did. Times are in milliseconds. */
export interface FrameRecord {
  /** Since the start of the frame before. */
  ms: number;
  /** All of the frame's callbacks. */
  cpu: number;
  /** Preparing the draw calls. */
  draw: number;
  /** Fixed steps of the simulation. */
  steps: number;
  drawCalls: number;
  triangles: number;
  /** Megabytes sent to the graphics card with `writeBuffer` and `writeTexture`. */
  uploaded: number;
  /** Shaders that the game waited for, by the name of their material. */
  compiled: string[];
  /** Parts of the city that arrived. */
  chunks: number;
  /** Whether garbage was collected: the heap got smaller. */
  collected: boolean;
}

export interface Recording {
  frames: FrameRecord[];
  /** Total per system, and for `engine/physics`. */
  systems: Record<string, number>;
  /** Megabytes sent, by the name and size of the buffer or texture. */
  uploads: Record<string, number>;
  /** Total per pass, over `timed` frames. */
  passes: Record<string, number>;
  timed: number;
  /** From the first pass of a frame to the end of its last one, for each timed frame. */
  gpuSpan: number[];
  /** Time in which the card worked on passes, for each timed frame. */
  gpuBusy: number[];
}

export interface Watch {
  world: World | undefined;
  recording: Recording | undefined;
  start(): void;
  stop(): Promise<Recording>;
}

declare global {
  interface Window {
    __watch?: Watch;
  }
}

export function installWatch(): void {
  if (location.protocol === 'about:') return;
  // From the WebGPU specification: Node's types do not have them.
  const [MAP_READ, COPY_SRC, COPY_DST, QUERY_RESOLVE] = [0x1, 0x4, 0x8, 0x200];
  /** Queries for each timed frame, two per pass. */
  const QUERIES = 256;
  /** Only every third frame is timed, so that reading the results costs little. */
  const TIME_EVERY = 3;

  let device: GPUDevice | undefined;
  let recording: Recording | undefined;
  let current: FrameRecord | undefined;
  let previous: number | undefined;
  let began = 0;
  let count = 0;
  let heap = 0;
  const memory = (performance as { memory?: { usedJSHeapSize: number } }).memory;

  // --- The graphics card -----------------------------------------------------------------------

  interface Timer {
    set: GPUQuerySet;
    resolved: GPUBuffer;
    read: GPUBuffer;
    names: string[];
  }
  const spare: Timer[] = [];
  const pending = new Set<Promise<void>>();
  let timer: Timer | undefined;
  const names = new WeakMap<object, string>();

  const requestDevice = GPUAdapter.prototype.requestDevice;
  GPUAdapter.prototype.requestDevice = async function (...input) {
    device = await requestDevice.apply(this, input);
    return device;
  };
  const createTexture = GPUDevice.prototype.createTexture;
  GPUDevice.prototype.createTexture = function (wanted) {
    const texture = createTexture.call(this, wanted);
    names.set(texture, `${wanted.label ?? ''} ${String(texture.width)}x${String(texture.height)}`.trim());
    return texture;
  };
  const createView = GPUTexture.prototype.createView;
  GPUTexture.prototype.createView = function (wanted) {
    const view = createView.call(this, wanted);
    const layer = this.depthOrArrayLayers > 1 ? ` layer ${String(wanted?.baseArrayLayer ?? 0)}` : '';
    names.set(view, `${names.get(this) ?? 'screen'}${layer}`);
    return view;
  };
  const time = (name: string): GPURenderPassTimestampWrites | undefined => {
    if (!timer || timer.names.length * 2 + 2 > QUERIES) return undefined;
    const at = timer.names.push(name) * 2 - 2;
    return { querySet: timer.set, beginningOfPassWriteIndex: at, endOfPassWriteIndex: at + 1 };
  };
  const beginRenderPass = GPUCommandEncoder.prototype.beginRenderPass;
  GPUCommandEncoder.prototype.beginRenderPass = function (wanted) {
    if (!timer || wanted.timestampWrites) return beginRenderPass.call(this, wanted);
    const colour = [...wanted.colorAttachments][0]?.view;
    const target = colour ?? wanted.depthStencilAttachment?.view;
    const timestampWrites = time((target && names.get(target)) ?? wanted.label ?? 'unnamed');
    return beginRenderPass.call(this, timestampWrites ? { ...wanted, timestampWrites } : wanted);
  };
  const beginComputePass = GPUCommandEncoder.prototype.beginComputePass;
  GPUCommandEncoder.prototype.beginComputePass = function (wanted) {
    if (!timer || wanted?.timestampWrites) return beginComputePass.call(this, wanted);
    const timestampWrites = time('compute');
    return beginComputePass.call(this, timestampWrites ? { ...wanted, timestampWrites } : wanted);
  };

  const createRenderPipeline = GPUDevice.prototype.createRenderPipeline;
  GPUDevice.prototype.createRenderPipeline = function (wanted) {
    current?.compiled.push(wanted.label ?? wanted.fragment?.module.label ?? 'unnamed');
    return createRenderPipeline.call(this, wanted);
  };
  const writeBuffer = GPUQueue.prototype.writeBuffer;
  GPUQueue.prototype.writeBuffer = function (...input) {
    const [buffer, , data, , size] = input;
    const unit = 'BYTES_PER_ELEMENT' in data ? (data as Uint8Array).BYTES_PER_ELEMENT : 1;
    const megabytes = (size === undefined ? data.byteLength : size * unit) / 1e6;
    if (current) current.uploaded += megabytes;
    // Naming the many small ones would cost more than they do.
    if (recording && megabytes > 0.01) {
      const name = `${buffer.label || 'buffer'} of ${(buffer.size / 1e6).toFixed(3)} MB`;
      recording.uploads[name] = (recording.uploads[name] ?? 0) + megabytes;
    }
    writeBuffer.apply(this, input);
  };
  const writeTexture = GPUQueue.prototype.writeTexture;
  GPUQueue.prototype.writeTexture = function (...input) {
    // The data may hold more than this call sends.
    const [to, , { bytesPerRow = 0, rowsPerImage = 1 }, size] = input;
    const layers = Symbol.iterator in size ? ([...size][2] ?? 1) : (size.depthOrArrayLayers ?? 1);
    const megabytes = (bytesPerRow * rowsPerImage * layers) / 1e6;
    if (current) current.uploaded += megabytes;
    if (recording && megabytes > 0.01) {
      const name = names.get(to.texture) ?? 'texture';
      recording.uploads[name] = (recording.uploads[name] ?? 0) + megabytes;
    }
    writeTexture.apply(this, input as Parameters<typeof writeTexture>);
  };

  const beginTiming = (): void => {
    if (!device?.features.has('timestamp-query')) return;
    timer = spare.pop() ?? {
      set: device.createQuerySet({ type: 'timestamp', count: QUERIES }),
      resolved: device.createBuffer({ size: QUERIES * 8, usage: QUERY_RESOLVE | COPY_SRC }),
      read: device.createBuffer({ size: QUERIES * 8, usage: COPY_DST | MAP_READ }),
      names: [],
    };
    timer.names.length = 0;
  };
  const endTiming = (into: Recording): void => {
    const used = timer;
    timer = undefined;
    if (!used || !device) return;
    const size = used.names.length * 16;
    if (size === 0) {
      spare.push(used);
      return;
    }
    const encoder = device.createCommandEncoder();
    encoder.resolveQuerySet(used.set, 0, used.names.length * 2, used.resolved, 0);
    encoder.copyBufferToBuffer(used.resolved, 0, used.read, 0, size);
    device.queue.submit([encoder.finish()]);
    const reading = used.read.mapAsync(MAP_READ, 0, size).then(() => {
      const times = new BigUint64Array(used.read.getMappedRange(0, size));
      const zero = times[0] ?? 0n;
      const at = (i: number): number => Number((times[i] ?? 0n) - zero) / 1e6;
      // The scene's pass is written down before the shadows that it waits for.
      const spans = used.names.map((name, i) => ({ name, from: at(i * 2), to: at(i * 2 + 1) })).sort((a, b) => a.from - b.from);
      const first = spans[0]?.from ?? 0;
      let [reached, busy] = [first, 0];
      for (const { name, from, to } of spans) {
        into.passes[name] = (into.passes[name] ?? 0) + Math.max(0, to - from);
        // Passes may overlap, and that time counts once.
        busy += Math.max(0, to - Math.max(from, reached));
        reached = Math.max(reached, to);
      }
      into.timed++;
      into.gpuSpan.push(reached - first);
      into.gpuBusy.push(busy);
      used.read.unmap();
      spare.push(used);
    });
    const done = reading.catch(() => undefined).then(() => {
      pending.delete(done);
    });
    pending.add(done);
  };

  // --- The main thread -------------------------------------------------------------------------

  const watch: Watch = {
    world: undefined,
    get recording() {
      return recording;
    },
    start() {
      recording = { frames: [], systems: {}, uploads: {}, passes: {}, timed: 0, gpuSpan: [], gpuBusy: [] };
      previous = undefined;
      count = 0;
    },
    async stop() {
      const done = recording;
      recording = undefined;
      current = undefined;
      if (!done) throw new Error('Nothing was being recorded');
      await Promise.race([Promise.all([...pending]), new Promise((resolve) => setTimeout(resolve, 3000))]);
      return done;
    },
  };
  window.__watch = watch;

  const add = (id: string, since: number): void => {
    if (recording) recording.systems[id] = (recording.systems[id] ?? 0) + performance.now() - since;
  };
  const watchWorld = (world: World): void => {
    watch.world = world;
    world.events.on('chunkLoaded', () => {
      if (current) current.chunks++;
    });
    const { physics } = world;
    const step = physics.step.bind(physics);
    physics.step = (...input) => {
      const since = performance.now();
      step(...input);
      add('engine/physics', since);
      if (current) current.steps++;
    };
  };

  // The game asks the registry for its systems once, after it has loaded them all.
  const load = (file: string): Promise<unknown> => import(/* @vite-ignore */ file);
  void load('/src/engine/registry.ts').then((module) => {
    const { systems } = module as { systems: SystemRegistry };
    const list = systems.list.bind(systems);
    systems.list = () => list().map(({ id, order, create }) => ({
      id,
      order,
      create: () => {
        const system = create();
        const { init, fixedUpdate, update } = system;
        system.init = (world) => {
          if (!watch.world) watchWorld(world);
          return init.call(system, world);
        };
        if (fixedUpdate) {
          system.fixedUpdate = (dt) => {
            const since = performance.now();
            fixedUpdate.call(system, dt);
            add(id, since);
          };
        }
        if (update) {
          system.update = (dt, alpha) => {
            const since = performance.now();
            update.call(system, dt, alpha);
            add(id, since);
          };
        }
        return system;
      },
    }));
  });
  void load('/src/engine/graphics.ts').then((module) => {
    const { graphics } = module as typeof import('../../src/engine/graphics.ts');
    const draw = graphics.draw.bind(graphics);
    graphics.draw = (scene, camera) => {
      const since = performance.now();
      draw(scene, camera);
      if (current) current.draw += performance.now() - since;
    };
  });

  const { __frames: frames } = window;
  if (!frames) throw new Error('installFrames must run first');
  frames.before = (now) => {
    if (!recording) return;
    // The latest record gets its length when the next frame starts.
    if (current && previous !== undefined) {
      current.ms = now - previous;
      recording.frames.push(current);
    }
    previous = now;
    const bytes = memory?.usedJSHeapSize ?? 0;
    current = { ms: 0, cpu: 0, draw: 0, steps: 0, drawCalls: 0, triangles: 0, uploaded: 0, compiled: [], chunks: 0, collected: bytes < heap - 5e6 };
    heap = bytes;
    if (count++ % TIME_EVERY === 0) beginTiming();
    began = performance.now();
  };
  frames.after = () => {
    if (!recording || !current) return;
    current.cpu = performance.now() - began;
    const stats = window.__game?.stats();
    current.drawCalls = stats?.drawCalls ?? 0;
    current.triangles = stats?.triangles ?? 0;
    endTiming(recording);
  };
}
