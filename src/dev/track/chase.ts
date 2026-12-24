/** A plain chase camera for the test track. The game's own comes with #24. */
import { Object3D, type PerspectiveCamera, Vector3 } from 'three/webgpu';
import type { CameraView, World } from '../../engine/contracts.ts';
import { queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import type { Vehicle } from '../../engine/vehicles.ts';

/** Seconds without the mouse before the camera goes back behind the car. */
const RETURN_AFTER = 1.2;
/** `back` is for a car 4.3 m long. `up` is above the roof, and `look` a part of the height. */
const VIEWS = [
  { back: 5.4, up: 0.45, look: 0.75 },
  { back: 9, up: 1.6, look: 0.8 },
  // Low and from the side, to watch the suspension.
  { back: 6, up: -0.5, look: 0.4, side: Math.PI / 2 },
] as const;

const turnBetween = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export class ChaseView implements CameraView {
  vehicle: Vehicle | undefined;
  /** Of the vehicle, in metres. */
  size = { length: 4.3, height: 1.4 };
  view = 0;
  readonly #world: World;
  readonly #body = new Object3D();
  readonly #forward = new Vector3();
  readonly #target = new Vector3();
  readonly #offset = new Vector3();
  readonly #hit = new CastHit();
  readonly #groups = queryGroups('static');
  #heading = 0;
  #height = 0;
  #yaw = 0;
  #pitch = 0;
  #idle = 0;
  #placed = false;

  constructor(world: World) {
    this.#world = world;
  }

  next(): void {
    this.view = (this.view + 1) % VIEWS.length;
  }

  /** Goes straight to its place the next time. */
  jump(): void {
    this.#placed = false;
  }

  update(camera: PerspectiveCamera, dt: number, alpha: number): void {
    const { vehicle } = this;
    if (!vehicle) return;
    const { input, settings } = this.#world;
    const shape = VIEWS[this.view] ?? VIEWS[0];
    vehicle.applyBody(this.#body, alpha);
    this.#forward.set(0, 0, -1).applyQuaternion(this.#body.quaternion);

    // Behind the way it goes when it is fast, and behind the car when it is slow.
    const facing = Math.atan2(this.#forward.x, -this.#forward.z);
    const { x, z } = vehicle.velocity;
    const fast = vehicle.speed > 4 ? Math.min(1, (vehicle.speed - 4) / 6) * 0.55 : 0;
    const wanted = facing + turnBetween(facing, Math.atan2(x, -z)) * fast;
    const follow = this.#placed ? 1 - Math.exp(-dt * (2.2 + Math.min(4, Math.abs(vehicle.speed) * 0.2))) : 1;
    this.#heading += turnBetween(this.#heading, wanted) * follow;
    const { y } = this.#body.position;
    this.#height = this.#placed ? this.#height + (y - this.#height) * (1 - Math.exp(-dt * 9)) : y;
    this.#placed = true;

    const [lookX, lookY] = [input.axis('lookX'), input.axis('lookY')];
    this.#idle = lookX !== 0 || lookY !== 0 ? 0 : this.#idle + dt;
    this.#yaw += lookX;
    this.#pitch = Math.min(0.5, Math.max(-1.1, this.#pitch + lookY));
    if (this.#idle > RETURN_AFTER) {
      const left = Math.exp(-dt * 3);
      this.#yaw = turnBetween(0, this.#yaw) * left;
      this.#pitch *= left;
    }
    const angle = this.#heading + this.#yaw + ('side' in shape ? shape.side : 0) + (input.held('lookBack') ? Math.PI : 0);
    const look = shape.look * this.size.height;
    const back = shape.back + (this.size.length - 4.3) * 0.8 + (this.size.height - 1.4) * 1.5;
    this.#target.set(this.#body.position.x, this.#height + look, this.#body.position.z);
    const rise = this.size.height + shape.up - look - Math.sin(this.#pitch) * back;
    this.#offset.set(-Math.sin(angle) * back, rise, Math.cos(angle) * back);
    const distance = this.#offset.length();
    this.#offset.divideScalar(distance);
    const clear = castRay(this.#world.physics, this.#target, this.#offset, distance + 0.3, this.#groups, this.#hit) ? Math.max(1, this.#hit.distance - 0.3) : distance;
    camera.position.copy(this.#target).addScaledVector(this.#offset, clear);
    camera.lookAt(this.#target);
    camera.fov = settings.camera.fieldOfView - 4 + Math.min(14, Math.max(0, vehicle.speed) * 0.3);
  }
}
