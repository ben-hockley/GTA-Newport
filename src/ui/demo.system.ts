import type { PerspectiveCamera } from 'three/webgpu';
import type { EntityId, MapMarker, System, World } from '../engine/contracts.ts';
import { queryGroups } from '../engine/layers.ts';
import { CastHit, castRay } from '../engine/physics.ts';
import { SystemOrder, systems } from '../engine/registry.ts';
import { findRoute, type Route } from './nav/route.ts';

/** Seconds that one round of the show takes. */
const LENGTH = 48;
const SPEED = 15;
const DOWN = { x: 0, y: -1, z: 0 };
const GROUND = queryGroups('static');
/** Ground below this is the river, which has no bridges yet, so the player floats across. */
const RIVER_BELOW = -2;
const BRIDGE_HEIGHT = 2;

/**
 * Drives an invented player around the centre so that every part of the interface has something to
 * show. Runs only at http://localhost:5173/?hud-demo and never in the normal game.
 */
class Demo implements System {
  #world: World | undefined;
  readonly #position = { x: 0, y: 0.5, z: 40 };
  readonly #sky = { x: 0, y: 200, z: 0 };
  readonly #hit = new CastHit();
  readonly #rotation = { x: 0, y: 0, z: 0, w: 1 };
  #heading = 0;
  readonly #body = { health: 200, maxHealth: 200, armour: 70, applyDamage: (): void => undefined };
  #car: EntityId | undefined;
  #route: Route | undefined;
  #driven = 0;
  #time = 0;
  #step = 0;
  #popView: (() => void) | undefined;

  init(world: World): void {
    this.#world = world;
    world.attach(world.player, 'transform', { position: this.#position, rotation: this.#rotation });
    world.attach(world.player, 'damageable', this.#body);
    this.#car = world.createEntity();
    world.attach(this.#car, 'drivable', {
      name: 'Cwmbran 1.6 GL',
      speed: SPEED,
      locked: false,
      occupants: [world.player],
      setControls: () => undefined,
    });
    for (const marker of MARKERS) world.attach(world.createEntity(), 'mapMarker', marker);
    // From Maindee over Newport Bridge, through the centre and up Stow Hill.
    this.#route = findRoute(620, 110, -330, 330);
    this.#popView = world.camera.pushView({
      update: (camera) => {
        this.#follow(camera);
      },
    });
  }

  fixedUpdate(dt: number): void {
    const world = this.#world;
    if (!world) return;
    if (this.#time === 0) this.#begin(world);
    this.#time += dt;
    this.#drive(dt);
    this.#climb(world, dt);
    this.#body.health = 180 - 150 * Math.min(1, this.#time / LENGTH);
    this.#body.armour = Math.max(0, 70 - this.#time * 2.5);
    for (;;) {
      const next = SCRIPT[this.#step];
      if (!next || this.#time < next[0]) break;
      this.#step++;
      next[1](world, this.#car);
    }
    if (this.#time < LENGTH) return;
    this.#time = 0;
    this.#step = 0;
    this.#driven = 0;
  }

  dispose(): void {
    this.#popView?.();
  }

  #begin(world: World): void {
    world.events.emit('moneyChanged', { balance: 1250, previous: 1250 });
  }

  #drive(dt: number): void {
    const route = this.#route;
    if (!route) return;
    this.#driven += SPEED * dt;
    const { points, remaining } = route;
    const left = Math.max(1, (remaining[0] ?? 0) - this.#driven);
    for (let i = 1; i < points.length; i++) {
      const end = remaining[i] ?? 0;
      if (left < end) continue;
      const a = points[i - 1];
      const b = points[i];
      if (!a || !b) return;
      const t = 1 - (left - end) / ((remaining[i - 1] ?? 0) - end);
      this.#position.x = a[0] + (b[0] - a[0]) * t;
      this.#position.z = a[1] + (b[1] - a[1]) * t;
      const wanted = Math.atan2(b[0] - a[0], a[1] - b[1]);
      const turn = Math.atan2(Math.sin(wanted - this.#heading), Math.cos(wanted - this.#heading));
      this.#heading += turn * Math.min(1, dt * 4);
      // Clockwise from above is negative about +y.
      this.#rotation.y = Math.sin(-this.#heading / 2);
      this.#rotation.w = Math.cos(-this.#heading / 2);
      return;
    }
  }

  #climb(world: World, dt: number): void {
    this.#sky.x = this.#position.x;
    this.#sky.z = this.#position.z;
    if (!castRay(world.physics, this.#sky, DOWN, 400, GROUND, this.#hit)) return;
    const ground = this.#hit.point.y < RIVER_BELOW ? BRIDGE_HEIGHT : this.#hit.point.y;
    this.#position.y += (ground + 0.5 - this.#position.y) * Math.min(1, dt * 4);
  }

  #follow(camera: PerspectiveCamera): void {
    const { x, y, z } = this.#position;
    const east = Math.sin(this.#heading);
    const south = -Math.cos(this.#heading);
    camera.position.set(x - east * 8, y + 3, z - south * 8);
    camera.lookAt(x + east * 10, y + 1, z + south * 10);
  }
}

const MARKERS: readonly MapMarker[] = [
  { kind: 'weapons', label: 'Gun shop', position: { x: 60, y: 0, z: -20 } },
  { kind: 'garage', label: 'Garage', position: { x: 330, y: 0, z: -10 } },
  { kind: 'safehouse', label: 'Flat', position: { x: -60, y: 0, z: 60 } },
  { kind: 'police', label: 'Police', position: { x: 560, y: 0, z: 90 } },
  { kind: 'race', label: 'Race', medal: 'silver', position: { x: -90, y: 0, z: 180 } },
  { kind: 'jump', label: 'Jump', medal: 'bronze', position: { x: -20, y: 0, z: 150 } },
  { kind: 'trial', label: 'Trial', medal: 'none', position: { x: 20, y: 0, z: 90 } },
];

const SCRIPT: readonly (readonly [number, (world: World, car: EntityId | undefined) => void])[] = [
  [
    0.5,
    (world, car) => {
      if (car !== undefined) {
        world.events.emit('vehicleEntered', { vehicle: car, occupant: world.player, seat: 0 });
      }
      world.events.emit('weaponChanged', {
        weapon: 'pistol',
        name: 'Pistol',
        loaded: 12,
        spare: 48,
      });
    },
  ],
  [
    2,
    (world) => {
      world.events.emit('subtitle', {
        speaker: 'Rhys',
        text: 'Take the bridge into town and keep off the main road, will you?',
        seconds: 6,
      });
    },
  ],
  [
    4,
    (world) => {
      world.events.emit('moneyChanged', { balance: 1730, previous: 1250 });
    },
  ],
  [
    6,
    (world) => {
      world.events.emit('wantedChanged', { level: 2, previous: 0 });
      world.events.emit('searchAreaChanged', {
        area: { centre: { x: 420, y: 0, z: 60 }, radius: 110 },
      });
    },
  ],
  [
    12,
    (world) => {
      world.events.emit('wantedChanged', { level: 3, previous: 2 });
      world.events.emit('weaponChanged', {
        weapon: 'pistol',
        name: 'Pistol',
        loaded: 7,
        spare: 48,
      });
    },
  ],
  [
    24,
    (world) => {
      world.events.emit('wantedChanged', { level: 0, previous: 3 });
      world.events.emit('searchAreaChanged', { area: null });
    },
  ],
];

// The tests load every system without a page.
if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('hud-demo')) {
  systems.register({ id: 'ui/demo', order: SystemOrder.gameplay, create: () => new Demo() });
}
