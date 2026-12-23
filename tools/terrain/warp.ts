/** Finds where on the real ground a point of the game's map lies. */

export interface ControlPoint {
  id: string;
  x: number;
  z: number;
  /** British National Grid, metres. */
  easting: number;
  northing: number;
}

const SCALE = 1000;

function bend(squared: number): number {
  return squared === 0 ? 0 : 0.5 * squared * Math.log(squared);
}

/** Solves `matrix * x = right` for several right-hand sides, in place, by elimination with pivoting. */
function solve(matrix: number[][], right: number[][]): number[][] {
  const n = matrix.length;
  const rows = matrix.map((row, i) => [...row, ...(right[i] ?? [])]);
  for (let column = 0; column < n; column++) {
    let best = column;
    for (let i = column + 1; i < n; i++) {
      if (Math.abs(rows[i]?.[column] ?? 0) > Math.abs(rows[best]?.[column] ?? 0)) best = i;
    }
    const pivot = rows[best];
    const swapped = rows[column];
    if (!pivot || !swapped || Math.abs(pivot[column] ?? 0) < 1e-12) {
      throw new Error('The control points do not define a warp: two of them share a place');
    }
    rows[best] = swapped;
    rows[column] = pivot;
    const lead = pivot[column] ?? 1;
    for (const row of rows) {
      const factor = (row[column] ?? 0) / lead;
      if (row === pivot || factor === 0) continue;
      for (let k = column; k < row.length; k++) row[k] = (row[k] ?? 0) - factor * (pivot[k] ?? 0);
    }
  }
  return rows.map((row, i) => row.slice(n).map((value) => value / (row[i] ?? 1)));
}

/**
 * A thin-plate spline: the least bent sheet through the control points. `slack` lets it miss them a
 * little, in exchange for fewer folds where the map squeezes real distances hard.
 */
export function createWarp(
  points: readonly ControlPoint[],
  slack: number,
): (x: number, z: number) => [easting: number, northing: number] {
  const places = points.map(({ x, z }) => [x / SCALE, z / SCALE] as const);
  const n = places.length;
  const matrix: number[][] = [];
  const right: number[][] = [];
  places.forEach(([x, z], i) => {
    const row = places.map(([px, pz]) => bend((x - px) ** 2 + (z - pz) ** 2));
    row[i] = slack;
    matrix.push([...row, 1, x, z]);
    right.push([points[i]?.easting ?? 0, points[i]?.northing ?? 0]);
  });
  matrix.push([...places.map(() => 1), 0, 0, 0]);
  matrix.push([...places.map(([x]) => x), 0, 0, 0]);
  matrix.push([...places.map(([, z]) => z), 0, 0, 0]);
  right.push([0, 0], [0, 0], [0, 0]);
  const weights = solve(matrix, right);

  return (gameX, gameZ) => {
    const x = gameX / SCALE;
    const z = gameZ / SCALE;
    const out: [number, number] = [0, 0];
    for (const axis of [0, 1] as const) {
      let sum =
        (weights[n]?.[axis] ?? 0) + (weights[n + 1]?.[axis] ?? 0) * x + (weights[n + 2]?.[axis] ?? 0) * z;
      places.forEach(([px, pz], i) => {
        sum += (weights[i]?.[axis] ?? 0) * bend((x - px) ** 2 + (z - pz) ** 2);
      });
      out[axis] = sum;
    }
    return out;
  };
}
