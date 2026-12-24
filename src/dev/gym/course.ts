/** The gym: one of everything that the player can climb, jump, fall off or get stuck in. North is -z. */
import RAPIER, { type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { Euler, Quaternion, Vector3 } from 'three/webgpu';
import { collisionGroups } from '../../engine/layers.ts';
import type { MaterialName } from '../../engine/materials.ts';

/** A convex solid. */
export interface Piece {
  readonly material: MaterialName;
  readonly corners: readonly Vector3[];
}
/** The same as `LadderBody.ladder` in `src/world/water/access.ts`. */
export interface GymLadder {
  readonly x: number;
  readonly z: number;
  readonly bottom: number;
  readonly top: number;
  readonly outX: number;
  readonly outZ: number;
}
export interface Label {
  readonly text: string;
  readonly at: readonly [x: number, y: number, z: number];
}

/** Half the length of a side of the hall. */
export const HALL = 32;
export const POOL = { west: -28, east: -12, north: 12, south: 28, bed: -3, water: -0.45 } as const;
export const START = { x: 0, y: 0, z: 14 } as const;

const pieces: Piece[] = [];
const labels: Label[] = [];
export const PIECES: readonly Piece[] = pieces;
export const LABELS: readonly Label[] = labels;

/** From its lowest north-west corner to its highest south-east one. */
function box(material: MaterialName, west: number, east: number, bottom: number, top: number, north: number, south: number, turn = 0): void {
  const middle = new Vector3((west + east) / 2, 0, (north + south) / 2);
  const spin = new Quaternion().setFromEuler(new Euler(0, turn, 0));
  const corners = [west, east].flatMap((x) => [bottom, top].flatMap((y) => [north, south].map((z) => new Vector3(x, y, z).sub(middle).applyQuaternion(spin).add(middle))));
  pieces.push({ material, corners });
}

/** A side view, as z and y, drawn out from west to east. It must bulge outwards. */
function wedge(material: MaterialName, west: number, east: number, profile: readonly (readonly [z: number, y: number])[]): void {
  pieces.push({ material, corners: profile.flatMap(([z, y]) => [new Vector3(west, y, z), new Vector3(east, y, z)]) });
}

const label = (text: string, x: number, y: number, z: number): void => {
  labels.push({ text, at: [x, y, z] });
};

// The floor, with a hole for the pool, and the walls of the hall.
const DEPTH = -4;
box('paving-slabs', -HALL, HALL, DEPTH, 0, -HALL, POOL.north);
box('paving-slabs', POOL.east, HALL, DEPTH, 0, POOL.north, HALL);
box('paving-slabs', -HALL, POOL.west, DEPTH, 0, POOL.north, HALL);
box('paving-slabs', POOL.west, POOL.east, DEPTH, 0, POOL.south, HALL);
box('concrete-ground', POOL.west, POOL.east, DEPTH, POOL.bed, POOL.north, POOL.south);
box('red-brick', -HALL - 1, HALL + 1, 0, 5, -HALL - 1, -HALL);
box('red-brick', -HALL - 1, HALL + 1, 0, 5, HALL, HALL + 1);
box('red-brick', -HALL - 1, -HALL, 0, 5, -HALL, HALL);
box('red-brick', HALL, HALL + 1, 0, 5, -HALL, HALL);

// Out of the pool: a slope of 1 in 4, and a ladder.
wedge('concrete-ground', POOL.west, POOL.west + 4, [[POOL.south, 0], [POOL.south, POOL.bed], [POOL.south - 12, POOL.bed]]);

// Stairs up to a deck, by ordinary steps on one side and very high ones on the other.
const DECK = 3.06;
for (let i = 0; i < 18; i++) box('concrete-cast', 8, 11, 0, 0.17 * (i + 1), -8 - 0.28 * (i + 1), -8 - 0.28 * i);
for (let i = 0; i < 9; i++) box('concrete-cast', 12, 15, 0, 0.34 * (i + 1), -8 - 0.4 * (i + 1), -8 - 0.4 * i);
box('concrete-cast', 12, 15, 0, DECK, -13.04, -11.6);
box('concrete-cast', 8, 15, 0, DECK, -17, -13.04);
label('Stairs: 17 cm and 34 cm', 11.5, 3.9, -8);

// Slopes, with a deck behind each.
[15, 30, 45, 60].forEach((degrees, i) => {
  const west = -28 + i * 4;
  const length = 2.4 / Math.tan((degrees * Math.PI) / 180);
  wedge('asphalt-worn', west, west + 3.4, [[-16 + length, 0], [-16, 2.4], [-16, 0]]);
  box('concrete-cast', west, west + 3.4, 0, 2.4, -18, -16);
  label(`${String(degrees)}°`, west + 1.7, 3.1, -16);
});

// Walls to vault, and blocks to climb.
[0.5, 0.8, 1, 1.25].forEach((height, i) => {
  box('dressed-stone', -9 + i * 3.4, -6.4 + i * 3.4, 0, height, 1.8, 2.1);
  label(`${height.toFixed(2)} m`, -7.7 + i * 3.4, height + 0.45, 1.95);
});
[0.6, 1.2, 1.6, 2, 2.5].forEach((height, i) => {
  box('concrete-cast', -9 + i * 3.4, -6.4 + i * 3.4, 0, height, -5, -2.6);
  label(height > 2.1 ? 'Too high' : `${height.toFixed(1)} m`, -7.7 + i * 3.4, height + 0.45, -2.6);
});
// A railing, thin enough to need care.
box('concrete-cast', 8, 13, 0, 1.05, 1.9, 1.95);

// Gaps to jump, 3 m up, with a stair at the start.
for (let i = 0; i < 10; i++) box('concrete-cast', 18, 20, 0, 0.3 * (i + 1), 24 - 0.4 * (i + 1), 24 - 0.4 * i);
let edge = 20;
for (const gap of [0, 1.5, 2.5, 3.5, 4.5]) {
  const south = edge - gap;
  box('concrete-cast', 18, 21, 0, 3, south - 4, south);
  if (gap > 0) label(`${gap.toFixed(1)} m`, 19.5, 3.7, south);
  edge = south - 4;
}

// Towers to climb and to fall from.
export const LADDERS: readonly GymLadder[] = [
  { x: 27, z: -8.76, bottom: 0.1, top: 3.4, outX: 0, outZ: 1 },
  { x: 27, z: -14.76, bottom: 3.5, top: 6.4, outX: 0, outZ: 1 },
  { x: 27, z: -20.76, bottom: 6.5, top: 10.4, outX: 0, outZ: 1 },
  { x: POOL.east - 0.24, z: 20, bottom: POOL.bed + 0.2, top: 0, outX: -1, outZ: 0 },
];
box('dressed-stone', 24, 30, 0, 3.4, -30, -9);
box('dressed-stone', 24, 30, 3.4, 6.4, -30, -15);
box('dressed-stone', 24, 30, 6.4, 10.4, -30, -21);
label('Ladders: 3, 6 and 10 m', 25.2, 4.2, -9);

// Places to get stuck in, or to push the camera into a wall.
box('red-brick', -5, -4.7, 0, 3, -28, -18);
box('red-brick', -3.8, -3.5, 0, 3, -28, -18); // An alley 90 cm wide.
label('Alley', -4.25, 3.4, -18);
box('concrete-cast', -2, 3, 1.4, 1.7, -28, -20); // A passage to crouch through.
box('red-brick', -2.3, -2, 0, 1.7, -28, -20);
box('red-brick', 3, 3.3, 0, 1.7, -28, -20);
label('Crouch', 0.5, 2.1, -20);
box('red-brick', 14, 20, 0, 3, -30, -29.7); // A room with a door.
box('red-brick', 14, 14.3, 0, 3, -30, -24);
box('red-brick', 19.7, 20, 0, 3, -30, -24);
box('red-brick', 14, 16.4, 0, 3, -24.3, -24);
box('red-brick', 17.6, 20, 0, 3, -24.3, -24);
box('concrete-cast', 14, 20, 3, 3.2, -30, -24);
// Two walls that meet at a sharp angle, a gully with steep sides, and rubble.
box('red-brick', 6, 6.3, 0, 2.6, -29, -21, 0.3);
box('red-brick', 8.6, 8.9, 0, 2.6, -29, -21, -0.3);
wedge('concrete-cast', -31, -26, [[-26, 0], [-26, 3], [-24.7, 0]]);
wedge('concrete-cast', -31, -26, [[-22.1, 0], [-22.1, 3], [-23.5, 0]]);
for (let i = 0; i < 26; i++) {
  const [x, z] = [-22 + ((i * 7) % 13) * 0.72, -29 + ((i * 5) % 11) * 0.6];
  const size = 0.25 + ((i * 3) % 7) * 0.07;
  box('dressed-stone', x, x + size * 1.6, 0, 0.12 + ((i * 11) % 9) * 0.07, z, z + size, i * 0.9);
}
for (let i = 0; i < 4; i++) box('concrete-cast', 2 + i * 1.6, 2.3 + i * 1.6, 0, 3, 24, 24.3);

/** Makes everything solid, and adds the water. */
export function buildCourse(physics: PhysicsWorld): void {
  const solid = collisionGroups('static');
  const body = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  body.userData = { surface: 'concrete' };
  for (const { corners } of pieces) {
    const hull = RAPIER.ColliderDesc.convexHull(Float32Array.from(corners.flatMap(({ x, y, z }) => [x, y, z])));
    if (!hull) throw new Error('A piece of the gym has no volume');
    physics.createCollider(hull.setCollisionGroups(solid), body);
  }
  // The towers are higher than the walls of the hall. Nobody shall jump out.
  for (const [x, z, wide, long] of [[-HALL - 1, 0, 1, HALL], [HALL + 1, 0, 1, HALL], [0, -HALL - 1, HALL, 1], [0, HALL + 1, HALL, 1]] as const) {
    physics.createCollider(RAPIER.ColliderDesc.cuboid(wide, 10, long).setTranslation(x, 10, z).setCollisionGroups(solid), body);
  }
  for (const ladder of LADDERS) {
    const { x, z, outX, outZ, bottom, top } = ladder;
    const turn = Math.atan2(outX, outZ);
    const plate = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, (bottom + top) / 2, z).setRotation({ x: 0, y: Math.sin(turn / 2), z: 0, w: Math.cos(turn / 2) }));
    plate.userData = { surface: 'metal', ladder };
    physics.createCollider(RAPIER.ColliderDesc.cuboid(0.21, (top - bottom) / 2, 0.03).setCollisionGroups(solid), plate);
  }
  const { west, east, north, south, bed, water } = POOL;
  const river = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  river.userData = { surface: 'water' };
  physics.createCollider(
    RAPIER.ColliderDesc.cuboid((east - west) / 2, (water - bed) / 2, (south - north) / 2)
      .setTranslation((west + east) / 2, (water + bed) / 2, (north + south) / 2)
      .setSensor(true)
      .setCollisionGroups(collisionGroups('water')),
    river,
  );
}
