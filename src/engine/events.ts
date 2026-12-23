/**
 * The typed event bus, which is how feature folders tell each other that something happened.
 *
 * Changing this file needs a pull request labelled `contract-change`. See AGENTS.md.
 */
import type {
  DamageHit,
  DamageType,
  EntityId,
  SeatIndex,
  StreamedChunk,
  Vec3,
} from './contracts.ts';

export type CrimeType =
  | 'assault'
  | 'murder'
  | 'shooting'
  | 'explosion'
  | 'vehicleTheft'
  | 'hitAndRun'
  | 'propertyDamage'
  | 'robbery';

export type WantedLevel = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type Weather =
  | 'clear'
  | 'brokenCloud'
  | 'overcast'
  | 'drizzle'
  | 'heavyRain'
  | 'fog'
  | 'storm';

/**
 * Every event and its payload.
 *
 * `wantedChanged`, `searchAreaChanged`, `weaponChanged`, `moneyChanged`, `timeChanged` and
 * `weatherChanged` describe a current value.
 * Their emitters also send them once in their first update, so that every system gets the starting
 * value after subscribing in `init`.
 */
export interface GameEvents {
  shotFired: {
    shooter: EntityId;
    /** Id from `data/weapons.json`. */
    weapon: string;
    origin: Readonly<Vec3>;
    /** Unit vector. */
    direction: Readonly<Vec3>;
    /** How far away it can be heard, in metres. */
    audibleRadius: number;
  };
  /** Something was hurt. Emitted by `Damageable.applyDamage` only. */
  damage: {
    target: EntityId;
    hit: Readonly<DamageHit>;
    /** Health actually lost, after armour. */
    healthLost: number;
  };
  /** A character died or a vehicle was destroyed. Emitted by `Damageable.applyDamage` only. */
  death: {
    entity: EntityId;
    /** Who is to blame, or null if nobody is. */
    killer: EntityId | null;
    cause: DamageType;
    position: Readonly<Vec3>;
  };
  /** A crime took place, seen or not. The wanted system decides whether anyone noticed. */
  crime: {
    type: CrimeType;
    offender: EntityId;
    victim: EntityId | null;
    position: Readonly<Vec3>;
  };
  wantedChanged: { level: WantedLevel; previous: WantedLevel };
  /** The circle that the police search, shown on the map. Null when they are not searching. */
  searchAreaChanged: { area: { readonly centre: Readonly<Vec3>; readonly radius: number } | null };
  /** The player changed weapon, fired or reloaded. */
  weaponChanged: {
    /** Id from `data/weapons.json`. */
    weapon: string;
    /** Shown to the player. */
    name: string;
    /** Rounds in the weapon, or null if it uses none. */
    loaded: number | null;
    /** Rounds carried besides, or null if it uses none. */
    spare: number | null;
  };
  /** Someone the player can hear says something. Shown if subtitles are on. */
  subtitle: {
    /** Empty if unknown. */
    speaker: string;
    text: string;
    seconds: number;
  };
  /** The occupant is seated. */
  vehicleEntered: { vehicle: EntityId; occupant: EntityId; seat: SeatIndex };
  /** The occupant has left the seat, on foot, by bailing out or by being pulled out. */
  vehicleExited: { vehicle: EntityId; occupant: EntityId; seat: SeatIndex };
  /** Emit this to cause an explosion. The explosion module applies the damage, force and effects. */
  explosion: {
    position: Readonly<Vec3>;
    /** Nothing beyond this distance is affected, in metres. */
    radius: number;
    /** Health points at the centre, falling to 0 at `radius`. */
    damage: number;
    /** Who is to blame, or null if nobody is. */
    source: EntityId | null;
  };
  /** Whole pounds. Never negative. */
  moneyChanged: { balance: number; previous: number };
  /** The chunk's colliders and navigation data are ready. */
  chunkLoaded: { chunk: StreamedChunk };
  /** The chunk is about to go. Let go of anything that stands on it. */
  chunkUnloaded: { chunk: StreamedChunk };
  /** Sent every in-game minute, and at once when the time jumps. */
  timeChanged: {
    /** 0 up to but not including 24, for example 17.5 for 17:30. */
    hours: number;
    /** Days since the game began, from 0. */
    day: number;
  };
  /** Sent when the weather turns, and while the values below are still moving. */
  weatherChanged: {
    /** The current weather, or the one being blended to. */
    weather: Weather;
    /** 0 dry to 1 soaked. Falls slowly after rain. */
    wetness: number;
    /** Multiplies tyre grip. 1 is a dry road. */
    roadGrip: number;
    /** How far drivers and pedestrians can see, in metres. */
    visibility: number;
  };
}

export type EventName = keyof GameEvents;

/**
 * Handlers must not change the payload or keep it after they return: emitters may reuse the object.
 * Copy what you need.
 */
export type EventHandler<K extends EventName> = (payload: Readonly<GameEvents[K]>) => void;

interface Subscription {
  readonly handler: (payload: never) => void;
  active: boolean;
}

export class EventBus {
  // Arrays are replaced, never changed, so handlers can subscribe and unsubscribe during an emit.
  readonly #subscriptions = new Map<EventName, readonly Subscription[]>();

  /** Subscribes. Returns a function that unsubscribes; call it in `System.dispose`. */
  on<K extends EventName>(name: K, handler: EventHandler<K>): () => void {
    const subscription: Subscription = { handler, active: true };
    this.#subscriptions.set(name, [...(this.#subscriptions.get(name) ?? []), subscription]);
    return () => {
      subscription.active = false;
      const others = (this.#subscriptions.get(name) ?? []).filter((s) => s !== subscription);
      this.#subscriptions.set(name, others);
    };
  }

  /**
   * Calls every handler now, in the order they subscribed, and returns when all have finished.
   * Handlers added during the call wait for the next one. Allocates nothing.
   */
  emit<K extends EventName>(name: K, payload: Readonly<GameEvents[K]>): void {
    const subscriptions = this.#subscriptions.get(name);
    if (!subscriptions) return;
    for (const subscription of subscriptions) {
      // `on` only stores handlers under the event they accept.
      if (subscription.active) (subscription.handler as EventHandler<K>)(payload);
    }
  }
}
