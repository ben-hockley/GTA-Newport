import type { DriveControls, InputState } from '../../engine/contracts.ts';

/** Slower than this, in m/s, the brake pedal reverses. */
const REVERSE_BELOW = 1;

/**
 * The player's keys as controls. One pedal goes forwards and the other brakes, then reverses. Both
 * together at a standstill spin the wheels of a rear-drive car.
 */
export function readControls(input: Pick<InputState, 'axis' | 'held'>, speed: number, out: DriveControls): DriveControls {
  const accelerate = input.axis('accelerate');
  const brake = input.axis('brake');
  const reversing = brake > 0 && accelerate === 0 && speed < REVERSE_BELOW;
  out.throttle = reversing ? -brake : accelerate;
  out.brake = reversing ? 0 : brake;
  out.steer = input.axis('steer');
  out.handbrake = input.held('handbrake');
  return out;
}
