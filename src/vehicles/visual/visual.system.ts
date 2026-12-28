import type { Drivable, EntityId, System, World } from '../../engine/contracts.ts';
import { type Lamp, lamps } from '../../engine/lamps.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { type Vehicle, type VehiclePaint, vehicles } from '../../engine/vehicles.ts';
import { isModel, LOOKS, OPENING } from './catalogue.ts';
import { loadModels } from './model.ts';
import { PLATES } from './plates.ts';
import { type VehicleLook, VehicleRenderer } from './renderer.ts';
import { visuals } from './visuals.ts';

/** Two headlights, a little nose-down as the law wants them. */
interface Beams {
  readonly vehicle: Vehicle;
  readonly lamps: readonly Lamp[];
  seen: number;
}
const DIP = -0.13;

function readPaint({ paint, metallic, dirt, plate, smashed }: VehicleLook): VehiclePaint {
  return { colour: paint.getHex(), metallic, dirt, plate, smashed: OPENING.filter((part) => smashed[part]) };
}

function writePaint(look: VehicleLook, { colour, metallic, dirt, plate, smashed }: VehiclePaint): void {
  look.paint.setHex(colour);
  look.metallic = metallic;
  look.dirt = dirt;
  if (Number.isInteger(plate) && plate >= 0 && plate < PLATES) look.plate = plate;
  for (const part of OPENING) look.smashed[part] = smashed.includes(part);
}

/** Draws every vehicle that exists, however it was made. */
class VehicleVisuals implements System {
  #world: World | undefined;
  #renderer: VehicleRenderer | undefined;
  readonly #known = new Map<EntityId, Beams>();
  /** For vehicles that have not been drawn yet. */
  readonly #waiting = new WeakMap<Vehicle, VehiclePaint>();
  #frame = 0;
  #time = 0;

  async init(world: World): Promise<void> {
    this.#world = world;
    this.#renderer = new VehicleRenderer(await loadModels());
    world.scene.add(this.#renderer.object);
    visuals.provide(this.#renderer);
    vehicles.painter = {
      read: (vehicle) => {
        const look = visuals.of(vehicle);
        return look ? readPaint(look) : this.#waiting.get(vehicle);
      },
      write: (vehicle, paint) => {
        const look = visuals.of(vehicle);
        if (look) writePaint(look, paint);
        else this.#waiting.set(vehicle, paint);
      },
    };
  }

  update(dt: number, alpha: number): void {
    const [world, renderer] = [this.#world, this.#renderer];
    if (!world || !renderer) return;
    this.#frame++;
    this.#time += dt;
    world.each('drivable', this.#meet);
    for (const [entity, beams] of this.#known) if (beams.seen !== this.#frame) this.#forget(entity, beams);
    renderer.update(world.camera.camera, alpha, this.#time);
    for (const { vehicle, lamps: pair } of this.#known.values()) this.#aim(vehicle, pair);
  }

  dispose(): void {
    for (const [entity, beams] of this.#known) this.#forget(entity, beams);
    visuals.provide(undefined);
    vehicles.painter = undefined;
    this.#renderer?.dispose();
    this.#renderer = undefined;
  }

  /** Kept as one function, so that a frame makes no new ones. */
  readonly #meet = (_: Drivable, entity: EntityId): void => {
    const known = this.#known.get(entity);
    if (known) {
      known.seen = this.#frame;
      return;
    }
    const vehicle = vehicles.of(entity);
    const look = vehicle && this.#renderer?.add(vehicle);
    if (!look) return;
    const paint = this.#waiting.get(vehicle);
    if (paint) writePaint(look, paint);
    this.#waiting.delete(vehicle);
    const pair = vehicle.pulledBy ? [] : [-1, 1].map(() => lamps.add({ position: [0, 0, 0], colour: '#ffedd2', candela: 110, range: 45, angle: 0.46, penumbra: 0.95 }));
    this.#known.set(entity, { vehicle, lamps: pair, seen: this.#frame });
  };

  #forget(entity: EntityId, { vehicle, lamps: pair }: Beams): void {
    for (const lamp of pair) lamps.remove(lamp);
    this.#renderer?.remove(vehicle);
    this.#known.delete(entity);
  }

  #aim(vehicle: Vehicle, pair: readonly Lamp[]): void {
    const matrix = this.#renderer?.matrixOf(vehicle);
    if (!matrix || !isModel(vehicle.model)) return;
    const { beam } = LOOKS[vehicle.model];
    const damage = this.#renderer?.of(vehicle)?.damage;
    for (let i = 0; i < pair.length; i++) {
      const lamp = pair[i];
      if (!lamp) continue;
      lamp.on = vehicle.lights.head && damage?.lamps[i] !== true;
      if (!lamp.on) continue;
      lamp.position.set(i === 0 ? -beam.x : beam.x, beam.y, beam.z).applyMatrix4(matrix);
      lamp.direction.set(0, DIP, -1).transformDirection(matrix);
    }
  }
}

// After the physics step and the animation, and before the camera.
systems.register({ id: 'vehicles/visual', order: SystemOrder.animation + 50, create: () => new VehicleVisuals() });
