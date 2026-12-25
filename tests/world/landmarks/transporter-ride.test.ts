/** Real vehicles on the real gondola, between the real landings and roads. */
import RAPIER, { type RigidBody } from '@dimforge/rapier3d-compat';
import { readFileSync } from 'node:fs';
import { BufferGeometry, Vector3 } from 'three/webgpu';
import { describe, expect, test } from 'vitest';
import type { EntityId } from '../../../src/engine/contracts.ts';
import { collisionGroups } from '../../../src/engine/layers.ts';
import { FIXED_STEP } from '../../../src/engine/loop.ts';
import type { RoadVehicle } from '../../../src/vehicles/physics/vehicle.ts';
import { type Bank, Crossing } from '../../../src/world/landmarks/transporter/crossing.ts';
import { AT, DECK, LONG, STOP, TOWER } from '../../../src/world/landmarks/transporter/frame.ts';
import { GondolaBody } from '../../../src/world/landmarks/transporter/gondola-body.ts';
import { addGround } from '../../../src/world/terrain/collision.ts';
import { colliderOf, createIo, sceneOf } from '../../../tools/assets/model.ts';
import { controls, ProvingGround } from '../../vehicles/physics/proving-ground.ts';
import { mesh, terrain } from '../roads/data.ts';
import { trianglesOf } from './site.ts';

const MODELS = ['hatchback', 'saloon', 'van', 'supermini', 'estate', 'suv', 'executive', 'sports'] as const;
const VEHICLES = 10;
/** Metres from the middle of a landing's edge to where a vehicle starts, and to where it has left. */
const AWAY = 16;
/** Metres a second on and off. */
const SLOW = 3;

async function addBridge(physics: RAPIER.World): Promise<void> {
  const io = await createIo();
  addGround(physics, terrain, new BufferGeometry());
  const body = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  body.userData = { surface: 'asphalt' };
  const add = (points: Float32Array, index: Uint32Array, to: RigidBody): void => {
    physics.createCollider(RAPIER.ColliderDesc.trimesh(points, index, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setCollisionGroups(collisionGroups('static')), to);
  };
  for (const [name, x, turned] of [['tower', -TOWER, false], ['tower', TOWER, true], ['west', 0, false], ['east', 0, false]] as const) {
    const solid = colliderOf(sceneOf(await io.readBinary(readFileSync(`assets/landmarks/transporter/${name}.glb`)))) ?? expect.fail(name);
    const { points, index } = trianglesOf(solid);
    const place = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(AT[0] + x, AT[1], AT[2]).setRotation(turned ? { x: 0, y: 1, z: 0, w: 0 } : { x: 0, y: 0, z: 0, w: 1 }));
    place.userData = { surface: 'asphalt' };
    add(Float32Array.from(points), Uint32Array.from(index), place);
  }
  for (const layer of mesh.layers.keys()) {
    const { positions, index } = mesh.shape(layer);
    add(Float32Array.from(positions), Uint32Array.from(index), body);
  }
}

/** Drives along the middle of the road towards `x`, and stops there. */
function drive(car: RoadVehicle, bank: Bank, x: number, stop: boolean): boolean {
  const left = (car.position.x - x) * bank;
  if (left < 0.15) {
    car.setControls(controls({ brake: stop ? 1 : 0 }));
    return !stop || Math.abs(car.speed) < 0.02;
  }
  const forward = new Vector3(0, 0, -1).applyQuaternion(car.rotation);
  // Aims at the middle line, 6 m ahead.
  const [ax, az] = [-bank * 6, AT[2] - car.position.z];
  const angle = Math.atan2(forward.x * az - forward.z * ax, forward.x * ax + forward.z * az);
  const want = stop ? Math.min(SLOW, Math.sqrt(2 * left) * 0.9) : SLOW;
  const push = (want - car.speed) * 0.6;
  car.setControls(controls({ steer: Math.max(-1, Math.min(1, angle * 2)), throttle: Math.max(0, Math.min(0.6, push)), brake: Math.max(0, Math.min(1, -push)) }));
  return false;
}

describe('ten vehicles in turn', () => {
  test('drive on to the gondola, ride across without sliding or shaking, and drive off', async () => {
    // The flat floor of the proving ground lies far below everything.
    const ground = await ProvingGround.create('grass', 0, -60);
    const { physics, fleet } = ground;
    await addBridge(physics);
    const crossing = new Crossing();
    const gondola = new GondolaBody(physics, crossing.x);
    physics.step();
    const seen: { ride: string; slid: number; bounce: number; jerk: number; low: number }[] = [];

    for (let i = 0; i < VEHICLES; i++) {
      const { bank } = crossing;
      const model = MODELS[i % MODELS.length] ?? 'van';
      const label = `${String(i + 1)}, ${model} from the ${bank < 0 ? 'west' : 'east'}`;
      expect(crossing.docked, label).toBe(true);
      const car = fleet.spawn(model, { x: AT[0] + bank * (STOP + AWAY), y: DECK + 0.3, z: AT[2] }, (-bank * Math.PI) / 2);
      car.occupants[0] = 99 as EntityId;
      const place = (): Vector3 => new Vector3().copy(car.position).sub(gondola.rigid.translation());

      let part: 'on' | 'over' | 'off' = 'on';
      let [from, before] = [place(), place()];
      const result = { ride: label, slid: 0, bounce: 0, jerk: 0, low: Infinity };
      let done = false;
      ground.run(400, () => {
        // It drops on to its springs where it starts.
        if (Math.abs(car.position.x - AT[0]) < STOP + AWAY - 3) result.low = Math.min(result.low, car.position.y);
        // Waits short of the gates while the gondola is away or about to leave.
        const open = crossing.docked && !crossing.leaving && crossing.bank === bank && crossing.gate === 1;
        const waits = !open && Math.abs(car.position.x - AT[0]) > STOP + 3;
        if (part === 'on' && drive(car, bank, waits ? AT[0] + bank * (STOP + 5) : AT[0] + crossing.x, true) && !waits) {
          part = 'over';
          car.setControls(controls());
          [from, before] = [place(), place()];
        } else if (part === 'over') {
          const now = place();
          result.slid = Math.max(result.slid, Math.hypot(now.x - from.x, now.z - from.z));
          result.bounce = Math.max(result.bounce, Math.abs(now.y - from.y));
          // Between two pictures.
          result.jerk = Math.max(result.jerk, now.distanceTo(before));
          before = now;
          // It has arrived, and its gates have opened.
          if (crossing.bank !== bank && crossing.docked && crossing.gate === 1) part = 'off';
        } else if (part === 'off') done = drive(car, bank, AT[0] - bank * (STOP + AWAY), false);
        crossing.step(FIXED_STEP, { aboard: part === 'over', blocked: crossing.docked && crossing.gate > 0 && gondola.blocked(crossing.bank) });
        gondola.update(crossing.x, crossing.docked && !crossing.leaving ? crossing.bank : 0);
        return !done;
      });
      expect(done, `${label} got as far as "${part}", at ${car.position.x.toFixed(1)}, ${car.position.y.toFixed(1)}, ${car.position.z.toFixed(1)}`).toBe(true);
      expect(Math.abs(place().x), label).toBeGreaterThan(LONG);
      seen.push(result);
      fleet.remove(car.entity);
    }

    for (const { ride, slid, bounce, jerk, low } of seen) {
      expect(slid, ride).toBeLessThan(0.05);
      expect(bounce, ride).toBeLessThan(0.03);
      expect(jerk, ride).toBeLessThan(0.005);
      // Nobody falls into the river or through the deck.
      expect(low, ride).toBeGreaterThan(DECK - 0.1);
    }
  }, 180_000);
});
