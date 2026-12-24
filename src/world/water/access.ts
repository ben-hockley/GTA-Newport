/** Ways out of the river: ladders on the quay walls and concrete slipways on the mud. */
import RAPIER, { type RigidBody, type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { BufferAttribute, BufferGeometry } from 'three/webgpu';
import { collisionGroups } from '../../engine/layers.ts';
import { HIGH_WATER, LOW_WATER } from '../terrain/format.ts';
import type { HeightField } from '../terrain/heights.ts';
import type { Quay } from '../terrain/load.ts';
import { WALL_OFFSET } from '../terrain/quay-wall.ts';
import { placeOnRiver } from './course.ts';

/** On a ladder's rigid body, which is a thin upright plate in the `static` group. */
export interface LadderBody {
  readonly surface: 'metal';
  readonly ladder: {
    /** Middle of the rungs. */
    readonly x: number;
    readonly z: number;
    /** Heights of the lowest rung and of the quayside, in world metres. */
    readonly bottom: number;
    readonly top: number;
    /** Unit vector from the wall towards the river. Climbers face the other way. */
    readonly outX: number;
    readonly outZ: number;
  };
}
export type Ladder = LadderBody['ladder'];

const LADDER_GAP = 58;
const LADDER_WIDTH = 0.42;
/** From the wall to the rungs: clear of the coping, which sticks out. */
const STAND_OFF = 0.24;
/** Height of the coping above the quayside. */
const COPING = 0.14;
const HOOP = 0.95;

/** One every `LADDER_GAP` metres along each quay. */
export function placeLadders(quays: readonly Quay[], ground: HeightField): Ladder[] {
  const ladders: Ladder[] = [];
  for (const { points, top, bank } of quays) {
    const side = bank === 'west' ? 1 : -1;
    let next = LADDER_GAP / 2;
    let along = 0;
    for (let i = 0; i + 1 < points.length; i++) {
      const [ax = 0, az = 0] = points[i] ?? [];
      const [bx = 0, bz = 0] = points[i + 1] ?? [];
      const length = Math.hypot(bx - ax, bz - az);
      while (next < along + length) {
        const t = (next - along) / length;
        const [outX, outZ] = [(side * (bz - az)) / length, (-side * (bx - ax)) / length];
        const off = WALL_OFFSET + STAND_OFF;
        const [x, z] = [ax + (bx - ax) * t + outX * off, az + (bz - az) * t + outZ * off];
        ladders.push({ x, z, outX, outZ, top: top + COPING, bottom: Math.max(LOW_WATER - 0.6, ground.heightAt(x, z) - 0.2) });
        next += LADDER_GAP;
      }
      along += length;
    }
  }
  return ladders;
}

interface Slip {
  /** Any place in the river off the foot of the slipway. */
  x: number;
  z: number;
  bank: 'west' | 'east';
}

/** Where the banks fall gently and no road or bridge is near. */
const SLIPS: readonly Slip[] = [
  { x: 170, z: -215, bank: 'east' },
  { x: 200, z: 276, bank: 'east' },
  { x: 288, z: 602, bank: 'west' },
  { x: 370, z: 962, bank: 'east' },
  { x: 260, z: 1118, bank: 'west' },
];
/** Metres of fall per metre. */
const SLOPE = 0.25;
const SLIP_WIDTH = 5;
const KERB = 0.3;
const KERB_RISE = 0.16;
/** How far it runs on over the land. */
const APRON = 6;
const FOOT = LOW_WATER - 0.7;

export interface Slipway {
  /** Middle of its line from the land to its foot in the river. */
  readonly line: readonly (readonly [x: number, y: number, z: number])[];
  /** Unit vector to the right of someone who walks down it. */
  readonly rightX: number;
  readonly rightZ: number;
}

export function placeSlipways(ground: HeightField): Slipway[] {
  return SLIPS.map(({ x, z, bank }) => {
    const place = placeOnRiver(x, z, { dx: 0, dz: 1, along: 0, across: 0 });
    const side = bank === 'east' ? 1 : -1;
    // Away from the river.
    const [ax, az] = [place.dz * side, -place.dx * side];
    let edge = 0;
    while (edge < 160 && ground.heightAt(x + ax * edge, z + az * edge) < HIGH_WATER + 0.9) edge += 0.5;
    if (edge >= 160) throw new Error(`There is no bank for the slipway at ${String(x)}, ${String(z)}`);
    const highest = (out: number): number =>
      Math.max(...[-1, -0.5, 0, 0.5, 1].map((s) => ground.heightAt(x + ax * out - (az * s * SLIP_WIDTH) / 2, z + az * out + (ax * s * SLIP_WIDTH) / 2)));
    const top = highest(edge + 0.5) + 0.05;
    const line: [number, number, number][] = [];
    for (let out = APRON; out > 0; out -= 2) line.push([x + ax * (edge + out), Math.max(top, highest(edge + out) + 0.05), z + az * (edge + out)]);
    for (let down = 0; ; down += 2) {
      const y = top - down * SLOPE;
      line.push([x + ax * (edge - down), Math.max(y, FOOT), z + az * (edge - down)]);
      if (y <= FOOT) break;
    }
    return { line, rightX: az, rightZ: -ax };
  });
}

interface Shape {
  positions: number[];
  normals: number[];
  uvs: number[];
  grime: number[];
}

type Point = readonly [x: number, y: number, z: number];

/** Four corners, anticlockwise as seen from in front. */
function quad(shape: Shape, corners: readonly [Point, Point, Point, Point], uvs: readonly (readonly [number, number])[]): void {
  const [a, b, , d] = corners;
  const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [vx, vy, vz] = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
  const normal = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  const length = Math.hypot(...normal) || 1;
  for (const i of [0, 1, 2, 0, 2, 3] as const) {
    shape.positions.push(...corners[i]);
    shape.normals.push(...normal.map((n) => n / length));
    shape.uvs.push(...(uvs[i] ?? [0, 0]));
    // Slime up to where the highest tides reach.
    shape.grime.push(Math.min(1, Math.max(0.15, (HIGH_WATER + 0.7 - corners[i][1]) / 1.4)));
  }
}

function geometryOf({ positions, normals, uvs, grime }: Shape): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(Float32Array.from(normals), 3));
  geometry.setAttribute('uv', new BufferAttribute(Float32Array.from(uvs), 2));
  geometry.setAttribute('grime', new BufferAttribute(Float32Array.from(grime), 1));
  return geometry;
}

const empty = (): Shape => ({ positions: [], normals: [], uvs: [], grime: [] });

/** All slipways in one mesh. Also the shape that physics uses. */
export function buildSlipways(slipways: readonly Slipway[]): BufferGeometry {
  const shape = empty();
  const half = SLIP_WIDTH / 2;
  // From left to right: how far from the middle, and how high above the ramp.
  const section: readonly (readonly [number, number])[] = [
    [-half, -5], [-half, KERB_RISE], [-half + KERB, KERB_RISE], [-half + KERB, 0], [half - KERB, 0], [half - KERB, KERB_RISE], [half, KERB_RISE], [half, -5],
  ];
  for (const { line, rightX, rightZ } of slipways) {
    let run = 0;
    const at = ([x, y, z]: Point, [out, up]: readonly [number, number]): Point => [x + rightX * out, y + up, z + rightZ * out];
    for (let i = 0; i + 1 < line.length; i++) {
      const [from, to] = [line[i], line[i + 1]];
      if (!from || !to) continue;
      const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
      let across = 0;
      for (let k = 0; k + 1 < section.length; k++) {
        const [left, right] = [section[k], section[k + 1]];
        if (!left || !right) continue;
        const wide = Math.hypot(right[0] - left[0], right[1] - left[1]);
        quad(shape, [at(from, left), at(from, right), at(to, right), at(to, left)], [
          [across, run], [across + wide, run], [across + wide, run + length], [across, run + length],
        ]);
        across += wide;
      }
      run += length;
    }
    // The upright ends.
    for (const [end, turn] of [[line[0], 1], [line.at(-1), -1]] as const) {
      if (!end) continue;
      const [l, r] = turn === 1 ? [half, -half] : [-half, half];
      quad(shape, [at(end, [l, -5]), at(end, [r, -5]), at(end, [r, 0]), at(end, [l, 0])], [[0, 0], [SLIP_WIDTH, 0], [SLIP_WIDTH, 5], [0, 5]]);
    }
  }
  return geometryOf(shape);
}

/** All ladders in one mesh. */
export function buildLadders(ladders: readonly Ladder[]): BufferGeometry {
  const shape = empty();
  for (const { x, z, outX, outZ, bottom, top } of ladders) {
    /** A bar from its lowest to its highest corner, measured along the wall, up, and out from the rungs. */
    const bar = (a0: number, a1: number, y0: number, y1: number, o0: number, o1: number): void => {
      const at = (a: number, y: number, o: number): Point => [x + outZ * a + outX * o, y, z - outX * a + outZ * o];
      const faces: [Point, Point, Point, Point][] = [
        [at(a0, y0, o1), at(a1, y0, o1), at(a1, y1, o1), at(a0, y1, o1)],
        [at(a1, y0, o0), at(a0, y0, o0), at(a0, y1, o0), at(a1, y1, o0)],
        [at(a1, y0, o1), at(a1, y0, o0), at(a1, y1, o0), at(a1, y1, o1)],
        [at(a0, y0, o0), at(a0, y0, o1), at(a0, y1, o1), at(a0, y1, o0)],
        [at(a0, y1, o1), at(a1, y1, o1), at(a1, y1, o0), at(a0, y1, o0)],
        [at(a0, y0, o0), at(a1, y0, o0), at(a1, y0, o1), at(a0, y0, o1)],
      ];
      for (const face of faces) quad(shape, face, [[a0, y0], [a1, y0], [a1, y1], [a0, y1]]);
    };
    const half = LADDER_WIDTH / 2;
    const back = -STAND_OFF - 0.55;
    for (const a of [-half, half]) {
      bar(a - 0.03, a + 0.03, bottom, top + HOOP, -0.025, 0.025);
      // Over the edge and down to the quay, to hold on to.
      bar(a - 0.03, a + 0.03, top + HOOP - 0.05, top + HOOP, back, -0.025);
      bar(a - 0.03, a + 0.03, top - 0.05, top + HOOP - 0.05, back, back + 0.05);
      for (let y = top - 0.9; y > bottom + 0.5; y -= 2.4) bar(a - 0.03, a + 0.03, y, y + 0.05, -STAND_OFF, -0.025);
    }
    for (let y = top - 0.12; y > bottom + 0.1; y -= 0.29) bar(-half + 0.03, half - 0.03, y, y + 0.028, -0.014, 0.014);
  }
  return geometryOf(shape);
}

/** Makes them solid. Returns the bodies. */
export function addAccess(physics: PhysicsWorld, ladders: readonly Ladder[], slipways: BufferGeometry): RigidBody[] {
  const groups = collisionGroups('static');
  const ramps = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  ramps.userData = { surface: 'concrete' };
  const { array } = slipways.getAttribute('position');
  physics.createCollider(
    RAPIER.ColliderDesc.trimesh(Float32Array.from(array), Uint32Array.from({ length: array.length / 3 }, (_, i) => i), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setCollisionGroups(groups),
    ramps,
  );
  const bodies = ladders.map((ladder) => {
    const { x, z, outX, outZ, bottom, top } = ladder;
    const turn = Math.atan2(outX, outZ);
    const body = physics.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(x, (bottom + top) / 2, z).setRotation({ x: 0, y: Math.sin(turn / 2), z: 0, w: Math.cos(turn / 2) }),
    );
    body.userData = { surface: 'metal', ladder } satisfies LadderBody;
    physics.createCollider(RAPIER.ColliderDesc.cuboid(LADDER_WIDTH / 2, (top - bottom) / 2, 0.03).setCollisionGroups(groups), body);
    return body;
  });
  return [ramps, ...bodies];
}
