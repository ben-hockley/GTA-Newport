/** Holes, dents, scorch marks and stains: flat pictures on what was hit, in one draw call. The oldest go first. */
import type { RigidBody } from '@dimforge/rapier3d-compat';
import { attribute, texture, uv, vec2, vec3 } from 'three/tsl';
import { ClampToEdgeWrapping, DataTexture, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, MeshStandardNodeMaterial, PlaneGeometry, Quaternion, RGBAFormat, SRGBColorSpace, Vector3 } from 'three/webgpu';
import type { Vec3 } from '../../../engine/contracts.ts';

const COUNT = 192;
/** The pictures lie side by side, each this many pixels wide. */
const CELL = 128;
export const Mark = { chip: 0, dent: 1, crater: 2, stain: 3, scorch: 4 } as const;
export type MarkKind = keyof typeof Mark;
const KINDS = Object.keys(Mark).length;
/** Metres above the surface. */
const LIFT = 0.006;

interface Moving {
  readonly body: RigidBody;
  readonly slot: number;
  /** Where it is on the body. */
  readonly local: Matrix4;
}

const FORWARD = new Vector3(0, 0, 1);
const [size, normal, place] = [new Vector3(), new Vector3(), new Vector3()];
const [turn, spin, bodyTurn] = [new Quaternion(), new Quaternion(), new Quaternion()];
const [matrix, inverse] = [new Matrix4(), new Matrix4()];
const ONE = new Vector3(1, 1, 1);

export class Marks {
  readonly mesh: InstancedMesh;
  readonly #cells = new InstancedBufferAttribute(new Float32Array(COUNT * 2), 2);
  /** By slot. */
  readonly #moving: (Moving | undefined)[] = [];
  #next = 0;

  constructor() {
    const geometry = new PlaneGeometry(1, 1);
    this.#cells.setUsage(DynamicDrawUsage);
    geometry.setAttribute('cell', this.#cells);
    this.mesh = new InstancedMesh(geometry, markMaterial(), COUNT);
    this.mesh.name = 'bullet-marks';
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.count = 0;
    this.mesh.renderOrder = 2;
  }

  /** `across` is its width in metres and `angle` turns it. A `body` that moves takes it along. */
  add(kind: MarkKind, at: Readonly<Vec3>, facing: Readonly<Vec3>, across: number, angle: number, body?: RigidBody | null): void {
    const slot = this.#next;
    this.#next = (slot + 1) % COUNT;
    normal.copy(facing);
    turn.setFromUnitVectors(FORWARD, normal).multiply(spin.setFromAxisAngle(FORWARD, angle));
    // Each a little higher than the last, so that two in the same place do not flicker.
    place.copy(at).addScaledVector(normal, LIFT + (slot % 8) * 0.0005);
    matrix.compose(place, turn, size.set(across, across, 1));
    this.#cells.setXY(slot, Mark[kind], angle);
    this.#cells.needsUpdate = true;
    this.#moving[slot] = undefined;
    if (body && !body.isFixed()) {
      inverse.compose(place.copy(body.translation()), bodyTurn.copy(body.rotation()), ONE).invert();
      this.#moving[slot] = { body, slot, local: matrix.clone().premultiply(inverse) };
    }
    this.#put(slot, matrix);
    this.mesh.count = Math.max(this.mesh.count, slot + 1);
  }

  update(): void {
    for (const each of this.#moving) {
      if (!each) continue;
      const { body, slot, local } = each;
      if (!body.isValid()) {
        this.#moving[slot] = undefined;
        this.#put(slot, matrix.makeScale(0, 0, 0));
      } else if (!body.isSleeping()) {
        matrix.compose(place.copy(body.translation()), bodyTurn.copy(body.rotation()), ONE).multiply(local);
        this.#put(slot, matrix);
      }
    }
  }

  #put(slot: number, at: Matrix4): void {
    this.mesh.setMatrixAt(slot, at);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshStandardNodeMaterial).dispose();
    this.mesh.dispose();
  }
}

/** Smooth noise from -1 to 1 that only depends on the angle and a seed. */
const wobble = (angle: number, seed: number): number =>
  (Math.sin(angle * 3 + seed) + Math.sin(angle * 5 + seed * 2.3) * 0.7 + Math.sin(angle * 11 + seed * 4.1) * 0.45 + Math.sin(angle * 23 + seed * 1.7) * 0.25) / 2.4;
const speckle = (x: number, y: number): number => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const between = (from: number, to: number, value: number): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

type Paint = (away: number, angle: number, grit: number) => readonly [grey: number, alpha: number, red?: number];
/** `away` is 0 in the middle and 1 at the edge. Grey is in sRGB. */
const PAINTS: Readonly<Record<MarkKind, Paint>> = {
  // A dark hole in a pale, broken patch.
  chip: (away, angle, grit) => {
    const edge = 0.5 + wobble(angle, 1) * 0.24;
    const hole = 0.15 + wobble(angle, 4) * 0.035;
    const pale = between(edge + 0.05, edge - 0.05, away);
    const dust = between(1, 0.35, away) * 0.3 * grit;
    const inside = between(hole + 0.05, hole - 0.03, away);
    const grey = (0.6 + grit * 0.14 - between(edge - 0.16, edge, away) * 0.22) * (1 - inside) + 0.07 * inside;
    return [grey, Math.max(pale * 0.92, dust)];
  },
  // Bare, bright metal round a black hole.
  dent: (away, angle, grit) => {
    const hole = 0.24 + wobble(angle, 2) * 0.02;
    const rim = 0.42 + wobble(angle, 7) * 0.07;
    const inside = between(hole + 0.04, hole - 0.02, away);
    const bare = between(rim + 0.04, rim - 0.04, away);
    const soot = between(0.95, 0.3, away) * 0.45;
    return [bare > 0.4 ? 0.62 * (1 - inside) + 0.03 * inside + grit * 0.05 : 0.1, Math.max(bare, soot)];
  },
  // Earth thrown up.
  crater: (away, angle, grit) => {
    const edge = 0.55 + wobble(angle, 3) * 0.26;
    return [0.13 + grit * 0.1 + between(0.2, 0.5, away) * 0.08, between(edge + 0.2, edge - 0.15, away) * (0.55 + grit * 0.4)];
  },
  stain: (away, angle, grit) => {
    const edge = 0.45 + wobble(angle, 5) * 0.3;
    const drops = grit > 0.985 && away < 0.9 ? 0.7 : 0;
    return [0.09, Math.max(between(edge + 0.05, edge - 0.06, away) * 0.85, drops), 0.3];
  },
  scorch: (away, angle, grit) => {
    const edge = 0.7 + wobble(angle, 6) * 0.2;
    return [0.05 + grit * 0.03, between(edge + 0.25, edge - 0.45, away) * (0.75 + grit * 0.2)];
  },
};

function paintAll(): DataTexture {
  const width = CELL * KINDS;
  const pixels = new Uint8Array(width * CELL * 4);
  (Object.keys(Mark) as MarkKind[]).forEach((kind) => {
    for (let y = 0; y < CELL; y++) {
      for (let x = 0; x < CELL; x++) {
        const [dx, dy] = [(x + 0.5) / CELL - 0.5, (y + 0.5) / CELL - 0.5];
        const away = Math.hypot(dx, dy) * 2;
        const grit = speckle(x, y) * 0.5 + speckle(x >> 1, y >> 1) * 0.5;
        const [grey, alpha, red] = PAINTS[kind](away, Math.atan2(dy, dx), grit);
        const at = (y * width + x + Mark[kind] * CELL) * 4;
        pixels[at] = (red ?? grey) * 255;
        pixels[at + 1] = grey * (red ? 0.4 : 0.97) * 255;
        pixels[at + 2] = grey * (red ? 0.4 : 0.92) * 255;
        // Nothing at the edges, or smaller mipmaps would mix neighbours.
        pixels[at + 3] = alpha * between(1, 0.88, Math.max(Math.abs(dx), Math.abs(dy)) * 2) * 255;
      }
    }
  });
  const picture = new DataTexture(pixels, width, CELL, RGBAFormat);
  picture.colorSpace = SRGBColorSpace;
  picture.wrapS = picture.wrapT = ClampToEdgeWrapping;
  picture.magFilter = LinearFilter;
  picture.minFilter = LinearMipmapLinearFilter;
  picture.generateMipmaps = true;
  picture.anisotropy = 4;
  picture.needsUpdate = true;
  return picture;
}

function markMaterial(): MeshStandardNodeMaterial {
  const material = new MeshStandardNodeMaterial({ name: 'bullet-marks', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const cell = attribute<'vec2'>('cell', 'vec2');
  const paint = texture(paintAll(), vec2(uv().x.add(cell.x).div(KINDS), uv().y));
  material.colorNode = vec3(paint.rgb);
  material.opacityNode = paint.a;
  material.roughness = 0.9;
  return material;
}
