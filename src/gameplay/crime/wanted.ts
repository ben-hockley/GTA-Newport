/** How much the police want the player, and where they look. Knows nothing of the world around it. */
import type { Vec3 } from '../../engine/contracts.ts';
import type { WantedLevel } from '../../engine/events.ts';
import type { Offence, SearchArea } from '../../engine/police.ts';
import { DISGUISED, FORGET, HIDE, levelOf, LEVELS, OFFENCES } from './rules.ts';

/** Seconds after a look for which the police still know where the player is. Officers look about four times a second. */
const SIGHT = 0.8;

export class Wanted {
  readonly #centre = { x: 0, y: 0, z: 0 };
  readonly #area = { centre: this.#centre, radius: 0 };
  #points = 0;
  #level: WantedLevel = 0;
  /** Seconds since an officer saw the player. */
  #unseen = Infinity;
  #outside = false;
  /** Seconds outside the area, and hidden inside it. */
  #away = 0;
  #hidden = 0;

  get level(): WantedLevel {
    return this.#level;
  }

  get points(): number {
    return this.#points;
  }

  get unseen(): number {
    return this.#unseen;
  }

  get seen(): boolean {
    return this.#level > 0 && this.#unseen < SIGHT;
  }

  get escaping(): boolean {
    return this.#level > 0 && this.#outside && !this.seen;
  }

  get area(): SearchArea | undefined {
    return this.#level > 0 ? this.#area : undefined;
  }

  /** The police know of an offence that took place `ago` seconds ago. */
  add(offence: Offence, onOfficer: boolean, position: Readonly<Vec3>, ago = 0): void {
    const { points, most, officer } = OFFENCES[offence];
    // No offence goes above its own most, and none takes stars away.
    const cap = (LEVELS[most + 1]?.points ?? Infinity) - 1;
    const least = onOfficer && officer ? LEVELS[officer].points : 0;
    this.#set(Math.max(this.#points, least, Math.min(this.#points + points, cap)), position, ago);
  }

  raise(level: WantedLevel, position: Readonly<Vec3>): void {
    if (level > 0) this.#set(Math.max(this.#points, LEVELS[level].points), position, 0);
  }

  #set(points: number, position: Readonly<Vec3>, ago: number): void {
    const before = this.#level;
    this.#points = points;
    this.#level = levelOf(points);
    if (this.#level === 0) return;
    this.#area.radius = LEVELS[this.#level].radius;
    this.#away = this.#hidden = 0;
    // An officer may have seen them somewhere else since.
    if (before === 0 || ago <= this.#unseen) this.#place(position);
  }

  /** An officer sees the player there now. */
  spot(position: Readonly<Vec3>): void {
    if (this.#level === 0) return;
    this.#unseen = this.#away = this.#hidden = 0;
    this.#place(position);
  }

  #place({ x, y, z }: Readonly<Vec3>): void {
    this.#centre.x = x;
    this.#centre.y = y;
    this.#centre.z = z;
  }

  /** `disguised` is in a vehicle that the police do not know. */
  step(dt: number, { x, z }: Readonly<Vec3>, disguised: boolean): void {
    this.#unseen += dt;
    if (this.#level === 0) {
      this.#points = Math.max(0, this.#points - FORGET * dt);
      return;
    }
    this.#outside = Math.hypot(x - this.#centre.x, z - this.#centre.z) > this.#area.radius;
    if (this.seen) return;
    if (this.#outside) {
      this.#away += dt * (disguised ? DISGUISED : 1);
      if (this.#away >= LEVELS[this.#level].escape) this.clear();
      return;
    }
    this.#away = 0;
    this.#hidden += dt;
    if (this.#hidden >= HIDE) this.#cool();
  }

  /** One star less, and a smaller area. */
  #cool(): void {
    this.#hidden = 0;
    this.#points = LEVELS[this.#level - 1]?.points ?? 0;
    this.#level = levelOf(this.#points);
    if (this.#level === 0) this.clear();
    else this.#area.radius = LEVELS[this.#level].radius;
  }

  clear(): void {
    this.#points = this.#away = this.#hidden = 0;
    this.#level = 0;
    this.#outside = false;
    this.#unseen = Infinity;
  }
}
