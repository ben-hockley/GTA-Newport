import {
  Color,
  Fog,
  GridHelper,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  WebGPURenderer,
} from 'three/webgpu';
import { exposeGame } from '../tools/shot/expose.ts';

const SKY = 0x9fb1bd;
const GROUND = 0x59645f;
const GRID = 0x7d8983;

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`index.html has no ${selector}`);
  return element;
}

async function start(canvas: HTMLCanvasElement): Promise<void> {
  // WebGPURenderer would silently fall back to WebGL2, which the game does not support.
  const adapter = 'gpu' in navigator ? await navigator.gpu.requestAdapter() : null;
  if (!adapter) {
    throw new Error('WebGPU is not available. Use an up-to-date desktop Chrome or Edge.');
  }

  const renderer = new WebGPURenderer({ canvas, antialias: true });
  await renderer.init();

  // Bare ground at Old Green, the world origin, with 10 m squares. The camera faces north.
  const scene = new Scene();
  scene.background = new Color(SKY);
  scene.fog = new Fog(SKY, 10, 140);

  const ground = new Mesh(new PlaneGeometry(1000, 1000), new MeshBasicMaterial({ color: GROUND }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // Kept in front of the camera: SwiftShader, used for headless shots, drops lines that pass behind it.
  const grid = new GridHelper(400, 40, GRID, GRID);
  grid.position.set(0, 0.02, -190);
  scene.add(grid);

  const camera = new PerspectiveCamera(60, 1, 0.1, 500);
  camera.position.set(0, 6, 17);
  camera.lookAt(0, 0, -20);

  const resize = (): void => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  };
  window.addEventListener('resize', resize);
  resize();

  await renderer.setAnimationLoop(() => {
    renderer.render(scene, camera);
  });

  exposeGame({
    renderer,
    teleport({ position, target, fov }) {
      camera.position.set(...position);
      camera.lookAt(...target);
      camera.fov = fov ?? 60;
      camera.updateProjectionMatrix();
    },
  });
}

const status = find('#status', HTMLParagraphElement);
try {
  await start(find('#game', HTMLCanvasElement));
  status.textContent = 'GTA Newport: the project runs. There is nothing to play yet.';
} catch (error) {
  console.error(error);
  status.textContent = error instanceof Error ? error.message : String(error);
}
