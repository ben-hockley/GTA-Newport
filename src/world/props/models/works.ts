/** Building sites and road works. Fronts face -z. */
import type { Builder, P3 } from '../builder.ts';
import { GALVANISED } from './roadside.ts';

export function cone(b: Builder): void {
  b.look('#17191a', 'rubber').box([0, 0.02, 0], [0.42, 0.04, 0.42], 0.01);
  const band = (color: string, y0: number, y1: number): void => {
    const r = (y: number): number => 0.145 - ((y - 0.04) / 0.71) * 0.118;
    b.look(color, 'plastic').lathe([[r(y0), y0], [r(y1), y1]], 16);
  };
  band('#c23c14', 0.04, 0.3);
  band('#d9d9d4', 0.3, 0.48);
  band('#c23c14', 0.48, 0.75);
  b.look('#5a1c0a', 'plastic').lathe([[0.027, 0.75], [0, 0.752]], 12);
}

/** The plastic pedestrian barrier used around holes in the pavement. */
export function barrier(b: Builder): void {
  b.look('#b4401a', 'plastic');
  for (const x of [-0.96, 0.96]) b.box([x, 0.55, 0], [0.06, 1.0, 0.045], 0.01);
  b.box([0, 0.12, 0], [1.9, 0.12, 0.035], 0.008).box([0, 1.02, 0], [1.9, 0.05, 0.04], 0.01);
  b.medium(() => { for (let i = 1; i < 10; i++) b.box([-0.96 + i * 0.192, 0.42, 0], [0.028, 0.5, 0.025]); });
  for (const turn of [0, 180]) b.at([0, 0, 0], () => b.sign('chevron', [0, 0.83, -0.024], 1.86, 0.3), [0, turn, 0]);
  b.look('#c24a1c', 'plastic').box([0, 0.83, 0], [1.9, 0.32, 0.04]);
  b.look('#17191a', 'rubber');
  for (const x of [-0.8, 0.8]) b.box([x, 0.03, 0], [0.1, 0.06, 0.6], 0.015);
}

/** A water-filled block that closes a lane. */
export function waterBarrier(b: Builder): void {
  b.look('#ffffff', 'plastic', { tint: 1 });
  b.at([0, 0, 0], () => b.extrude([[-0.25, 0], [0.25, 0], [0.25, 0.2], [0.13, 0.42], [0.1, 0.8], [-0.1, 0.8], [-0.13, 0.42], [-0.25, 0.2]], 1.46), [0, 90, 0]);
  b.medium(() => {
    b.look('#101112', 'rubber');
    for (const x of [-0.38, 0.38]) b.box([x, 0.05, 0], [0.24, 0.1, 0.505]);
    b.lathe([[0.05, 0.8], [0.05, 0.82], [0, 0.825]], 10, [0.3, 0, 0]);
  });
}

/** A sign on a folding steel frame. */
export function worksSign(b: Builder, name: 'warn-works' | 'closed' | 'footway'): void {
  const [w, h] = name === 'warn-works' ? [0.75, 0.75] : name === 'closed' ? [1.05, 0.485] : [0.75, 0.5];
  const y = 0.24 + h / 2;
  b.at([0, y, 0], () => b.plaque(name, name === 'warn-works' ? 'triangle' : 'board', [0, 0, 0], w, h), [9, 0, 0]);
  b.look('#4c5254', 'metal');
  for (const x of [-w * 0.36, w * 0.36]) {
    b.bar([[x, 0, -0.12], [x, y + h * 0.35, 0.07]], 0.012, 5);
    b.bar([[x, 0, 0.42], [x, y + h * 0.3, 0.07]], 0.012, 5);
  }
  b.bar([[-w * 0.36, 0.1, 0.36], [w * 0.36, 0.1, 0.36]], 0.012, 5);
  b.medium(() => {
    b.look('#5b4d38', 'timber').lump([[0.16, 0], [0.2, 0.05], [0.15, 0.11], [0, 0.13]], b.sides(9, 5), 0.2, 5, [0, 0.1, 0.36]);
  });
}

/** A builder's skip with rubble in it. */
export function skip(b: Builder): void {
  b.look('#c0921b', 'paint', { tint: 1 });
  const [low, high] = [0.62, 1.68];
  const side = [[-low, 0.06], [low, 0.06], [high, 1.12], [-high, 1.12]] as const;
  for (const z of [-0.86, 0.86]) b.at([0, 0, z], () => b.extrude(side.map(([x, y]) => [x, y] as const), 0.03));
  for (const s of [-1, 1]) {
    const angle = (Math.atan2(high - low, 1.06) * 180) / Math.PI;
    b.at([(s * (low + high)) / 2, 0.59, 0], () => b.box([0, 0, 0], [0.03, 1.5, 1.7]), [0, 0, -s * angle]);
    b.box([0, 1.13, s * 0.87], [3.4, 0.07, 0.09], 0.01);
    b.box([s * 1.68, 1.13, 0], [0.09, 0.07, 1.78], 0.01);
    for (const x of [-0.72, 0.72]) b.look('#4b4f50', 'metal').at([x, 0.78, s * 0.9], () => b.lathe([[0.05, 0], [0.05, 0.09], [0, 0.09]], 10), [s * 90, 0, 0]).look('#c0921b', 'paint', { tint: 1 });
    b.medium(() => { for (const x of [-0.5, 0.5]) b.box([x, 0.6, s * 0.885], [0.07, 1.02, 0.03]); });
  }
  b.box([0, 0.06, 0], [1.24, 0.03, 1.7]);
  b.sign('skip', [0, 0.72, -0.905], 0.86, 0.27);
  b.look('#77695a', 'stone').lump([[1.38, 0.72], [1.12, 0.93], [0.6, 1.12], [0, 1.18]], b.sides(16, 6), 0.12, 11, [0, 0, 0], 0.6);
  b.medium(() => {
    const bits: readonly (readonly [P3, P3, P3, string])[] = [
      [[-0.6, 1.08, 0.2], [0.23, 0.08, 0.11], [12, 30, 20], '#86604c'], [[0.3, 1.18, -0.25], [0.23, 0.08, 0.11], [-15, 70, 8], '#86604c'],
      [[0.75, 1.02, 0.25], [0.23, 0.08, 0.11], [25, 10, -14], '#7b5745'], [[-0.2, 1.22, -0.1], [0.7, 0.03, 0.42], [10, 24, -16], '#b8b2a2'],
      [[0.5, 1.3, 0.2], [1.9, 0.045, 0.09], [0, 28, 17], '#7f684b'], [[-0.7, 1.24, -0.25], [1.5, 0.045, 0.09], [0, -34, -12], '#8a7150'],
    ];
    for (const [at, size, turn, color] of bits) b.look(color, color === '#7f684b' || color === '#8a7150' ? 'timber' : 'stone').at(at, () => b.box([0, 0, 0], size), turn);
  });
}

/** Two storeys of scaffolding, 2.4 m along the wall. Place several side by side. */
export function scaffold(b: Builder): void {
  b.look('#999fa0', 'metal');
  const [w, d] = [2.4, 1.25];
  for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) {
    b.bar([[x, 0.02, z], [x, 5.4, z]], 0.024, 8);
    b.medium(() => b.box([x, 0.01, z], [0.15, 0.02, 0.15]));
  }
  for (const y of [2.1, 4.2]) {
    for (const z of [-d / 2, d / 2]) b.bar([[-w / 2 - 0.12, y, z], [w / 2 + 0.12, y, z]], 0.024, 6);
    for (const x of [-w / 2, w / 2]) b.bar([[x, y + 0.05, -d / 2 - 0.12], [x, y + 0.05, d / 2 + 0.12]], 0.024, 6);
    for (const up of [0.5, 1.0]) b.bar([[-w / 2, y + up, -d / 2 - 0.05], [w / 2, y + up, -d / 2 - 0.05]], 0.024, 6);
    b.look('#7d6a4e', 'timber');
    if (b.detail === 2) b.box([0, y + 0.1, 0], [w, 0.04, d - 0.1]);
    else for (let i = 0; i < 5; i++) b.box([((i * 3) % 4) * 0.02, y + 0.1, -0.47 + i * 0.235], [w + 0.1, 0.038, 0.22]);
    b.box([0, y + 0.22, -d / 2 - 0.02], [w, 0.2, 0.035]);
    b.look('#999fa0', 'metal');
  }
  b.bar([[-w / 2, 0.1, -d / 2 - 0.05], [w / 2, 4.2, -d / 2 - 0.05]], 0.024, 6);
  b.medium(() => {
    b.look('#b3851c', 'plastic');
    for (const x of [-w / 2, w / 2]) b.lathe([[0.034, 0.05], [0.034, 1.9]], 8, [x, 0, -d / 2]);
    b.look('#5d6263', 'metal');
    for (const x of [-w / 2, w / 2]) for (const y of [2.1, 4.2]) for (const z of [-d / 2, d / 2]) b.box([x, y, z], [0.075, 0.085, 0.085]);
  });
}

/** A steel mesh panel in two concrete feet. */
export function siteFence(b: Builder): void {
  b.look(GALVANISED, 'metal');
  const [w, h] = [2.4, 1.9];
  b.bar([[-w / 2, 0.08, 0], [-w / 2, h, 0], [w / 2, h, 0], [w / 2, 0.08, 0]], 0.019, 6);
  b.bar([[-w / 2, 0.18, 0], [w / 2, 0.18, 0]], 0.014, 5);
  const wires = [24, 12, 7][b.detail] ?? 7;
  const thin = [0.0025, 0.005, 0.008][b.detail] ?? 0.008;
  for (let i = 1; i < wires; i++) b.box([-w / 2 + (i * w) / wires, 1.04, 0], [thin * 2, 1.72, thin]);
  for (let i = 1; i < (b.detail === 0 ? 9 : 4); i++) b.box([0, 0.18 + (i * 1.72) / (b.detail === 0 ? 9 : 4), 0], [w, thin * 2, thin]);
  b.look('#8f8c84', 'stone');
  for (const x of [-w / 2, w / 2]) b.box([x, 0.06, 0], [0.22, 0.13, 0.62], 0.02);
  b.sign('hoarding', [0.2, 1.3, -0.012], 0.6, 0.45, true);
}

export function pallets(b: Builder): void {
  const stack = b.detail === 2 ? 2 : 4;
  for (let i = 0; i < stack; i++) {
    b.at([((i * 7) % 3) * 0.02, i * (0.58 / stack), 0], () => {
      b.look(i % 2 === 0 ? '#8d7350' : '#7c674a', 'timber');
      if (b.detail === 2) { b.box([0, 0.14, 0], [1.2, 0.24, 1]); return; }
      for (const x of [-0.55, 0, 0.55]) b.box([x, 0.062, 0], [0.1, 0.09, 1]);
      for (let k = 0; k < 6; k++) b.box([0, 0.12, -0.45 + k * 0.18], [1.2, 0.02, 0.1]);
      for (const z of [-0.45, 0, 0.45]) b.box([0, 0.01, z], [1.2, 0.02, 0.1]);
    }, [0, ((i * 5) % 4) - 1.5, 0]);
  }
}

/** A white sack of sand from a builders' merchant. */
export function sandBag(b: Builder): void {
  b.look('#b9b8ae', 'plastic').lump([[0.5, 0], [0.58, 0.1], [0.58, 0.6], [0.52, 0.82], [0.47, 0.84]], b.sides(16, 6), 0.05, 4);
  b.look('#a38b62', 'stone').lump([[0.49, 0.78], [0.25, 0.88], [0, 0.93]], b.sides(12, 6), 0.08, 9);
  b.fine(() => { for (const [x, z] of [[-0.38, -0.38], [0.38, -0.38], [0.38, 0.38], [-0.38, 0.38]] as const) b.look('#c9c8c0', 'plastic').bar([[x, 0.8, z], [x * 1.05, 0.96, z * 0.8], [x * 0.8, 0.98, z * 1.05]], 0.012, 4); });
}

export function gasBottles(b: Builder): void {
  for (const [x, z, color] of [[-0.17, 0, '#a43a20'], [0.17, 0.05, '#2c4f7d'], [0.02, -0.28, '#a43a20']] as const) {
    b.look(color, 'paint').lathe([[0.15, 0], [0.155, 0.05], [0.155, 0.52], [0.12, 0.62], [0.045, 0.66]], 14, [x, 0, z]);
    b.look('#8a7a3e', 'metal').lathe([[0.025, 0.66], [0.025, 0.72], [0, 0.73]], 8, [x, 0, z]);
    b.medium(() => b.look(color, 'paint').lathe([[0.1, 0.64], [0.1, 0.76]], 12, [x, 0, z]));
  }
}

export function cableDrum(b: Builder): void {
  b.look('#8b7352', 'timber');
  for (const y of [0.03, 0.72]) b.lathe([[0, y - 0.03], [0.6, y - 0.03], [0.6, y + 0.03], [0.05, y + 0.03]], 22);
  b.look('#1d1f20', 'rubber').lathe([[0.36, 0.06], [0.36, 0.69]], 18);
}

export function tyres(b: Builder): void {
  for (let i = 0; i < 3; i++) {
    b.look('#1a1b1c', 'rubber').at([[0, 0.03, -0.02][i] ?? 0, i * 0.19, [0, -0.02, 0.03][i] ?? 0], () =>
      b.lathe([[0.19, 0.03], [0.24, 0], [0.31, 0.015], [0.325, 0.06], [0.325, 0.13], [0.31, 0.175], [0.24, 0.19], [0.19, 0.16], [0.19, 0.03]], 18));
  }
}

export const oilDrum = (b: Builder): void => {
  b.look('#ffffff', 'rust', { tint: 1 });
  b.lathe([[0, 0], [0.29, 0], [0.29, 0.29], [0.3, 0.3], [0.3, 0.32], [0.29, 0.33], [0.29, 0.57], [0.3, 0.58], [0.3, 0.6], [0.29, 0.61], [0.29, 0.88], [0.275, 0.88], [0.275, 0.865], [0, 0.865]], 18);
};
