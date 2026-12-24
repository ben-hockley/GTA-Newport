/** Petrol bombs in the air, and the pools of fire that they leave. */
import RAPIER, { type Collider } from '@dimforge/rapier3d-compat';
import { Object3D, Vector3 } from 'three/webgpu';
import type { EntityId, Vec3, World } from '../../engine/contracts.ts';
import { type Lamp, lamps } from '../../engine/lamps.ts';
import { queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import { type SoundHandle, sounds } from '../../engine/sounds.ts';
import { type Ballistics, inLayer } from './ballistics.ts';
import type { Thrown } from './catalogue.ts';
import type { Effects } from './effects/effects.ts';

const GRAVITY = 9.81;
/** Seconds between two times that a fire hurts. */
const BITE = 0.25;
const SPOTS = 22;
const MOST_FIRES = 6;
/** Candela. */
const GLOW = 42;
const GROUND = queryGroups('static');
const BURNS = queryGroups('vehicles', 'characters', 'ragdolls', 'projectiles');
const DOWN = { x: 0, y: -1, z: 0 };
const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 };
const UP = new Vector3(0, 1, 0);

interface Bottle {
  readonly at: Vector3;
  readonly speed: Vector3;
  readonly def: Thrown;
  readonly source: EntityId;
  readonly picture: Object3D | undefined;
  age: number;
}

interface Fire {
  readonly at: Vector3;
  readonly def: Thrown;
  readonly source: EntityId;
  readonly spots: readonly Vector3[];
  readonly sound: SoundHandle;
  /** Seen after dark. */
  readonly lamp: Lamp;
  age: number;
  bite: number;
  due: number;
}

export class Fires {
  readonly #world: World;
  readonly #ballistics: Ballistics;
  readonly #effects: Effects;
  readonly #random: () => number;
  readonly #bottles: Bottle[] = [];
  readonly #fires: Fire[] = [];
  readonly #hit = new CastHit();
  readonly #way = new Vector3();
  readonly #point = new Vector3();
  readonly #pool = new RAPIER.Cylinder(0.9, 1);
  readonly #caught: Collider[] = [];
  readonly #catch = (collider: Collider): boolean => {
    this.#caught.push(collider);
    return true;
  };

  constructor(world: World, ballistics: Ballistics, effects: Effects, random: () => number) {
    this.#world = world;
    this.#ballistics = ballistics;
    this.#effects = effects;
    this.#random = random;
  }

  get burning(): number {
    return this.#fires.length;
  }

  /** `picture` is what flies. It is added to the scene and taken out again. */
  throw(def: Thrown, source: EntityId, from: Readonly<Vec3>, speed: Readonly<Vec3>, picture?: Object3D): void {
    if (picture) {
      picture.position.copy(from);
      this.#world.scene.add(picture);
    }
    this.#bottles.push({ at: new Vector3().copy(from), speed: new Vector3().copy(speed), def, source, picture, age: 0 });
  }

  fixedUpdate(dt: number): void {
    for (let i = this.#bottles.length - 1; i >= 0; i--) {
      const bottle = this.#bottles[i];
      if (bottle && this.#fly(bottle, dt)) this.#bottles.splice(i, 1);
    }
    for (let i = this.#fires.length - 1; i >= 0; i--) {
      const fire = this.#fires[i];
      if (!fire) continue;
      fire.age += dt;
      fire.bite -= dt;
      if (fire.bite <= 0) {
        fire.bite += BITE;
        this.#burn(fire);
      }
      if (fire.age < fire.def.seconds) continue;
      this.#end(i);
    }
  }

  /** Returns whether it is over. */
  #fly(bottle: Bottle, dt: number): boolean {
    const { at, speed, source } = bottle;
    bottle.age += dt;
    speed.y -= GRAVITY * dt;
    const fast = speed.length();
    const way = this.#way.copy(speed).divideScalar(fast);
    const own = source === this.#world.player && bottle.age < 0.3 ? 0.35 : 0;
    // The thrower's own arm is not in the way.
    const impact = this.#ballistics.look(this.#point.copy(at).addScaledVector(way, own), way, fast * dt);
    if (!impact) {
      at.addScaledVector(speed, dt);
      if (at.y > -60) return false;
    }
    bottle.picture?.removeFromParent();
    if (!impact) return true;
    const wet = impact.surface === 'water';
    sounds.play('glass-break', { at: impact.point });
    if (wet) this.#effects.impact(impact, way, 1.5);
    else this.#light(bottle, impact.point, impact.normal);
    return true;
  }

  #light({ def, source }: Bottle, point: Vector3, normal: Vector3): void {
    const { physics, events } = this.#world;
    // From a wall it runs down to the ground.
    const middle = new Vector3().copy(point).addScaledVector(normal, 0.35);
    const spots: Vector3[] = [];
    for (let i = 0; i < SPOTS; i++) {
      const out = def.radius * 0.8 * Math.sqrt((i + 0.5) / SPOTS);
      const angle = i * 2.4;
      const from = this.#point.set(middle.x + Math.cos(angle) * out, middle.y + 0.7, middle.z + Math.sin(angle) * out);
      if (!castRay(physics, from, DOWN, 6, GROUND, this.#hit) || this.#hit.distance < 0.01) continue;
      spots.push(this.#hit.point.clone());
      if (i % 5 === 0) this.#effects.marks.add('scorch', this.#hit.point, this.#hit.normal, def.radius * 0.95, angle);
    }
    if (normal.y < 0.5) this.#effects.marks.add('scorch', point, normal, def.radius * 0.6, this.#random() * 6);
    if (spots.length === 0) spots.push(point.clone());
    middle.y = spots[0]?.y ?? point.y;
    if (this.#fires.length >= MOST_FIRES) this.#end(0);
    const lamp = lamps.add({ position: [middle.x, middle.y + 1.7, middle.z], colour: '#ff8a3c', candela: GLOW, range: 13, angle: 1.45, shadows: false });
    this.#fires.push({ at: middle, def, source, spots, sound: sounds.play('fire', { at: middle }), lamp, age: 0, bite: 0, due: 0 });
    sounds.play('fire-catch', { at: middle });
    events.emit('crime', { type: 'explosion', offender: source, victim: null, position: middle });
    for (let i = 0; i < 26; i++) this.#effects.flame(this.#point.copy(spots[i % spots.length] ?? middle).addScaledVector(UP, this.#random() * 0.6), 2.2);
  }

  #end(i: number): void {
    const [fire] = this.#fires.splice(i, 1);
    if (!fire) return;
    fire.sound.stop(1.2);
    lamps.remove(fire.lamp);
  }

  #burn({ at, def, source, age }: Fire): void {
    const { physics } = this.#world;
    this.#caught.length = 0;
    this.#pool.radius = def.radius * Math.min(1, 0.6 + age);
    physics.intersectionsWithShape(this.#point.copy(at).addScaledVector(UP, 0.7), UPRIGHT, this.#pool, this.#catch, undefined, BURNS);
    for (const collider of this.#caught) {
      if (!collider.isValid()) continue;
      // Loose things on the ground do not burn, and do not fly off either.
      if (inLayer(collider, 'projectiles')) continue;
      this.#point.copy(collider.translation());
      this.#ballistics.harm.apply(collider, def.damage * BITE, 'fire', source, this.#point, UP, 0);
    }
  }

  update(dt: number): void {
    for (const { at, speed, picture } of this.#bottles) {
      if (!picture) continue;
      picture.position.copy(at);
      picture.rotation.set(picture.rotation.x - dt * 13, Math.atan2(-speed.x, -speed.z), 0, 'YXZ');
      this.#effects.flame(at, 0.1, 0.22);
    }
    for (const fire of this.#fires) {
      const { spots, def, age } = fire;
      const left = Math.min(1, (def.seconds - age) / 2.5);
      if (dt > 0) fire.lamp.candela = GLOW * left * (0.75 + this.#random() * 0.45);
      fire.due += dt * 85 * left;
      while (fire.due >= 1) {
        fire.due--;
        const spot = spots[Math.floor(this.#random() * spots.length)];
        if (!spot) continue;
        this.#point.set(spot.x + (this.#random() - 0.5) * 0.7, spot.y + 0.08, spot.z + (this.#random() - 0.5) * 0.7);
        this.#effects.flame(this.#point, 0.6 + left, 1.3);
        if (this.#random() < 0.16) this.#effects.smoke(this.#point.addScaledVector(UP, 1.1));
      }
    }
  }

  dispose(): void {
    for (const { picture } of this.#bottles) picture?.removeFromParent();
    while (this.#fires.length > 0) this.#end(0);
    this.#bottles.length = 0;
  }
}
