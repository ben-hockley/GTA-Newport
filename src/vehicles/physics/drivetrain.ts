import type { EngineState } from '../../engine/vehicles.ts';
import type { Handling } from './handling.ts';

const RPM = 60 / (2 * Math.PI);
/** Seconds after a change of gear before the next, so that it does not hunt. */
const SETTLE = 0.5;

/** Torque at full throttle, between the points of the curve. */
export function engineTorque(curve: Handling['engine']['torque'], rpm: number): number {
  let [lowRpm, low] = curve[0] ?? [0, 0];
  if (rpm <= lowRpm) return low;
  for (let i = 1; i < curve.length; i++) {
    const point = curve[i];
    if (!point) break;
    if (rpm <= point[0]) return low + ((point[1] - low) * (rpm - lowRpm)) / (point[0] - lowRpm);
    [lowRpm, low] = point;
  }
  return low;
}

/** Engine, clutch and automatic gearbox. */
export class Drivetrain implements EngineState {
  rpm: number;
  load = 0;
  gear = 1;
  #handling: Handling;
  /** Time left without drive. */
  #shift = 0;
  #sinceShift = SETTLE;

  constructor(handling: Handling) {
    this.#handling = handling;
    this.rpm = handling.engine.idle;
  }

  retune(handling: Handling): void {
    this.#handling = handling;
    this.gear = Math.min(this.gear, handling.gearbox.gears.length);
  }

  get redline(): number {
    return this.#handling.engine.redline;
  }

  get shifting(): boolean {
    return this.#shift > 0;
  }

  /** Turns of the engine for one of the wheels. Negative in reverse. */
  get ratio(): number {
    const { gears, reverse, final } = this.#handling.gearbox;
    return (this.gear < 0 ? -reverse : (gears[this.gear - 1] ?? 1)) * final;
  }

  /** What the engine adds to the inertia of the driven wheels together. */
  get inertia(): number {
    return this.shifting ? 0 : this.#handling.engine.inertia * this.ratio ** 2;
  }

  /** Chooses the gear for a speed at once, for a vehicle that is already moving. */
  match(wheelSpeed: number): void {
    const { gears, final } = this.#handling.gearbox;
    this.#shift = 0;
    this.gear = 1;
    while (this.gear < gears.length && wheelSpeed * (gears[this.gear - 1] ?? 1) * final * RPM > this.redline * 0.62) this.gear++;
    this.rpm = Math.max(this.#handling.engine.idle, wheelSpeed * this.ratio * RPM);
  }

  /**
   * Returns the torque on the driven wheels together, in newton metres.
   *
   * `throttle` is 0 to 1. `wheelSpeed` is how fast the driven wheels turn. `groundSpeed` is how fast
   * they would turn without slip, both in rad/s: gears follow the road, so that spinning wheels rev.
   */
  step(dt: number, throttle: number, reverse: boolean, wheelSpeed: number, groundSpeed: number, power: number): number {
    const { engine } = this.#handling;
    this.#shift = Math.max(0, this.#shift - dt);
    this.#sinceShift += dt;
    this.#choose(throttle, reverse, groundSpeed);

    const { ratio } = this;
    const coupled = wheelSpeed * ratio * RPM;
    // Below this the clutch slips, and the engine keeps itself going.
    const launch = engine.idle + throttle * (engine.redline * 0.42 - engine.idle);
    const target = this.shifting ? Math.max(engine.idle, groundSpeed * ratio * RPM) : Math.max(coupled, launch);
    this.rpm += (Math.min(target, engine.redline * 1.03) - this.rpm) * Math.min(1, dt * 14);
    this.load = this.shifting ? 0 : throttle * Math.min(1, power);
    if (this.shifting) return 0;

    // The limiter fades in, which feels like one that cuts and does not shake.
    const limit = Math.min(1, Math.max(0, (engine.redline * 1.02 - coupled) / (engine.redline * 0.03)));
    const pull = engineTorque(engine.torque, Math.max(coupled, launch)) * throttle * power * limit;
    const hold = coupled > engine.idle ? engine.braking * (coupled / engine.redline) * (1 - throttle) : 0;
    // Losses in the gears.
    return (pull * 0.9 - hold) * ratio;
  }

  #choose(throttle: number, reverse: boolean, groundSpeed: number): void {
    const { gearbox, engine } = this.#handling;
    if (reverse !== this.gear < 0) {
      this.#change(reverse ? -1 : 1, 0.15);
      return;
    }
    if (reverse || this.shifting || this.#sinceShift < SETTLE) return;
    const rpm = groundSpeed * this.ratio * RPM;
    // A light foot changes early.
    const up = engine.redline * (0.5 + 0.44 * throttle);
    if (rpm > up && this.gear < gearbox.gears.length) {
      this.#change(this.gear + 1, gearbox.shiftSeconds);
      return;
    }
    const current = gearbox.gears[this.gear - 1] ?? 1;
    const lower = gearbox.gears[this.gear - 2];
    if (lower !== undefined && (rpm * lower) / current < up * 0.78) this.#change(this.gear - 1, gearbox.shiftSeconds * 0.8);
  }

  #change(gear: number, seconds: number): void {
    this.gear = gear;
    this.#shift = seconds;
    this.#sinceShift = 0;
  }
}
