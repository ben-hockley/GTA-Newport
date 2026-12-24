/**
 * The camera over the shoulder of someone on foot. It turns with the mouse or stick, trails a little behind, and
 * never goes through a wall: it only ever moves to places that a ball can roll to from the head of the character.
 */
import RAPIER, { type Collider, type RigidBody, type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import { MathUtils, type PerspectiveCamera, Vector3 } from 'three/webgpu';
import type { CameraView, InputState, Settings } from '../contracts.ts';
import { queryGroups } from '../layers.ts';

/** Who the camera follows. Change it once a frame, before the camera moves. */
export interface ShoulderSubject {
  /** Where the feet are in this frame, in the world. */
  readonly feet: Vector3;
  /** Height of the shoulders above them. There must be room for a ball of `CLEARANCE` there. */
  shoulders: number;
  /** Radians to the left of north. */
  heading: number;
  /** Metres a second along the ground. */
  speed: number;
  /** 0 to 1. Widens the view. */
  sprint: number;
  /** Passed through. */
  readonly body: RigidBody;
}

/** Radius of the ball, in metres. Large enough for the corners of the near plane and for shake. */
export const CLEARANCE = 0.28;

/** V goes through these. `back` and `side` are metres from the shoulders. */
const DISTANCES = [
  { back: 2.9, side: 0.48, up: 0.12 },
  { back: 4.6, side: 0.42, up: 0.3 },
  { back: 1.8, side: 0.5, up: 0.08 },
] as const;
const LOWEST = -1.2;
const HIGHEST = 1.05;
const SPRINT_VIEW = 9;
/** Seconds that the camera trails behind. */
const TRAIL = 0.07;
const TRAIL_UP = 0.13;
/** Seconds without looking around after which the camera begins to swing behind the character. */
const RETURN_AFTER = 1.6;
const RETURN_RATE = 0.9;
/** A jump further than this is not followed but cut to. */
const CUT = 4;
/** Posts thinner than this do not push the camera in. */
const THIN = 0.16;

// Water too, so that the camera stays above it.
const BLOCKING = queryGroups('static', 'vehicles', 'water');
const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 };
const turnBetween = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Lamp posts, signs and railings: narrow from two sides at least. */
export function isThin(collider: Collider): boolean {
  switch (collider.shapeType()) {
    case RAPIER.ShapeType.Cylinder:
    case RAPIER.ShapeType.Capsule:
      return collider.radius() < THIN;
    case RAPIER.ShapeType.Cuboid: {
      const { x, y, z } = collider.halfExtents() ?? UPRIGHT;
      return Number(x < THIN) + Number(y < THIN) + Number(z < THIN) >= 2;
    }
    default:
      return false;
  }
}
const isThick = (collider: Collider): boolean => !isThin(collider);

export class ShoulderView implements CameraView {
  subject: ShoulderSubject | undefined;
  /** Radians to the left of north: where the player looks, and so where "forwards" is. */
  yaw = 0;
  /** Radians upwards. */
  pitch = -0.14;

  readonly #physics: PhysicsWorld;
  readonly #input: InputState;
  readonly #settings: Settings;
  readonly #ball = new RAPIER.Ball(CLEARANCE);
  #choice = 0;
  #back: number = DISTANCES[0].back;
  #side: number = DISTANCES[0].side;
  #wide = 0;
  #still = 0;
  #placed = false;
  /** The shoulders, trailing behind. */
  readonly #trail = new Vector3();
  readonly #at = new Vector3();
  readonly #way = new Vector3();
  readonly #goal = new Vector3();
  readonly #last = new Vector3();

  constructor(physics: PhysicsWorld, input: InputState, settings: Settings) {
    this.#physics = physics;
    this.#input = input;
    this.#settings = settings;
  }

  /** Looks the way the character faces, at once. */
  cut(): void {
    this.#placed = false;
    if (this.subject) this.yaw = this.subject.heading;
    this.pitch = -0.14;
  }

  /** The next distance. */
  next(): void {
    this.#choice = (this.#choice + 1) % DISTANCES.length;
  }

  update(camera: PerspectiveCamera, dt: number): void {
    const { subject } = this;
    if (!subject) return;
    this.#look(subject, dt);
    const { back, side, up } = DISTANCES[this.#choice] ?? DISTANCES[0];
    const yaw = this.yaw + (this.#input.held('lookBack') ? Math.PI : 0);
    const { pitch } = this;
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    this.#wide += (subject.sprint - this.#wide) * (1 - Math.exp(-dt * 3.5));
    camera.fov = this.#settings.camera.fieldOfView + SPRINT_VIEW * this.#wide;

    const goal = this.#goal.copy(subject.feet);
    goal.y += subject.shoulders;
    const trail = this.#trail;
    const began = !this.#placed || trail.distanceToSquared(goal) > CUT * CUT;
    if (began) trail.copy(goal);
    else {
      const near = 1 - Math.exp(-dt / TRAIL);
      trail.x += (goal.x - trail.x) * near;
      trail.z += (goal.z - trail.z) * near;
      trail.y += (goal.y - trail.y) * (1 - Math.exp(-dt / TRAIL_UP));
    }

    // From the character's own shoulders, where there is room, the ball rolls to its place in four straight lines.
    const at = this.#at.copy(goal);
    const start = this.#physics.intersectionWithShape(at, UPRIGHT, this.#ball, undefined, BLOCKING, undefined, subject.body, isThick);
    if (start && this.#placed) {
      // The character is halfway through something, such as a window or the water's surface. Wait where it is safe.
      camera.position.copy(this.#last);
      return;
    }
    this.#placed = true;
    this.#roll(this.#way.subVectors(trail, at));
    this.#roll(this.#way.set(0, up, 0));
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    const wantedSide = Math.min(side, this.#room(this.#way.set(cos, 0, -sin), side));
    // In at once, and out slowly.
    this.#side = began || wantedSide < this.#side ? wantedSide : this.#side + (wantedSide - this.#side) * (1 - Math.exp(-dt * 5));
    at.x += cos * this.#side;
    at.z -= sin * this.#side;
    const level = Math.cos(pitch);
    const way = this.#way.set(sin * level, -Math.sin(pitch), cos * level);
    const wantedBack = this.#clearPosts(at, way, this.#room(way, back));
    this.#back = began || wantedBack < this.#back ? wantedBack : this.#back + (wantedBack - this.#back) * (1 - Math.exp(-dt * 4.5));
    at.addScaledVector(way, this.#back);
    camera.position.copy(at);
    this.#last.copy(at);
  }

  /** Metres from the camera to the shoulders. The character is in the way of the picture when it is short. */
  get distance(): number {
    return Math.hypot(this.#back, this.#side);
  }

  #look(subject: ShoulderSubject, dt: number): void {
    const [x, y] = [this.#input.axis('lookX'), this.#input.axis('lookY')];
    this.yaw -= x;
    this.pitch = MathUtils.clamp(this.pitch + y, LOWEST, HIGHEST);
    this.#still = x === 0 && y === 0 ? this.#still + dt : 0;
    if (this.#still < RETURN_AFTER || subject.speed < 0.5) return;
    // Someone who walks to the side is followed round, but not someone who comes towards the camera.
    const off = turnBetween(this.yaw, subject.heading);
    this.yaw += Math.sin(off) * RETURN_RATE * Math.min(1, subject.speed / 4) * Math.min(1, this.#still - RETURN_AFTER) * dt;
  }

  /** How far the ball can go from `#at`. `way` is a unit vector. */
  #room(way: Vector3, most: number): number {
    if (most < 1e-4) return 0;
    const hit = this.#physics.castShape(this.#at, UPRIGHT, way, this.#ball, 0, most, true, undefined, BLOCKING, undefined, this.subject?.body, isThick);
    return hit ? Math.max(0, hit.time_of_impact - 0.01) : most;
  }

  /** Goes as far along `way` as there is room for. */
  #roll(way: Vector3): void {
    const length = way.length();
    if (length < 1e-4) return;
    way.divideScalar(length);
    this.#at.addScaledVector(way, this.#room(way, length));
  }

  /** The camera may pass behind a post, but not stop inside it. */
  #clearPosts(from: Vector3, way: Vector3, back: number): number {
    for (let i = 0; i < 6; i++) {
      this.#goal.copy(from).addScaledVector(way, back);
      if (!this.#physics.intersectionWithShape(this.#goal, UPRIGHT, this.#ball, undefined, BLOCKING, undefined, this.subject?.body)) return back;
      back = Math.max(0, back - 0.15);
    }
    return back;
  }
}
