/** The helmets of motorcyclists: closed ones with a dark visor. One shape for everyone, which hangs on the head's bone. */
import { BufferAttribute, BufferGeometry, Color, Mesh, MeshPhysicalNodeMaterial, Vector3 } from 'three/webgpu';

/** Half of its width, height and length in metres, and its middle above the joint between head and neck. */
const [HALF, MIDDLE] = [new Vector3(0.131, 0.148, 0.158), new Vector3(0, 0.092, -0.012)];
const [AROUND, DOWN] = [32, 18];
/** The rows and columns that the visor covers. Columns count from the front to both sides. */
const VISOR = { top: 6, bottom: 10, side: 8 };
/** Where the opening for the neck begins. */
const LAST = 15;
const SHELLS = [0x101114, 0x101114, 0xc9c9c4, 0x86100f, 0x17366f, 0xb8960f] as const;
const VISOR_COLOUR = new Color(0x0b0d10);

/** A point of the shell. `row` counts from the top, and `column` from the front. */
function shell(row: number, column: number, visor: boolean, out: Vector3): Vector3 {
  const [down, round] = [(row / DOWN) * Math.PI, (column / AROUND) * 2 * Math.PI];
  const ring = Math.sin(down) ** 0.85;
  const front = Math.max(0, Math.cos(round));
  out.set(Math.sin(round) * ring, Math.cos(down), -Math.cos(round) * ring);
  // The chin sticks out, and the back of the neck is cut in.
  const low = Math.max(0, -out.y);
  out.z -= front ** 2 * low * 0.32;
  if (out.z > 0) out.z *= 1 - low * 0.3;
  out.multiply(HALF);
  // The visor lies on top of the shell.
  if (visor) out.multiplyScalar(1.018);
  return out.add(MIDDLE);
}

function createGeometry(colour: Color): BufferGeometry {
  const [positions, normals, colours]: [number[], number[], number[]] = [[], [], []];
  const [at, right, below, normal] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const add = (row: number, column: number, visor: boolean, paint: Color): void => {
    // Smooth, and the same on both sides of an edge between two colours.
    shell(row, column + 0.02, visor, right).sub(shell(row, column - 0.02, visor, at));
    shell(Math.min(DOWN - 0.01, row + 0.02), column, visor, below).sub(shell(Math.max(0.01, row - 0.02), column, visor, at));
    normal.crossVectors(right, below).normalize();
    if (row === 0) normal.set(0, 1, 0);
    positions.push(...shell(row, column, visor, at).toArray());
    normals.push(...normal.toArray());
    colours.push(paint.r, paint.g, paint.b);
  };
  for (let row = 0; row < LAST; row++) for (let column = -AROUND / 2; column < AROUND / 2; column++) {
    const visor = row >= VISOR.top && row < VISOR.bottom && column >= -VISOR.side && column < VISOR.side;
    const paint = visor ? VISOR_COLOUR : colour;
    for (const [r, c] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]] as const) add(row + r, column + c, visor, paint);
  }
  const geometry = new BufferGeometry();
  for (const [name, values] of [['position', positions], ['normal', normals], ['color', colours]] as const) {
    geometry.setAttribute(name, new BufferAttribute(new Float32Array(values), 3));
  }
  return geometry;
}

let material: MeshPhysicalNodeMaterial | undefined;
const geometries = new Map<number, BufferGeometry>();

/** One to put into the socket `Head`. Its colour depends on the seed. */
export function createRiderHelmet(seed: number): Mesh {
  const colour = SHELLS[Math.abs(seed) % SHELLS.length] ?? SHELLS[0];
  let geometry = geometries.get(colour);
  if (!geometry) geometries.set(colour, (geometry = createGeometry(new Color(colour))));
  material ??= new MeshPhysicalNodeMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06 });
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
