import { type Area, distanceToArea } from './grid.ts';

/** Moving further than this in one frame, in metres, is a jump to another place and not travel. */
const JUMP = 40;
/** Seconds over which speed is averaged, so that one odd frame does not matter. */
const SMOOTHING = 0.3;
/** How many seconds of travel to load ahead of. */
export const LOOKAHEAD = 3;
const LOOKS = 3;

/** Something to load around: where it is, and where it will be soon. */
export class Focus {
  x = 0;
  z = 0;
  /** Metres per second. */
  vx = 0;
  vz = 0;
  #placed = false;

  get speed(): number {
    return Math.sqrt(this.vx * this.vx + this.vz * this.vz);
  }

  /** Returns true if it jumped. `dt` is in seconds; 0 leaves the speed alone. */
  move(x: number, z: number, dt: number): boolean {
    const [dx, dz] = [x - this.x, z - this.z];
    this.x = x;
    this.z = z;
    const jumped = !this.#placed || Math.hypot(dx, dz) > JUMP;
    this.#placed = true;
    if (jumped) {
      this.vx = 0;
      this.vz = 0;
    } else if (dt > 0) {
      const share = 1 - Math.exp(-dt / SMOOTHING);
      this.vx += (dx / dt - this.vx) * share;
      this.vz += (dz / dt - this.vz) * share;
    }
    return jumped;
  }

  /** How near an area it is, or will be within `seconds`. */
  nearest(area: Area, seconds = LOOKAHEAD): number {
    let nearest = distanceToArea(area, this.x, this.z);
    for (let i = 1; i <= LOOKS; i++) {
      const t = (seconds * i) / LOOKS;
      nearest = Math.min(nearest, distanceToArea(area, this.x + this.vx * t, this.z + this.vz * t));
    }
    return nearest;
  }

  /** For deciding what comes first: like the distance, but what lies ahead counts as nearer than what lies behind. */
  urgency(area: Area): number {
    return (distanceToArea(area, this.x, this.z) + distanceToArea(area, this.x + this.vx * 2, this.z + this.vz * 2)) / 2;
  }
}
