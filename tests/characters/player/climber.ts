/** The player on stairs, with the legs that one sees: measures how deep they are in the steps. */
import { Vector3 } from 'three/webgpu';
import type { Ground } from '../../../src/characters/animation/feet.ts';
import { BONES } from '../../../src/characters/appearance/kit.ts';
import { PlayerPose } from '../../../src/characters/player/pose.ts';
import { queryGroups } from '../../../src/engine/layers.ts';
import { CastHit, castRay } from '../../../src/engine/physics.ts';
import { readKit } from '../appearance/kits.ts';
import { Walker } from '../animation/people.ts';
import { DT, enterGym } from './gym.ts';
import type { Intent } from '../../../src/characters/player/motor.ts';

const [kit] = await readKit('player');
const UP = new Vector3(0, 1, 0);
const DOWN = { x: 0, y: -1, z: 0 };
const FLOOR = queryGroups('static');

/** Corners of the shoes and trousers that belong to the foot (0) or the shin (1) of a leg. */
function cornersOf(names: readonly string[]): { part: 'sole' | 'shin'; at: Vector3; joints: number[]; weights: number[] }[] {
  const [foot, toe, shin] = ['Foot', 'ToeBase', 'Leg'].map((name) => [BONES.indexOf(`Left${name}`), BONES.indexOf(`Right${name}`)]) as [number[], number[], number[]];
  return names.flatMap((name) => {
    const piece = kit?.get(name);
    if (!piece) throw new Error(`The player has no ${name}`);
    return Array.from({ length: piece.position.length / 3 }, (_, i) => {
      const [joints, bytes] = [[...piece.joints.slice(i * 4, i * 4 + 4)], [...piece.weights.slice(i * 4, i * 4 + 4)]];
      const share = (bones: number[]): number => joints.reduce((sum, joint, k) => sum + (bones.includes(joint) ? (bytes[k] ?? 0) / 255 : 0), 0);
      const part = share([...foot, ...toe]) > 0.5 ? ('sole' as const) : share(shin) > 0.5 ? ('shin' as const) : undefined;
      return { part, at: new Vector3().fromArray(piece.position, i * 3), joints, weights: bytes.map((byte) => byte / 255) };
    }).flatMap(({ part, ...rest }) => (part ? [{ part, ...rest }] : []));
  });
}

const CORNERS = cornersOf(['tyke-trainers', 'washed-jeans']);

/** How far the shoes lift their wearer. */
const SOLES = -Math.min(...CORNERS.map(({ at }) => at.y));

export interface Stairs {
  /** From side to side. */
  readonly west: number;
  readonly east: number;
  /** Where the lowest riser is, and which way is up. */
  readonly foot: number;
  readonly rise: number;
  readonly tread: number;
  readonly count: number;
}
/** The two flights in the gym. Both climb to the north. */
export const LOW: Stairs = { west: 8, east: 11, foot: -8, rise: 0.17, tread: 0.28, count: 18 };
export const HIGH: Stairs = { west: 12, east: 15, foot: -8, rise: 0.34, tread: 0.4, count: 9 };

/** How far a point must move to get out of the steps: up, or out of the front. */
export function depthIn({ west, east, foot, rise, tread, count }: Stairs, x: number, y: number, z: number): number {
  if (x < west || x > east) return 0;
  const step = Math.min(count, Math.ceil((foot - z) / tread));
  if (step <= 0) return -y;
  const above = step * rise - y;
  if (above <= 0) return above;
  // The front of the lowest step that is higher than the point.
  const first = Math.max(0, Math.floor(y / rise));
  return Math.min(above, foot - first * tread - z);
}

export interface Frame {
  readonly time: number;
  /** Metres that the deepest corner is in the steps. */
  sole: number;
  shin: number;
  readonly walker: Walker;
  readonly y: number;
  readonly z: number;
}

export async function climber(x: number, y: number, z: number, heading = 0) {
  const { physics, motor, position, run } = await enterGym(x, y, z, heading);
  const walker = new Walker('player', 0, 0, SOLES);
  const { animator, object } = walker;
  const pose = new PlayerPose(motor, animator);
  const hit = new CastHit();
  let rays = 0;
  animator.ground = (gx: number, gy: number, gz: number, out: Ground): boolean => {
    rays++;
    if (!castRay(physics, { x: gx, y: gy + 0.5, z: gz }, DOWN, 1, FLOOR, hit, motor.body.rigid)) return false;
    [out.height, out.nx, out.ny, out.nz] = [hit.point.y, hit.normal.x, hit.normal.y, hit.normal.z];
    return true;
  };
  const matrices = new Float32Array(BONES.length * 16);
  const corner = new Vector3();
  /** Goes on for a while, and shows every frame. */
  const go = (seconds: number, wish: Partial<Intent>, each: (frame: Frame) => boolean | undefined, stairs?: Stairs): void => {
    run(seconds, wish, (time) => {
      pose.step(DT);
      object.position.copy(position).y += pose.offset;
      object.quaternion.setFromAxisAngle(UP, motor.heading);
      pose.update(DT, motor.heading, 0);
      animator.update(DT);
      const frame: Frame = { time, sole: 0, shin: 0, walker, y: position.y, z: position.z };
      if (stairs) {
        animator.rig.write(matrices);
        for (const { part, at, joints, weights } of CORNERS) {
          corner.set(0, 0, 0);
          joints.forEach((joint, k) => {
            const w = weights[k] ?? 0;
            if (w === 0) return;
            const m = joint * 16;
            const get = (i: number): number => matrices[m + i] ?? 0;
            corner.x += w * (get(0) * at.x + get(4) * at.y + get(8) * at.z + get(12));
            corner.y += w * (get(1) * at.x + get(5) * at.y + get(9) * at.z + get(13));
            corner.z += w * (get(2) * at.x + get(6) * at.y + get(10) * at.z + get(14));
          });
          corner.applyQuaternion(object.quaternion).add(object.position);
          const deep = depthIn(stairs, corner.x, corner.y, corner.z);
          frame[part] = Math.max(frame[part], deep);
        }
      }
      return each(frame);
    });
  };
  return { motor, walker, position, go, rays: () => rays };
}
