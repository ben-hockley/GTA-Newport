/** Everyone's head stays inside the vehicle, and in front of the headrest. */
import { readFileSync } from 'node:fs';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { type BufferGeometry, Object3D, Quaternion, Vector3 } from 'three/webgpu';
import { beforeAll, describe, expect, it } from 'vitest';
import { bone } from '../../../src/characters/animation/pose.ts';
import { assemble } from '../../../src/characters/appearance/assemble.ts';
import { type KitLevel, type KitName, KITS } from '../../../src/characters/appearance/kit.ts';
import { Driver } from '../../../src/dev/doors/driver.ts';
import type { Vehicle } from '../../../src/engine/vehicles.ts';
import { CABINS } from '../../../src/vehicles/interaction/cabins.ts';
import { Posture, rimAt, wheelTurn } from '../../../src/vehicles/interaction/posture.ts';
import { LOOKS, type ModelName, MODELS } from '../../../src/vehicles/visual/catalogue.ts';
import { readModel, SLOTS } from '../../../src/vehicles/visual/model.ts';
import { clips, Walker } from '../../characters/animation/people.ts';
import { readKit } from '../../characters/appearance/kits.ts';
import { Doors } from './scene.ts';

const DT = 1 / 60;
const HEAD = bone('Head');
const KIT_NAMES = ['player', 'male', 'female'] as const;
/** Metres between two places where the roof is measured. */
const GRID = 0.02;
const CLOTH = SLOTS.indexOf('cloth');

const kits = {} as Record<KitName, KitLevel>;
/** With its doors shut, and without its doors. */
const bodies = {} as Record<ModelName, { shut: BufferGeometry; open: BufferGeometry }>;
beforeAll(async () => {
  for (const kit of KIT_NAMES) {
    const level = (await readKit(kit))[1];
    if (level) kits[kit] = level;
  }
  for (const model of MODELS) {
    const data = Uint8Array.from(readFileSync(new URL(`../../../assets/vehicles/${model}.glb`, import.meta.url)));
    const level = readModel((await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data.buffer, '')).scene, model)[0];
    const [shut, open] = [level?.get('whole')?.solid, level?.get('body')?.solid];
    if (shut && open) bodies[model] = { shut, open };
  }
});

/** What a model is like above its seats. Everything is in the vehicle's space. */
class Inside {
  readonly #geometry: BufferGeometry;
  readonly #from: number;
  readonly #roof = new Map<string, number>();

  constructor(model: ModelName, doors: 'shut' | 'open' = 'shut') {
    this.#geometry = bodies[model][doors];
    this.#from = (CABINS[model].seats[0]?.y ?? 0) + 0.58;
  }

  #slot(vertex: number): number {
    return Math.round(this.#geometry.getAttribute('data').getX(vertex) * 255);
  }

  /** Height of the underside of the roof, or infinity where there is none, such as under glass. */
  roof(x: number, z: number): number {
    const [i, k] = [Math.round(x / GRID), Math.round(z / GRID)];
    const key = `${String(i)} ${String(k)}`;
    let height = this.#roof.get(key);
    if (height === undefined) this.#roof.set(key, (height = this.#above(i * GRID, k * GRID)));
    return height;
  }

  #above(x: number, z: number): number {
    const at = this.#geometry.getAttribute('position');
    const index = this.#geometry.getIndex()?.array ?? [];
    let lowest = Infinity;
    for (let i = 0; i < index.length; i += 3) {
      const [a = 0, b = 0, c = 0] = [index[i], index[i + 1], index[i + 2]];
      const [ax, az, bx, bz, cx, cz] = [at.getX(a) - x, at.getZ(a) - z, at.getX(b) - x, at.getZ(b) - z, at.getX(c) - x, at.getZ(c) - z];
      const [u, v, w] = [bx * cz - bz * cx, cx * az - cz * ax, ax * bz - az * bx];
      const size = u + v + w;
      if (Math.abs(size) < 1e-12 || !((u >= 0 && v >= 0 && w >= 0) || (u <= 0 && v <= 0 && w <= 0))) continue;
      const height = (u * at.getY(a) + v * at.getY(b) + w * at.getY(c)) / size;
      if (height > this.#from && height < lowest && this.#slot(a) !== CLOTH) lowest = height;
    }
    return lowest;
  }

  /** The front of the headrest of a front seat, halfway up it. */
  headrest(seat: Readonly<{ x: number; y: number; z: number }>): Vector3 {
    const at = this.#geometry.getAttribute('position');
    const front = new Vector3(seat.x, 0, Infinity);
    let [low, high] = [Infinity, -Infinity];
    for (let i = 0; i < at.count; i++) {
      const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
      if (this.#slot(i) !== CLOTH || Math.abs(x - seat.x) > 0.13 || y < seat.y + 0.45 || Math.abs(z - seat.z) > 0.5) continue;
      [low, high] = [Math.min(low, y), Math.max(high, y)];
      front.z = Math.min(front.z, z);
    }
    return front.setY((low + high) / 2);
  }
}

/** The points of a head with this on it, seen from the joint of the head. */
function headOf(kit: KitName, body: number, face: number, piece?: string): Vector3[] {
  const { position, skinIndex, skinWeight } = assemble(kits[kit], { kit, body, face, hair: 0, eyes: 0, worn: piece === undefined ? [] : [{ piece, colors: [0, 0] }] });
  const joint = new Vector3(...(KITS[kit].joints[body]?.[HEAD] ?? [0, 0, 0]));
  const points: Vector3[] = [];
  for (let i = 0; i < position.length / 3; i++) {
    if (skinIndex[i * 4] === HEAD && (skinWeight[i * 4] ?? 0) > 200) points.push(new Vector3().fromArray(position, i * 3).sub(joint));
  }
  return points;
}

/** Every face, and everything that goes on a head. */
function headsOf(kit: KitName, body: number): Vector3[] {
  const { faces, pieces } = KITS[kit];
  const worn = Object.entries(pieces).flatMap(([name, { slot }]) => (slot === 'hair' || slot === 'hat' ? [name] : []));
  return [...faces.flatMap((_, face) => headOf(kit, body, face)), ...worn.flatMap((piece) => headOf(kit, body, 0, piece))].filter(({ y }) => y > 0.08);
}

const turn = new Quaternion();
const point = new Vector3();
/** Metres of air between a head and the roof. Less than zero is through it. */
function room(inside: Inside, walker: Walker, head: readonly Vector3[], body: Object3D): number {
  const back = body.quaternion.clone().invert();
  const joint = walker.at('Head');
  turn.fromArray(walker.animator.rig.turn, HEAD * 4).premultiply(walker.object.quaternion);
  let least = Infinity;
  for (const each of head) {
    point.copy(each).applyQuaternion(turn).add(joint).sub(body.position).applyQuaternion(back);
    least = Math.min(least, inside.roof(point.x, point.z) - point.y);
  }
  return least;
}

/** As if the front wheels were turned this far, in radians. */
const steered = (car: Vehicle, steer: number): Vehicle =>
  Object.create(car, { wheels: { value: car.wheels.map((wheel): unknown => Object.create(wheel, { steer: { value: steer } })) } }) as Vehicle;

// There is nothing above a motorbike: see `motorbike.test.ts`.
describe.each(MODELS.filter((name) => name !== 'trailer' && name !== 'motorbike'))('in the %s', (model) => {
  const fronts = CABINS[model].seats.map((at, seat) => ({ at, seat })).filter(({ at }) => at.z === CABINS[model].seats[0]?.z);

  it('has room above everyone in every front seat, with any hair or hat', async () => {
    const doors = await Doors.create();
    const car = doors.fleet.spawn(model, { x: 0, y: 0, z: 0 }, 0);
    const inside = new Inside(model);
    const body = new Object3D();
    expect(fronts.length).toBeGreaterThanOrEqual(Math.min(2, CABINS[model].seats.length));
    for (const kit of KIT_NAMES) {
      for (const [build, name] of KITS[kit].bodies.entries()) {
        const head = headsOf(kit, build);
        for (const { seat, at } of fronts) {
          const walker = new Walker(kit, build);
          const actor = new Driver(doors.world.createEntity(), walker.animator, clips);
          const posture = new Posture();
          for (const steer of [0, 0.6, -0.6]) {
            const driven = steered(car, steer);
            for (let i = 0; i < 90; i++) {
              posture.sit(actor, driven, body, seat, DT);
              walker.animator.update(DT);
            }
            const who = `${kit} ${name} in seat ${String(seat)}, steering ${String(steer)}`;
            const air = room(inside, walker, head, body);
            expect(air, who).toBeGreaterThan(0.005);
            expect(air, who).toBeLessThan(1);
            if (seat === 0) {
              // Everyone can hold the wheel, however short their arms are.
              const angle = wheelTurn(driven, LOOKS[model]);
              for (const [name, own] of [['LeftHand', Math.PI - 0.42], ['RightHand', 0.42]] as const) {
                const rim = rimAt(LOOKS[model], CABINS[model].rim, own + angle, new Vector3());
                expect(Math.abs(walker.at(name).distanceTo(rim) - 0.102), `${who}, ${name}`).toBeLessThan(0.025);
              }
            }
            // The seat of a buggy ends below the neck.
            if (steer !== 0 || model === 'golf-buggy') continue;
            // The back of the skull is just in front of the headrest, and no lower or higher than it.
            const rest = inside.headrest(at);
            const skull = walker.at('Head', new Vector3(0, 0.08, 0.085));
            expect(Math.abs(skull.x - rest.x), `${kit} ${name}`).toBeLessThan(0.05);
            expect(rest.z - skull.z, `${kit} ${name}`).toBeGreaterThan(-0.04);
            expect(rest.z - skull.z, `${kit} ${name}`).toBeLessThan(0.1);
            expect(Math.abs(rest.y - skull.y), `${kit} ${name}`).toBeLessThan(0.14);
          }
        }
      }
    }
    doors.dispose();
  }, 60_000);

  it.each([['player', 'player'], ['male', 'athletic']] as const)('has room above the %s (%s) while they get in, drive over bumps and get out', async (kit, build) => {
    const number = KITS[kit].bodies.indexOf(build);
    const walker = new Walker(kit, number);
    const doors = await Doors.create(true, walker);
    for (const z of [-14, -18, -22]) doors.box([4, 0.06, 0.4], [0, 0.02, z]);
    const car = doors.fleet.spawn(model, { x: 0, y: 0, z: 0 }, 0);
    const inside = { shut: new Inside(model), open: new Inside(model, 'open') };
    const head = headOf(kit, number, 0, 'short').filter(({ y }) => y > 0.08);
    const body = new Object3D();
    let lowest = Infinity;
    const least = { in: Infinity, drive: Infinity, out: Infinity };
    const look = (when: keyof typeof least) => () => {
      car.applyBody(body, 1);
      const air = room(inside[when === 'drive' ? 'shut' : 'open'], walker, head, body);
      if (['enter', 'drive', 'stop', 'leave'].includes(doors.boarding.stage)) least[when] = Math.min(least[when], air);
      if (when !== 'drive') for (const foot of ['LeftFoot', 'RightFoot']) lowest = Math.min(lowest, walker.at(foot).y);
      return doors.boarding.stage === (when === 'in' ? 'drive' : 'foot');
    };
    doors.stand(2.5, 0.5, Math.PI / 2);
    doors.run(0.5);
    doors.tap('KeyF');
    expect(doors.run(10, look('in'))).toBe(true);
    doors.press('KeyW');
    doors.run(4, look('drive'));
    doors.press('KeyW', false);
    doors.press('KeyS');
    doors.run(8, () => (look('drive')(), car.speed < 4));
    doors.press('KeyS', false);
    doors.tap('KeyF');
    expect(doors.run(10, look('out'))).toBe(true);
    expect(least.in).toBeGreaterThan(0);
    expect(least.drive).toBeGreaterThan(0);
    expect(least.out).toBeGreaterThan(0);
    // Metres from the road to the lowest ankle.
    expect(lowest).toBeGreaterThan(0.03);
    doors.dispose();
  }, 60_000);
});
