/** How the dragons look: the dragon of the flag, cut out of sheet iron, on a piece of slate. One draw call for all of them. */
import { type BufferGeometry, CanvasTexture, CylinderGeometry, ExtrudeGeometry, InstancedMesh, Matrix4, MeshStandardNodeMaterial, Path, Shape, SRGBColorSpace } from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import art from '../../../data/activities/dragon.json' with { type: 'json' };
import { seeded } from '../weapons/random.ts';
import type { Dragon } from './dragons.ts';

/** Metres from the camera at which one is drawn. */
const FAR = 90;
/** The drawing is this large. Its feet stand on the line `FEET`, and a part of the picture below them is slate. */
const [WIDTH, HEIGHT, FEET] = [800, 480, 436];
/** Metres that a unit of the drawing takes, and those that the iron is thick. */
const [UNIT, THICK] = [1 / 850, 0.05];
/** Metres: of the slate below it. */
const [BASE, TALL] = [0.3, 0.12];
/** Radians a second. */
const TURN = 0.7;
/** Where the drawing is plain red, and where the texture is slate. */
const [RED, SLATE] = [[430, 270], [40, 470]] as const;

type Points = readonly (readonly number[])[];

function draw(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH * 2;
  canvas.height = HEIGHT * 2;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot draw the dragons');
  context.scale(2, 2);
  // Red up to the edges, so that nothing else shows there.
  context.fillStyle = '#c8102e';
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.strokeStyle = '#1d0508';
  for (const { d, fill, width } of art.drawing as readonly { d: string; fill?: string; width: number }[]) {
    const path = new Path2D(d);
    if (fill !== undefined) {
      context.fillStyle = fill;
      context.fill(path);
    }
    context.lineWidth = width * 1.7;
    context.stroke(path);
  }
  const random = seeded(30);
  context.fillStyle = '#4b5159';
  context.fillRect(0, 460, 80, 20);
  for (let i = 0; i < 120; i++) {
    context.fillStyle = `rgb(${random() < 0.5 ? '30 33 38' : '120 128 138'} / 25%)`;
    context.fillRect(random() * 80, 460 + random() * 20, 1 + random() * 8, 0.6);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function shape(): BufferGeometry {
  const line = <T extends Path>(path: T, points: Points): T => {
    points.forEach(([x = 0, y = 0], i) => {
      if (i === 0) path.moveTo(x, -y);
      else path.lineTo(x, -y);
    });
    path.closePath();
    return path;
  };
  const shapes = art.parts.map((points) => line(new Shape(), points));
  for (const points of art.holes) shapes[0]?.holes.push(line(new Path(), points));
  const bevel = 1.6;
  const iron = new ExtrudeGeometry(shapes, { depth: THICK / UNIT, bevelEnabled: true, bevelThickness: 6, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 1 });
  const [position, normal, uv] = [iron.getAttribute('position'), iron.getAttribute('normal'), iron.getAttribute('uv')];
  for (let v = 0; v < uv.count; v++) {
    const front = Math.abs(normal.getZ(v)) > 0.9;
    uv.setXY(v, (front ? position.getX(v) : RED[0]) / WIDTH, 1 + (front ? position.getY(v) : -RED[1]) / HEIGHT);
  }
  iron.translate(-WIDTH / 2, FEET, -THICK / UNIT / 2).scale(UNIT, UNIT, UNIT).translate(0, TALL - 0.004, 0);
  const slate = new CylinderGeometry(BASE * 0.94, BASE, TALL, 9).scale(1.45, 1, 0.8).translate(0, TALL / 2, 0).toNonIndexed();
  slate.computeVertexNormals();
  const [at, map] = [slate.getAttribute('position'), slate.getAttribute('uv')];
  for (let v = 0; v < map.count; v++) map.setXY(v, (SLATE[0] + at.getX(v) * 60) / WIDTH, 1 - (SLATE[1] + at.getZ(v) * 25) / HEIGHT);
  const all = mergeGeometries([iron, slate]);
  iron.dispose();
  slate.dispose();
  return all;
}

export class Statues {
  readonly mesh: InstancedMesh<BufferGeometry, MeshStandardNodeMaterial>;
  readonly #matrix = new Matrix4();
  #angle = 0;

  constructor(most: number) {
    const map = draw();
    // A glow of its own, so that it is seen in the dark corners where they hide.
    const material = new MeshStandardNodeMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.22, roughness: 0.42, metalness: 0.1 });
    this.mesh = new InstancedMesh(shape(), material, most);
    this.mesh.name = 'dragons';
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    // Culling would have to know where all of them are.
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }

  update(dt: number, dragons: readonly Dragon[], isThere: (dragon: Dragon) => boolean, { x, y, z }: Readonly<{ x: number; y: number; z: number }>): void {
    this.#angle += dt * TURN;
    const { mesh } = this;
    let i = 0;
    for (const dragon of dragons) {
      if (Math.abs(dragon.x - x) > FAR || Math.abs(dragon.z - z) > FAR || Math.abs(dragon.y - y) > FAR || !isThere(dragon)) continue;
      mesh.setMatrixAt(i, this.#matrix.makeRotationY(this.#angle + i).setPosition(dragon.x, dragon.y - 0.01, dragon.z));
      i++;
    }
    mesh.count = i;
    mesh.visible = i > 0;
    if (i > 0) mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.map?.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
