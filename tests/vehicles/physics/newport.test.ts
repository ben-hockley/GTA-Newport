/** Drives the real roads, which are lumpier than any test track. */
import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three/webgpu';
import { beforeAll, describe, expect, it } from 'vitest';
import nav from '../../../data/generated/nav/lanes.json';
import { collisionGroups } from '../../../src/engine/layers.ts';
import type { MeshBuilder } from '../../../src/world/roads/mesh.ts';
import { controls, lean, ProvingGround } from './proving-ground.ts';

const MODELS = ['hatchback', 'saloon', 'van', 'supermini', 'estate', 'suv', 'executive', 'sports', 'hot-hatch', 'taxi', 'motorbike', 'police-car', 'bus', 'double-decker', 'box-lorry', 'flatbed', 'articulated-lorry', 'ambulance'] as const;
const lanes = new Map(nav.lanes.map((lane) => [lane.id, lane]));

function addRoads(physics: RAPIER.World, mesh: MeshBuilder): void {
  const body = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  body.userData = { surface: 'asphalt' };
  for (const layer of mesh.layers.keys()) {
    const { positions, index } = mesh.shape(layer);
    physics.createCollider(
      RAPIER.ColliderDesc.trimesh(Float32Array.from(positions), Uint32Array.from(index), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setCollisionGroups(collisionGroups('static')),
      body,
    );
  }
}

/** Points along a chain of lanes, about 2 m apart, with the speed of each. */
function route(first: string, length: number, turn: (options: readonly string[]) => string | undefined): { at: Vector3; speed: number }[] {
  const points: { at: Vector3; speed: number }[] = [];
  let id: string | undefined = first;
  let gone = 0;
  while (id !== undefined && gone < length) {
    const lane = lanes.get(id);
    if (!lane) break;
    lane.points.forEach(([x = 0, y = 0, z = 0]) => {
      const at = new Vector3(x, y, z);
      const last = points.at(-1)?.at;
      if (!last) points.push({ at, speed: lane.speed });
      else {
        const distance = last.distanceTo(at);
        // The first point of a lane is the last of the one before.
        const steps = distance < 0.01 ? 0 : Math.ceil(distance / 2);
        const from = last.clone();
        for (let s = 1; s <= steps; s++) points.push({ at: from.clone().lerp(at, s / steps), speed: lane.speed });
      }
    });
    gone += lane.length;
    id = turn(lane.next);
  }
  return points;
}

/** Whether a bus gets round every bend of a lane: it turns by less than 75 degrees in any 9 m. */
function wide(id: string): boolean {
  const points = route(id, 1, () => undefined).map(({ at }) => at);
  const heading = (i: number): number => Math.atan2((points[i + 1]?.x ?? 0) - (points[i]?.x ?? 0), (points[i + 1]?.z ?? 0) - (points[i]?.z ?? 0));
  for (let i = 0; i < points.length - 1; i++) {
    let gone = 0;
    for (let j = i + 1; j < points.length - 1 && gone < 9; j++) {
      gone += points[j]?.distanceTo(points[j - 1] ?? new Vector3()) ?? 0;
      if (Math.cos(heading(j) - heading(i)) < 0.26) return false;
    }
  }
  return true;
}

/** Whether a bus can go on from a lane for this many more without a bend that is too sharp for it. */
const goesOn = (id: string, further: number): boolean => wide(id) && (further === 0 || (lanes.get(id)?.next ?? []).some((next) => goesOn(next, further - 1)));

let mesh: MeshBuilder;
beforeAll(async () => {
  ({ mesh } = await import('../../world/roads/data.ts'));
}, 60_000);

describe('on the roads of Newport', () => {
  it.each(MODELS)('the %s keeps to its lane at the speed limit', async (model) => {
    const ground = await ProvingGround.create('grass', 0, -60);
    addRoads(ground.physics, mesh);
    ground.physics.step();
    let seed = 7;
    const long = MODELS.indexOf(model) >= MODELS.indexOf('bus');
    const line = route('queensway-1/f0', long ? 2400 : 5000, (all) => {
      const options = long ? all.filter((id) => goesOn(id, 8)) : all;
      return options[(seed = (seed * 31 + 17) % 1009) % Math.max(1, options.length)];
    });
    const [a, b] = [line[0]?.at ?? new Vector3(), line[4]?.at ?? new Vector3()];
    const car = ground.fleet.spawn(model, a, Math.atan2(b.x - a.x, a.z - b.z));
    let near = 0;
    const seen = { off: 0, lean: 0, air: 0, slowest: Infinity };
    const forward = new Vector3(0, 0, -1).applyQuaternion(car.rotation);
    // The driver of a long vehicle takes the front wheels along the lane, not the middle.
    const own = new Vector3().copy(car.position);
    const aim = new Vector3();
    ground.run(500, (time) => {
      const distanceTo = (i: number): number => line[i]?.at.distanceTo(own) ?? Infinity;
      own.copy(car.position).addScaledVector(forward, long ? car.handling.wheelbase / 2 : 0);
      while (near < line.length - 1 && distanceTo(near + 1) <= distanceTo(near)) near++;
      if (near > line.length - 12) return false;
      const ahead = line[Math.min(line.length - 1, near + Math.round(2 + car.speed * 0.28))];
      if (!ahead) return false;
      forward.set(0, 0, -1).applyQuaternion(car.rotation);
      aim.copy(ahead.at).sub(own);
      const angle = Math.atan2(forward.x * aim.z - forward.z * aim.x, forward.x * aim.x + forward.z * aim.z);
      // Slow enough for the sharpest bend in the next 40 m.
      let limit = ahead.speed;
      for (let i = near + 2; i < Math.min(line.length - 4, near + 22); i += 2) {
        const [p, q, r] = [line[i - 2]?.at, line[i]?.at, line[i + 3]?.at];
        if (!p || !q || !r) continue;
        const bend = Math.abs(Math.atan2((q.x - p.x) * (r.z - q.z) - (q.z - p.z) * (r.x - q.x), (q.x - p.x) * (r.x - q.x) + (q.z - p.z) * (r.z - q.z)));
        const corner = Math.sqrt((3 * 5) / Math.max(bend, 0.01));
        limit = Math.min(limit, Math.sqrt(corner ** 2 + 2 * 3.5 * (i - near) * 2));
      }
      car.setControls(controls({ throttle: car.speed < limit ? 0.6 : 0, brake: car.speed > limit + 1 ? 0.5 : 0, steer: Math.max(-1, Math.min(1, angle * 2.2)) }));
      if (time > 3) {
        const lane = line[near]?.at ?? a;
        seen.off = Math.max(seen.off, Math.hypot(lane.x - own.x, lane.z - own.z));
        seen.lean = Math.max(seen.lean, lean(car));
        if (car.wheels.filter(({ grounded }) => grounded).length < 2) seen.air++;
        seen.slowest = Math.min(seen.slowest, car.speed);
      }
      return undefined;
    });
    expect(line.length).toBeGreaterThan(1000);
    expect(near, 'reaches the end').toBeGreaterThan(line.length - 13);
    // Half a lane, and the corner that the car cuts because it aims ahead.
    expect(seen.off).toBeLessThan(3);
    expect(seen.lean).toBeLessThan(15);
    expect(seen.air).toBe(0);
    expect(seen.slowest).toBeGreaterThan(1.5);
  }, 60_000);

  it('steps 40 vehicles in full physics in under 4 ms', async () => {
    const ground = await ProvingGround.create('grass', 0, -60);
    addRoads(ground.physics, mesh);
    ground.physics.step();
    const spots = nav.lanes.filter(({ use, length }) => use === 'car' && length > 90).slice(0, 40);
    expect(spots).toHaveLength(40);
    spots.forEach(({ points: [a = [], b = []] }, i) => {
      const [[x = 0, y = 0, z = 0], [bx = 0, , bz = 0]] = [a, b];
      const car = ground.fleet.spawn(MODELS[i % MODELS.length] ?? 'van', { x, y, z }, Math.atan2(bx - x, z - bz));
      car.setControls(controls({ throttle: 0.5 }));
    });
    ground.run(1);
    const times: number[] = [];
    for (let i = 0; i < 200; i++) {
      const began = performance.now();
      ground.run(1 / 60);
      times.push(performance.now() - began);
    }
    expect(times.sort((a, b) => a - b)[100]).toBeLessThan(4);
  }, 60_000);
});
