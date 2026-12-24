/**
 * TODO-ART: plain cars made from the handling data, to drive before there are real ones (#23).
 * Only the outline comes from the data, so any new vehicle can be tried at once.
 */
import {
  BoxGeometry, type BufferGeometry, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, Shape, TorusGeometry,
} from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type Lamp, lamps } from '../../engine/lamps.ts';
import type { Vehicle } from '../../engine/vehicles.ts';
import type { Handling } from '../../vehicles/physics/handling.ts';

const PAINT = [0x7d1f1c, 0x24405e, 0xb9b8b0, 0x2f4a38, 0x4a4c50, 0x9a7a2c];

const glass = new MeshPhysicalNodeMaterial({ color: 0x0b1013, roughness: 0.06, clearcoat: 1 });
const rubber = new MeshStandardNodeMaterial({ color: 0x141414, roughness: 0.92 });
const alloy = new MeshStandardNodeMaterial({ color: 0x9b9da0, roughness: 0.35, metalness: 0.9 });
const trim = new MeshStandardNodeMaterial({ color: 0x17181a, roughness: 0.75 });

/** Extrudes a side view, given as z and y, across the car. */
function slab(points: readonly (readonly [number, number])[], width: number, bevel: number): BufferGeometry {
  const shape = new Shape();
  // The shape's x is -z, so that turning it a quarter leaves the front at -z.
  points.forEach(([z, y], i) => {
    if (i === 0) shape.moveTo(-z, y);
    else shape.lineTo(-z, y);
  });
  shape.closePath();
  const depth = width - bevel * 2;
  return new ExtrudeGeometry(shape, { depth, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 20 })
    .translate(0, 0, -depth / 2)
    .rotateY(Math.PI / 2);
}

/** The lower body, with arches cut out of its underside. */
function lowerBody({ size, clearance, cabin, wheelbase, wheelRadius }: Handling): BufferGeometry {
  const [front, rear] = [-size.length / 2 + 0.05, size.length / 2 - 0.05];
  const bonnet = cabin.base - 0.16;
  const boxy = size.height > 1.8;
  const bottom = clearance + 0.05;
  const arch = wheelRadius + 0.07;
  const half = Math.sqrt(Math.max(0, arch ** 2 - (bottom - wheelRadius) ** 2));
  const outline = new Shape();
  outline.moveTo(-front, bottom + 0.1);
  outline.lineTo(-front, bonnet - 0.16);
  outline.lineTo(-front - 0.14, bonnet);
  outline.lineTo(-(cabin.front - 0.05), cabin.base);
  outline.lineTo(-rear + (boxy ? 0 : 0.1), cabin.base);
  outline.lineTo(-rear, cabin.base - 0.14);
  outline.lineTo(-rear, bottom + 0.1);
  outline.lineTo(-rear + 0.08, bottom);
  const start = Math.atan2(bottom - wheelRadius, half);
  for (const z of [wheelbase / 2, -wheelbase / 2]) {
    outline.lineTo(-z - half, bottom);
    outline.absarc(-z, wheelRadius, arch, Math.PI - start, start, true);
  }
  outline.lineTo(-front - 0.08, bottom);
  outline.closePath();
  const bevel = 0.05;
  const depth = size.width - bevel * 2;
  return new ExtrudeGeometry(outline, { depth, bevelSize: 0.03, bevelThickness: bevel, bevelSegments: 3, curveSegments: 20 })
    .translate(0, 0, -depth / 2)
    .rotateY(Math.PI / 2);
}

function wheelShape({ wheelRadius: radius }: Handling): { tyre: BufferGeometry; rim: BufferGeometry } {
  const width = radius * 0.62;
  // Dark behind the spokes, so that they can be seen turning.
  const well = new CylinderGeometry(radius * 0.64, radius * 0.64, width * 0.7, 28);
  const tyre = mergeGeometries([new CylinderGeometry(radius, radius, width, 28, 1, true), new CylinderGeometry(radius * 0.62, radius, 0.02, 28, 1, true).translate(0, width / 2 + 0.01, 0), new CylinderGeometry(radius, radius * 0.62, 0.02, 28, 1, true).translate(0, -width / 2 - 0.01, 0), well]);
  const spokes = Array.from({ length: 5 }, (_, i) => new BoxGeometry(radius * 0.6, width * 0.96, radius * 0.13).translate(radius * 0.31, 0, 0).rotateY((i * Math.PI * 2) / 5));
  const ring = new TorusGeometry(radius * 0.63, 0.018, 8, 28).rotateX(Math.PI / 2);
  const hub = new CylinderGeometry(radius * 0.17, radius * 0.17, width, 12);
  const rim = mergeGeometries([...spokes, hub, ring.clone().translate(0, width / 2, 0), ring.translate(0, -width / 2, 0)]);
  return { tyre: tyre.rotateZ(Math.PI / 2), rim: rim.rotateZ(Math.PI / 2) };
}

export class CarModel {
  readonly object = new Group();
  readonly #vehicle: Vehicle;
  readonly #body = new Group();
  readonly #wheels: Group[] = [];
  readonly #brake = new MeshStandardNodeMaterial({ color: 0x5a0808, emissive: 0xff1808, roughness: 0.3 });
  readonly #reverse = new MeshStandardNodeMaterial({ color: 0xcfcfcf, emissive: 0xfff4e0, roughness: 0.3 });
  readonly #head = new MeshStandardNodeMaterial({ color: 0xdddddd, emissive: 0xfff0d8, roughness: 0.15 });
  readonly #beams: Lamp[] = [];
  readonly #handling: Handling;

  constructor(vehicle: Vehicle, handling: Handling, index = 0, beams = false) {
    this.#vehicle = vehicle;
    this.#handling = handling;
    const { size, cabin, clearance } = handling;
    const paint = new MeshPhysicalNodeMaterial({ color: PAINT[index % PAINT.length] ?? 0, roughness: 0.42, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 });
    const add = (geometry: BufferGeometry, material: MeshStandardNodeMaterial, parent = this.#body): void => {
      const mesh = new Mesh(geometry, material);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
    };
    add(lowerBody(handling), paint);
    // The cabin: glass with a painted roof. A van has steel sides behind the doors.
    const { base, front, rear } = cabin;
    const top = size.height;
    const boxy = top > 1.8;
    const width = size.width - (boxy ? 0.1 : 0.2);
    const rake = boxy ? 0.75 : 0.62;
    const back = boxy ? 0.04 : 0.42;
    add(slab([[front, base - 0.02], [front + rake, top - 0.05], [rear - back, top - 0.05], [rear, base - 0.02]], width, 0.04), glass);
    add(slab([[front + rake - 0.04, top - 0.07], [front + rake + 0.06, top], [rear - back - 0.05, top], [rear - back + 0.04, top - 0.07]], width + 0.02, 0.04), paint);
    if (boxy) add(slab([[front + 1.55, base - 0.04], [front + 1.55, top - 0.02], [rear - 0.02, top - 0.02], [rear + 0.02, base - 0.04]], width + 0.05, 0.05), paint);
    else add(new BoxGeometry(width + 0.015, top - base - 0.05, 0.09).translate(0, (top + base) / 2 - 0.02, (front + rear) / 2 + 0.15), paint);

    const [nose, tail] = [-size.length / 2, size.length / 2];
    const sideways = size.width / 2;
    const low = (cabin.base + clearance) / 2 + 0.06;
    add(mergeGeometries([
      new BoxGeometry(size.width - 0.12, 0.17, 0.12).translate(0, clearance + 0.17, nose + 0.04),
      new BoxGeometry(size.width - 0.12, 0.17, 0.12).translate(0, clearance + 0.17, tail - 0.04),
      new BoxGeometry(size.width * 0.5, 0.12, 0.05).translate(0, low, nose + 0.02),
      new BoxGeometry(0.16, 0.12, 0.09).translate(-sideways - 0.06, base + 0.08, front + 0.42),
      new BoxGeometry(0.16, 0.12, 0.09).translate(sideways + 0.06, base + 0.08, front + 0.42),
    ]), trim);
    const pair = (x: number, y: number, z: number, w: number, h: number): BufferGeometry =>
      mergeGeometries([-x, x].map((side) => new BoxGeometry(w, h, 0.05).translate(side, y, z)));
    add(pair(sideways - 0.27, low + 0.02, nose + 0.02, 0.32, 0.14), this.#head);
    add(pair(sideways - 0.2, low + 0.08, tail - 0.02, 0.24, 0.16), this.#brake);
    add(pair(sideways - 0.42, low + 0.08, tail - 0.02, 0.12, 0.12), this.#reverse);
    this.object.add(this.#body);

    const { tyre, rim } = wheelShape(handling);
    for (let i = 0; i < 4; i++) {
      const wheel = new Group();
      add(tyre, rubber, wheel);
      add(rim, alloy, wheel);
      this.#body.add(wheel);
      this.#wheels.push(wheel);
    }
    if (beams) for (let i = 0; i < 2; i++) this.#beams.push(lamps.add({ position: [0, 0, 0], colour: '#fff0d8', candela: 900, range: 45, angle: 0.5, penumbra: 0.9 }));
  }

  update(alpha: number): void {
    const { lights } = this.#vehicle;
    this.#vehicle.applyBody(this.#body, alpha);
    this.#wheels.forEach((wheel, i) => { this.#vehicle.applyWheel(i, wheel, alpha); });
    this.#brake.emissiveIntensity = lights.brake ? 2.2 : lights.head ? 0.35 : 0;
    this.#reverse.emissiveIntensity = lights.reverse ? 2 : 0;
    this.#head.emissiveIntensity = lights.head ? 5 : 0;
    const { size, cabin } = this.#handling;
    this.#beams.forEach((beam, i) => {
      beam.on = lights.head;
      beam.position.set((i * 2 - 1) * (size.width / 2 - 0.27), cabin.base * 0.65, -size.length / 2 - 0.05).applyQuaternion(this.#body.quaternion).add(this.#body.position);
      beam.direction.set(0, -0.09, -1).normalize().applyQuaternion(this.#body.quaternion);
    });
  }

  dispose(): void {
    this.object.removeFromParent();
    this.object.traverse((child) => {
      if (child instanceof Mesh) (child as Mesh).geometry.dispose();
    });
    for (const beam of this.#beams) lamps.remove(beam);
  }
}
