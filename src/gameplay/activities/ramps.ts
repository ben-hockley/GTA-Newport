/** How the ramps look: boards nailed on a frame, with arrows and warning stripes that someone has painted. Two draw calls. */
import { BoxGeometry, type BufferGeometry, CanvasTexture, Group, InstancedMesh, type Material, Matrix4, MeshStandardNodeMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace, Vector3 } from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { materials } from '../../engine/materials.ts';
import { seeded } from '../weapons/random.ts';
import { HALF_WIDTH, type Jump, LENGTH, onRamp, PROFILE } from './jumps.ts';

/** Metres from the camera at which a ramp is drawn, and that the camera moves before that is worked out again. */
const [FAR, MOVED] = [340, 12];
/** Metres: how wide and thick a board is, and the gap to the next. */
const [BOARD, THICK, GAP] = [0.2, 0.05, 0.012];
/** Metres that the flag poles rise above the lip, and stand from the middle. */
const [POLE, POLE_SIDE] = [2.7, HALF_WIDTH + 0.1];
const [WIDTH, HEIGHT] = [512, 1024];
/** Share of the picture, from the top, that the arrows take. The stripes have the rest. */
const ARROWS = 0.8;

/** Height of the deck, metres along the ramp, and its slope there. */
function deckAt(along: number): { up: number; slope: number } {
  for (let i = 1; i < PROFILE.length; i++) {
    const [[a, low], [b, high]] = [PROFILE[i - 1] ?? PROFILE[0], PROFILE[i] ?? PROFILE[0]];
    if (along <= b || i === PROFILE.length - 1) return { up: low + ((high - low) * (along - a)) / (b - a), slope: (high - low) / (b - a) };
  }
  return { up: 0, slope: 0 };
}

/** Metres along the ramp at which the deck is this high. */
function alongAt(up: number): number {
  for (let i = 1; i < PROFILE.length; i++) {
    const [[a, low], [b, high]] = [PROFILE[i - 1] ?? PROFILE[0], PROFILE[i] ?? PROFILE[0]];
    if (up <= high) return a + ((b - a) * Math.max(0, up - low)) / (high - low);
  }
  return LENGTH;
}

/** A piece of wood with its grain along x, and UVs in metres. The library's timber has its grain along v. */
function wood(long: number, tall: number, deep: number, shift: number): BufferGeometry {
  const box = new BoxGeometry(long, tall, deep);
  const [position, normal, uv] = [box.getAttribute('position'), box.getAttribute('normal'), box.getAttribute('uv')];
  for (let v = 0; v < uv.count; v++) {
    const across = Math.abs(normal.getY(v)) > 0.5 ? position.getZ(v) : position.getY(v);
    const along = Math.abs(normal.getX(v)) > 0.5 ? position.getZ(v) : position.getX(v);
    uv.setXY(v, across + shift * 5.3, along + shift * 3.7);
  }
  return box;
}

function boards(): BufferGeometry {
  const random = seeded(53);
  const parts: BufferGeometry[] = [];
  // The deck, board by board, each lying across it.
  for (let along = -0.6; along < LENGTH; along += BOARD + GAP) {
    const { up, slope } = deckAt(along + BOARD / 2);
    const board = wood(2 * HALF_WIDTH + random() * 0.08, THICK, BOARD, random());
    parts.push(board.rotateX(Math.atan(slope)).translate((random() - 0.5) * 0.05, up - THICK / 2 - random() * 0.006, -along - BOARD / 2));
  }
  // Both sides and the back, boarded up. Each board of a side begins where the deck is that high.
  const top = PROFILE.at(-1)?.[1] ?? 0;
  for (let low = -1.2; low < top - 0.12; low += BOARD + 0.03) {
    const from = Math.max(0.1, alongAt(low + BOARD + 0.05));
    const long = LENGTH - 0.05 - from;
    for (const side of [-1, 1]) {
      if (long < 0.4) continue;
      parts.push(wood(long, BOARD, 0.03, random()).rotateY(Math.PI / 2).translate(side * (HALF_WIDTH - 0.06 + random() * 0.012), low + BOARD / 2, -(from + long / 2)));
    }
    parts.push(wood(2 * HALF_WIDTH - 0.16, BOARD, 0.03, random()).translate(0, low + BOARD / 2, -(LENGTH - 0.09 - random() * 0.012)));
  }
  // Posts outside the boards.
  for (const along of [2.6, 5, 7.4, LENGTH - 0.1]) {
    const { up } = deckAt(along);
    const tall = up + 1.4 - THICK;
    for (const side of [-1, 1]) parts.push(wood(tall, 0.1, 0.1, random()).rotateZ(Math.PI / 2).translate(side * HALF_WIDTH, tall / 2 - 1.4, -along));
  }
  for (const x of [-0.7, 0.7]) parts.push(wood(top + 1.3, 0.1, 0.07, random()).rotateZ(Math.PI / 2).translate(x, (top + 1.3) / 2 - 1.4, -LENGTH + 0.02));
  // Poles on both sides of the lip, so that the ramp shows from down the street.
  for (const side of [-1, 1]) parts.push(wood(POLE + top, 0.07, 0.07, random()).rotateZ(Math.PI / 2).translate(side * POLE_SIDE, (POLE + top) / 2, -LENGTH + 0.2));
  // Beams along the edges, under the deck.
  for (let i = 1; i < PROFILE.length; i++) {
    const [[a, low], [b, high]] = [PROFILE[i - 1] ?? PROFILE[0], PROFILE[i] ?? PROFILE[0]];
    for (const side of [-1, 1]) {
      parts.push(wood(Math.hypot(b - a, high - low), 0.16, 0.06, random()).rotateY(Math.PI / 2).rotateX(Math.atan2(high - low, b - a)).translate(side * (HALF_WIDTH - 0.01), (low + high) / 2 - THICK - 0.085, -(a + b) / 2));
    }
  }
  return merged(parts);
}

/** On the deck lie arrows, and round its edges run stripes. */
function paint(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const arrows = new PlaneGeometry(3, 7.6, 1, 24).rotateX(-Math.PI / 2);
  const [position, uv] = [arrows.getAttribute('position'), arrows.getAttribute('uv')];
  for (let v = 0; v < position.count; v++) {
    const along = 1.7 + uv.getY(v) * 7.6;
    position.setXYZ(v, position.getX(v), deckAt(along).up + 0.012, -along);
    uv.setY(v, 1 - ARROWS + uv.getY(v) * ARROWS);
  }
  parts.push(arrows);
  const stripe = (long: number, tall: number): BufferGeometry => {
    const board = new BoxGeometry(long, tall, 0.045);
    const [at, map] = [board.getAttribute('position'), board.getAttribute('uv')];
    for (let v = 0; v < map.count; v++) map.setXY(v, (at.getX(v) + at.getZ(v)) / 1.4 + at.getY(v) * 0.7, (0.25 + (at.getY(v) / tall + 0.5) * 0.5) * (1 - ARROWS));
    return board;
  };
  // A flag on each pole, blown a little back.
  for (const side of [-1, 1]) {
    parts.push(stripe(1.15, 0.62).translate(side * 0.62, 0, 0).rotateY(side * 0.35).translate(side * POLE_SIDE, deckAt(LENGTH).up + POLE - 0.36, -LENGTH + 0.2));
  }
  parts.push(stripe(2 * HALF_WIDTH + 0.12, 0.24).translate(0, deckAt(LENGTH).up - 0.17, -LENGTH - 0.05));
  for (let i = 1; i < PROFILE.length; i++) {
    const [[a, low], [b, high]] = [PROFILE[i - 1] ?? PROFILE[0], PROFILE[i] ?? PROFILE[0]];
    for (const side of [-1, 1]) {
      parts.push(stripe(Math.hypot(b - a, high - low), 0.2).rotateY(Math.PI / 2).rotateX(Math.atan2(high - low, b - a)).translate(side * (HALF_WIDTH + 0.05), (low + high) / 2 - 0.08, -(a + b) / 2));
    }
  }
  return merged(parts);
}

function merged(parts: BufferGeometry[]): BufferGeometry {
  const all = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return all;
}

function draw(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot draw the ramps');
  const [random, arrows] = [seeded(15), HEIGHT * ARROWS];
  context.strokeStyle = '#e9e4d4';
  context.lineWidth = 62;
  for (const y of [0.24, 0.5, 0.76]) {
    context.beginPath();
    context.moveTo(70, arrows * y + 70);
    context.lineTo(WIDTH / 2, arrows * y - 70);
    context.lineTo(WIDTH - 70, arrows * y + 70);
    context.stroke();
  }
  // Tyres have worn it off in places, and more of it in the two tracks.
  context.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 420; i++) {
    const track = random() < 0.6 ? (random() < 0.5 ? 0.27 : 0.73) * WIDTH + (random() - 0.5) * 90 : random() * WIDTH;
    context.fillRect(track, random() * arrows, 2 + random() * 5, 6 + random() * 46);
  }
  context.globalCompositeOperation = 'source-over';
  context.save();
  context.beginPath();
  context.rect(0, arrows + 2, WIDTH, HEIGHT - arrows - 2);
  context.clip();
  context.fillStyle = '#e4dfd0';
  context.fillRect(0, arrows, WIDTH, HEIGHT - arrows);
  context.fillStyle = '#b3261e';
  for (const x of [0, WIDTH / 2]) context.fillRect(x, arrows, WIDTH / 4, HEIGHT - arrows);
  for (let i = 0; i < 260; i++) {
    context.fillStyle = `rgb(74 62 48 / ${String(0.1 + random() * 0.35)})`;
    context.fillRect(random() * WIDTH, arrows + random() * (HEIGHT - arrows), 2 + random() * 22, 1 + random() * 4);
  }
  context.restore();
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

export class Ramps {
  readonly object = new Group();
  readonly #jumps: readonly Jump[];
  readonly #matrices: readonly Matrix4[];
  readonly #meshes: readonly InstancedMesh<BufferGeometry, Material>[];
  readonly #paint: MeshStandardNodeMaterial;
  readonly #from = { x: Infinity, z: Infinity };

  private constructor(jumps: readonly Jump[], timber: Material) {
    this.#jumps = jumps;
    this.object.name = 'ramps';
    this.#paint = new MeshStandardNodeMaterial({ map: draw(), alphaTest: 0.5, roughness: 0.75 });
    this.#matrices = jumps.map((jump) => {
      const [at, right, ahead] = [new Vector3(), new Vector3(), new Vector3()];
      onRamp(jump, 0, 0, 0, at);
      onRamp(jump, 0, 1, 0, right);
      onRamp(jump, 1, 0, 0, ahead);
      return new Matrix4().makeBasis(right.sub(at), new Vector3(0, 1, 0), ahead.sub(at).negate()).setPosition(at);
    });
    this.#meshes = ([[boards(), timber], [paint(), this.#paint]] as const).map(([shape, material]) => {
      const mesh = new InstancedMesh<BufferGeometry, Material>(shape, material, jumps.length);
      // Culling would have to know where all of them are.
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.count = 0;
      mesh.visible = false;
      return mesh;
    });
    const [frame] = this.#meshes;
    if (frame) frame.castShadow = true;
    this.object.add(...this.#meshes);
  }

  static async build(jumps: readonly Jump[]): Promise<Ramps> {
    return new Ramps(jumps, await materials.get('timber-weathered', { mapping: 'uv', color: '#a48d6e' }));
  }

  update({ x, z }: Readonly<{ x: number; z: number }>): void {
    if (Math.hypot(x - this.#from.x, z - this.#from.z) < MOVED) return;
    this.#from.x = x;
    this.#from.z = z;
    let i = 0;
    this.#jumps.forEach((jump, at) => {
      const matrix = this.#matrices[at];
      if (!matrix || Math.hypot(jump.x - x, jump.z - z) > FAR) return;
      for (const mesh of this.#meshes) mesh.setMatrixAt(i, matrix);
      i++;
    });
    for (const mesh of this.#meshes) {
      mesh.count = i;
      mesh.visible = i > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    this.object.removeFromParent();
    for (const mesh of this.#meshes) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    // The timber belongs to the library.
    this.#paint.map?.dispose();
    this.#paint.dispose();
  }
}
