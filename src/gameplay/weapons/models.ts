/**
 * The weapons as they are seen: built by code, each a single mesh, with the magazine apart so that it can come out. No
 * real maker's design is copied.
 *
 * In the space of the hand, -z is the barrel, +y is up and the origin is the middle of the fist, in metres.
 */
import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, LatheGeometry, Matrix4, Mesh, MeshStandardNodeMaterial, Object3D, Shape, Vector2, Vector3 } from 'three/webgpu';
import { attribute } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { WeaponId } from './catalogue.ts';

interface Finish {
  readonly colour: string;
  readonly rough: number;
  readonly metal: number;
}
const STEEL: Finish = { colour: '#33363a', rough: 0.42, metal: 0.85 };
const WORN: Finish = { colour: '#75787b', rough: 0.35, metal: 0.95 };
const POLYMER: Finish = { colour: '#1b1c1d', rough: 0.72, metal: 0 };
const WALNUT: Finish = { colour: '#5a3a24', rough: 0.5, metal: 0 };
const ASH: Finish = { colour: '#a27c4e', rough: 0.52, metal: 0 };
const TAPE: Finish = { colour: '#23272b', rough: 0.85, metal: 0 };
const BRASS: Finish = { colour: '#a7823a', rough: 0.35, metal: 0.9 };
const GLASS: Finish = { colour: '#3c5434', rough: 0.12, metal: 0 };
const RAG: Finish = { colour: '#b9ad97', rough: 0.95, metal: 0 };
const RED: Finish = { colour: '#7c1f1a', rough: 0.55, metal: 0 };

type Place = readonly [x: number, y: number, z: number];
const tint = new Color();

function finished(geometry: BufferGeometry, { colour, rough, metal }: Finish): BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  flat.deleteAttribute('uv');
  const count = flat.getAttribute('position').count;
  const colours = new Float32Array(count * 3);
  const looks = new Float32Array(count * 2);
  tint.set(colour);
  for (let i = 0; i < count; i++) {
    tint.toArray(colours, i * 3);
    looks[i * 2] = rough;
    looks[i * 2 + 1] = metal;
  }
  flat.setAttribute('color', new BufferAttribute(colours, 3));
  flat.setAttribute('look', new BufferAttribute(looks, 2));
  return flat;
}

const turned = new Matrix4();

/** Seen from its right side: points are (forwards, up). Given its width, with bevelled edges. */
function plate(outline: readonly (readonly [ahead: number, up: number])[], width: number, finish: Finish, { bevel = 0.0015, x = 0, holes = [] as readonly (readonly (readonly [number, number])[])[] } = {}): BufferGeometry {
  const shape = new Shape(outline.map(([a, u]) => new Vector2(a, u)));
  for (const hole of holes) shape.holes.push(new Shape(hole.map(([a, u]) => new Vector2(a, u))));
  const depth = Math.max(0.0005, width - bevel * 2);
  const geometry = new ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 4 });
  geometry.translate(0, 0, -depth / 2);
  // From (forwards, up, side) to the hand's own space.
  geometry.applyMatrix4(turned.makeRotationY(Math.PI / 2));
  geometry.translate(x, 0, 0);
  return finished(geometry, finish);
}

/** A tube along the barrel. `at` is its front end. */
function tube(radius: number, length: number, at: Place, finish: Finish, { open = false, sides = 14, back = radius } = {}): BufferGeometry {
  const geometry = new CylinderGeometry(radius, back, length, sides, 1, open);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(at[0], at[1], at[2] + length / 2);
  return finished(geometry, finish);
}

/** Turned on a lathe, along -z. Points are (radius, forwards). */
function lathe(points: readonly (readonly [radius: number, ahead: number])[], finish: Finish, sides = 16): BufferGeometry {
  const geometry = new LatheGeometry(points.map(([r, a]) => new Vector2(r, a)), sides);
  geometry.rotateX(-Math.PI / 2);
  return finished(geometry, finish);
}

/** Grooves for the fingers on a slide or a fore-end. */
const ribs = (count: number, from: number, step: number, up: number, tall: number, width: number, finish: Finish): BufferGeometry[] =>
  Array.from({ length: count }, (_, i) => {
    const a = from + i * step;
    return plate([[a, up], [a + step * 0.45, up], [a + step * 0.45, up + tall], [a, up + tall]], width, finish, { bevel: 0.0004 });
  });

export interface Parts {
  readonly body: readonly BufferGeometry[];
  readonly magazine?: readonly BufferGeometry[];
  /** Where bullets come out, where cases do, and where the left hand holds it. */
  readonly muzzle: Place;
  readonly port?: Place;
  readonly support?: Place;
  /** Moves it in the hand, so that the fist is where it should be. */
  readonly offset?: Place;
}

const PARTS: Readonly<Record<WeaponId, (() => Parts) | undefined>> = {
  fists: undefined,
  pistol: () => ({
    muzzle: [0, 0.048, -0.137],
    port: [0.014, 0.056, -0.03],
    body: [
      // Slide, frame, grip, guard, sights.
      plate([[-0.055, 0.034], [0.128, 0.034], [0.132, 0.04], [0.132, 0.06], [0.126, 0.065], [-0.05, 0.065], [-0.058, 0.056]], 0.026, STEEL, { bevel: 0.0025 }),
      ...ribs(7, -0.048, 0.0055, 0.038, 0.021, 0.0274, STEEL),
      plate([[-0.052, 0.018], [-0.02, 0.012], [0.055, 0.016], [0.118, 0.02], [0.118, 0.034], [-0.055, 0.034], [-0.066, 0.028]], 0.024, POLYMER),
      plate([[-0.052, 0.02], [-0.006, 0.02], [-0.017, -0.03], [-0.026, -0.066], [-0.068, -0.062], [-0.057, -0.018]], 0.029, POLYMER, { bevel: 0.004 }),
      plate([[-0.012, 0.02], [0.052, 0.02], [0.046, -0.012], [0.004, -0.016], [-0.012, -0.004]], 0.009, POLYMER, { holes: [[[-0.004, 0.015], [0.042, 0.015], [0.038, -0.007], [0.007, -0.01], [-0.006, -0.001]]] }),
      plate([[0.008, 0.014], [0.014, 0.014], [0.012, -0.004], [0.007, -0.005]], 0.006, STEEL, { bevel: 0.0006 }),
      plate([[0.114, 0.064], [0.124, 0.064], [0.122, 0.071], [0.116, 0.071]], 0.004, STEEL, { bevel: 0.0004 }),
      plate([[-0.052, 0.064], [-0.043, 0.064], [-0.044, 0.071], [-0.052, 0.071]], 0.005, STEEL, { bevel: 0.0004, x: -0.006 }),
      plate([[-0.052, 0.064], [-0.043, 0.064], [-0.044, 0.071], [-0.052, 0.071]], 0.005, STEEL, { bevel: 0.0004, x: 0.006 }),
      plate([[0.002, 0.053], [0.032, 0.053], [0.032, 0.0655], [0.002, 0.0655]], 0.018, WORN, { bevel: 0.0004, x: 0.0052 }),
      tube(0.0072, 0.03, [0, 0.048, -0.137], WORN),
    ],
    magazine: [plate([[-0.062, -0.06], [-0.02, -0.064], [-0.02, -0.072], [-0.064, -0.069]], 0.03, POLYMER), plate([[-0.05, 0.01], [-0.016, 0.01], [-0.03, -0.062], [-0.06, -0.058]], 0.02, WORN)],
  }),
  smg: () => ({
    muzzle: [0, 0.052, -0.255],
    port: [0.02, 0.055, -0.055],
    body: [
      plate([[-0.115, 0.028], [0.15, 0.028], [0.155, 0.034], [0.155, 0.07], [0.15, 0.078], [-0.105, 0.078], [-0.118, 0.066]], 0.038, STEEL, { bevel: 0.004 }),
      ...ribs(9, 0.045, 0.011, 0.036, 0.03, 0.0395, POLYMER),
      plate([[-0.03, 0.03], [0.02, 0.03], [0.008, -0.068], [-0.036, -0.064]], 0.031, POLYMER, { bevel: 0.004 }),
      plate([[0.012, 0.03], [0.074, 0.03], [0.07, -0.006], [0.018, -0.01]], 0.009, STEEL, { holes: [[[0.02, 0.025], [0.066, 0.025], [0.063, -0.001], [0.024, -0.004]]] }),
      plate([[0.028, 0.026], [0.034, 0.026], [0.032, 0.004], [0.026, 0.004]], 0.006, WORN, { bevel: 0.0006 }),
      // A stock of wire, folded along the top.
      plate([[-0.118, 0.079], [0.11, 0.079], [0.11, 0.084], [-0.118, 0.084]], 0.005, WORN, { x: -0.012, bevel: 0.0008 }),
      plate([[-0.118, 0.079], [0.11, 0.079], [0.11, 0.084], [-0.118, 0.084]], 0.005, WORN, { x: 0.012, bevel: 0.0008 }),
      plate([[0.106, 0.04], [0.112, 0.04], [0.112, 0.088], [0.106, 0.088]], 0.032, WORN, { bevel: 0.0008 }),
      plate([[0.13, 0.077], [0.142, 0.077], [0.138, 0.096], [0.133, 0.096]], 0.005, STEEL, { bevel: 0.0006 }),
      tube(0.0105, 0.1, [0, 0.052, -0.25], STEEL),
      tube(0.0135, 0.02, [0, 0.052, -0.255], WORN),
      plate([[0.03, 0.05], [0.08, 0.05], [0.08, 0.068], [0.03, 0.068]], 0.012, WORN, { bevel: 0.0005, x: 0.0145 }),
      plate([[0.085, 0.056], [0.095, 0.056], [0.095, 0.064], [0.085, 0.064]], 0.02, WORN, { bevel: 0.001, x: -0.022 }),
    ],
    magazine: [plate([[-0.026, 0.02], [0.006, 0.02], [-0.002, -0.17], [-0.034, -0.168]], 0.021, STEEL, { bevel: 0.002 })],
  }),
  shotgun: () => ({
    muzzle: [0, 0.078, -0.72],
    port: [0.02, 0.068, -0.13],
    support: [0, 0.012, -0.4],
    body: [
      // Stock, receiver, barrel, tube and pump.
      plate([[0.03, 0.045], [0.0, 0.018], [-0.05, -0.022], [-0.1, -0.03], [-0.33, -0.085], [-0.35, -0.08], [-0.35, 0.028], [-0.34, 0.036], [-0.1, 0.05], [0.03, 0.082]], 0.038, WALNUT, { bevel: 0.007 }),
      plate([[-0.352, -0.084], [-0.366, -0.08], [-0.366, 0.03], [-0.352, 0.034]], 0.038, POLYMER, { bevel: 0.004 }),
      plate([[0.01, 0.028], [0.2, 0.028], [0.215, 0.036], [0.215, 0.094], [0.05, 0.096], [0.01, 0.084]], 0.04, STEEL, { bevel: 0.004 }),
      plate([[0.03, 0.03], [0.11, 0.03], [0.104, -0.004], [0.042, -0.008]], 0.01, STEEL, { holes: [[[0.04, 0.025], [0.1, 0.025], [0.096, 0.002], [0.05, -0.001]]] }),
      plate([[0.062, 0.028], [0.068, 0.028], [0.064, 0.006], [0.058, 0.006]], 0.007, WORN, { bevel: 0.0006 }),
      plate([[0.1, 0.056], [0.165, 0.056], [0.165, 0.078], [0.1, 0.078]], 0.012, WORN, { bevel: 0.0005, x: 0.0155 }),
      tube(0.0125, 0.52, [0, 0.078, -0.72], STEEL),
      tube(0.0135, 0.4, [0, 0.048, -0.61], STEEL),
      tube(0.0165, 0.02, [0, 0.048, -0.62], STEEL),
      lathe([[0.012, 0.3], [0.022, 0.303], [0.0235, 0.32], [0.0235, 0.46], [0.0215, 0.475], [0.012, 0.478]], WALNUT).translate(0, 0.048, 0),
      ...Array.from({ length: 8 }, (_, i) => tube(0.0242, 0.004, [0, 0.048, -0.335 - i * 0.016], WALNUT)),
      tube(0.0032, 0.007, [0, 0.0935, -0.712], BRASS),
    ],
  }),
  rifle: () => ({
    muzzle: [0, 0.075, -0.665],
    port: [0.022, 0.075, -0.13],
    support: [0, 0.008, -0.33],
    body: [
      plate([[-0.045, 0.05], [-0.075, 0.03], [-0.29, -0.03], [-0.31, -0.028], [-0.31, 0.074], [-0.3, 0.082], [-0.1, 0.086], [-0.045, 0.086]], 0.034, POLYMER, { bevel: 0.006, holes: [[[-0.12, 0.058], [-0.12, 0.034], [-0.265, -0.006], [-0.275, 0.004], [-0.275, 0.05], [-0.265, 0.058]]] }),
      plate([[-0.31, -0.034], [-0.324, -0.03], [-0.324, 0.076], [-0.31, 0.08]], 0.036, TAPE, { bevel: 0.004 }),
      plate([[-0.05, 0.04], [0.02, 0.026], [0.19, 0.03], [0.2, 0.04], [0.2, 0.096], [0.19, 0.102], [-0.04, 0.102], [-0.05, 0.094]], 0.04, STEEL, { bevel: 0.004 }),
      plate([[-0.032, 0.034], [0.018, 0.034], [-0.006, -0.066], [-0.052, -0.058]], 0.03, POLYMER, { bevel: 0.005 }),
      plate([[0.008, 0.03], [0.072, 0.03], [0.068, -0.004], [0.014, -0.008]], 0.009, STEEL, { holes: [[[0.016, 0.025], [0.064, 0.025], [0.061, 0.001], [0.021, -0.002]]] }),
      plate([[0.026, 0.026], [0.032, 0.026], [0.029, 0.006], [0.023, 0.006]], 0.006, WORN, { bevel: 0.0006 }),
      // Handguard with vents.
      plate([[0.2, 0.034], [0.42, 0.04], [0.42, 0.098], [0.2, 0.102]], 0.042, POLYMER, {
        bevel: 0.006,
        holes: [0, 1, 2, 3].map((i) => [[0.225 + i * 0.047, 0.06], [0.255 + i * 0.047, 0.06], [0.258 + i * 0.047, 0.076], [0.228 + i * 0.047, 0.076]] as const),
      }),
      // What is seen through them.
      plate([[0.205, 0.05], [0.415, 0.05], [0.415, 0.086], [0.205, 0.086]], 0.034, TAPE),
      tube(0.0085, 0.26, [0, 0.075, -0.645], STEEL),
      tube(0.0125, 0.045, [0, 0.075, -0.665], STEEL, { sides: 10 }),
      tube(0.014, 0.018, [0, 0.075, -0.47], STEEL),
      plate([[0.452, 0.085], [0.47, 0.085], [0.464, 0.124], [0.458, 0.124]], 0.006, STEEL, { bevel: 0.0008 }),
      // A small sight on a rail.
      plate([[-0.03, 0.102], [0.18, 0.102], [0.18, 0.109], [-0.03, 0.109]], 0.018, STEEL, { bevel: 0.0008 }),
      plate([[0.04, 0.109], [0.1, 0.109], [0.1, 0.12], [0.04, 0.12]], 0.026, POLYMER),
      tube(0.0185, 0.07, [0, 0.136, -0.108], POLYMER, { open: true, sides: 18 }),
      tube(0.0155, 0.07, [0, 0.136, -0.108], TAPE, { open: true, sides: 18 }),
      plate([[0.09, 0.066], [0.165, 0.066], [0.165, 0.086], [0.09, 0.086]], 0.012, WORN, { bevel: 0.0005, x: 0.0155 }),
    ],
    magazine: [plate([[0.088, 0.034], [0.15, 0.034], [0.16, -0.05], [0.184, -0.125], [0.126, -0.142], [0.1, -0.06]], 0.024, STEEL, { bevel: 0.0025 })],
  }),
  bat: () => ({
    muzzle: [0, 0, -0.55],
    body: [
      lathe([[0, -0.075], [0.021, -0.073], [0.022, -0.06], [0.0145, -0.05], [0.0135, 0.1], [0.016, 0.22], [0.024, 0.36], [0.0295, 0.5], [0.031, 0.62], [0.0285, 0.67], [0.018, 0.688], [0, 0.692]], ASH, 20),
      lathe([[0.0146, -0.048], [0.0153, -0.046], [0.0148, 0.02], [0.0152, 0.1], [0.0162, 0.17], [0.0158, 0.172]], TAPE, 16),
      ...Array.from({ length: 10 }, (_, i) => tube(0.0163 + i * 0.00006, 0.003, [0, 0, 0.034 - i * 0.021], TAPE)),
      tube(0.0302, 0.012, [0, 0, -0.55], RED),
      tube(0.0306, 0.005, [0, 0, -0.575], RED),
    ],
  }),
  knife: () => ({
    muzzle: [0, 0, -0.2],
    body: [
      plate([[-0.055, -0.013], [-0.062, -0.004], [-0.058, 0.012], [0.05, 0.014], [0.05, -0.01], [0.0, -0.007]], 0.018, POLYMER, { bevel: 0.004 }),
      plate([[0.05, -0.012], [0.058, -0.012], [0.058, 0.014], [0.05, 0.014]], 0.014, WORN, { bevel: 0.001 }),
      plate([[0.058, 0.0125], [0.15, 0.0125], [0.225, -0.006], [0.19, -0.0115], [0.12, -0.0155], [0.058, -0.0155]], 0.0026, WORN, { bevel: 0.0011 }),
      ...[-0.035, -0.005, 0.03].map((a) => finished(new CylinderGeometry(0.0032, 0.0032, 0.0192, 8).rotateZ(Math.PI / 2).translate(0, 0.002, -a), WORN)),
    ],
  }),
  'petrol-bomb': () => ({
    muzzle: [0, 0, -0.2],
    // Held by its neck, with the bottom up and away.
    offset: [0, 0, 0.02],
    body: [
      lathe([[0, -0.13], [0.031, -0.13], [0.034, -0.125], [0.034, 0.01], [0.03, 0.035], [0.016, 0.07], [0.0135, 0.115], [0.0155, 0.117], [0.0155, 0.128], [0.0115, 0.128]], GLASS, 18),
      lathe([[0.0112, 0.115], [0.013, 0.13], [0.02, 0.145], [0.014, 0.165], [0.021, 0.185], [0.006, 0.2]], RAG, 7),
      lathe([[0.0346, -0.1], [0.0346, -0.03]], RAG, 18),
    ],
  }),
};

let shared: MeshStandardNodeMaterial | undefined;
/** One for all of them, so that whoever carries one costs a single draw call. */
function material(): MeshStandardNodeMaterial {
  if (shared) return shared;
  shared = new MeshStandardNodeMaterial({ name: 'weapons', vertexColors: true, side: DoubleSide });
  const look = attribute<'vec2'>('look', 'vec2');
  shared.roughnessNode = look.x;
  shared.metalnessNode = look.y;
  return shared;
}

/** A weapon to put in a hand. */
export class WeaponModel {
  readonly object = new Object3D();
  readonly muzzle: Vector3;
  readonly port: Vector3;
  readonly support: Vector3 | undefined;
  readonly magazine: Mesh | undefined;
  /** Moves back as it fires. */
  readonly #inner = new Object3D();
  #back = 0;

  constructor({ body, magazine, muzzle, port, support, offset }: Parts) {
    this.object.add(this.#inner);
    this.#inner.add(mesh(body));
    if (magazine) {
      this.magazine = mesh(magazine);
      this.#inner.add(this.magazine);
    }
    if (offset) for (const child of this.#inner.children) child.position.set(...offset);
    this.muzzle = new Vector3(...muzzle);
    this.port = new Vector3(...(port ?? muzzle));
    this.support = support && new Vector3(...support);
  }

  /** `metres` back into the hand. */
  kick(metres: number): void {
    this.#back = metres;
  }

  update(dt: number): void {
    if (this.#back < 1e-4) return;
    this.#back *= Math.exp(-dt * 16);
    this.#inner.position.z = this.#back;
    this.#inner.rotation.x = this.#back * 2.4;
  }
}

function mesh(parts: readonly BufferGeometry[]): Mesh {
  const merged = mergeGeometries([...parts]);
  for (const part of parts) part.dispose();
  merged.computeBoundingSphere();
  const made = new Mesh(merged, material());
  made.castShadow = true;
  made.receiveShadow = true;
  return made;
}

const kept = new Map<WeaponId, WeaponModel>();
/** The player's own. The same object every time. */
export function modelOf(id: WeaponId): WeaponModel | undefined {
  let model = kept.get(id);
  const make = PARTS[id];
  if (!model && make) {
    model = new WeaponModel(make());
    kept.set(id, model);
  }
  return model;
}
