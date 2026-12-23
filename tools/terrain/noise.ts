/** Smooth random numbers from -1 to 1 that are the same on every run. */
function lattice(x: number, y: number, seed: number): number {
  let hash = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(seed, 0x9e3779b1);
  hash = Math.imul(hash ^ (hash >>> 15), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return ((hash ^ (hash >>> 16)) >>> 0) / 0x7fffffff - 1;
}

const ease = (t: number): number => t * t * (3 - 2 * t);

export function noise(x: number, y: number, seed: number): number {
  const column = Math.floor(x);
  const row = Math.floor(y);
  const u = ease(x - column);
  const v = ease(y - row);
  const north = lattice(column, row, seed) * (1 - u) + lattice(column + 1, row, seed) * u;
  const south = lattice(column, row + 1, seed) * (1 - u) + lattice(column + 1, row + 1, seed) * u;
  return north * (1 - v) + south * v;
}

/** Several sizes of noise added together, still within -1 to 1. */
export function fractal(x: number, y: number, seed: number, octaves = 3): number {
  let sum = 0;
  let total = 0;
  for (let i = 0; i < octaves; i++) {
    const weight = 0.5 ** i;
    sum += weight * noise(x * 2 ** i, y * 2 ** i, seed + i);
    total += weight;
  }
  return sum / total;
}
