/**
 * What there is to see, hear and be afraid of. Pedestrians and the police share it.
 *
 *     perception.notice((danger) => …);                  // Something has just happened.
 *     perception.sees(eye, heading, target);             // Casts a ray, so ask now and then.
 *     perception.watch({ entity, eye, heading, awake }); // This one can be a witness from now on.
 */
import { Vector3 } from 'three/webgpu';
import type { EntityId, Vec3, World } from '../../engine/contracts.ts';
import type { CrimeType, GameEvents } from '../../engine/events.ts';
import { queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import { inView, sightRange } from './senses.ts';

/** From the worst to the least. */
export type DangerKind = 'explosion' | 'gunfire' | 'body' | 'fight' | 'theft';

export interface Danger {
  readonly kind: DangerKind;
  readonly position: Vector3;
  /** Metres within which it can be heard. Nobody hears `body` and `theft`. */
  readonly loud: number;
  /** Who did it, or null if nobody is known. */
  readonly source: EntityId | null;
  /** Whom it was done to. */
  readonly victim: EntityId | null;
  /** The crime that it is, if it is one. */
  readonly crime: CrimeType | undefined;
  /** The perception's clock when it last happened. */
  at: number;
}

export interface Watcher {
  readonly entity: EntityId;
  /** Where their feet are. */
  readonly position: Readonly<Vec3>;
  readonly heading: number;
  /** Whether they are in a state to notice anything. */
  readonly awake: boolean;
}

/** Metres above the feet. */
const EYES = 1.6;
/** Seconds that a place stays frightening. */
const REMEMBER = 45;
/** Of the same kind and closer together than this, dangers are one and the same. */
const SAME = { metres: 12, seconds: 20 } as const;
const WALLS = queryGroups('static');

const CRIMES: Readonly<Partial<Record<CrimeType, { kind: DangerKind; loud: number }>>> = {
  assault: { kind: 'fight', loud: 16 },
  robbery: { kind: 'fight', loud: 20 },
  murder: { kind: 'body', loud: 0 },
  hitAndRun: { kind: 'body', loud: 28 },
  vehicleTheft: { kind: 'theft', loud: 0 },
};

export class Perception {
  /** Seconds since the start. */
  seconds = 0;
  /** What has happened lately. */
  readonly dangers: Danger[] = [];
  readonly #watchers = new Set<Watcher>();
  #handlers: readonly ((danger: Readonly<Danger>) => void)[] = [];
  #world: World | undefined;
  #hour = 12;
  #visibility = 1000;
  readonly #hit = new CastHit();
  readonly #from = new Vector3();
  readonly #way = new Vector3();

  /** Called by the system. Returns a function that ends it. */
  start(world: World): () => void {
    this.#world = world;
    const stops = [
      world.events.on('shotFired', (event) => { this.#heard('gunfire', event.origin, event.audibleRadius, event.shooter, null, 'shooting'); }),
      world.events.on('explosion', ({ position, radius, source }) => { this.#heard('explosion', position, 60 + radius * 14, source, null, 'explosion'); }),
      world.events.on('crime', (event) => { this.#crime(event); }),
      world.events.on('death', ({ entity, killer, position }) => {
        // Vehicles die too.
        if (!world.get(entity, 'drivable')) this.#heard('body', position, 0, killer, entity, killer === null ? undefined : 'murder');
      }),
      world.events.on('timeChanged', ({ hours }) => { this.#hour = hours; }),
      world.events.on('weatherChanged', ({ visibility }) => { this.#visibility = visibility; }),
    ];
    return () => {
      for (const stop of stops) stop();
      this.#world = undefined;
      this.dangers.length = 0;
      this.#watchers.clear();
      this.#handlers = [];
    };
  }

  #crime({ type, offender, victim, position }: Readonly<GameEvents['crime']>): void {
    const what = CRIMES[type];
    if (what) this.#heard(what.kind, position, what.loud, offender, victim, type);
  }

  #heard(kind: DangerKind, position: Readonly<Vec3>, loud: number, source: EntityId | null, victim: EntityId | null, crime: CrimeType | undefined): void {
    let danger = this.dangers.find((each) => each.kind === kind && each.source === source && this.seconds - each.at < SAME.seconds && each.position.distanceTo(position) < SAME.metres);
    if (danger) {
      danger.position.copy(position);
      danger.at = this.seconds;
    } else {
      danger = { kind, position: new Vector3().copy(position), loud, source, victim, crime, at: this.seconds };
      this.dangers.push(danger);
    }
    for (const handler of this.#handlers) handler(danger);
  }

  step(dt: number): void {
    this.seconds += dt;
    for (let i = this.dangers.length - 1; i >= 0; i--) if (this.seconds - (this.dangers[i]?.at ?? 0) > REMEMBER) this.dangers.splice(i, 1);
  }

  /** Calls back at once for everything that happens. The same danger comes again while it goes on. Returns a function that stops it. */
  notice(handler: (danger: Readonly<Danger>) => void): () => void {
    this.#handlers = [...this.#handlers, handler];
    return () => {
      this.#handlers = this.#handlers.filter((each) => each !== handler);
    };
  }

  /** Metres that people see at this hour and in this weather. */
  get range(): number {
    return sightRange(this.#hour, this.#visibility);
  }

  /** Whether someone whose feet are at `feet` sees a place. */
  sees(feet: Readonly<Vec3>, heading: number, target: Readonly<Vec3>, range = this.range): boolean {
    const from = this.#from.copy(feet);
    from.y += EYES;
    return inView(from, heading, target, range) && this.#clear(from, target);
  }

  /** Whether nothing solid is between two places. */
  clear(from: Readonly<Vec3>, to: Readonly<Vec3>): boolean {
    return this.#clear(this.#from.copy(from), to);
  }

  #clear(from: Vector3, to: Readonly<Vec3>): boolean {
    const world = this.#world;
    if (!world) return false;
    const way = this.#way.copy(to).sub(from);
    const far = way.length();
    return far < 0.3 || !castRay(world.physics, from, way.divideScalar(far), far - 0.25, WALLS, this.#hit);
  }

  /** Whether someone hears it. */
  hears(feet: Readonly<Vec3>, { position, loud }: Readonly<Danger>): boolean {
    return position.distanceToSquared(feet) < loud * loud;
  }

  /** Adds someone who can be a witness. Returns a function that removes them. */
  watch(watcher: Watcher): () => void {
    this.#watchers.add(watcher);
    return () => {
      this.#watchers.delete(watcher);
    };
  }

  /** For `src/engine/witnesses.ts`. */
  see(position: Readonly<Vec3>, except?: EntityId): number {
    let count = 0;
    // At the height of a person's chest, not at the ground.
    const target = { x: position.x, y: position.y + 1, z: position.z };
    for (const { entity, position: feet, heading, awake } of this.#watchers) if (awake && entity !== except && this.sees(feet, heading, target)) count++;
    return count;
  }
}

export const perception = new Perception();
