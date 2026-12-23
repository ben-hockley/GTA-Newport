/** Streets to look at buildings in. Flat, because #10's ground and #11's roads are not part of this. */
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BoxGeometry, type BufferGeometry, Group, type Material, Mesh, PlaneGeometry } from 'three/webgpu';
import { materials } from '../../engine/materials.ts';
import { BUILDING_STYLES, type BuildingStyle, type Plot } from '../../world/buildings/plot.ts';
import { buildingRow, type RowOptions } from '../../world/buildings/row.ts';

export const VIEWS = ['terrace', 'terrace-close', 'bays', 'high-street', 'shop-close', ...BUILDING_STYLES, 'back-lane', 'roofs', 'ten-streets', 'city', 'district', 'parade'] as const;
export type ViewName = (typeof VIEWS)[number];

export interface Street {
  plots: Plot[];
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  /** Ground, half as wide as this. */
  reach: number;
  /** Width of the area that needs shadows. */
  shadows: number;
  /** Roads along x at these z. */
  roads: number[];
  /** From the middle of a road to the front walls. */
  front: number;
}

type Row = Pick<RowOptions, 'style' | 'seed' | 'wear' | 'storeys'>;

/** Both sides of a road along x. The side at -z faces south, towards the sun. */
function pair(z: number, front: number, length: number, north: Row, south: Row): Plot[] {
  const half = length / 2;
  const names = new Set<string>();
  return [
    ...buildingRow({ ...north, names, from: [-half, z - front], to: [half, z - front] }),
    ...buildingRow({ ...south, names, from: [half, z + front], to: [-half, z + front] }),
  ];
}

export function street(view: ViewName, seed: number, wear: number): Street {
  const base = { fov: 55, reach: 90, shadows: 70, roads: [0], front: 6 };
  const terrace = { style: 'victorian-terrace', seed, wear } as const;
  const bays = { style: 'bay-terrace', seed, wear } as const;
  const shops = { style: 'high-street', seed, wear } as const;
  switch (view) {
    case 'terrace':
      return { ...base, plots: pair(0, 6, 90, terrace, { ...terrace, seed: seed + 1 }), position: [-14, 1.7, 3.6], target: [6, 2.9, -6] };
    case 'terrace-close':
      return { ...base, plots: pair(0, 6, 60, terrace, { ...terrace, seed: seed + 1 }), position: [-3, 1.7, -1], target: [0.5, 2.0, -6] };
    case 'bays':
      return { ...base, front: 8, plots: pair(0, 8, 90, bays, { ...bays, seed: seed + 1 }), position: [-13, 1.7, 3.4], target: [6, 3, -8] };
    case 'high-street':
      return { ...base, front: 7, plots: pair(0, 7, 100, shops, { ...shops, seed: seed + 1 }), position: [-17, 1.7, 3.5], target: [8, 4.6, -7] };
    case 'shop-close':
      return { ...base, front: 7, plots: pair(0, 7, 60, shops, { ...shops, seed: seed + 1 }), position: [-3.5, 1.7, -2], target: [1, 2.2, -7] };
    case 'back-lane':
      return { ...base, front: 24, plots: pair(0, 24, 60, terrace, terrace).map((plot) => ({ ...plot, turn: plot.turn + Math.PI })), position: [-12, 6, -4], target: [0, 3, -16], roads: [] };
    case 'roofs':
      return { ...base, plots: [...pair(0, 6, 90, terrace, { ...terrace, seed: seed + 1 }), ...pair(-34, 7, 90, shops, bays)], position: [-30, 17, 16], target: [4, 4, -14] };
    case 'ten-streets': {
      const plots = Array.from({ length: 5 }, (_, i) => pair(i * -36, 6, 110, { ...terrace, seed: seed + i * 2 }, { ...(i % 2 ? bays : terrace), seed: seed + i * 2 + 1 })).flat();
      return { ...base, plots, position: [-40, 34, 46], target: [6, 0, -50], reach: 160, shadows: 180, roads: [0, -36, -72, -108, -144] };
    }
    case 'city':
    case 'district': {
      // `district` has streets on every side, as the game will: what is behind the camera still throws shadows.
      const [length, reach] = view === 'city' ? [150, 420] : [440, 520];
      const kinds: Row['style'][] = ['victorian-terrace', 'high-street', 'bay-terrace', 'victorian-terrace', [['high-street', 0.6], ['civic-stone', 0.15], ['modern-retail', 0.1], ['concrete-block', 0.15]], 'bay-terrace'];
      const roads = Array.from({ length: 9 }, (_, i) => i * -40);
      const plots = roads.flatMap((z, i) => pair(z, 7, length, { style: kinds[i % kinds.length] ?? 'high-street', seed: seed + i * 2, wear }, { style: kinds[(i + 1) % kinds.length] ?? 'high-street', seed: seed + i * 2 + 1, wear }));
      const seen: Pick<Street, 'position' | 'target'> = view === 'city' ? { position: [0, 30, 60], target: [0, 0, -90] } : { position: [-60, 1.7, -157], target: [20, 4, -166] };
      return { ...base, ...seen, front: 7, plots, fov: 60, reach, shadows: 160, roads };
    }
    case 'parade': {
      const roads = BUILDING_STYLES.map((_, i) => i * -80);
      const plots = BUILDING_STYLES.flatMap((style, i) => buildingRow({ style, seed, wear, from: [-35, i * -80 - 9], to: [35, i * -80 - 9] }));
      return { ...base, front: 9, plots, position: [-20, 4, 14], target: [0, 4, -9], reach: 420, shadows: 1300, roads };
    }
    default:
      return single(view, seed, wear, base);
  }
}

/** Three of one style side by side, from across the road. */
function single(style: BuildingStyle, seed: number, wear: number, base: Pick<Street, 'fov' | 'reach' | 'shadows' | 'roads'>): Street {
  const lengths: Record<BuildingStyle, number> = {
    'victorian-terrace': 15,
    'bay-terrace': 18,
    'high-street': 22,
    'concrete-block': 48,
    'modern-retail': 50,
    warehouse: 34,
    'industrial-shed': 62,
    'semi-detached': 36,
    'civic-stone': 42,
  };
  const length = lengths[style];
  const front = style === 'semi-detached' ? 10 : 9;
  const plots = buildingRow({ style, seed, wear, from: [-length / 2, -front], to: [length / 2, -front] });
  const back = length * 0.62;
  return { ...base, front, plots, position: [-length * 0.32, 2.2 + length * 0.05, back - front], target: [length * 0.02, style === 'concrete-block' ? 9 : length * 0.09 + 1, -front] };
}

export async function ground({ reach, roads, front }: Street): Promise<Group> {
  const get = (name: Parameters<typeof materials.get>[0]): Promise<Material> => materials.get(name, { mapping: 'world' });
  const [asphalt, slabs, kerb, yard] = await Promise.all([get('asphalt-worn'), get('paving-slabs'), get('concrete-cast'), get('concrete-ground')]);
  const footway = 2;
  const half = front - footway;
  // In pieces, because drawing without a graphics card sometimes loses a triangle that reaches far behind the camera.
  const flat = (width: number, depth: number, y: number, z: number): BufferGeometry => new PlaneGeometry(width, depth, Math.ceil(width / 30), Math.ceil(depth / 30)).rotateX(-Math.PI / 2).translate(0, y, z);
  const sides = roads.flatMap((z) => [-1, 1].map((side) => ({ z, side })));
  const layers: [Material, BufferGeometry[]][] = [
    // Sunken roads need the yard below them.
    [yard, [flat(reach * 2, reach * 2, roads.length > 0 ? -0.14 : -0.03, roads.length > 1 ? -reach * 0.5 : 0)]],
    [asphalt, roads.map((z) => flat(reach * 2, half * 2, -0.12, z))],
    [slabs, sides.map(({ z, side }) => flat(reach * 2, footway, 0, z + side * (half + footway / 2)))],
    [kerb, sides.map(({ z, side }) => new BoxGeometry(reach * 2, 0.14, 0.15).translate(0, -0.066, z + side * (half - 0.05)))],
  ];
  const group = new Group();
  for (const [material, pieces] of layers) {
    if (pieces.length === 0) continue;
    const mesh = new Mesh(mergeGeometries(pieces), material);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
