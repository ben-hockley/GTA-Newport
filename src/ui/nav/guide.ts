/** The player's waypoint and the way to it. Shared by the minimap and the pause map. */
import type { Point } from '../map/city.ts';
import { findRoute, type Route } from './route.ts';

/** Further from the route than this, the player has left it. */
const OFF_ROUTE = 35;
const ARRIVED = 20;
/** Seconds between new routes while the player is off the old one. */
const PATIENCE = 1;
/** How many segments ahead to look for the player. */
const LOOK_AHEAD = 4;

export class Guide {
  #waypoint: Point | undefined;
  #route: Route | undefined;
  /** The point of the route that the player is heading for. */
  #next = 1;
  #sinceRoute = 0;
  /** Changes whenever `waypoint`, `route` or `next` does. */
  version = 0;
  /** Where the route starts now: the player's place on it. */
  x = 0;
  z = 0;
  /** Metres left to drive. */
  distance = 0;

  get waypoint(): Point | undefined {
    return this.#waypoint;
  }

  get route(): Route | undefined {
    return this.#route;
  }

  get next(): number {
    return this.#next;
  }

  /** `x` and `z` are the player's. */
  setWaypoint(waypoint: Point, x: number, z: number): void {
    this.#waypoint = waypoint;
    this.#plan(x, z);
  }

  clear(): void {
    this.#waypoint = undefined;
    this.#route = undefined;
    this.version++;
  }

  /** Follows the player. Returns true on arrival, when the waypoint goes. */
  update(x: number, z: number, dt: number): boolean {
    const waypoint = this.#waypoint;
    if (!waypoint) return false;
    if (Math.hypot(waypoint[0] - x, waypoint[1] - z) < ARRIVED) {
      this.clear();
      return true;
    }
    this.#sinceRoute += dt;
    const away = this.#follow(x, z);
    // The end of the route can be some way from a waypoint that is not on a street.
    if (this.distance < ARRIVED && away < ARRIVED) {
      this.clear();
      return true;
    }
    if (away > OFF_ROUTE && this.#sinceRoute > PATIENCE) this.#plan(x, z);
    return false;
  }

  #plan(x: number, z: number): void {
    this.#route = findRoute(x, z, ...(this.#waypoint ?? [x, z]));
    this.#next = 1;
    this.#sinceRoute = 0;
    this.version++;
    this.#follow(x, z);
  }

  /** Moves along the route to the player. Returns how far away the player is from it. */
  #follow(x: number, z: number): number {
    const route = this.#route;
    if (!route) return 0;
    const { points, remaining } = route;
    let closest = Infinity;
    let next = this.#next;
    const last = Math.min(points.length - 1, this.#next + LOOK_AHEAD);
    for (let i = this.#next; i <= last; i++) {
      const a = points[i - 1];
      const b = points[i];
      if (!a || !b) continue;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const square = dx * dx + dz * dz;
      const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (square || 1)));
      const px = a[0] + t * dx;
      const pz = a[1] + t * dz;
      const away = Math.hypot(x - px, z - pz);
      if (away >= closest) continue;
      closest = away;
      next = i;
      this.x = px;
      this.z = pz;
      this.distance = (1 - t) * Math.sqrt(square) + (remaining[i] ?? 0);
    }
    if (next !== this.#next) {
      this.#next = next;
      this.version++;
    }
    return closest;
  }
}
