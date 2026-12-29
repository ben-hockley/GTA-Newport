/** Which control a gamepad's stick goes to next. */

export interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

const middleX = ({ left, right }: Box): number => (left + right) / 2;
const middleY = ({ top, bottom }: Box): number => (top + bottom) / 2;

/** The index of the nearest box that way, or `from` if there is none. `x` is 1 to the right and `y` is 1 downwards. */
export function nextBox(boxes: readonly Box[], from: number, x: number, y: number): number {
  const start = boxes[from];
  if (!start) return boxes.length > 0 ? 0 : -1;
  let [best, least] = [from, Infinity];
  boxes.forEach((box, i) => {
    if (i === from) return;
    const [right, down] = [middleX(box) - middleX(start), middleY(box) - middleY(start)];
    const ahead = x !== 0 ? right * x : down * y;
    if (ahead <= 1) return;
    // Sideways only within a line. Up and down, the next line comes before whatever is straight above.
    if (x !== 0 && Math.min(box.bottom, start.bottom) <= Math.max(box.top, start.top)) return;
    const cost = x !== 0 ? ahead : ahead * 10 + Math.abs(right);
    if (cost < least) [best, least] = [i, cost];
  });
  return best;
}
