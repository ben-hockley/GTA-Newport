/** As much of Web Audio as the engine needs to run in Node. Makes no sound, but keeps account. */
class Param {
  value = 1;
  cancelScheduledValues(): this { return this; }
  setValueAtTime(value: number): this { this.value = value; return this; }
  setTargetAtTime(value: number): this { this.value = value; return this; }
}

class Node {
  readonly gain = new Param();
  readonly frequency = new Param();
  readonly Q = new Param();
  readonly pan = new Param();
  readonly playbackRate = new Param();
  readonly threshold = new Param();
  readonly knee = new Param();
  readonly ratio = new Param();
  readonly attack = new Param();
  readonly release = new Param();
  onended: (() => void) | null = null;
  buffer: unknown = null;
  startedAt: number | undefined;
  stoppedAt: number | undefined;
  connect<T>(target: T): T { return target; }
  disconnect(): void { /* Nothing is connected. */ }
  start(when: number): void { this.startedAt = when; }
  stop(when: number): void { this.stoppedAt = when; }
}

export class FakeContext {
  currentTime = 0;
  readonly sampleRate = 8000;
  readonly destination = new Node();
  readonly sources: Node[] = [];
  createBuffer = (_channels: number, length: number): { getChannelData: () => Float32Array } => {
    const data = new Float32Array(length);
    return { getChannelData: () => data };
  };
  createGain = (): Node => new Node();
  createBiquadFilter = (): Node => new Node();
  createStereoPanner = (): Node => new Node();
  createConvolver = (): Node => new Node();
  createWaveShaper = (): Node => new Node();
  createDynamicsCompressor = (): Node => new Node();
  createBufferSource = (): Node => {
    const source = new Node();
    this.sources.push(source);
    return source;
  };
}
