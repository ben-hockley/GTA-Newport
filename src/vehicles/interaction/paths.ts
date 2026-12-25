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

/** Beside a motorbike: how far from its middle someone stands, and how high the leg goes that swings over its tail. */
const [BESIDE, SWING] = [0.72, 1.12];
const mounts = (frame: number): number => MathUtils.smoothstep(frame, ENTER.wide, ENTER.pull - 4);
const dismounts = (frame: number): number => MathUtils.smoothstep(frame, EXIT.open + 6, EXIT.free);

/** Between standing beside a motorbike, at 0, and sitting on it, at 1. */
function astride(actor: Actor, cabin: Cabin, side: Side, share: number, ground: number, out: Stand): Stand {
  seated(actor, cabin.seats[0] ?? cabin.door.outside, out);
  const { y, z } = out;
  seatedHips(actor, hips);
  out.x += side * BESIDE * (1 - MathUtils.smoothstep(share, 0.15, 0.9));
  out.y = MathUtils.lerp(ground, y, MathUtils.smoothstep(share, 0.2, 1));
  // They stand where their hips will be.
  out.z = MathUtils.lerp(z + hips.z, z, MathUtils.smoothstep(share, 0.3, 1));
  out.heading = side * 0.5 * (1 - MathUtils.smoothstep(share, 0, 0.5));
  return out;
}

/** The leg on the far side goes over the tail. The other stays on the ground until the end. */
function footAstride(cabin: Cabin, side: Side, foot: 0 | 1, share: number, ground: number, out: Vector3): void {
  footwell(cabin, 0, foot, out);
  const swings = (foot === 0) === side > 0;
  outside.set(side * (swings ? BESIDE + 0.12 : BESIDE - 0.2), ground + ANKLE, (cabin.seats[0]?.z ?? 0) + (swings ? 0.12 : -0.08));
  if (!swings) {
    out.lerp(outside, 1 - MathUtils.smoothstep(share, 0.82, 1));
    return;
  }
  const [x, y, z] = [out.x, out.y, out.z];
  const over = MathUtils.smoothstep(share, 0.08, 0.85);
  const high = Math.sin(over * Math.PI);
  out.y = MathUtils.lerp(outside.y, y, over) + high * (SWING - (outside.y + y) / 2);
  out.x = MathUtils.lerp(outside.x, x, over);
  out.z = MathUtils.lerp(outside.z, z, over) + high * 0.42;
}

/** `ground` is the height of the ground at the door. */
export function entering(actor: Actor, cabin: Cabin, side: Side, frame: number, ground: number, out: Stand): Stand {
  if (cabin.astride) return astride(actor, cabin, side, mounts(frame), ground, out);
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
  // Most of it under the edge of the roof, and less while they lean out again for the door.
  const under = MathUtils.smoothstep(frame, 72, 84) * (1 - 0.35 * MathUtils.smoothstep(frame, 92, 102)) * (1 - MathUtils.smoothstep(frame, 118, 140));
  out.y -= cabin.duck.down * under;
  out.z += cabin.duck.back * under;
  return out;
}

export function leaving(actor: Actor, cabin: Cabin, side: Side, frame: number, ground: number, out: Stand): Stand {
  if (cabin.astride) return astride(actor, cabin, side, 1 - dismounts(frame), ground, out);
  const clip: ActorClip = actor.clip('car-exit');
  const flip = -side;
  clip.root(frame, root);
  clip.root(EXIT.from, end);
  seated(actor, cabin.seats[seatOn(side)] ?? cabin.door.outside, out);
  out.heading = (root.turn - end.turn) * flip;
  carry(out, -end.turn * flip, (root.x - end.x) * flip, root.z - end.z);
  out.y = MathUtils.lerp(out.y, ground, MathUtils.smoothstep(frame, EXIT.lower, EXIT.down));
  const under = MathUtils.smoothstep(frame, 18, 38) * (1 - MathUtils.smoothstep(frame, 60, 72));
  out.y -= cabin.duck.down * under;
  out.z += cabin.duck.back * under;
  return out;
}

/** Height of an ankle above what the foot stands on, and how high a foot is lifted over the sill. */
const [ANKLE, OVER] = [0.1, 0.26];

/** Where the ankle is of someone who sits there with both feet on the floor. `foot` is 0 for the left one. */
export function footwell(cabin: Cabin, seat: number, foot: 0 | 1, out: Vector3): Vector3 {
  const [own, first] = [cabin.seats[seat], cabin.seats[0]];
  const { x, y, z } = foot === 0 ? cabin.rest : cabin.pedal;
  return out.set(x + (own?.x ?? 0) - (first?.x ?? 0), y, z + (own?.z ?? 0) - (first?.z ?? 0));
}

const outside = new Vector3();
/** Moves `out` this share of the way to `outside`, in an arc. */
function stride(out: Vector3, share: number, over: number): void {
  out.lerp(outside, share).y += Math.sin(share * Math.PI) * over;
}

/**
 * Where a foot is while its owner gets in. The clip was made for a higher car: left to it, feet would go through the
 * road and the floor. Returns false while the clip decides.
 */
export function footEntering(cabin: Cabin, side: Side, foot: 0 | 1, frame: number, ground: number, out: Vector3): boolean {
  if (cabin.astride) {
    footAstride(cabin, side, foot, mounts(frame), ground, out);
    return true;
  }
  const seat = cabin.seats[seatOn(side)];
  // The foot away from the door goes first.
  const leads = (foot === 0) === side > 0;
  if (!seat || frame < (leads ? 74 : 70)) return false;
  footwell(cabin, seatOn(side), foot, out);
  if (leads) return true;
  outside.set(seat.x + side * 0.67, ground + ANKLE, seat.z - 0.18);
  stride(out, 1 - MathUtils.smoothstep(frame, 88, 104), OVER);
  return true;
}

/** The same for getting out. `x` and `z` are how far the place to stand is from where the clip ends. */
export function footLeaving(cabin: Cabin, side: Side, foot: 0 | 1, frame: number, ground: number, x: number, z: number, out: Vector3): boolean {
  if (cabin.astride) {
    footAstride(cabin, side, foot, 1 - dismounts(frame), ground, out);
    return frame < EXIT.free;
  }
  const seat = cabin.seats[seatOn(side)];
  const last = (foot === 0) === side > 0;
  if (!seat || frame > (last ? 74 : 80)) return false;
  footwell(cabin, seatOn(side), foot, out);
  if (last) {
    // Up to where the clip has it by then, on its way over the sill.
    outside.set(seat.x + side * 0.29 + x, ground + 0.38, seat.z - 0.4 + z);
    stride(out, MathUtils.smoothstep(frame, 60, 74), 0);
  } else {
    outside.set(seat.x + side * 0.73 + x, ground + ANKLE, seat.z + z);
    stride(out, MathUtils.smoothstep(frame, 44, 60), OVER);
  }
  return true;
}

/** How wide the door is open, from 0 to 1. */
export const doorEntering = (frame: number): number =>
  0.92 * MathUtils.smoothstep(frame, ENTER.open, ENTER.wide) * (1 - MathUtils.smootherstep(frame, ENTER.pull, ENTER.shut));
export const doorLeaving = (frame: number): number =>
  0.92 * MathUtils.smoothstep(frame, EXIT.open, EXIT.wide) * (1 - MathUtils.smootherstep(frame, EXIT.push, EXIT.shut));
