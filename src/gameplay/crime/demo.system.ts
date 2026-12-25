import { Vector3 } from 'three/webgpu';
import type { EntityId, System, Vec3, World } from '../../engine/contracts.ts';
import type { WantedLevel } from '../../engine/events.ts';
import { queryGroups } from '../../engine/layers.ts';
import { people, type Person } from '../../engine/people.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import { type Officer, police } from '../../engine/police.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';

/** Where they stand at first, in metres from the player, and which way they look, in radians to the left of north. */
const POSTS = [{ x: 7, z: 5, heading: 1.2 }, { x: -9, z: 9, heading: -0.9 }] as const;
const EYES = 1.6;
const RANGE = 60;
const RUN = 4.6;
/** Metres a second gained in a second. */
const PUSH = 7;
/** How close they come. */
const ARM = 1.5;
/** Radians a second. */
const TURN = 5;
const WALLS = queryGroups('static');
const DOWN = { x: 0, y: -1, z: 0 };
const hit = new CastHit();
const [from, way, velocity] = [new Vector3(), new Vector3(), new Vector3()];

/** Stands about, and runs straight at the player when they are wanted. The real police are #36. */
class Constable implements Officer {
  readonly onFoot = true;
  readonly #world: World;
  readonly #person: Person;
  readonly #feet = new Vector3();
  readonly #leave: () => void;
  #heading: number;
  #speed = 0;

  constructor(world: World, seed: number, at: Readonly<Vec3>, heading: number) {
    this.#world = world;
    this.#heading = heading;
    this.#person = people.create({ seed, role: 'police' });
    this.#feet.copy(at);
    this.#person.place(at, heading);
    this.#person.solid = true;
    this.#person.onRelease = ({ feet, heading: turned }) => {
      this.#feet.copy(feet);
      this.#heading = turned;
      this.#speed = 0;
    };
    this.#leave = police.join(this);
  }

  get entity(): EntityId {
    return this.#person.entity;
  }

  get position(): Readonly<Vec3> {
    return this.#person.position;
  }

  get awake(): boolean {
    return !this.#person.held && (this.#world.get(this.entity, 'damageable')?.health ?? 0) > 0;
  }

  sees(place: Readonly<Vec3>): boolean {
    way.copy(place).sub(from.copy(this.#feet).setY(this.#feet.y + EYES));
    const far = way.length();
    if (far > RANGE) return false;
    // Not behind their back.
    if (far > 3 && -way.x * Math.sin(this.#heading) - way.z * Math.cos(this.#heading) < -0.2 * far) return false;
    return far < 0.3 || !castRay(this.#world.physics, from, way.divideScalar(far), far - 0.25, WALLS, hit);
  }

  fixedUpdate(dt: number): void {
    if (!this.awake) return;
    const target = this.#world.get(this.#world.player, 'transform')?.position;
    const chases = police.seen && target !== undefined;
    let goal = 0;
    if (chases) {
      const [dx, dz] = [target.x - this.#feet.x, target.z - this.#feet.z];
      const wanted = Math.atan2(-dx, -dz);
      const turn = Math.atan2(Math.sin(wanted - this.#heading), Math.cos(wanted - this.#heading));
      this.#heading += Math.sign(turn) * Math.min(Math.abs(turn), TURN * dt);
      const far = Math.hypot(dx, dz);
      // Slows down in time to stop there, and to turn.
      if (Math.abs(turn) < 1) goal = Math.min(RUN, Math.sqrt(2 * PUSH * 0.6 * Math.max(0, far - ARM)));
    }
    this.#speed += Math.sign(goal - this.#speed) * Math.min(Math.abs(goal - this.#speed), PUSH * dt);
    velocity.set(-Math.sin(this.#heading) * this.#speed, 0, -Math.cos(this.#heading) * this.#speed);
    from.copy(this.#feet).setY(this.#feet.y + 0.9);
    // Stops at walls. These two do not know their way round anything.
    if (this.#speed > 0.1 && castRay(this.#world.physics, from, way.copy(velocity).normalize(), 0.5, WALLS, hit)) {
      this.#speed = 0;
      velocity.set(0, 0, 0);
    }
    this.#feet.addScaledVector(velocity, dt);
    from.copy(this.#feet).setY(this.#feet.y + 0.9);
    if (castRay(this.#world.physics, from, DOWN, 3, WALLS, hit)) this.#feet.y = hit.point.y;
    this.#person.move(this.#feet, this.#heading, velocity);
  }

  dispose(): void {
    this.#leave();
    this.#person.dispose();
  }
}

/** Two constables beside the player, or some stars, to try the rules before there are police. Never in the normal game. */
class Demo implements System {
  readonly #officers: boolean;
  readonly #level: WantedLevel;
  readonly #constables: Constable[] = [];
  #world: World | undefined;
  #start: Vector3 | undefined;
  /** Seconds since the player stood on the ground. */
  #time = 0;

  constructor(officers: boolean, level: WantedLevel) {
    this.#officers = officers;
    this.#level = level;
  }

  init(world: World): void {
    this.#world = world;
  }

  fixedUpdate(dt: number): void {
    const world = this.#world;
    const at = world?.get(world.player, 'transform')?.position;
    if (!world || !at) return;
    if (!this.#start) {
      from.set(at.x, at.y + 0.5, at.z);
      this.#time = castRay(world.physics, from, DOWN, 0.8, WALLS, hit) ? this.#time + dt : 0;
      if (this.#time < 1 || !people.ready) return;
      this.#start = new Vector3().copy(at);
      police.raise(this.#level);
    }
    const post = this.#officers ? POSTS[this.#constables.length] : undefined;
    // One a step, because each takes a while to dress.
    if (post) {
      from.set(this.#start.x + post.x, this.#start.y + 3, this.#start.z + post.z);
      if (castRay(world.physics, from, DOWN, 8, WALLS, hit)) this.#constables.push(new Constable(world, 40 + this.#constables.length, hit.point, post.heading));
    }
    for (const constable of this.#constables) constable.fixedUpdate(dt);
  }

  dispose(): void {
    for (const constable of this.#constables) constable.dispose();
  }
}

// The tests load every system without a page.
if (typeof window !== 'undefined') {
  const asked = new URLSearchParams(window.location.search);
  const level = Math.min(6, Math.max(0, Math.floor(Number(asked.get('wanted')) || 0))) as WantedLevel;
  if (asked.has('police-demo') || level > 0) systems.register({ id: 'gameplay/crime-demo', order: SystemOrder.ai, create: () => new Demo(asked.has('police-demo'), level) });
}
