import list from './signs.json' with { type: 'json' };
import type { Random } from './random.ts';

export interface Sign {
  id: string;
  trades: readonly string[];
  /** Left, bottom, right and top in the atlas. */
  uv: readonly [number, number, number, number];
  /** Width divided by height. */
  aspect: number;
}

/** What tools/blender/buildings/sign-art.ts drew. */
export const SIGNS: ReadonlyMap<string, Sign> = new Map(
  list.map(({ uv, ...sign }) => {
    const [left = 0, bottom = 0, right = 0, top = 0] = uv;
    return [sign.id, { ...sign, uv: [left, bottom, right, top] }];
  }),
);

export const signsFor = (trade: string): Sign[] => [...SIGNS.values()].filter(({ trades }) => trades.includes(trade));

export function chooseSign(random: Random, trade: string, wanted?: string): Sign {
  const picked = random.pick(signsFor(trade));
  return (wanted === undefined ? undefined : SIGNS.get(wanted)) ?? picked;
}
