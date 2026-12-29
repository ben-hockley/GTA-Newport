/** The whole railway as physics sees it, with the real ground and roads, and a train that moves as in the game. */
import RAPIER, { type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { readFileSync } from 'node:fs';
import { BufferGeometry, Quaternion, Vector3 } from 'three/webgpu';
import type { Vec3 } from '../../../src/engine/contracts.ts';
import { collisionGroups } from '../../../src/engine/layers.ts';
import { FIXED_STEP } from '../../../src/engine/loop.ts';
import { BRIDGES, buildBridge } from '../../../src/world/rail/bridges.ts';
import type { Builder } from '../../../src/world/rail/builder.ts';
import { CarBody } from '../../../src/world/rail/car-body.ts';
import { buildHalt, HALTS } from '../../../src/world/rail/halts.ts';
import { railwayOf } from '../../../src/world/rail/load.ts';
import { type Car, carsOf } from '../../../src/world/rail/pose.ts';
import { makeTrain, type Service } from '../../../src/world/rail/timetable.ts';
import { buildTrackSolid } from '../../../src/world/rail/track.ts';
import { CLEAR, type Outlook, type Train } from '../../../src/world/rail/train.ts';
import { buildTunnel } from '../../../src/world/rail/tunnel.ts';
import { addGround } from '../../../src/world/terrain/collision.ts';
import { terrain } from '../roads/data.ts';

export const railway = railwayOf(JSON.parse(readFileSync('data/terrain/profiles.json', 'utf8')) as Parameters<typeof railwayOf>[0]);
export const hill = (x: number, z: number): number => terrain.heightAt(x, z);

export function addSolid(physics: PhysicsWorld, builder: Builder): void {
  const body = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const [points, index]: [number[], number[]] = [[], []];
  for (const layer of builder.layers.values()) {
    const first = points.length / 3;
    for (const value of layer.position) points.push(value);
    for (const corner of layer.index) index.push(corner + first);
  }
  physics.createCollider(RAPIER.ColliderDesc.trimesh(Float32Array.from(points), Uint32Array.from(index), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setCollisionGroups(collisionGroups('static')), body);
}

export function addRailway(physics: PhysicsWorld): void {
  addGround(physics, terrain, new BufferGeometry());
  for (let from = railway.map.from; from < railway.map.to; from += 300) addSolid(physics, buildTrackSolid(railway, from, Math.min(from + 300, railway.map.to)));
  for (const bridge of BRIDGES) addSolid(physics, buildBridge(railway, bridge, false));
  for (const halt of HALTS) addSolid(physics, buildHalt(railway, halt, hill, true));
  addSolid(physics, buildTunnel(railway, hill, false));
}

export class SolidTrain {
  readonly train: Train;
  readonly cars: Car[];
  readonly bodies: CarBody[];

  constructor(physics: PhysicsWorld, service: Pick<Service, 'kind' | 'way'>, at?: number) {
    this.train = makeTrain(railway, service);
    if (at !== undefined) this.train.at = at;
    this.cars = carsOf(this.train, () => 0);
    for (const car of this.cars) car.follow(this.train, FIXED_STEP);
    this.bodies = this.cars.map((car) => new CarBody(physics, car.kind, car.place.position, car.place.rotation));
  }

  step(outlook: Readonly<Outlook> = CLEAR): void {
    const { train } = this;
    train.step(FIXED_STEP, outlook);
    this.cars.forEach((car, i) => {
      car.follow(train, FIXED_STEP);
      this.bodies[i]?.update(car.place.position, car.place.rotation, train.doors > 0.35 ? train.side * (car.turned ? -1 : 1) : 0);
    });
  }

  /** From a car's own metres to the world's, and back. */
  out(car: number, x: number, y: number, z: number): Vector3 {
    const { position, rotation } = this.cars[car]?.place ?? { position: new Vector3(), rotation: new Quaternion() };
    return new Vector3(x, y, z).applyQuaternion(rotation).add(position);
  }

  into(car: number, at: Readonly<Vec3>): Vector3 {
    const { position, rotation } = this.cars[car]?.place ?? { position: new Vector3(), rotation: new Quaternion() };
    return new Vector3().copy(at).sub(position).applyQuaternion(rotation.clone().invert());
  }
}
