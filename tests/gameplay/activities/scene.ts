/** The player at the wheel on open ground, one system of the game, and nothing drawn. */
import RAPIER from '@dimforge/rapier3d-compat';
import { PerspectiveCamera, Scene } from 'three/webgpu';
import type { CameraView, System } from '../../../src/engine/contracts.ts';
import { DEFAULT_BINDINGS } from '../../../src/engine/input/bindings.ts';
import { Input } from '../../../src/engine/input/input.ts';
import { collisionGroups } from '../../../src/engine/layers.ts';
import { createPhysicsWorld } from '../../../src/engine/physics.ts';
import { systems } from '../../../src/engine/registry.ts';
import { settings } from '../../../src/engine/settings.ts';
import { gameState } from '../../../src/engine/state.ts';
import { type Vehicle, vehicles } from '../../../src/engine/vehicles.ts';
import { GameWorld } from '../../../src/engine/world.ts';
import { Fleet } from '../../../src/vehicles/physics/fleet.ts';

const STEP = 1 / 60;

export class Track {
  readonly world: GameWorld;
  readonly input: Input;
  readonly fleet: Fleet;
  readonly system: System;
  readonly views: CameraView[] = [];

  private constructor(physics: RAPIER.World, id: string) {
    const { views } = this;
    this.input = new Input(DEFAULT_BINDINGS, settings);
    const camera = {
      camera: new PerspectiveCamera(),
      pushView: (view: CameraView) => {
        views.push(view);
        return () => {
          if (views.includes(view)) views.splice(views.indexOf(view), 1);
        };
      },
      shake: () => undefined,
    };
    this.world = new GameWorld({ input: this.input.gameplay, camera, settings, scene: new Scene(), physics });
    this.fleet = new Fleet(this.world);
    vehicles.provide(this.fleet);
    const definition = systems.list().find((each) => each.id === id);
    if (!definition) throw new Error(`There is no system ${id}`);
    this.system = definition.create();
  }

  /** `height` is that of the ground. */
  static async create(id: string, x: number, height: number, z: number): Promise<Track> {
    const physics = await createPhysicsWorld();
    physics.createCollider(RAPIER.ColliderDesc.cuboid(400, 1, 400).setTranslation(x, height - 1, z).setCollisionGroups(collisionGroups('static')));
    const track = new Track(physics, id);
    gameState.set('loading');
    gameState.set('playing');
    await track.system.init(track.world);
    physics.step();
    return track;
  }

  /** Puts the player at the wheel. */
  board(vehicle: Vehicle): void {
    vehicle.occupants[0] = this.world.player;
    this.world.attach(this.world.player, 'transform', vehicle);
  }

  leave(vehicle: Vehicle): void {
    vehicle.occupants[0] = null;
    this.world.detach(this.world.player, 'transform');
  }

  /** One step of the game after another, until `done` or the seconds are over. Returns whether it was done. */
  run(seconds: number, done: () => boolean = () => false): boolean {
    for (let time = 0; time < seconds; time += STEP) {
      this.system.fixedUpdate?.(STEP);
      this.fleet.step(STEP);
      this.world.physics.step();
      this.fleet.settle();
      if (done()) return true;
    }
    return false;
  }

  end(): void {
    this.system.dispose();
    vehicles.provide(undefined);
    this.world.physics.free();
  }
}
