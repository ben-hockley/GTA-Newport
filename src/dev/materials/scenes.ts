import {
  BoxGeometry,
  type BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SphereGeometry,
  SRGBColorSpace,
} from 'three/webgpu';
import { type DecalName, DECAL_NAMES, MATERIAL_NAMES, type MaterialName, type MaterialOptions } from '../../engine/materials.ts';
import type { MaterialLibrary } from '../../render/materials/source.ts';

export interface View {
  object: Group;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  /** Area that needs shadows, in metres. */
  shadows: number;
}

/** Turns three's 0 to 1 UVs into metres, with v upwards. */
function inMetres<T extends BufferGeometry>(geometry: T, width: number, height: number, u0 = 0, v0 = 0): T {
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * width + u0, uv.getY(i) * height + v0);
  return geometry;
}

function solid(geometry: BufferGeometry, material: Material, at: [number, number, number]): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(...at);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function label(text: string, width: number): Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 48;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No 2D canvas');
  context.fillStyle = '#22262a';
  context.fillRect(0, 0, 384, 48);
  context.fillStyle = '#f0eee8';
  context.font = '30px sans-serif';
  context.textAlign = 'center';
  context.fillText(text, 192, 34, 370);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return new Mesh(new PlaneGeometry(width, width / 8), new MeshBasicMaterial({ map, fog: false, toneMapped: false }));
}

/** Every material on a ball 1 m across, each with a flat square of it behind. */
export async function sheet(library: MaterialLibrary): Promise<View> {
  const columns = 9;
  const rows = Math.ceil(MATERIAL_NAMES.length / columns);
  const object = new Group();
  const back = new Mesh(new PlaneGeometry(40, 24), new MeshBasicMaterial({ color: 0x3a3e42, fog: false }));
  back.position.z = -0.7;
  object.add(back);
  const made = await Promise.all(MATERIAL_NAMES.map((name) => library.get(name)));
  made.forEach((material, i) => {
    const x = ((i % columns) - (columns - 1) / 2) * 1.3;
    const y = ((rows - 1) / 2 - Math.floor(i / columns)) * 1.36;
    // Its own texture coordinates start 2 m up, clear of the dirt at the foot of a wall.
    const ball = solid(inMetres(new SphereGeometry(0.5, 64, 48), 3.14, 1.57, 0, 2), material, [x, y, 0]);
    ball.rotation.y = -1.1;
    const text = label(MATERIAL_NAMES[i] ?? '', 1.2);
    text.position.set(x, y - 0.61, 0.3);
    object.add(ball, text);
  });
  return { object, position: [0, 0, 24], target: [0, 0, 0], fov: 20, shadows: 16 };
}

/** A wall 100 m long and 9 m high, with the camera 50 m from it. */
export async function wall(library: MaterialLibrary, name: MaterialName): Promise<View> {
  const object = new Group();
  const [face, road] = await Promise.all([library.get(name, { wallTop: 9 }), library.get('asphalt-worn', { mapping: 'world' })]);
  const front = solid(inMetres(new PlaneGeometry(100, 9), 100, 9), face, [0, 4.5, 0]);
  const ground = solid(new PlaneGeometry(240, 120).rotateX(-Math.PI / 2), road, [0, 0, 60]);
  object.add(front, ground);
  return { object, position: [0, 4, 50], target: [0, 4, 0], fov: 50, shadows: 120 };
}

/** The same wall seen along its length from the pavement. */
export async function along(library: MaterialLibrary, name: MaterialName): Promise<View> {
  return { ...(await wall(library, name)), position: [-46, 1.7, 9], target: [0, 3, 0], fov: 60 };
}

/** A stretch of street with neighbouring houses, pavement, road and decals. */
export async function street(library: MaterialLibrary): Promise<View> {
  const object = new Group();
  const get = (name: MaterialName, options?: MaterialOptions): Promise<Material> => library.get(name, options);
  const [brick, old, plaster, yellow, stone, slabs, asphalt, kerb, slate, door, paint, blue, shutter, decals] = await Promise.all([
    get('red-brick', { wallTop: 6.4 }),
    get('red-brick-old', { wallTop: 6.4, grime: 1.5 }),
    get('render', { wallTop: 6.4, color: '#b4b39b' }),
    get('yellow-brick', { wallTop: 6.4 }),
    get('bath-stone'),
    get('paving-slabs', { mapping: 'world' }),
    get('asphalt', { mapping: 'world' }),
    get('concrete-cast', { mapping: 'world' }),
    get('slate-roof'),
    get('timber-painted', { color: '#2d4639' }),
    get('timber-painted'),
    get('painted-metal', { color: '#1c2226' }),
    get('roller-shutter', { color: '#5c6a70' }),
    library.decals(),
  ]);

  // Ground: road, kerb and pavement, 24 m of each.
  object.add(solid(new PlaneGeometry(40, 9).rotateX(-Math.PI / 2), asphalt, [0, 0, 7.15]));
  object.add(solid(new BoxGeometry(40, 0.12, 0.15), kerb, [0, 0.06, 2.575]));
  object.add(solid(new PlaneGeometry(40, 2.5).rotateX(-Math.PI / 2), slabs, [0, 0.12, 1.25]));

  const block = (w: number, h: number, d: number, material: Material, x: number, y: number, z: number): void => {
    object.add(solid(inMetres(new BoxGeometry(w, h, d), w, h, x, y - h / 2 - 0.12), material, [x, y, z]));
  };
  [brick, old, plaster, yellow, brick].forEach((material, i) => {
    const x = (i - 2) * 5;
    block(5, 6.4, 0.3, material, x, 3.32, -0.15);
    const roof = solid(inMetres(new PlaneGeometry(5, 4.4), 5, 4.4, x), slate, [x, 8.0, -1.72]);
    roof.rotation.x = -0.85;
    object.add(roof);
    block(5, 0.14, 0.32, paint, x, 6.5, 0.06);
    block(0.09, 6.3, 0.09, blue, x + 2.42, 3.3, 0.06);
    if (i === 3) {
      block(3.6, 2.6, 0.06, shutter, x, 1.42, 0.02);
      block(4.4, 0.5, 0.14, door, x, 3.0, 0.07);
    } else {
      block(0.95, 2.1, 0.06, door, x - 1.5, 1.17, 0.02);
      block(1.3, 0.2, 0.12, stone, x - 1.5, 2.35, 0.05);
      block(1.3, 1.5, 0.06, blue, x + 0.7, 1.95, 0.02);
      block(1.55, 0.13, 0.18, stone, x + 0.7, 1.14, 0.07);
      block(1.55, 0.22, 0.1, stone, x + 0.7, 2.83, 0.04);
    }
    for (const side of [-1.35, 1.0]) {
      block(1.05, 1.4, 0.06, blue, x + side, 4.8, 0.02);
      block(1.25, 0.12, 0.16, stone, x + side, 4.04, 0.06);
      block(1.25, 0.2, 0.1, stone, x + side, 5.62, 0.04);
    }
  });

  const decal = (name: DecalName, at: [number, number, number], floor: boolean, scale = 1, turn = 0): void => {
    const cell = library.decal(name);
    const geometry = new PlaneGeometry(cell.width * scale, cell.height * scale);
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) ? cell.u1 : cell.u0, uv.getY(i) ? cell.v1 : cell.v0);
    }
    geometry.rotateZ(turn);
    if (floor) geometry.rotateX(-Math.PI / 2);
    const mesh = new Mesh(geometry, decals);
    mesh.position.set(...at);
    mesh.receiveShadow = true;
    object.add(mesh);
  };
  decal('manhole-round', [-1.6, 0.005, 6.2], true);
  decal('manhole-square', [3.4, 0.125, 1.3], true, 0.8);
  decal('gully', [-4.2, 0.005, 2.95], true, 0.8);
  decal('patch', [2.5, 0.004, 5.4], true, 1.9);
  decal('patch-worn', [-6.6, 0.004, 5], true, 1.7);
  decal('crack-long', [0.4, 0.004, 4.3], true, 1.6, 0.12);
  decal('crack-web', [-3.9, 0.004, 5.4], true, 1.5);
  decal('broken-strip-1', [5.6, 0.004, 3.4], true, 1.2);
  decal('broken-strip-2', [-8, 0.004, 3.4], true, 1.2);
  decal('oil-stain', [0.3, 0.004, 6.4], true, 1.3);
  decal('gum', [-0.5, 0.124, 1.2], true, 1.6);
  decal('gum', [5.4, 0.124, 1.1], true, 1.6, 1.4);
  decal('leaves', [-3.4, 0.006, 3.1], true, 0.9);
  decal('moss', [-8.6, 0.126, 0.3], true, 1);
  decal('streaks', [-5.6, 3.74, 0.012], false, 0.8);
  decal('damp', [1.6, 0.36, 0.012], false, 1);
  decal('rust-run', [2.05, 5.6, 0.012], false, 0.9);
  decal('leak', [-2.2, 3.3, 0.012], false, 0.9);
  decal('tag-1', [0.05 + 1.95, 1.4, 0.014], false, 1.1);
  decal('tag-3', [5.0, 1.3, 0.062], false, 1.7);
  decal('tag-2', [-2.95, 1.0, 0.014], false, 0.9);
  decal('poster-1', [3.0, 1.75, 0.014], false, 1.2, 0.02);
  decal('poster-3', [6.98, 1.7, 0.014], false, 0.9, -0.03);
  decal('poster-2', [6.98, 1.2, 0.014], false, 0.9, 0.02);
  return { object, position: [-6.5, 1.75, 9.5], target: [0.8, 1.9, 0], fov: 50, shadows: 34 };
}

/** The whole decal atlas on asphalt and brick. */
export async function decalSheet(library: MaterialLibrary): Promise<View> {
  const object = new Group();
  const [ground, decals] = await Promise.all([library.get('asphalt-worn'), library.decals()]);
  object.add(solid(inMetres(new PlaneGeometry(12, 7), 12, 7, 0, 3), ground, [0, 0, 0]));
  const columns = 7;
  DECAL_NAMES.forEach((name, i) => {
    const cell = library.decal(name);
    const fit = 1.3 / Math.max(cell.width, cell.height);
    const geometry = new PlaneGeometry(cell.width * fit, cell.height * fit);
    const uv = geometry.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) ? cell.u1 : cell.u0, uv.getY(k) ? cell.v1 : cell.v0);
    const x = ((i % columns) - 3) * 1.6;
    const y = (1.5 - Math.floor(i / columns)) * 1.65;
    const mesh = new Mesh(geometry, decals);
    mesh.position.set(x, y, 0.01);
    const text = label(name, 1.1);
    text.position.set(x, y - 0.75, 0.02);
    object.add(mesh, text);
  });
  for (const child of object.children) if (child instanceof Mesh) (child.material as Material).shadowSide = DoubleSide;
  return { object, position: [0, 0, 12], target: [0, 0, 0], fov: 32, shadows: 14 };
}
