import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BoxGeometry, type BufferGeometry, Group, type Material, Mesh, MeshStandardMaterial, PlaneGeometry } from 'three/webgpu';
import type { MaterialName } from '../../engine/materials.ts';
import type { MaterialLibrary } from '../../render/materials/source.ts';
import { PROP_NAMES, type PropName } from '../../world/props/catalogue.ts';
import { footprint, type Placement } from '../../world/props/field.ts';
import { seeded } from '../../world/props/random.ts';
import { dress, type Strip } from '../../world/props/scatter.ts';

export interface View {
  object: Group;
  placements: Placement[];
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  /** Area that needs shadows, in metres. */
  shadows: number;
}

function floor(material: Material, width: number, depth: number, x = 0, z = 0, y = 0): Mesh {
  const mesh = new Mesh(new PlaneGeometry(width, depth).rotateX(-Math.PI / 2), material);
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  return mesh;
}

/** Every prop in rows, small ones in front. */
export async function sheet(library: MaterialLibrary): Promise<View> {
  const object = new Group();
  object.add(floor(await library.get('paving-slabs', { mapping: 'world' }), 200, 200));
  const names = PROP_NAMES.filter((name) => name !== 'shard');
  const isPlant = (name: PropName): boolean => name.startsWith('tree');
  const placements: Placement[] = [];
  let [x, z] = [0, 0];
  for (const name of [...names.filter((n) => !isPlant(n)), ...names.filter(isPlant)]) {
    const room = isPlant(name) ? 3.4 : Math.min(2.2, Math.max(0.62, footprint(name) + 0.28));
    if (x + room > 11 || (isPlant(name) && z > -40)) [x, z] = [-11, isPlant(name) ? (z > -40 ? -40 : z - 9) : z - 3.2];
    placements.push({ prop: name, x: x + room, z, turn: Math.PI });
    x += room * 2;
  }
  return { object, placements, position: [0, 9, 12], target: [0, 0, -9], fov: 50, shadows: 60 };
}

export async function one(library: MaterialLibrary, name: PropName): Promise<View> {
  const object = new Group();
  object.add(floor(await library.get('paving-slabs', { mapping: 'world' }), 80, 80));
  const size = name.startsWith('tree') ? 9 : Math.max(0.8, footprint(name) * 1.5);
  const placements: Placement[] = [
    { prop: name, x: 0, z: 0, turn: Math.PI },
    { prop: name, x: size * 2, z: -size, turn: Math.PI * 0.25 },
  ];
  return { object, placements, position: [size * 1.2, size * 1.1, size * 4.4], target: [size * 0.8, size * 0.62, 0], fov: 45, shadows: size * 8 };
}

/** A thousand mixed props in view, for counting draw calls. */
export async function thousand(library: MaterialLibrary): Promise<View> {
  const object = new Group();
  object.add(floor(await library.get('asphalt', { mapping: 'world' }), 400, 400));
  const random = seeded(1);
  const names = PROP_NAMES.filter((name) => name !== 'shard');
  const placements = Array.from({ length: 1100 }, (_, i): Placement => {
    const away = 6 + 42 * Math.sqrt(random());
    const angle = (random() - 0.5) * 1.05;
    return { prop: names[i % names.length] ?? 'cone', x: Math.sin(angle) * away, z: 6 - Math.cos(angle) * away, turn: random() * 6.28 };
  });
  return { object, placements, position: [0, 3, 8], target: [0, 1, -20], fov: 50, shadows: 90 };
}

/** Where a street's stand-in fronts have their doors, in metres along it. */
const DOORS = Array.from({ length: 22 }, (_, i) => ({ at: 3 + i * 6, width: 1 }));
const LENGTH = 130;

/** A row of plain fronts with doors and windows, only to judge the props against. */
async function fronts(library: MaterialLibrary, object: Group, x: number, out: 1 | -1, height: number, brick: MaterialName): Promise<void> {
  const [wall, stone, paint] = await Promise.all([library.get(brick, { mapping: 'world' }), library.get('dressed-stone', { mapping: 'world' }), library.get('painted-metal', { mapping: 'world' })]);
  const dark = new MeshStandardMaterial({ color: 0x15181a, roughness: 0.12 });
  const parts = new Map<Material, BufferGeometry[]>();
  const add = (material: Material, w: number, h: number, d: number, dx: number, y: number, z: number): void => {
    parts.set(material, [...(parts.get(material) ?? []), new BoxGeometry(d, h, w).translate(x - out * dx, y, z)]);
  };
  add(wall, LENGTH, height, 8, -4, height / 2, -LENGTH / 2);
  for (const { at } of DOORS) {
    add(paint, 1, 2.1, 0.06, 0, 1.05, -at);
    add(stone, 1.3, 0.18, 0.1, 0, 2.2, -at);
    add(dark, 3.4, 1.7, 0.04, 0, 1.4, -at - 2.9);
    add(stone, 5.9, 0.35, 0.16, 0, 3.1, -at - 1.4);
    for (const dz of [-1.2, 1.6]) for (let y = 4.6; y < height - 1; y += 3) {
      add(dark, 1.1, 1.6, 0.04, 0, y, -at - dz - 1.4);
      add(stone, 1.4, 0.12, 0.12, 0, y - 0.88, -at - dz - 1.4);
    }
  }
  // One mesh per material, or the stand-ins would cost far more draw calls than the props.
  for (const [material, boxes] of parts) {
    const mesh = new Mesh(mergeGeometries(boxes), material);
    mesh.castShadow = mesh.receiveShadow = true;
    object.add(mesh);
  }
}

function kerb(material: Material, x: number): Mesh {
  const mesh = new Mesh(new BoxGeometry(0.15, 0.12, LENGTH), material);
  mesh.position.set(x, 0.06, -LENGTH / 2);
  mesh.receiveShadow = true;
  return mesh;
}

/** A straight street with the rules at work, away from the camera along -z. */
export async function street(library: MaterialLibrary, look: 'shops' | 'homes' | 'pedestrian'): Promise<View> {
  const object = new Group();
  const [half, pavement] = look === 'pedestrian' ? [3, 3.5] : look === 'shops' ? [3.65, 3] : [3.3, 2.5];
  const garden = look === 'homes' ? 2.2 : 0;
  const [road, slabs, stone, gravel] = await Promise.all([
    library.get(look === 'pedestrian' ? 'paving-granite' : 'asphalt', { mapping: 'world' }),
    library.get('paving-slabs', { mapping: 'world' }),
    library.get('paving-granite', { mapping: 'world' }),
    library.get('concrete-ground', { mapping: 'world' }),
  ]);
  const flat = look === 'pedestrian';
  const foot = flat ? 0 : 0.12;
  const wide = pavement + garden;
  object.add(floor(road, half * 2, LENGTH + 60, 0, -LENGTH / 2));
  for (const side of [-1, 1]) {
    object.add(floor(slabs, wide, LENGTH, side * (half + wide / 2), -LENGTH / 2, foot));
    if (garden > 0) object.add(floor(gravel, garden, LENGTH, side * (half + pavement + garden / 2), -LENGTH / 2, foot + 0.01));
    if (!flat) object.add(kerb(stone, side * (half + 0.07)));
  }
  object.add(floor(await library.get('grass', { mapping: 'world' }), 160, 80, 0, -LENGTH - 40, -0.02));
  await Promise.all([
    fronts(library, object, -half - wide, -1, look === 'homes' ? 6.2 : 10, 'red-brick-old'),
    fronts(library, object, half + wide, 1, look === 'homes' ? 6.2 : 9, look === 'homes' ? 'red-brick-old' : 'yellow-brick'),
  ]);

  const line = [[0, 0], [0, -LENGTH]] as const;
  // The crossing is at 14 m, with signals before it. Nothing hides them.
  const gaps = flat ? [] : [[7.5, 17] as const];
  const strips = ([1, -1] as const).flatMap((side): Strip[] => {
    const shared = { line, side, doors: DOORS, against: side === -1, wear: look === 'homes' ? 0.8 : 0.45, heritage: flat };
    return [
      { ...shared, id: `dev-${look}`, look, offset: half, width: pavement, gaps, bus: look === 'shops' },
      ...(garden > 0 ? [{ ...shared, id: 'dev-garden', look: 'garden', offset: half + pavement, width: garden } satisfies Strip] : []),
    ];
  });
  const placements = dress(strips).map((placement) => ({ ...placement, y: foot }));
  if (!flat) {
    placements.push(
      { prop: 'signal-crossing', x: -half - 0.5, z: -10.4, y: foot, turn: Math.PI },
      { prop: 'signal', x: half + 0.5, z: -10.4, y: foot, turn: Math.PI },
    );
  }
  for (const [i, prop] of (['tree-plane', 'tree-lime', 'tree-birch', 'tree-conifer', 'tree-lime'] as const).entries()) {
    placements.push({ prop, x: i * 7 - 14, z: -LENGTH - 9 - (i % 2) * 5, y: 0, turn: i });
  }
  return { object, placements, position: [-half + 1.6, 1.75, 1], target: [half * 0.4, 1.9, -30], fov: 55, shadows: 60 };
}

/** Things to drive a box through, in a line along -z. */
export async function crashSite(library: MaterialLibrary): Promise<View> {
  const object = new Group();
  object.add(floor(await library.get('asphalt', { mapping: 'world' }), 200, 200));
  const line: PropName[] = ['cone', 'bin-wheelie', 'aboard-barber', 'bin-litter', 'sign-give-way', 'lamp-street', 'barrier', 'bin-post'];
  const placements = line.map((prop, i): Placement => ({ prop, x: (i % 3) * 0.5 - 0.5, z: 1 - i * 5, turn: Math.PI }));
  placements.push({ prop: 'bus-shelter-glass', x: 0, z: -42, turn: Math.PI });
  for (const prop of ['bus-shelter', 'bus-shelter-glass'] as const) placements.push({ prop, x: 4, z: -46, turn: Math.PI / 2 });
  placements.push({ prop: 'bench-stone', x: 0, z: -58, turn: 0 });
  return { object, placements, position: [-10, 4, -30], target: [0, 1, -40], fov: 55, shadows: 50 };
}
