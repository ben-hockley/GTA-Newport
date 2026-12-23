import type { Input } from './input.ts';

/** Worn sticks rest a little off centre. */
const DEAD_ZONE = 0.15;
const BUTTONS = Array.from({ length: 17 }, (_, i) => `Pad${String(i)}`);

/** The parts of the browser's `Gamepad` that are used. */
export interface PadState {
  readonly connected: boolean;
  readonly mapping: string;
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly value: number }[];
}

/**
 * Copies every gamepad's state to the input. Pads can come and go at any time: a pad that has gone
 * lets go of its buttons. If there are several, the strongest input wins.
 */
export function readGamepads(pads: readonly (PadState | null)[], input: Input): void {
  for (let i = 0; i < BUTTONS.length; i++) {
    let value = 0;
    for (const pad of pads) {
      if (isUsable(pad)) value = Math.max(value, pad.buttons[i]?.value ?? 0);
    }
    input.set(BUTTONS[i] ?? '', value);
  }
  readStick(pads, 0, 'LeftStickX', 'LeftStickY', input);
  readStick(pads, 2, 'RightStickX', 'RightStickY', input);
}

/** Without the standard mapping there is no telling which button is which. */
function isUsable(pad: PadState | null): pad is PadState {
  return pad !== null && pad.connected && pad.mapping === 'standard';
}

function readStick(
  pads: readonly (PadState | null)[],
  axis: number,
  controlX: string,
  controlY: string,
  input: Input,
): void {
  let x = 0;
  let y = 0;
  let length = 0;
  for (const pad of pads) {
    if (!isUsable(pad)) continue;
    const padX = pad.axes[axis] ?? 0;
    const padY = pad.axes[axis + 1] ?? 0;
    const padLength = Math.hypot(padX, padY);
    if (padLength <= length) continue;
    x = padX;
    y = padY;
    length = padLength;
  }
  // Starts from 0 at the edge of the dead zone. The corners of a square stick count as full.
  const scale =
    length <= DEAD_ZONE ? 0 : Math.min(1, (length - DEAD_ZONE) / (1 - DEAD_ZONE)) / length;
  input.set(controlX, x * scale);
  input.set(controlY, scale === 0 ? 0 : -y * scale); // Browsers report down as positive.
}
