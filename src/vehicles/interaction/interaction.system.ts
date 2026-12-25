import { Object3D } from 'three/webgpu';
import { actors } from '../../engine/actors.ts';
import type { Drivable, EntityId, System, World } from '../../engine/contracts.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { vehicles } from '../../engine/vehicles.ts';
import { DrivingView } from '../camera/driving-view.ts';
import { sounds } from '../../engine/sounds.ts';
import { Boarding } from './boarding.ts';
import { isModel } from '../visual/catalogue.ts';
import { visuals } from '../visual/visuals.ts';
import { CABINS, doorOn, hasDoor } from './cabins.ts';
import { Posture } from './posture.ts';
import { throwOff } from './thrown.ts';

/** Lets the player get in and out, and shows everyone who has an actor in their seat. */
class VehicleInteraction implements System {
  #world: World | undefined;
  #boarding: Boarding | undefined;
  #view: DrivingView | undefined;
  #stop: (() => void)[] = [];
  #dt = 0;
  #alpha = 0;
  #frame = 0;
  readonly #body = new Object3D();
  /** Everyone in a vehicle, with the last frame in which they were. */
  readonly #sitting = new Map<EntityId, { readonly posture: Posture; seen: number }>();
  readonly #seat = (drivable: Drivable, entity: EntityId): void => {
    const { occupants } = drivable;
    let placed = false;
    for (let seat = 0; seat < occupants.length; seat++) {
      const occupant = occupants[seat] ?? null;
      if (occupant === null || this.#boarding?.moves(occupant)) continue;
      const actor = actors.of(occupant);
      const vehicle = actor && vehicles.of(entity);
      if (!vehicle) continue;
      if (!placed) vehicle.applyBody(this.#body, this.#alpha);
      placed = true;
      let own = this.#sitting.get(occupant);
      if (!own) {
        own = { posture: new Posture(), seen: 0 };
        this.#sitting.set(occupant, own);
      }
      own.seen = this.#frame;
      own.posture.sit(actor, vehicle, this.#body, seat, this.#dt);
    }
  };

  init(world: World): void {
    this.#world = world;
    const boarding = new Boarding(world);
    const view = new DrivingView(world);
    boarding.events.boards = (vehicle, size) => {
      view.follow(vehicle, size);
    };
    boarding.events.leaves = (actor) => {
      view.leave(actor.view);
    };
    this.#boarding = boarding;
    this.#view = view;
    vehicles.breakWindow = (vehicle, side, out) => {
      if (!isModel(vehicle.model)) return false;
      const { x, y, z } = CABINS[vehicle.model].door.window;
      out.x = x * side;
      out.y = y;
      out.z = z;
      if (!hasDoor(vehicle.model, side)) return true;
      const look = visuals.of(vehicle);
      const door = doorOn(side);
      if (look && look.smashed[door] !== true) {
        look.smashed[door] = true;
        sounds.play('glass-break', { at: vehicle.position });
      }
      return true;
    };
    vehicles.eject = () => {
      boarding.eject();
    };
    vehicles.unseat = (vehicle, velocity) => {
      if (!isModel(vehicle.model) || CABINS[vehicle.model].astride !== true) return;
      const rider = vehicle.occupants[0] ?? null;
      const { x, y, z, w } = vehicle.rotation;
      // Onto the side that it was pushed to.
      const right = velocity.x * (1 - 2 * (y * y + z * z)) + velocity.z * 2 * (x * z - w * y);
      vehicle.topple(right > 0 ? -1 : 1);
      if (rider === null || boarding.thrown(vehicle, velocity)) return;
      vehicle.occupants[0] = null;
      vehicle.setControls({ throttle: 0, brake: 0, steer: 0, handbrake: false });
      // Whoever put them there lets go of them now.
      world.events.emit('vehicleExited', { vehicle: vehicle.entity, occupant: rider, seat: 0 });
      const actor = actors.of(rider);
      if (!actor) return;
      new Posture().rest(actor);
      actor.animator.hips = undefined;
      actor.animator.mode = 'ground';
      throwOff(actor, velocity);
    };
    this.#stop = [
      () => {
        vehicles.breakWindow = () => false;
        vehicles.eject = () => undefined;
        vehicles.unseat = () => undefined;
      },
      world.events.on('timeChanged', ({ hours }) => {
        boarding.dark = hours < 7 || hours > 17.5;
      }),
    ];
  }

  fixedUpdate(dt: number): void {
    const [world, boarding] = [this.#world, this.#boarding];
    if (!world || !boarding) return;
    boarding.fixedUpdate(dt);
    if (boarding.drives && world.input.pressed('changeCamera')) this.#view?.next();
  }

  update(dt: number, alpha: number): void {
    this.#dt = dt;
    this.#alpha = alpha;
    this.#frame++;
    this.#world?.each('drivable', this.#seat);
    for (const [entity, { seen }] of this.#sitting) if (seen !== this.#frame) this.#sitting.delete(entity);
    this.#boarding?.update(dt, alpha);
  }

  dispose(): void {
    for (const stop of this.#stop) stop();
    this.#boarding?.dispose();
    this.#view?.dispose();
  }
}

// Before the vehicles read their controls, and in a frame before the animation.
systems.register({ id: 'vehicles/interaction', order: SystemOrder.vehicles + 10, create: () => new VehicleInteraction() });
