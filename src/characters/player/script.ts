/** Short movements along a path that was checked before: over a wall, on to a ledge, and off and on to ladders. */
import { MathUtils, Vector3 } from 'three/webgpu';

export type ScriptKind = 'vault' | 'climb' | 'ladderTop' | 'ladderDown';

/** Metres that a mantling person's hips clip is below the ledge that the hands are on. From the `vault` clip. */
export const HANDS_ABOVE = 1.05;

/** Seconds that a climb takes to rise a metre, on top of the time to get over the edge. */
const RISING = 0.34;
const OVER = 0.62;
const VAULT = 0.74;
const LADDER = 0.8;

const share = (time: number, from: number, to: number): number => MathUtils.clamp((time - from) / Math.max(1e-6, to - from), 0, 1);
const soft = (t: number): number => t * t * (3 - 2 * t);

export class Script {
  kind: ScriptKind = 'vault';
  time = 0;
  duration = 0;
  readonly from = new Vector3();
  readonly to = new Vector3();
  /** Height of the edge. */
  top = 0;
  fromHeading = 0;
  toHeading = 0;
  /** Only room to crouch at the end. */
  low = false;
  /** Seconds after which a climber has risen far enough for the hands to be on the edge. */
  rise = 0;

  begin(kind: ScriptKind, from: Vector3, to: Vector3, top: number, fromHeading: number, toHeading: number, low = false): void {
    this.kind = kind;
    this.time = 0;
    this.from.copy(from);
    this.to.copy(to);
    this.top = top;
    this.fromHeading = fromHeading;
    this.toHeading = fromHeading + Math.atan2(Math.sin(toHeading - fromHeading), Math.cos(toHeading - fromHeading));
    this.low = low;
    this.rise = Math.max(0, top - HANDS_ABOVE - from.y) * RISING;
    this.duration = kind === 'vault' ? VAULT : kind === 'climb' ? this.rise + OVER : LADDER;
  }

  get done(): boolean {
    return this.time >= this.duration - 1e-6;
  }

  get heading(): number {
    return MathUtils.lerp(this.fromHeading, this.toHeading, soft(share(this.time, 0, Math.min(0.25, this.duration))));
  }

  /** Where the feet are. */
  place(out: Vector3): Vector3 {
    const { from, to, top, time, duration } = this;
    if (this.kind === 'vault') {
      const t = time / duration;
      out.lerpVectors(from, to, t);
      // Over the wall, while the drawing keeps the hips level.
      const hump = Math.max(0, top - Math.max(from.y, to.y));
      out.y = MathUtils.lerp(from.y, to.y, soft(share(t, 0.35, 1))) + hump * Math.sin(Math.PI * t) ** 0.7;
      return out;
    }
    if (this.kind === 'climb') {
      const over = soft(share(time, this.rise + OVER * 0.15, duration));
      out.lerpVectors(from, to, over);
      out.y = MathUtils.lerp(from.y, to.y, soft(share(time, 0, this.rise + OVER * 0.75)));
      return out;
    }
    // Up first and then across; the other way round on the way down.
    const up = this.kind === 'ladderTop';
    const across = soft(up ? share(time, duration * 0.3, duration) : share(time, 0, duration * 0.7));
    const rise = soft(up ? share(time, 0, duration * 0.65) : share(time, duration * 0.35, duration));
    out.lerpVectors(from, to, across);
    out.y = MathUtils.lerp(from.y, to.y, rise);
    return out;
  }

  /** Height at which the person is drawn, for the clip that goes with it. */
  drawnHeight(): number {
    const { from, to, top, time, duration } = this;
    if (this.kind === 'vault') {
      const t = time / duration;
      // The clip vaults something about a metre high.
      return MathUtils.lerp(from.y, to.y, soft(share(t, 0.5, 1))) + (top - Math.max(from.y, to.y) - HANDS_ABOVE) * 0.7 * Math.sin(Math.PI * t);
    }
    if (this.kind === 'climb') {
      const hands = top - HANDS_ABOVE;
      if (time < this.rise) return MathUtils.lerp(from.y, hands, soft(time / this.rise));
      const t = (time - this.rise) / OVER;
      if (t < 0.5) return MathUtils.lerp(Math.max(from.y, hands), hands, soft(t * 2));
      return MathUtils.lerp(hands, to.y, soft(share(t, 0.5, 1)));
    }
    return this.place(work).y;
  }
}
const work = new Vector3();
