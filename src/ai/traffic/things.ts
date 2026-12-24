/** Everything on the roads that does not keep to a lane: the player, people, parked cars, wrecks and cars that swerve. */
import type { EntityId } from '../../engine/contracts.ts';

export type ThingKind = 'person' | 'vehicle' | 'player';

export interface Thing {
  entity: EntityId | null;
  kind: ThingKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  /** Half its length and width, and which way its length points. */
  long: number;
  wide: number;
  fx: number;
  fz: number;
  /** Seconds for which it has not moved. */
  still: number;
}

const create = (): Thing => ({ entity: null, kind: 'vehicle', x: 0, y: 0, z: 0, vx: 0, vz: 0, long: 0, wide: 0, fx: 0, fz: -1, still: 0 });

/** The list is written again and again without making new objects. */
export class Things {
  readonly list: Thing[] = [];
  count = 0;
  readonly #stood = new Map<EntityId, { seconds: number; seen: number }>();
  #turn = 0;

  begin(): void {
    this.count = 0;
    this.#turn++;
  }

  /** `dt` is the time since the last turn. */
  add(entity: EntityId | null, kind: ThingKind, at: Readonly<{ x: number; y: number; z: number }>, vx: number, vz: number, long: number, wide: number, fx: number, fz: number, dt: number): void {
    let thing = this.list[this.count];
    if (!thing) {
      thing = create();
      this.list.push(thing);
    }
    this.count++;
    thing.entity = entity;
    thing.kind = kind;
    thing.x = at.x;
    thing.y = at.y;
    thing.z = at.z;
    thing.vx = vx;
    thing.vz = vz;
    thing.long = long;
    thing.wide = wide;
    const size = Math.hypot(fx, fz) || 1;
    thing.fx = fx / size;
    thing.fz = fz / size;
    thing.still = 0;
    if (entity === null) return;
    let stood = this.#stood.get(entity);
    if (!stood) {
      stood = { seconds: 0, seen: 0 };
      this.#stood.set(entity, stood);
    }
    stood.seconds = Math.hypot(vx, vz) < 0.4 ? stood.seconds + dt : 0;
    stood.seen = this.#turn;
    thing.still = stood.seconds;
  }

  end(): void {
    if (this.#turn % 200 === 0) for (const [entity, { seen }] of this.#stood) if (seen !== this.#turn) this.#stood.delete(entity);
  }
}
