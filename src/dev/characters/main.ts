/**
 * /dev/characters: the player, pedestrians and uniforms, under stand-in light.
 *
 * The address holds what is on screen: `view` is lineup, faces, roles, clothes, player, portrait, levels or far;
 * `light` is noon, overcast or dusk; `pose` and `frame` choose a key pose; `seed` changes who is there;
 * `kit` (male, female or player), `body` and `turn` (degrees) apply to clothes and portrait; `face` to
 * portrait; `play=1` walks on the spot; `panel=0` hides the panel. `npm run shot -- --page
 * "/dev/characters?view=player&panel=0"` takes a picture of it.
 */
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { AgXToneMapping, Mesh, PerspectiveCamera, PlaneGeometry, Scene, Vector3, WebGPURenderer } from 'three/webgpu';
import { exposeGame } from '../../../tools/shot/expose.ts';
import type { KitName } from '../../characters/appearance/kit.ts';
import { FarCrowd, LOOKS } from '../../characters/appearance/far-crowd.ts';
import { createAppearance, createCrowd, PLAYER } from '../../characters/appearance/outfits.ts';
import { PeopleFactory, type Person } from '../../characters/appearance/person.ts';
import { type PoseName, POSES } from '../../characters/appearance/skeleton.ts';
import { MaterialLibrary } from '../../render/materials/source.ts';
import { createLighting, LIGHTS } from '../materials/light.ts';
import { clothes, faces, far, levels, lineup, player, portrait, roles, type View } from './scenes.ts';

const VIEWS = ['lineup', 'faces', 'roles', 'clothes', 'player', 'portrait', 'levels', 'far'] as const;
const KIT_NAMES: readonly KitName[] = ['male', 'female', 'player'];
const POSE_NAMES = Object.keys(POSES) as PoseName[];

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`the page has no ${selector}`);
  return element;
}

const query = new URLSearchParams(location.search);
const choose = <T extends string>(key: string, options: readonly T[], fallback: T): T =>
  options.find((option) => option === query.get(key)) ?? fallback;
const number = (key: string, fallback = 0): number => Number(query.get(key) ?? fallback) || 0;

function build(view: (typeof VIEWS)[number], pose: PoseName, seed: number): View {
  const kit = choose('kit', KIT_NAMES, 'male');
  const turn = (number('turn') * Math.PI) / 180;
  const frame = number('frame');
  switch (view) {
    case 'lineup': return lineup(seed);
    case 'faces': return faces(seed);
    case 'roles': return roles(seed);
    case 'clothes': return clothes(kit, pose, frame, number('body'), turn, number('only', -1), number('level'));
    case 'player': return player(pose, frame, turn, query.has('feet'));
    case 'portrait': return portrait(kit === 'player' ? PLAYER : { ...createAppearance(seed, 'civilian', kit), ...(query.has('face') ? { face: number('face') } : {}) }, turn);
    case 'levels': return levels(seed);
    case 'far': return far(seed);
  }
}

async function start(status: HTMLElement): Promise<void> {
  const adapter = 'gpu' in navigator ? await navigator.gpu.requestAdapter() : null;
  if (!adapter) throw new Error('WebGPU is not available. Use an up-to-date desktop Chrome or Edge.');
  const canvas = find('#game', HTMLCanvasElement);
  // As planned for the game, which will smooth edges over time instead (docs/decisions/001-renderer.md). With
  // multisampling on, single pixels at the outline of a limb show through the cloth in front of it.
  const renderer = new WebGPURenderer({ canvas, antialias: false });
  renderer.toneMapping = AgXToneMapping;
  renderer.shadowMap.enabled = true;
  await renderer.init();

  const view = choose('view', VIEWS, 'lineup');
  const light = choose('light', LIGHTS, 'overcast');
  const pose = choose('pose', POSE_NAMES, 'idle');
  const seed = Math.max(1, number('seed', 1));

  const panel = find('#panel', HTMLFormElement);
  panel.hidden = query.get('panel') === '0';
  const fill = (key: string, options: readonly string[], value: string): void => {
    find(`#panel [name=${key}]`, HTMLSelectElement).replaceChildren(
      ...options.map((option) => new Option(option, option, false, option === value)),
    );
  };
  fill('view', VIEWS, view);
  fill('light', LIGHTS, light);
  fill('pose', POSE_NAMES, pose);
  find('#panel [name=seed]', HTMLInputElement).value = String(seed);
  panel.addEventListener('change', () => {
    for (const [key, value] of new FormData(panel)) if (typeof value === 'string') query.set(key, value);
    location.search = query.toString();
  });

  const scene = new Scene();
  const lighting = createLighting(renderer, scene);
  lighting.set(light, 0.25);
  const camera = new PerspectiveCamera(50, 1, 0.1, 500);
  const controls = new OrbitControls(camera, canvas);
  const resize = (): void => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  };
  window.addEventListener('resize', resize);
  resize();

  const shown = build(view, pose, seed);
  const people: { person: Person; view: View['people'][number] }[] = [];
  let crowd: FarCrowd | undefined;
  const ready = (async () => {
    const library = new MaterialLibrary(renderer);
    const [factory, ground] = await Promise.all([PeopleFactory.load(renderer), library.get('paving-slabs', { mapping: 'world' })]);
    const floor = new Mesh(new PlaneGeometry(120, 120).rotateX(-Math.PI / 2), ground);
    floor.receiveShadow = true;
    scene.add(floor);
    for (const each of shown.people) {
      const person = factory.create(each.who);
      person.object.position.copy(each.at);
      person.object.rotation.y = Math.PI + each.turn;
      const frames = POSES[each.pose];
      const frame = frames[each.frame % frames.length];
      if (frame) person.pose(frame);
      if (each.level !== undefined) person.setLevel(each.level);
      people.push({ person, view: each });
      scene.add(person.object);
    }
    if (shown.far) {
      crowd = new FarCrowd(factory, createCrowd(seed, LOOKS), shown.far);
      while (!crowd.ready) crowd.photograph(renderer);
      crowd.count = shown.far;
      scene.add(crowd.object);
    }
    camera.position.set(...shown.position);
    camera.fov = shown.fov;
    controls.target.set(...shown.target);
    controls.update();
    lighting.aim(new Vector3(...shown.target), shown.shadows);
    resize();
    status.textContent = '';
  })();

  exposeGame({
    renderer,
    ready,
    teleport: ({ position, target, fov }) => {
      if (position[0] === 0 && position[2] === 40) return; // The shot tool's default camera.
      camera.position.set(...position);
      controls.target.set(...target);
      if (fov) camera.fov = fov;
      camera.updateProjectionMatrix();
      controls.update();
    },
  });
  await ready;
  const cycle = POSES[pose === 'run' ? 'run' : 'walk'];
  const spot = new Vector3();
  let frames = 0;
  await renderer.setAnimationLoop((now: number) => {
    for (const { person, view: placed } of people) {
      if (placed.level === undefined) person.updateLevel(camera);
      if (query.get('play') !== '1') continue;
      const at = (now / (pose === 'run' ? 700 : 1050)) * cycle.length;
      const [from, to] = [cycle[Math.floor(at) % cycle.length], cycle[(Math.floor(at) + 1) % cycle.length]];
      if (from) person.pose(from, to, at % 1);
    }
    if (crowd) {
      for (let i = 0; i < crowd.count; i++) {
        const away = 45 + 110 * ((i * 0.7549) % 1);
        spot.set((((i * 0.5698) % 1) - 0.5) * away * 1.2, 0, 9 - away);
        crowd.set(i, spot, i * 2.4, i, i % 5 === 0 ? -1 : (now / 1050 + i * 0.37) % 1, camera.position);
      }
      crowd.commit();
    }
    renderer.render(scene, camera);
    if (++frames % 30 === 0) {
      const { drawCalls, triangles } = renderer.info.render;
      const own = people.map(({ person }) => person.triangles);
      status.textContent = panel.hidden ? '' : `${String(people.length)} people of ${String(Math.min(...own))} to ${String(Math.max(...own))} triangles, ${String(drawCalls)} draw calls with shadows and ground, ${String(Math.round(triangles / 1000))}k triangles`;
    }
  });
}

const status = find('#status', HTMLParagraphElement);
start(status).catch((error: unknown) => {
  console.error(error);
  status.textContent = error instanceof Error ? error.message : String(error);
});
