import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  Box3,
  BufferGeometry,
  CompressedTexture,
  DoubleSide,
  Group,
  type Material,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  type Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  SphereGeometry,
  Vector3,
  WebGPURenderer,
} from 'three/webgpu';
import type { AssetEntry, Manifest, MaterialEntry, ModelEntry } from '../../../tools/assets/schema.ts';
import { exposeGame } from '../../../tools/shot/expose.ts';
import { createLoader, type Loader, texturesOf } from './load.ts';
import { createStage, LIGHTS } from './stage.ts';
import { formatState, parseState, type State, VIEWS } from './state.ts';

// The JSON's strings are wider than the types, which `tests/assets/` checks.
const files = import.meta.glob<Manifest>(['../../../assets/manifest.json', '../../../assets/landmarks/*/manifest.json'], { import: 'default', eager: true });
const manifest: Manifest = { assets: Object.values(files).flatMap(({ assets }) => assets) };

const FIELD_OF_VIEW = 35;

const edges = new MeshBasicMaterial({ color: 0x00e0ff, wireframe: true });
const solid = new MeshBasicMaterial({ color: 0x35d07f, transparent: true, opacity: 0.35, depthTest: false });
const outline = new MeshBasicMaterial({ color: 0x35d07f, wireframe: true, depthTest: false });

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`the page has no ${selector}`);
  return element;
}

const meshesIn = (object: Object3D): Mesh[] => {
  const meshes: Mesh[] = [];
  object.traverse((child) => {
    if (child instanceof Mesh) meshes.push(child as Mesh);
  });
  return meshes;
};

/** A second copy of an object, drawn with another material. */
function redraw(object: Object3D, material: Material): Object3D {
  const copy = object.clone();
  for (const mesh of meshesIn(copy)) {
    mesh.material = material;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
  }
  return copy;
}

/** Gives a shape UVs in metres, so that the material repeats at its real size. */
function tiled(geometry: BufferGeometry, width: number, height: number, tile: number): BufferGeometry {
  const uv = geometry.getAttribute('uv');
  // v runs downwards. See the note on normal maps in load.ts.
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * width) / tile, (-uv.getY(i) * height) / tile);
  return geometry;
}

interface Shown {
  object: Group;
  facts: [name: string, value: string][];
}

const metres = (vector: Vector3): string => vector.toArray().map((value) => value.toFixed(2)).join(' × ') + ' m';

function facts(asset: AssetEntry, object: Object3D): Shown['facts'] {
  const textures = new Set(
    meshesIn(object).flatMap((mesh) =>
      (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).flatMap(texturesOf),
    ),
  );
  let bytes = 0;
  for (const texture of textures) {
    if (texture instanceof CompressedTexture) {
      for (const level of texture.mipmaps) bytes += (level.data as Uint8Array).byteLength;
    }
  }
  const files = asset.built?.files.reduce((sum, file) => sum + file.bytes, 0) ?? 0;
  return [
    ['On disk', `${(files / 2 ** 20).toFixed(1)} MB`],
    ['Textures in memory', `${(bytes / 2 ** 20).toFixed(1)} MB`],
  ];
}

async function showModel(loader: Loader, asset: ModelEntry, state: State): Promise<Shown> {
  const { lods, collider } = await loader.model(asset);
  const chosen = state.lod === 'all' ? lods : [lods[Math.min(state.lod, lods.length - 1)]];
  const object = new Group();
  const step = asset.size[0] + Math.max(0.3, asset.size[0] * 0.4);

  chosen.forEach((lod, i) => {
    if (!lod) return;
    const holder = new Group();
    // The camera looks towards +z, so +x is on the left. This puts LOD0 there.
    holder.position.x = ((chosen.length - 1) / 2 - i) * step;
    holder.add(lod);
    if (state.view === 'wireframe') holder.add(redraw(lod, edges));
    if (state.view === 'collider' && collider) holder.add(redraw(collider, solid), redraw(collider, outline));
    object.add(holder);
  });

  const triangles = asset.built?.triangles ?? [];
  const size = new Box3().setFromObject(lods[0] ?? object).getSize(new Vector3());
  return {
    object,
    facts: [
      ['Size', metres(size)],
      ['Triangles', state.lod === 'all' ? triangles.join(' / ') : String(triangles[state.lod] ?? '')],
      ...facts(asset, object),
    ],
  };
}

async function showMaterial(loader: Loader, asset: MaterialEntry, state: State): Promise<Shown> {
  const material = await loader.material(asset);
  const tile = asset.tileMetres;
  const object = new Group();
  const wall = new Mesh(tiled(new PlaneGeometry(5, 3), 5, 3, tile), material);
  wall.position.set(0, 1.5, -1);
  // The sphere is 1.2 m across, so once around is about 3.8 m.
  const ball = new Mesh(tiled(new SphereGeometry(0.6, 96, 64), 3.77, 1.88, tile), material);
  ball.position.set(1, 0.6, 0.3);
  object.add(wall, ball);
  // A plane is only one side thick, and shadows are drawn from the back.
  material.shadowSide = DoubleSide;
  for (const mesh of [wall, ball]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
  if (state.view === 'wireframe') object.add(redraw(object, edges));
  return { object, facts: [['One repeat', `${String(tile)} m`], ...facts(asset, object)] };
}

async function start(status: HTMLElement): Promise<void> {
  const adapter = 'gpu' in navigator ? await navigator.gpu.requestAdapter() : null;
  if (!adapter) throw new Error('WebGPU is not available. Use an up-to-date desktop Chrome or Edge.');

  const canvas = find('#game', HTMLCanvasElement);
  const renderer = new WebGPURenderer({ canvas, antialias: true });
  // Leaves mid-tones as they are in the texture, unlike the more filmic options.
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  await renderer.init();

  const loader = createLoader(renderer);
  const stage = createStage(renderer);
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.01, 200);
  const controls = new OrbitControls(camera, canvas);
  controls.maxPolarAngle = Math.PI / 2 - 0.01;

  const first = manifest.assets[0];
  if (!first) throw new Error('the manifests have no assets');
  const state = parseState(location.search, first.id);
  let shown: Shown | undefined;
  let distance = 1; // from the camera to the asset when zoom is 1

  const aim = (): void => {
    if (!shown) return;
    const box = new Box3().setFromObject(shown.object);
    const radius = box.getSize(new Vector3()).length() / 2;
    box.getCenter(controls.target);
    // Fits a ball around the asset, so that it stays in the picture from every side.
    const half = MathUtils.degToRad(FIELD_OF_VIEW / 2);
    distance = radius / Math.sin(Math.min(half, Math.atan(Math.tan(half) * camera.aspect)));
    const yaw = MathUtils.degToRad(state.yaw);
    const pitch = MathUtils.degToRad(state.pitch);
    // Assets face -z, so the camera starts on that side.
    camera.position
      .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(distance / state.zoom)
      .add(controls.target);
    controls.update();
  };

  const panel = find('#panel', HTMLFormElement);
  const list = find('#facts', HTMLElement);
  const select = (name: string): HTMLSelectElement => find(`#panel [name=${name}]`, HTMLSelectElement);
  const fill = (name: string, options: readonly string[], value: string): void => {
    select(name).replaceChildren(...options.map((option) => new Option(option, option, false, option === value)));
  };

  const update = async (reframe: boolean): Promise<void> => {
    const asset = manifest.assets.find(({ id }) => id === state.asset);
    if (!asset) throw new Error(`There is no asset called "${state.asset}" in assets/manifest.json or in a landmark folder's manifest.`);
    history.replaceState(null, '', formatState(state));
    status.textContent = 'Loading…';

    if (asset.kind === 'animation') throw new Error('Look at clips on /dev/animation instead.');
    if (asset.kind === 'sound') throw new Error('Listen to sounds on /dev/audio instead.');
    if (asset.kind === 'voices') throw new Error('Listen to voices on /dev/voices instead.');
    const next = await (asset.kind === 'model'
      ? showModel(loader, asset, state)
      : showMaterial(loader, asset, state));
    if (shown) stage.scene.remove(shown.object);
    shown = next;
    // Walls and spheres are lit from the front, where the camera is.
    if (asset.kind === 'material') next.object.rotation.y = Math.PI;
    stage.scene.add(next.object);

    const box = new Box3().setFromObject(next.object);
    const size = box.getSize(new Vector3());
    stage.pole.position.set(box.max.x + 0.25, 0, box.max.z);
    stage.fit(size.length() / 2);
    stage.setLight(state.light);
    if (reframe) aim();

    fill('asset', manifest.assets.map(({ id }) => id), asset.id);
    fill('light', LIGHTS, state.light);
    fill('view', asset.kind === 'model' ? VIEWS : ['lit', 'wireframe'], state.view);
    const levels = asset.kind === 'model' ? [...asset.lods.keys()].map(String) : [];
    fill('lod', levels.length > 1 ? [...levels, 'all'] : ['0'], String(state.lod));
    select('lod').disabled = levels.length < 2;
    list.replaceChildren(
      ...next.facts.flatMap(([name, value]) => {
        const term = document.createElement('dt');
        const detail = document.createElement('dd');
        term.textContent = name;
        detail.textContent = value;
        return [term, detail];
      }),
    );
    status.textContent = '';
  };

  panel.hidden = !state.panel;
  panel.addEventListener('change', () => {
    const asset = select('asset').value;
    const moved = asset !== state.asset || select('lod').value !== String(state.lod);
    const query = new URLSearchParams(formatState(state));
    for (const name of ['asset', 'light', 'view', 'lod']) query.set(name, select(name).value);
    if (asset !== state.asset) query.set('lod', '0');
    Object.assign(state, parseState(query.toString(), asset));
    update(moved).catch(report);
  });
  // Keeps the address in step with the camera, so that the link can be shared.
  controls.addEventListener('end', () => {
    const offset = camera.position.clone().sub(controls.target);
    state.yaw = MathUtils.radToDeg(Math.atan2(offset.x, -offset.z));
    state.pitch = MathUtils.radToDeg(Math.asin(offset.y / offset.length()));
    state.zoom = distance / offset.length();
    history.replaceState(null, '', formatState(state));
  });

  const resize = (): void => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  };
  window.addEventListener('resize', resize);
  resize();

  const ready = update(true);
  // For `npm run shot`. There is no teleport: the address sets the camera, so that it always fits the asset.
  exposeGame({
    renderer,
    ready,
    setTime: (hours) => {
      state.light = hours >= 7 && hours < 19 ? 'noon' : 'night';
      return update(false);
    },
  });
  await ready;
  await renderer.setAnimationLoop(() => {
    renderer.render(stage.scene, camera);
  });
}

const status = find('#status', HTMLParagraphElement);
function report(error: unknown): void {
  console.error(error);
  status.textContent = error instanceof Error ? error.message : String(error);
}
start(status).catch(report);
