/**
 * What the bridge's flat sheets are made of: wire netting, thin bars and grating close up, and whole lattices from far
 * away. None of it is cut out: a sheet is drawn as see-through as the pattern is on average within each pixel. So it
 * turns into an even veil instead of flickering against the sky.
 */
import { attribute, cameraPosition, dot, faceDirection, float, floor, fract, fwidth, max, min, mix, normalViewGeometry, normalWorldGeometry, normalize, positionWorld, select, smoothstep, texture, uv, vec3, vec4 } from 'three/tsl';
import { DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, MeshStandardNodeMaterial, type Node, RedFormat, RepeatWrapping, UnsignedByteType } from 'three/webgpu';

type Float = Node<'float'>;

/** The slots of flat sheets, and the number that the mesh stores for each. */
export const WEAVES = { 'lattice-mesh': 0, 'lattice-bars': 1, 'lattice-grate': 2 } as const;
export const FAR_SLOT = 'lattice-far';
export const isSheet = (slot: string): boolean => slot in WEAVES || slot === FAR_SLOT;

/** The share of a pixel that stripes cover: `filled` of every whole number of `at`. */
function stripes(at: Float, filled: Float | number): Float {
  const wide = max(fwidth(at), 1e-4);
  const sum = (x: Float): Float => floor(x).mul(filled).add(min(fract(x), filled));
  return sum(at.add(wide.mul(0.5))).sub(sum(at.sub(wide.mul(0.5)))).div(wide).clamp(0, 1);
}

/** Close up. The attribute `weave` says which pattern, and the UVs are metres. */
export function createSheets(colours: Record<keyof typeof WEAVES, readonly [number, number, number]>): MeshStandardNodeMaterial {
  const weave = attribute<'float'>('weave', 'float');
  const at = uv();
  const both = (a: Float, b: Float): Float => float(1).sub(a.oneMinus().mul(b.oneMinus()));
  const net = both(stripes(at.x.add(at.y).div(0.075), 0.075), stripes(at.x.sub(at.y).div(0.075), 0.075));
  const bars = stripes(at.x.div(0.16), 0.15);
  // The grating's bars stand on edge, so it closes up when seen from the side.
  const steep = dot(normalize(positionWorld.sub(cameraPosition)), normalWorldGeometry).abs().max(0.05);
  const deep = float(0.1).div(steep).add(0.12).min(0.95);
  const grate = both(stripes(at.y.div(0.034), deep), stripes(at.x.div(0.11), 0.1));
  const paint = (name: keyof typeof WEAVES): Node<'vec3'> => vec3(...colours[name]);

  const material = new MeshStandardNodeMaterial({ name: 'transporter-sheets', transparent: true, depthWrite: false, side: DoubleSide, roughness: 0.6, metalness: 0.2 });
  material.colorNode = vec4(
    select(weave.lessThan(0.5), paint('lattice-mesh'), select(weave.lessThan(1.5), paint('lattice-bars'), paint('lattice-grate'))),
    select(weave.lessThan(0.5), net, select(weave.lessThan(1.5), bars, grate)),
  );
  return material;
}

const SIZE = 64;
/** Finer than the picture in each direction, for soft edges. */
const FINE = 4;

/** Whether steel covers a point of a bay, for the four columns of the picture. u runs across a leg, or up a girder. */
const COLUMNS: readonly ((u: number, v: number) => boolean)[] = [
  // The wide side of a leg: posts, a level bar, an upright in the middle and four crossing diagonals.
  (u, v) => u < 0.05 || u > 0.95 || v < 0.065 || Math.abs(u - 0.5) < 0.014
    || [[0, 0.5], [0.5, 0], [0.5, 1], [1, 0.5]].some(([a = 0, b = 0]) => Math.abs(u - a - (b - a) * v) < 0.019),
  // Its narrow side.
  (u, v) => u < 0.13 || u > 0.87 || v < 0.06 || Math.abs(v - 0.5) < 0.02 || Math.abs(u - v) < 0.05 || Math.abs(u - 1 + v) < 0.05,
  // Two bays of a girder with its railing: both flanges, uprights and thin crossing rods.
  (u, v) => u < 0.15 || u > 0.92 || fract1(v * 2 + 0.07) < 0.14 || Math.abs(u - v) < 0.022 || Math.abs(u - 1 + v) < 0.022 || Math.abs(u - 0.34) < 0.012,
  // The floor from above and below: two walkways, cross beams and bracing.
  (u, v) => (Math.abs(Math.abs(u - 0.5) - 0.38) < 0.082 && fract1(v * 24) < 0.6) || fract1(v * 2 + 0.03) < 0.06 || Math.abs(u - v) < 0.02 || Math.abs(u - 1 + v) < 0.02,
];
const fract1 = (value: number): number => value - Math.floor(value);

/** How much steel there is in each spot, 0 to 255. Four columns side by side. */
export function drawLattices(): Uint8Array<ArrayBuffer> {
  const data = new Uint8Array(SIZE * 4 * SIZE);
  COLUMNS.forEach((covers, column) => {
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        let hits = 0;
        for (let i = 0; i < FINE * FINE; i++) {
          // The sheets keep a little off the edges of their column, for the smaller copies.
          const u = ((x + ((i % FINE) + 0.5) / FINE) / SIZE - 0.04) / 0.92;
          if (covers(u, (y + (Math.floor(i / FINE) + 0.5) / FINE) / SIZE)) hits++;
        }
        data[y * SIZE * 4 + column * SIZE + x] = Math.round((hits / FINE ** 2) * 255);
      }
    }
  });
  return data;
}

/** Far away. The UVs choose a column of the picture, and count bays upwards. */
export function createFarLattice(colour: Node<'vec3'>, glow: Node<'vec3'>): { material: MeshStandardNodeMaterial; picture: DataTexture } {
  const picture = new DataTexture(drawLattices(), SIZE * 4, SIZE, RedFormat, UnsignedByteType);
  picture.wrapT = RepeatWrapping;
  picture.magFilter = LinearFilter;
  picture.minFilter = LinearMipmapLinearFilter;
  picture.generateMipmaps = true;
  picture.anisotropy = 8;
  picture.needsUpdate = true;
  // Against a hazy sky a thin veil would be lost, where in truth every bar still catches the eye.
  const away = positionWorld.sub(cameraPosition).length();
  const covered = mix(texture(picture, uv()).r, texture(picture, uv()).r.sqrt(), smoothstep(250, 1100, away).mul(0.85));
  const material = new MeshStandardNodeMaterial({ name: 'transporter-far', transparent: true, depthWrite: false, side: DoubleSide, roughness: 0.65, metalness: 0.2 });
  material.colorNode = vec4(colour, covered);
  // Bars have sides of every kind. The sheet's own direction shows only half.
  material.normalNode = normalize(mix(normalViewGeometry.mul(faceDirection), vec3(0, 0, 1), 0.4));
  material.emissiveNode = glow;
  return { material, picture };
}
