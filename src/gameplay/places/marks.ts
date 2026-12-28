/** What the city itself shows of the places: a light on the ground at each, and signs over the garages. */
import { BoxGeometry, type BufferGeometry, CanvasTexture, CylinderGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicNodeMaterial, MeshStandardNodeMaterial, SRGBColorSpace } from 'three/webgpu';
import { type Garage, type Place, wayOf } from './places.ts';

/** Metres from the camera at which a light is still drawn, and a sign. */
const [LIGHT, SIGN] = [70, 260];
const AMBER = 0xf0a30a;
/** Metres: of the light in front of a door, and of the one that a vehicle stops in. */
const [DOOR, BAY] = [0.6, 2.3];
const RISE = 0.45;
const [LONG, TALL, DEEP] = [3.8, 0.78, 0.09];
const [WIDTH, HEIGHT] = [1024, 210];
const DESIGNS = { respray: ['DRAGON RESPRAYS', 'Paint · Dents · No questions'], garage: ['LLISWERRY LOCK-UPS', 'Four cars · Ask nobody'] } as const;
const KINDS = Object.keys(DESIGNS) as (keyof typeof DESIGNS)[];

const css = (colour: number): string => `#${colour.toString(16).padStart(6, '0')}`;

function canvas(width: number, height: number): CanvasRenderingContext2D {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  const context = element.getContext('2d');
  if (!context) throw new Error('This browser cannot draw the signs');
  return context;
}

function textureOf(context: CanvasRenderingContext2D): CanvasTexture {
  const texture = new CanvasTexture(context.canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Strong at the ground, and gone at the top. */
function glow(): CanvasTexture {
  const context = canvas(4, 128);
  const fade = context.createLinearGradient(0, 0, 0, 128);
  for (const [at, alpha] of [[0, 0], [0.5, 0.06], [0.88, 0.24], [0.95, 0.75], [1, 0.75]] as const) fade.addColorStop(at, `rgb(255 255 255 / ${String(alpha)})`);
  context.fillStyle = fade;
  context.fillRect(0, 0, 4, 128);
  return textureOf(context);
}

function paint(garages: readonly Garage[]): CanvasTexture {
  const context = canvas(WIDTH, HEIGHT * KINDS.length);
  KINDS.forEach((kind, i) => {
    const { paint: ink, board } = garages.find((garage) => garage.kind === kind) ?? { paint: 0xffffff, board: 0 };
    const [name, line] = DESIGNS[kind];
    const y = i * HEIGHT;
    context.fillStyle = css(board);
    context.fillRect(0, y, WIDTH, HEIGHT);
    context.strokeStyle = context.fillStyle = css(ink);
    context.lineWidth = 6;
    context.strokeRect(16, y + 16, WIDTH - 32, HEIGHT - 32);
    context.textAlign = 'center';
    context.font = "600 104px 'Barlow Semi Condensed', sans-serif";
    context.fillText(name, WIDTH / 2, y + 120, WIDTH - 90);
    context.font = "500 44px 'Barlow Semi Condensed', sans-serif";
    context.fillText(line, WIDTH / 2, y + 172, WIDTH - 90);
    // Years of rain, from the top edge down.
    for (let k = 0; k < 90; k++) {
      const x = (k * 197.3) % WIDTH;
      const run = 30 + ((k * 71) % 150);
      const streak = context.createLinearGradient(0, y, 0, y + run);
      streak.addColorStop(0, 'rgb(30 26 20 / 24%)');
      streak.addColorStop(1, 'rgb(30 26 20 / 0%)');
      context.fillStyle = streak;
      context.fillRect(x, y, 3 + (k % 9), run);
    }
  });
  return textureOf(context);
}

/** Only the front has the words; the edges take the colour of the board. */
function boardOf(kind: keyof typeof DESIGNS): BufferGeometry {
  const box = new BoxGeometry(LONG, TALL, DEEP);
  const [uv, normal] = [box.getAttribute('uv'), box.getAttribute('normal')];
  const row = KINDS.length - 1 - KINDS.indexOf(kind);
  for (let v = 0; v < uv.count; v++) {
    const front = normal.getZ(v) < -0.5;
    uv.setXY(v, front ? uv.getX(v) : 0.006, (row + (front ? uv.getY(v) : 0.5)) / KINDS.length);
  }
  return box;
}

export class Marks {
  readonly object = new Group();
  readonly #places: readonly Place[];
  readonly #lights: InstancedMesh<BufferGeometry, MeshBasicNodeMaterial>;
  readonly #boards: Mesh<BufferGeometry, MeshStandardNodeMaterial>[];
  readonly #matrix = new Matrix4();
  readonly #from = { x: Infinity, z: Infinity };

  constructor(places: readonly Place[]) {
    this.#places = places;
    this.object.name = 'places';
    const light = new MeshBasicNodeMaterial({ map: glow(), color: AMBER, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true });
    this.#lights = new InstancedMesh(new CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, 0.5, 0), light, places.length);
    // Culling would have to know where all of them are.
    this.#lights.frustumCulled = false;
    this.#lights.count = 0;
    const garages = places.filter((place): place is Garage => place.kind === 'respray' || place.kind === 'garage');
    const map = paint(garages);
    // The painters left a lamp on.
    const material = new MeshStandardNodeMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.07, roughness: 0.55 });
    const shapes = { respray: boardOf('respray'), garage: boardOf('garage') };
    this.#boards = garages.map(({ kind, x, y, z, heading, wall, up }) => {
      const [out, mesh] = [wayOf(heading), new Mesh(shapes[kind], material)];
      mesh.position.set(x - out.x * (wall - DEEP), y + up, z - out.z * (wall - DEEP));
      mesh.rotation.y = heading;
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    });
    this.object.add(this.#lights, ...this.#boards);
  }

  /** `lit` puts the lights out while someone looks at clothes, or their legs would be hidden. */
  update({ x, z }: Readonly<{ x: number; z: number }>, lit = true): void {
    this.#lights.visible = lit && this.#lights.count > 0;
    if (Math.hypot(x - this.#from.x, z - this.#from.z) < 5) return;
    this.#from.x = x;
    this.#from.z = z;
    let i = 0;
    for (const place of this.#places) {
      if (Math.hypot(place.x - x, place.z - z) > LIGHT) continue;
      const isDoor = place.kind === 'shop' || place.kind === 'home';
      const [out, radius] = [wayOf(place.heading), isDoor ? DOOR : BAY];
      const step = isDoor ? 1 : 0;
      this.#matrix.makeScale(radius, RISE, radius).setPosition(place.x + out.x * step, place.y - 0.03, place.z + out.z * step);
      this.#lights.setMatrixAt(i++, this.#matrix);
    }
    this.#lights.count = i;
    this.#lights.visible = lit && i > 0;
    this.#lights.instanceMatrix.needsUpdate = true;
    for (const board of this.#boards) board.visible = Math.hypot(board.position.x - x, board.position.z - z) < SIGN;
  }

  dispose(): void {
    this.object.removeFromParent();
    this.#lights.geometry.dispose();
    this.#lights.material.map?.dispose();
    this.#lights.material.dispose();
    this.#lights.dispose();
    for (const { geometry, material } of this.#boards) {
      geometry.dispose();
      material.map?.dispose();
      material.dispose();
    }
  }
}
