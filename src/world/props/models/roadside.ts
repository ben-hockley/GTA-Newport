/** Lamp posts, traffic signals, bollards, signs and railings. All face -z, which is the road. */
import type { SignName } from '../atlas.ts';
import type { Builder, P3 } from '../builder.ts';

const GALVANISED = '#8f9596';
const GILT = '#b08a35';
const BLACK = '#1c1f21';

/** How far posts go into the ground, so that none floats on a slope. */
const ROOT = 0.25;

/** A road lamp: a steel column in two widths with a bracket and a flat LED head. */
export function lampColumn(b: Builder, height: number, reach: number, arms: 1 | 2 = 1): void {
  b.look(GALVANISED, 'metal');
  b.lathe([[0.084, -ROOT], [0.084, 1.25], [0.057, 1.34], [0.038, height]], 12);
  b.fine(() => {
    b.box([0, 0.72, -0.082], [0.1, 0.46, 0.012], 0.004);
    b.look('#33383a', 'rubber').box([0, 0.72, -0.0895], [0.018, 0.018, 0.004]);
    b.look('#c9b13a', 'plastic').box([0, 1.12, -0.084], [0.06, 0.09, 0.006]);
  });
  for (const side of arms === 2 ? [0, 180] : [0]) {
    b.at([0, height, 0], () => {
      b.look(GALVANISED, 'metal');
      const bend = 0.32;
      b.bar([[0, -0.05, 0], [0, bend * 0.6, -0.06], [0, bend, -0.26], [0, bend + 0.05, -reach]], 0.034, 8, 0.026);
      b.at([0, bend + 0.03, -reach - 0.26], () => {
        b.look('#767d80', 'metal').box([0, 0.02, 0], [0.24, 0.06, 0.58], 0.02, 0.86);
        b.fine(() => b.box([0, 0.065, 0.1], [0.12, 0.04, 0.26], 0.01));
        b.look('#ffd9a0', 'lamp', { glow: 1 }).box([0, -0.015, -0.03], [0.17, 0.014, 0.42]);
      }, [6, 0, 0]);
    }, [0, side, 0]);
  }
}

/** A Victorian lantern on a fluted cast-iron column. */
export function lampHeritage(b: Builder): void {
  b.look(BLACK, 'paint');
  b.lathe([
    [0.2, -ROOT], [0.2, 0.12], [0.17, 0.16], [0.15, 0.5], [0.165, 0.55], [0.12, 0.62], [0.075, 0.8], [0.062, 1.6],
    [0.08, 1.64], [0.06, 1.7], [0.045, 3.35], [0.07, 3.4], [0.05, 3.48], [0.035, 3.62], [0.12, 3.72],
  ], 14);
  b.medium(() => b.bar([[-0.34, 3.3, 0], [0.34, 3.3, 0]], 0.014, 6));
  b.fine(() => {
    for (const x of [-0.34, 0.34]) b.lathe([[0, -0.03], [0.026, 0], [0, 0.03]], 8, [x, 3.3, 0]);
  });
  b.look('#ffcf8a', 'lamp', { glow: 0.8 }).lathe([[0.115, 3.76], [0.18, 4.14]], 6, [0, 0, 0], Math.PI / 6);
  b.look(BLACK, 'paint');
  b.lathe([[0.13, 3.71], [0.13, 3.76]], 6, [0, 0, 0], Math.PI / 6);
  b.lathe([[0.215, 4.13], [0.215, 4.17], [0.1, 4.33], [0.075, 4.34], [0.06, 4.42], [0.02, 4.46], [0.012, 4.58], [0, 4.6]], 6, [0, 0, 0], Math.PI / 6);
  b.medium(() => {
    for (let i = 0; i < 6; i++) {
      const [s, c] = [Math.sin((i * Math.PI) / 3 + Math.PI / 6), Math.cos((i * Math.PI) / 3 + Math.PI / 6)];
      b.bar([[s * 0.12, 3.74, c * 0.12], [s * 0.187, 4.15, c * 0.187]], 0.008, 4);
    }
  });
}

/** One head with red, amber and green, at the height of its middle. */
function signalHead(b: Builder, [x, y, z]: P3): void {
  b.look('#141617', 'plastic').box([x, y, z], [0.32, 0.96, 0.16], 0.03);
  b.medium(() => b.look('#0c0d0e', 'plastic').box([x, y, z + 0.09], [0.56, 1.2, 0.012], 0.004));
  (['#ff2413', '#ff9a12', '#1dff8c'] as const).forEach((color, i) => {
    const at = y + 0.3 - i * 0.3;
    b.at([x, at, z - 0.082], () => {
      b.look(color, 'signal', { glow: (i + 1) / 4 }).lathe([[0.1, 0], [0.07, 0.018], [0, 0.026]], 14);
      b.medium(() => {
        b.look('#101213', 'plastic');
        const n = b.sides(10);
        for (let k = 0; k < n; k++) {
          const a0 = (k / n) * Math.PI * 1.25 - Math.PI * 0.125;
          const a1 = ((k + 1) / n) * Math.PI * 1.25 - Math.PI * 0.125;
          const ring = (a: number, r: number, out: number): P3 => [Math.cos(a) * r, out, Math.sin(a) * r];
          b.bar([ring(a0, 0.112, 0), ring(a0, 0.112, 0.15 + 0.03 * Math.sin(a0))], 0.005, 3, 0.005, false);
          b.at([0, 0, 0], () => {
            const mid = (a0 + a1) / 2;
            b.at([Math.cos(mid) * 0.112, 0.08, Math.sin(mid) * 0.112], () => b.box([0, 0, 0], [0.006, 0.16, 0.112 * (a1 - a0) + 0.004]), [0, (-mid * 180) / Math.PI, 0]);
          });
        }
      });
    }, [-90, 0, 0]);
  });
}

const signalPost = (b: Builder, height: number): void => {
  b.look('#74797b', 'metal').lathe([[0.057, -ROOT], [0.057, height], [0, height + 0.02]], 12);
};

export function signal(b: Builder): void {
  signalPost(b, 3.45);
  signalHead(b, [0, 2.75, -0.15]);
  b.medium(() => {
    b.look('#5a5f61', 'metal');
    b.bar([[0, 3.15, 0], [0, 3.15, -0.1]], 0.02, 6).bar([[0, 2.35, 0], [0, 2.35, -0.1]], 0.02, 6);
  });
}

/** A signal with a red and green man and a push button, for the side of a crossing. */
export function signalCrossing(b: Builder): void {
  signalPost(b, 3.45);
  signalHead(b, [0, 2.75, -0.15]);
  b.look('#141617', 'plastic').box([0.19, 2.35, 0], [0.16, 0.6, 0.28], 0.02);
  b.at([0.272, 2.35, 0], () => {
    b.look('#ff2413', 'signal', { glow: 0.75 }).box([0, 0.14, 0], [0.012, 0.2, 0.2]);
    b.look('#1dff8c', 'signal', { glow: 0.25 }).box([0, -0.14, 0], [0.012, 0.2, 0.2]);
  });
  b.look('#c7a41f', 'plastic').box([0.1, 1.08, 0], [0.1, 0.24, 0.14], 0.012);
  b.fine(() => b.look('#dcdcd4', 'metal').at([0.152, 1.03, 0], () => b.lathe([[0.024, 0], [0.02, 0.014], [0, 0.016]], 12), [0, 0, -90]));
}

/** The black and white post with an orange globe beside a zebra crossing. */
export function belisha(b: Builder): void {
  for (let i = 0; i < 7; i++) {
    b.look(i % 2 === 0 ? '#1d1f20' : '#d8d8d2', 'paint').lathe([[0.043, i === 0 ? -ROOT : i * 0.38], [0.043, (i + 1) * 0.38]], 12);
  }
  b.look('#ff8a14', 'signal', { glow: 1 }).lathe([[0.05, 2.66], [0.12, 2.72], [0.155, 2.82], [0.12, 2.93], [0, 2.98]], 14);
}

export function bollardIron(b: Builder): void {
  b.look(BLACK, 'paint', { tint: 1 });
  b.lathe([[0.11, -ROOT], [0.11, 0.09], [0.09, 0.11], [0.09, 0.14], [0.07, 0.17], [0.056, 0.74], [0.072, 0.77], [0.056, 0.79]], 14);
  b.look('#c9bd97', 'paint').lathe([[0.056, 0.79], [0.056, 0.84]], 14);
  b.look(BLACK, 'paint', { tint: 1 }).lathe([[0.056, 0.84], [0.078, 0.87], [0.074, 0.92], [0.05, 0.98], [0, 1]], 14);
}

export function bollardSteel(b: Builder): void {
  b.look('#7f8485', 'metal').lathe([[0.057, -ROOT], [0.057, 0.93], [0.045, 0.95], [0, 0.952]], 16);
  b.medium(() => b.look('#d9d9d2', 'plastic').lathe([[0.0585, 0.78], [0.0585, 0.84]], 16));
  b.fine(() => b.look('#7d8283', 'metal').lathe([[0.095, 0], [0.095, 0.008], [0.057, 0.012]], 16));
}

/** The lit yellow and white post on a traffic island. */
export function bollardIsland(b: Builder): void {
  b.look('#d9d9d0', 'plastic').box([0, 0.36, 0], [0.4, 0.98, 0.24], 0.04, 0.92);
  b.look('#d8b01c', 'plastic').box([0, 0.12, 0], [0.42, 0.26, 0.26], 0.03);
  b.at([0, 0.56, -0.118], () => {
    b.plaque('keep-left', 'circle', [0, 0, -0.008], 0.27, 0.27);
  }, [2, 0, 0]);
}

export function pole(b: Builder, height: number, radius = 0.038): void {
  b.look(GALVANISED, 'metal').lathe([[radius, -ROOT], [radius, height], [0, height + 0.012]], 10);
}

type Plaque = Parameters<Builder['plaque']>[1];

/** Signs on one post, from the top down. */
export function signPost(b: Builder, height: number, signs: readonly (readonly [name: SignName, shape: Plaque, width: number, height: number])[]): void {
  pole(b, height);
  let top = height - 0.03;
  for (const [name, shape, w, h] of signs) {
    const y = top - h / 2;
    b.plaque(name, shape, [0, y, -0.062], w, h);
    b.fine(() => {
      b.look('#6f7576', 'metal');
      for (const dy of [-h * 0.24, h * 0.24]) b.box([0, y + dy, -0.02], [0.13, 0.03, 0.07]);
    });
    top -= h + 0.03;
  }
}

/** A large green direction sign on two posts. */
export function directionSign(b: Builder, name: SignName): void {
  for (const x of [-0.95, 0.95]) b.at([x, 0, 0.07], () => { pole(b, 3.55, 0.057); });
  b.plaque(name, 'board', [0, 2.75, 0], 2.7, 1.8);
  b.medium(() => {
    b.look('#7c8283', 'metal');
    for (const y of [2.15, 2.75, 3.35]) b.box([0, y, 0.03], [2.5, 0.05, 0.035]);
  });
}

/** Arms that point out sights to people on foot. */
export function fingerPost(b: Builder): void {
  b.look(BLACK, 'paint').lathe([[0.09, -ROOT], [0.09, 0.3], [0.06, 0.36], [0.045, 0.5], [0.045, 2.9], [0.06, 2.92], [0.04, 2.98], [0.05, 3.04], [0, 3.1]], 14);
  (['finger-1', 'finger-2', 'finger-3', 'finger-4'] as const).forEach((name, i) => {
    const left = name === 'finger-1' || name === 'finger-4';
    b.at([0, 2.72 - i * 0.215, 0], () => {
      b.sign(name, [left ? 0.48 : -0.48, 0, -0.012], 0.84, 0.194);
      b.look(name === 'finger-2' || name === 'finger-4' ? '#5f3a22' : '#1d4f91', 'paint').box([left ? 0.48 : -0.48, 0, 0.001], [0.85, 0.2, 0.022]);
    }, [0, [0, 0, 90, 90][i] ?? 0, 0]);
  });
}

/** A street name on two short legs, as at the end of most roads in Newport. */
export function namePlate(b: Builder, name: SignName): void {
  b.look('#2b2e30', 'plastic');
  for (const x of [-0.42, 0.42]) b.box([x, 0.25, 0.03], [0.07, 1.0, 0.05], 0.008);
  b.look('#2b2e30', 'plastic').box([0, 0.56, 0], [1.24, 0.33, 0.026], 0.006);
  b.sign(name, [0, 0.56, -0.0145], 1.2, 0.3);
}

/** Two metres of the galvanised fence that keeps people off the road. */
export function guardRail(b: Builder): void {
  b.look(GALVANISED, 'metal');
  for (const x of [-0.98, 0.98]) b.box([x, 0.4, 0], [0.05, 1.3, 0.05]);
  for (const y of [0.15, 1.02]) b.box([0, y, 0], [1.94, 0.045, 0.04]);
  const bars = b.detail === 2 ? 7 : 15;
  for (let i = 1; i <= bars; i++) b.box([-0.98 + (i * 1.96) / (bars + 1), 0.585, 0], [b.detail === 2 ? 0.022 : 0.014, 0.85, 0.014]);
}

/** A leaf of a black wrought-iron gate with gilded heads and rings. It is highest on the side of its partner, at +x. */
export function ironGate(b: Builder): void {
  const [half, low, high] = [0.88, 1.95, 2.45];
  const top = (x: number): number => low + (high - low) * ((x + half) / (2 * half)) ** 1.6;
  b.look(BLACK, 'paint');
  for (const x of [-half, half]) b.box([x, top(x) / 2 + 0.03, 0], [0.05, top(x), 0.05]);
  for (const y of [0.1, 0.62, 1.55]) b.box([0, y, 0], [2 * half, 0.04, 0.03]);
  const steps = [8, 5, 3][b.detail] ?? 3;
  b.bar(Array.from({ length: steps + 1 }, (_, i): P3 => { const x = -half + (2 * half * i) / steps; return [x, top(x), 0]; }), 0.022, 4);
  const bars = [11, 9, 6][b.detail] ?? 6;
  for (let i = 1; i < bars; i++) {
    const x = -half + (2 * half * i) / bars;
    b.look(BLACK, 'paint').box([x, top(x) / 2 + 0.05, 0], [0.018, top(x) - 0.05, 0.018]);
    b.medium(() => b.look(GILT, 'paint').lathe([[0.012, top(x)], [0.028, top(x) + 0.05], [0, top(x) + 0.16]], 5));
  }
  b.medium(() => {
    b.look(GILT, 'paint');
    for (const x of [-0.44, 0, 0.44]) {
      b.bar(Array.from({ length: 9 }, (_, i): P3 => [x + Math.cos((i * Math.PI) / 4) * 0.17, 1.8 + Math.sin((i * Math.PI) / 4) * 0.17, 0]), 0.012, 4);
      b.bar(Array.from({ length: 9 }, (_, i): P3 => [x + Math.cos((i * Math.PI) / 4) * 0.2, 0.36 + Math.sin((i * Math.PI) / 4) * 0.2, 0]), 0.01, 4);
    }
  });
}

/** Two metres of iron railings with spear points, on a low stone kerb. */
export function ironRailing(b: Builder): void {
  b.look('#7d786c', 'stone').box([0, 0.02, 0], [2, 0.36, 0.26], 0.02);
  b.look(BLACK, 'paint', { tint: 1 });
  for (const y of [0.32, 1.08]) b.box([0, y, 0], [2, 0.012, 0.04]);
  const bars = b.detail === 2 ? 8 : 16;
  for (let i = 0; i < bars; i++) {
    const x = -1 + ((i + 0.5) * 2) / bars;
    b.box([x, 0.71, 0], [0.018, 1.04, 0.018]);
    b.medium(() => b.lathe([[0.012, 1.22], [0.024, 1.27], [0, 1.37]], 4, [x, 0, 0]));
  }
}

export function timberFence(b: Builder): void {
  b.look('#8a6f52', 'timber', { tint: 1 });
  for (const x of [-0.95, 0.95]) b.box([x, 0.82, 0.04], [0.095, 2.1, 0.095], 0.004);
  if (b.detail === 2) {
    b.box([0, 0.93, 0], [1.82, 1.7, 0.03]);
    return;
  }
  b.box([0, 0.06, 0], [1.82, 0.16, 0.025]);
  for (const y of [0.4, 1.45]) b.box([0, y, 0.035], [1.82, 0.075, 0.035]);
  for (let i = 0; i < 16; i++) {
    b.at([-0.855 + i * 0.114, 0.95 + (((i * 7) % 5) - 2) * 0.005, i % 2 === 0 ? 0 : -0.008], () => b.box([0, 0, 0], [0.122, 1.62, 0.014]), [0, 0, ((i * 5) % 3) * 0.25 - 0.25]);
  }
}

/** Two metres of the spiked steel fence around yards and docks. */
export function palisade(b: Builder): void {
  b.look('#7f8a84', 'metal', { tint: 1 });
  for (const x of [-1, 1]) b.box([x, 0.95, 0.05], [0.07, 2.4, 0.07]);
  for (const y of [0.42, 1.75]) b.box([0, y, 0.02], [2, 0.05, 0.05]);
  const pales = b.detail === 2 ? 6 : 12;
  for (let i = 0; i < pales; i++) {
    const [x, w] = [-1 + ((i + 0.5) * 2) / pales, 0.068];
    b.at([x, 0, -0.012], () => b.extrude([[-w / 2, 0.05], [w / 2, 0.05], [w / 2, 2.02], [w / 4, 2.2], [0, 2.09], [-w / 4, 2.2], [-w / 2, 2.02]], 0.012));
  }
}

/** A knee-high timber rail along the edge of a green. */
export function kneeRail(b: Builder): void {
  b.look('#8b7a62', 'timber');
  for (const x of [-0.95, 0.95]) b.box([x, 0.16, 0], [0.12, 0.7, 0.12], 0.008);
  b.at([0, 0.48, 0], () => b.box([0, 0, 0], [2, 0.09, 0.09], 0.008), [45, 0, 0]);
}

/** A hoop for locking bicycles. */
export function cycleStand(b: Builder): void {
  b.look('#a4a8a8', 'metal');
  const path: P3[] = [[-0.36, -ROOT, 0], [-0.36, 0.6, 0]];
  for (let i = 1; i <= 4; i++) path.push([-0.36 + 0.16 * (1 - Math.cos((i * Math.PI) / 8)), 0.6 + 0.16 * Math.sin((i * Math.PI) / 8), 0]);
  b.bar([...path, ...path.map(([x, y, z]): P3 => [-x, y, z]).reverse()], 0.025, 10);
}

/** A concrete barrier that blocks a road for good. */
export function concreteBarrier(b: Builder): void {
  b.look('#8f8c84', 'stone');
  b.at([0, 0, 0], () => b.extrude([[-0.3, 0], [0.3, 0], [0.3, 0.09], [0.14, 0.34], [0.09, 0.81], [-0.09, 0.81], [-0.14, 0.34], [-0.3, 0.09]], 2.4), [0, 90, 0]);
}

export { BLACK, GALVANISED, ROOT };
