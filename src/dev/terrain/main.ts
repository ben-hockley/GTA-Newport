/**
 * /dev/terrain: measures the GPU time of the terrain alone, without the rest of the frame.
 *
 * Each picture is drawn `REPEATS` times in a frame, so that the graphics card is busy enough to run
 * at full speed. `average` and `worstView` are the whole picture, so they are upper limits.
 * `withoutEmpty` takes off the time for an empty picture. That can be too much, because the time
 * includes any waiting between pictures, so it is a lower limit. `rounds` shows how far the average
 * moved from one round to the next. Shadows are not included. `?quick` measures a few tiny
 * frames of one view, to check that the page works. Its figures mean nothing.
 */
import {
  Color,
  DirectionalLight,
  Fog,
  GPUTimer,
  HalfFloatType,
  HemisphereLight,
  type Material,
  Mesh,
  MeshStandardNodeMaterial,
  PerspectiveCamera,
  RenderTarget,
  Scene,
  WebGPURenderer,
} from 'three/webgpu';
import cameras from '../../../data/cameras.json';
import { MaterialLibrary } from '../../render/materials/source.ts';
import { loadGroundTextures } from '../../world/terrain/ground-material.ts';
import { GroundMesh } from '../../world/terrain/ground-mesh.ts';
import { loadTerrain } from '../../world/terrain/load.ts';
import { createQuayWalls } from '../../world/terrain/quay-wall.ts';

const quick = new URLSearchParams(location.search).has('quick');
const REPEATS = quick ? 2 : 8;
const SETTLE_FRAMES = quick ? 1 : 5;
const FRAMES = quick ? 2 : 9;
/** The whole route is measured this often, because the laptop's speed drifts by more than the target. */
const ROUNDS = quick ? 1 : 3;

/** Medium's resolution, from docs/decisions/001-renderer.md, and what the game does until #16. */
const TARGETS = {
  '1600x900': { width: 1600, height: 900, samples: 0 },
  '1280x720 4x antialiasing': { width: 1280, height: 720, samples: 4 },
};

const CASES = ['empty', 'shape only', 'ground', 'ground and quay walls'] as const;
type Case = (typeof CASES)[number];

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`the page has no ${selector}`);
  return element;
}

const nextFrame = (): Promise<number> => new Promise(requestAnimationFrame);
const mean = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
const median = (values: readonly number[]): number => values.toSorted((a, b) => a - b)[values.length >> 1] ?? 0;
const round = (value: number): number => Number(value.toFixed(2));

/** The same shape in one flat colour, which shows how much of the time is triangles. */
function flatten(mesh: Mesh): Material {
  const flat = new MeshStandardNodeMaterial({ color: 0x625f3d });
  flat.positionNode = (mesh.material as MeshStandardNodeMaterial).positionNode;
  return flat;
}

async function run(show: (text: string) => void): Promise<object> {
  const adapter = 'gpu' in navigator ? await navigator.gpu.requestAdapter() : null;
  if (!adapter) throw new Error('WebGPU is not available. Use an up-to-date desktop Chrome or Edge.');
  const renderer = new WebGPURenderer({ canvas: find('#game', HTMLCanvasElement) });
  await renderer.init();

  show('Loading…');
  const library = new MaterialLibrary(renderer);
  const [terrain, textures, coping, face] = await Promise.all([
    loadTerrain(),
    loadGroundTextures(renderer),
    library.get('paving-granite'),
    library.get('dressed-stone'),
  ]);
  const ground = new GroundMesh(terrain, textures);
  const walls = new Mesh(createQuayWalls(terrain.quays), [coping, face]);
  const meshes = ground.object.children.filter((child): child is Mesh => child instanceof Mesh);
  const looks = meshes.map((mesh) => ({ mesh, full: mesh.material as Material, flat: flatten(mesh) }));

  // Plain light, so that the sky's cost is not counted with the ground's.
  const scene = new Scene();
  scene.background = new Color(0x9fb1bd);
  scene.fog = new Fog(0x9fb1bd, 120, 3600);
  const sun = new DirectionalLight(0xfff1dc, 2.6);
  sun.position.set(-0.6, 0.75, 0.55);
  scene.add(sun, new HemisphereLight(0xc3d2de, 0x6b6250, 1.5), ground.object, walls);
  const setUp = (name: Case): void => {
    ground.object.visible = name !== 'empty';
    walls.visible = name === 'ground and quay walls';
    for (const { mesh, full, flat } of looks) mesh.material = name === 'shape only' ? flat : full;
  };

  const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 6000);
  const timer = new GPUTimer(renderer);
  const targets = Object.entries(TARGETS).map(([name, { width, height, samples }]) => ({
    name,
    target: new RenderTarget(quick ? width / 10 : width, quick ? height / 10 : height, { samples, type: HalfFloatType }),
  }));
  let triangles = 0;
  const draw = async (target: RenderTarget): Promise<number | undefined> => {
    await nextFrame();
    renderer.setRenderTarget(target);
    timer.begin();
    for (let i = 0; i < REPEATS; i++) renderer.render(scene, camera);
    triangles = renderer.info.render.triangles / REPEATS;
    const time = await timer.end();
    renderer.setRenderTarget(null);
    return time ? time.delta / REPEATS : undefined;
  };

  const views = cameras.routes.centre.points.slice(0, quick ? 1 : undefined);
  /** For every target and case, the median of each view, one round after the other. */
  const times = new Map<string, number[]>();
  const counts: number[] = [];
  const visits = Array.from({ length: ROUNDS }, () => views).flat();
  for (const [i, { position, target: aim }] of visits.entries()) {
    show(`${String(i + 1)} of ${String(visits.length)}`);
    const [x = 0, y = 0, z = 0] = position;
    const [aimX = 0, aimY = 0, aimZ = 0] = aim;
    camera.position.set(x, y, z);
    camera.lookAt(aimX, aimY, aimZ);
    camera.updateMatrixWorld();
    ground.update(camera);
    for (const { name, target } of targets) {
      for (const look of CASES) {
        setUp(look);
        for (let frame = 0; frame < SETTLE_FRAMES; frame++) await draw(target);
        if (look === 'ground') counts.push(triangles);
        const samples: number[] = [];
        for (let frame = 0; frame < FRAMES; frame++) {
          const time = await draw(target);
          if (time === undefined) throw new Error('This browser cannot measure GPU time.');
          samples.push(time);
        }
        const key = `${name}/${look}`;
        times.set(key, [...(times.get(key) ?? []), median(samples)]);
      }
    }
  }

  const battery = await (navigator as { getBattery?: () => Promise<{ charging: boolean }> }).getBattery?.();
  const { vendor, architecture, description } = adapter.info;
  const report = {
    date: new Date().toISOString(),
    gpu: [vendor, architecture, description].filter(Boolean).join(' '),
    onBattery: battery ? !battery.charging : null,
    trianglesPerPicture: Math.round(mean(counts)),
    gpuMs: Object.fromEntries(
      targets.map(({ name }) => {
        const empty = times.get(`${name}/empty`) ?? [];
        const rows = CASES.map((look) => {
          const own = times.get(`${name}/${look}`) ?? [];
          const average = mean(own);
          const withoutEmpty = round(average - mean(empty));
          const rounds = Array.from({ length: ROUNDS }, (_, i) =>
            round(mean(own.slice(i * views.length, (i + 1) * views.length))),
          );
          const worstView = round(Math.max(...views.map((_, view) => median(own.filter((_, i) => i % views.length === view)))));
          return [look, { average: round(average), rounds, worstView, withoutEmpty }];
        });
        return [name, Object.fromEntries(rows) as object];
      }),
    ),
  };
  await renderer.dispose();
  return report;
}

const start = find('#start', HTMLButtonElement);
const copy = find('#copy', HTMLButtonElement);
const status = find('#status', HTMLParagraphElement);
const results = find('#results', HTMLPreElement);

start.addEventListener('click', () => {
  start.disabled = true;
  run((text) => {
    status.textContent = text;
  })
    .then((report) => {
      results.textContent = JSON.stringify(report, null, 2);
      results.hidden = false;
      copy.hidden = false;
      status.textContent = 'Finished.';
    })
    .catch((error: unknown) => {
      console.error(error);
      status.textContent = error instanceof Error ? error.message : String(error);
    });
});
copy.addEventListener('click', () => {
  navigator.clipboard.writeText(results.textContent).then(
    () => {
      status.textContent = 'Copied.';
    },
    () => {
      status.textContent = 'Could not copy. Select the text below instead.';
    },
  );
});
