/** Where the clips of getting in and out take someone, in the vehicle's own space. */
import { MathUtils, Vector3 } from 'three/webgpu';
import type { Actor, ActorClip, ClipRoot } from '../../engine/actors.ts';
import type { Vec3 } from '../../engine/contracts.ts';
import type { Cabin, Side } from './cabins.ts';
import { seatOn } from './cabins.ts';

/** Someone's place in the vehicle's space. `heading` is to the left of straight ahead. */
export interface Stand {
  x: number;
  y: number;
  z: number;
  heading: number;
}

/** Frames of `car-enter`, which gets in from the left of a car: the mirrored clip is for the driver's side here. */
export const ENTER = { from: 14, grab: 26, open: 36, wide: 60, lift: 62, inside: 98, reach: 104, pull: 112, shut: 137, to: 146 } as const;
/** Frames of `car-exit`. */
export const EXIT = { from: 16, grab: 24, open: 34, wide: 56, lower: 48, down: 82, free: 92, push: 128, shut: 149, to: 152 } as const;

const root: ClipRoot = { x: 0, z: 0, turn: 0 };
const end: ClipRoot = { x: 0, z: 0, turn: 0 };
const hips = new Vector3();

/** Where the hips of everyone who sits are, seen from where they are drawn. */
export function seatedHips(actor: Actor, out: Vector3): Vector3 {
  const enter = actor.clip('car-enter');
  enter.hips(ENTER.to, out).x = 0;
  return out;
}

/** Where someone who sits there is drawn. */
export function seated(actor: Actor, seat: Readonly<Vec3>, out: Stand): Stand {
  seatedHips(actor, hips);
  out.x = seat.x - hips.x;
  out.y = seat.y - hips.y;
  out.z = seat.z - hips.z;
  out.heading = 0;
  return out;
}

/** Turns a movement of the clip into the vehicle's space, for someone who began it with this heading. */
function carry(out: Stand, heading: number, x: number, z: number): void {
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  out.x += x * cos + z * sin;
  out.z += z * cos - x * sin;
}

/** `ground` is the height of the ground at the door. */
export function entering(actor: Actor, cabin: Cabin, side: Side, frame: number, ground: number, out: Stand): Stand {
  const clip = actor.clip('car-enter');
  const flip = -side;
  clip.root(frame, root);
  clip.root(ENTER.to, end);
  seated(actor, cabin.seats[seatOn(side)] ?? cabin.door.outside, out);
  // They end up facing ahead, so they begin facing the car.
  const began = -end.turn * flip;
  out.heading = began + root.turn * flip;
  carry(out, began, (root.x - end.x) * flip, root.z - end.z);
  out.y = MathUtils.lerp(ground, out.y, MathUtils.smoothstep(frame, ENTER.lift, ENTER.inside));
  return out;
}

export function leaving(actor: Actor, cabin: Cabin, side: Side, frame: number, ground: number, out: Stand): Stand {
  const clip: ActorClip = actor.clip('car-exit');
  const flip = -side;
  clip.root(frame, root);
  clip.root(EXIT.from, end);
  seated(actor, cabin.seats[seatOn(side)] ?? cabin.door.outside, out);
  out.heading = (root.turn - end.turn) * flip;
  carry(out, -end.turn * flip, (root.x - end.x) * flip, root.z - end.z);
  out.y = MathUtils.lerp(out.y, ground, MathUtils.smoothstep(frame, EXIT.lower, EXIT.down));
  return out;
}

/** How wide the door is open, from 0 to 1. */
export const doorEntering = (frame: number): number =>
  0.92 * MathUtils.smoothstep(frame, ENTER.open, ENTER.wide) * (1 - MathUtils.smootherstep(frame, ENTER.pull, ENTER.shut));
export const doorLeaving = (frame: number): number =>
  0.92 * MathUtils.smoothstep(frame, EXIT.open, EXIT.wide) * (1 - MathUtils.smootherstep(frame, EXIT.push, EXIT.shut));
