/**
 * The camera while driving. V goes through four ways of looking: behind the car, close behind it, on the bonnet, and
 * from the side of the road as in a film. C looks back, and the mouse looks around.
 *
 * It widens with speed and hangs back when the car speeds up. As on foot, a ball rolls from the car to where the camera
 * wants to be, so it is never inside a wall.
 */
import RAPIER, { type Collider, type RigidBody } from '@dimforge/rapier3d-compat';
import { MathUtils, Object3D, type PerspectiveCamera, Quaternion, Vector3 } from 'three/webgpu';
import type { ActorView } from '../../engine/actors.ts';
import { CLEARANCE, isThin } from '../../engine/camera/shoulder.ts';
import type { CameraView, World } from '../../engine/contracts.ts';
import { queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import type { Vehicle } from '../../engine/vehicles.ts';
import { HANDLING } from '../physics/handling.ts';

export const MODES = ['chase', 'close', 'bonnet', 'cinematic'] as const;
export type Mode = (typeof MODES)[number];

/** `back` is from the car's middle, for one 4.3 m long. `up` is above the roof, and `look` a share of the height. */
const CHASES = {
  chase: { back: 5.2, up: 0.72, look: 0.82 },
  close: { back: 4.1, up: 0.36, look: 0.84 },
} as const;
/** Seconds that a change from walking to driving and back takes. */
const GET_IN = 1.3;
const GET_OUT = 0.75;
/** Metres ahead of a camera at which it looks at something, while it moves to another view. */
const LOOKS = 5;
/** Seconds without the mouse before the camera goes back behind the car. */
const RETURN_AFTER = 1.3;
const [LOWEST, HIGHEST] = [-0.95, 0.42];
/** Degrees that the view widens with speed, and the speed in m/s at which most of it is there. */
const WIDER = 12;
const WIDE_AT = 38;
/** Speed in m/s above which the picture trembles. */
const TREMBLE = 24;
/** While someone aims out of a window the car sits lower in the picture, so that the middle of it is free. */
const AIM = { up: 0.95, back: 0.6, narrower: 6 } as const;
/** The roadside camera: how far ahead it waits, and when it gives up. */
const FILM = { ahead: 24, aside: 6.5, up: 1.5, far: 58, seconds: 9, lost: 0.7 } as const;

const BLOCKING = queryGroups('static', 'vehicles', 'water');
const STATIC = queryGroups('static');
const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 };
const DOWN = { x: 0, y: -1, z: 0 };
const UP = new Vector3(0, 1, 0);
const turnBetween = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const near = (dt: number, rate: number): number => 1 - Math.exp(-dt * rate);
const isThick = (collider: Collider): boolean => !isThin(collider);

export class DrivingView implements CameraView {
  mode: Mode = 'chase';
  readonly #world: World;
  #release: (() => void) | undefined;
  #vehicle: Vehicle | undefined;
  #size = { x: 0.9, z: 2.2, height: 1.45 };
  /** The view on foot, while the camera goes back to it. */
  #foot: ActorView | undefined;
  #blend = 1;
  #blendSeconds = GET_IN;
  readonly #fromPlace = new Vector3();
  readonly #fromTurn = new Quaternion();
  /** What it looked at, about as far away as the vehicle or person that it goes to. */
  readonly #fromTarget = new Vector3();
  readonly #toTarget = new Vector3();
  #fromFov = 50;

  readonly #body = new Object3D();
  readonly #forward = new Vector3();
  readonly #target = new Vector3();
  readonly #at = new Vector3();
  readonly #way = new Vector3();
  readonly #turn = new Quaternion();
  readonly #hit = new CastHit();
  readonly #ball = new RAPIER.Ball(CLEARANCE);
  #placed = false;
  #heading = 0;
  #slope = 0;
  #height = 0;
  #back = 5;
  #yaw = 0;
  #pitch = 0;
  #still = 0;
  #speed = 0;
  /** Metres that the camera hangs back or comes closer as the car changes speed. */
  #lag = 0;
  #wide = 0;
  #aim = 0;
  #time = 0;
  #film = { placed: false, age: 0, lost: 0, side: 1 };
  readonly #tripod = new Vector3();

  constructor(world: World) {
    this.#world = world;
  }

  next(): void {
    this.mode = MODES[(MODES.indexOf(this.mode) + 1) % MODES.length] ?? 'chase';
    this.#film.placed = false;
    this.#placed = false;
  }

  /** From wherever the camera is to the vehicle. */
  follow(vehicle: Vehicle, size: Readonly<{ x: number; z: number }>): void {
    this.#vehicle = vehicle;
    this.#size = { x: size.x, z: size.z, height: HANDLING.get(vehicle.model)?.size.height ?? 1.5 };
    this.#foot = undefined;
    this.#placed = this.#film.placed = false;
    this.#yaw = this.#pitch = 0;
    this.#lag = 0;
    this.#begin(GET_IN);
    this.#release ??= this.#world.camera.pushView(this);
  }

  /** Back to the view on foot. */
  leave(foot: ActorView | undefined): void {
    if (!this.#release) return;
    this.#vehicle = undefined;
    if (!foot) {
      this.#stop();
      return;
    }
    const { camera } = this.#world.camera;
    camera.getWorldDirection(this.#way);
    foot.look(Math.atan2(-this.#way.x, -this.#way.z));
    this.#foot = foot;
    this.#begin(GET_OUT);
  }

  #begin(seconds: number): void {
    const { camera } = this.#world.camera;
    this.#blend = 0;
    this.#blendSeconds = seconds;
    this.#fromPlace.copy(camera.position);
    this.#fromTurn.copy(camera.quaternion);
    camera.getWorldDirection(this.#fromTarget).multiplyScalar(LOOKS).add(camera.position);
    this.#fromFov = camera.fov;
  }

  #stop(): void {
    this.#release?.();
    this.#release = undefined;
    this.#foot = undefined;
  }

  update(camera: PerspectiveCamera, dt: number, alpha: number): void {
    this.#time += dt;
    if (this.#foot) this.#foot.update(camera, dt, alpha);
    else if (this.#vehicle) this.#drive(camera, this.#vehicle, dt, alpha);
    else return;
    if (this.#blend >= 1) return;
    this.#blend = Math.min(1, this.#blend + dt / this.#blendSeconds);
    const share = MathUtils.smootherstep(this.#blend, 0, 1);
    camera.getWorldDirection(this.#toTarget).multiplyScalar(LOOKS).add(camera.position);
    camera.position.lerpVectors(this.#fromPlace, camera.position, share);
    // Turning by what it looks at keeps that in the picture on the way.
    this.#fromTurn.copy(camera.quaternion);
    camera.up.copy(UP);
    camera.lookAt(this.#at.lerpVectors(this.#fromTarget, this.#toTarget, Math.min(1, share * 1.6)));
    camera.quaternion.slerp(this.#fromTurn, share * share);
    camera.fov = MathUtils.lerp(this.#fromFov, camera.fov, share);
    if (this.#blend >= 1 && this.#foot) this.#stop();
  }

  #drive(camera: PerspectiveCamera, vehicle: Vehicle, dt: number, alpha: number): void {
    const { input, settings } = this.#world;
    const aims = input.held('aim') && this.mode !== 'cinematic';
    this.#aim += ((aims ? 1 : 0) - this.#aim) * near(dt, 9);
    vehicle.applyBody(this.#body, alpha);
    this.#forward.set(0, 0, -1).applyQuaternion(this.#body.quaternion);
    this.#look(dt);
    const speed = Math.abs(vehicle.speed);
    if (dt > 0) {
      const change = MathUtils.clamp((vehicle.speed - this.#speed) / dt, -12, 12);
      this.#lag += (MathUtils.clamp(change * 0.07, -0.5, 0.45) - this.#lag) * near(dt, 2.2);
    }
    this.#speed = vehicle.speed;
    this.#wide += (Math.min(1, speed / WIDE_AT) ** 1.4 - this.#wide) * near(dt, 3);
    camera.fov = settings.camera.fieldOfView + WIDER * this.#wide - AIM.narrower * this.#aim;
    const behind = input.held('lookBack');
    if (this.mode === 'bonnet') this.#onBonnet(camera, behind);
    else if (this.mode === 'cinematic' && !behind && this.#watch(camera, vehicle, dt)) return;
    else this.#chase(camera, vehicle, CHASES[this.mode === 'close' ? 'close' : 'chase'], behind, dt);
    this.#tremble(camera, speed);
  }

  #look(dt: number): void {
    const { input } = this.#world;
    const [x, y] = [input.axis('lookX'), input.axis('lookY')];
    this.#still = x === 0 && y === 0 ? this.#still + dt : 0;
    this.#yaw -= x;
    this.#pitch = MathUtils.clamp(this.#pitch + y, LOWEST, HIGHEST);
    if (input.held('aim')) this.#still = 0;
    // Someone who looks at a parked car may go on doing so.
    if (this.#still < RETURN_AFTER || Math.abs(this.#speed) < 1.5) return;
    const left = Math.exp(-dt * 2.6);
    this.#yaw = turnBetween(0, this.#yaw) * left;
    this.#pitch *= left;
  }

  #chase(camera: PerspectiveCamera, vehicle: Vehicle, shape: (typeof CHASES)[keyof typeof CHASES], behind: boolean, dt: number): void {
    const { position } = this.#body;
    const forward = this.#forward;
    const speed = Math.abs(vehicle.speed);
    // Where the car points when it is slow, and more and more where it goes when it is fast, so that slides show. On its
    // roof it points nowhere.
    const level = Math.hypot(forward.x, forward.z);
    const facing = level > 0.3 ? Math.atan2(-forward.x, -forward.z) : this.#heading;
    const { x, z } = vehicle.velocity;
    const drift = vehicle.speed > 4 ? Math.min(1, (vehicle.speed - 4) / 6) * 0.55 : 0;
    const wanted = facing + turnBetween(facing, Math.atan2(-x, -z)) * drift;
    const slope = MathUtils.clamp(Math.asin(MathUtils.clamp(forward.y, -1, 1)), -0.4, 0.4) * 0.8;
    if (this.#placed) {
      this.#heading += turnBetween(this.#heading, wanted) * near(dt, 2.3 + Math.min(4, speed * 0.2));
      this.#slope += (slope - this.#slope) * near(dt, 2.5);
      this.#height += (position.y - this.#height) * near(dt, 10);
      // Never far off, such as after a fall.
      this.#height = MathUtils.clamp(this.#height, position.y - 0.8, position.y + 0.8);
    } else {
      this.#heading = wanted;
      this.#slope = slope;
      this.#height = position.y;
    }

    const { height } = this.#size;
    const target = this.#target.set(position.x, this.#height + shape.look * height + AIM.up * this.#aim, position.z);
    const back = shape.back + (this.#size.z * 2 - 4.3) * 0.7 + (height - 1.4) * 1.3 + this.#lag + this.#wide * 0.5 - AIM.back * this.#aim;
    const up = height + shape.up - shape.look * height;
    const yaw = this.#heading + this.#yaw + (behind ? Math.PI : 0);
    const tilt = MathUtils.clamp(Math.atan2(up, back) - (behind ? -this.#slope : this.#slope * Math.cos(this.#yaw)) - this.#pitch, -0.22, 1.3);
    const way = this.#way.set(Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt));
    const wantedBack = this.#room(target, way, Math.hypot(back, up), vehicle.body);
    this.#back = !this.#placed || wantedBack < this.#back ? wantedBack : this.#back + (wantedBack - this.#back) * near(dt, 4.5);
    this.#placed = true;
    camera.position.copy(target).addScaledVector(way, this.#back);
    camera.up.copy(UP);
    camera.lookAt(target);
  }

  /** How far the ball can roll. The car itself is not in the way. */
  #room(from: Vector3, way: Vector3, most: number, own: RigidBody): number {
    const hit = this.#world.physics.castShape(from, UPRIGHT, way, this.#ball, 0, most, true, undefined, BLOCKING, undefined, own, isThick);
    return hit ? Math.max(0.4, hit.time_of_impact - 0.02) : most;
  }

  #onBonnet(camera: PerspectiveCamera, behind: boolean): void {
    const { x, z, height } = this.#size;
    const { quaternion, position } = this.#body;
    // From just above the bonnet, or from the tail when looking back.
    this.#at.set(0, height * (behind ? 0.98 : 0.9), behind ? z * 0.72 : -z * 0.3 - x * 0.1).applyQuaternion(quaternion).add(position);
    camera.position.copy(this.#at);
    const yaw = MathUtils.clamp(this.#yaw, -1.7, 1.7) + (behind ? Math.PI : 0);
    camera.quaternion.copy(quaternion).multiply(this.#turn.setFromAxisAngle(UP, yaw));
    camera.rotateX(this.#pitch * 0.6 - 0.1);
  }

  /** From a tripod beside the road. Returns false if there is nowhere to put one. */
  #watch(camera: PerspectiveCamera, vehicle: Vehicle, dt: number): boolean {
    const film = this.#film;
    const { position } = this.#body;
    const target = this.#target.set(position.x, position.y + this.#size.height * 0.6, position.z);
    film.age += dt;
    film.lost = film.placed && this.#sees(this.#tripod, target) ? 0 : film.lost + dt;
    const far = this.#tripod.distanceTo(target);
    if (!film.placed || far > FILM.far || film.lost > FILM.lost || (film.age > FILM.seconds && far > FILM.ahead)) {
      film.placed = this.#setUp(vehicle, target);
      film.age = film.lost = 0;
    }
    if (!film.placed) return false;
    camera.position.copy(this.#tripod);
    camera.up.copy(UP);
    camera.lookAt(target);
    // Zooms so that the car stays about as large.
    const distance = Math.max(3, this.#tripod.distanceTo(target));
    camera.fov = MathUtils.clamp((2 * Math.atan((this.#size.z * 1.25) / distance) * 180) / Math.PI, 14, 58);
    return true;
  }

  #setUp(vehicle: Vehicle, target: Vector3): boolean {
    const film = this.#film;
    const { velocity } = vehicle;
    const speed = Math.hypot(velocity.x, velocity.z);
    const ahead = this.#way.copy(speed > 2 ? velocity : this.#forward).setY(0).normalize();
    const lead = Math.min(FILM.ahead, 7 + speed * 1.3);
    const [ax, az] = [ahead.x, ahead.z];
    film.side = -film.side;
    for (const share of [1, 0.6, 0.35]) {
      for (const side of [film.side, -film.side]) {
        const at = this.#at.set(target.x + ax * lead * share - az * side * FILM.aside, target.y + 5, target.z + az * lead * share + ax * side * FILM.aside);
        if (!castRay(this.#world.physics, at, DOWN, 14, STATIC, this.#hit)) continue;
        at.y = this.#hit.point.y + FILM.up;
        if (this.#world.physics.intersectionWithShape(at, UPRIGHT, this.#ball, undefined, BLOCKING) !== null || !this.#sees(at, target)) continue;
        this.#tripod.copy(at);
        return true;
      }
    }
    return false;
  }

  #sees(from: Vector3, target: Vector3): boolean {
    const way = this.#way.subVectors(target, from);
    const distance = way.length();
    return distance < 0.5 || !castRay(this.#world.physics, from, way.divideScalar(distance), distance, STATIC, this.#hit);
  }

  /** Speed is felt. */
  #tremble(camera: PerspectiveCamera, speed: number): void {
    const amount = MathUtils.clamp((speed - TREMBLE) / 25, 0, 1) * this.#world.settings.camera.shake;
    if (amount <= 0) return;
    camera.rotateX(Math.sin(this.#time * 47) * 0.0011 * amount);
    camera.rotateZ(Math.sin(this.#time * 39 + 1) * 0.0013 * amount);
  }

  dispose(): void {
    this.#stop();
  }
}
