/**
 * A small made-up street for testing `npm run shot`: sky, sun shadows, a moving car, weather and a
 * post-processing pass. It is not part of the game, and its boxes are not placeholders for art.
 */
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { pass, renderOutput } from 'three/tsl';
import {
  AgXToneMapping,
  BoxGeometry,
  Color,
  DirectionalLight,
  FogExp2,
  Group,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  RenderPipeline,
  Scene,
  WebGPURenderer,
} from 'three/webgpu';
import type { Weather } from '../../../src/engine/events.ts';
import { exposeGame } from '../expose.ts';

const canvas = document.querySelector('canvas');
if (!canvas) throw new Error('index.html has no canvas');

const renderer = new WebGPURenderer({ canvas });
await renderer.init();
renderer.shadowMap.enabled = true;
renderer.toneMapping = AgXToneMapping;

const scene = new Scene();
const fog = new FogExp2(0xffffff, 0);
scene.fog = fog;
const camera = new PerspectiveCamera(60, 1, 0.1, 5000);

const sky = new SkyMesh();
sky.scale.setScalar(4000);
scene.add(sky);

const sun = new DirectionalLight();
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.normalBias = 0.15;
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 300 });
const skyLight = new HemisphereLight();
scene.add(sun, skyLight);

function box(size: [number, number, number], colour: number, at: [number, number, number]): Mesh {
  const mesh = new Mesh(
    new BoxGeometry(...size),
    new MeshStandardMaterial({ color: colour, roughness: 0.85 }),
  );
  mesh.position.set(...at);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// A street running north, with a pavement and a row of buildings on each side.
const ground = new Mesh(new PlaneGeometry(600, 600), new MeshStandardMaterial({ color: 0x4d5a3c }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
const roadMaterial = new MeshStandardMaterial({ color: 0x3a3c3f });
const road = new Mesh(new PlaneGeometry(9, 160), roadMaterial);
road.rotation.x = -Math.PI / 2;
road.position.y = 0.02;
road.receiveShadow = true;
scene.add(ground, road, box([3, 0.15, 160], 0x8d8a84, [-6, 0.075, 0]), box([3, 0.15, 160], 0x8d8a84, [6, 0.075, 0]));
for (let z = -76; z <= 76; z += 8) scene.add(box([0.15, 0.02, 3], 0xe8e6de, [0, 0.03, z]));

const WALLS = [0x9a4b36, 0xcfc4ac, 0xb0785a, 0x8c8f94, 0xd9d3c5] as const;
const glass = { color: 0x26323c, roughness: 0.15 };
const darkWindow = new MeshStandardMaterial(glass);
const litWindow = new MeshStandardMaterial({ ...glass, emissive: 0xffb25e });
const pane = new BoxGeometry(1.1, 1.6, 0.12);
let index = 0;
let windows = 0;
for (const side of [-1, 1]) {
  for (let z = -72; z <= 24; z += 12, index++) {
    const height = 7 + ((index * 5) % 4) * 3;
    const building = new Group();
    building.add(box([8, height, 11.4], WALLS[index % WALLS.length] ?? 0, [0, height / 2, 0]));
    building.add(box([8.5, 0.4, 11.8], 0x55504a, [0, height + 0.2, 0]));
    for (let y = 2; y < height - 1; y += 3) {
      for (let along = -4; along <= 4; along += 2.7) {
        const window = new Mesh(pane, (windows++ * 7) % 5 < 2 ? litWindow : darkWindow);
        window.position.set(-side * 4, y, along);
        window.rotation.y = Math.PI / 2;
        building.add(window);
      }
    }
    building.position.set(side * 11.6, 0, z);
    scene.add(building);
  }
}

const car = new Group();
car.add(box([1.8, 0.7, 4.3], 0xb3202a, [0, 0.7, 0]), box([1.6, 0.6, 2.2], 0x1c242b, [0, 1.35, 0.2]));
for (const x of [-0.85, 0.85]) {
  for (const z of [-1.35, 1.35]) car.add(box([0.25, 0.66, 0.66], 0x111111, [x, 0.33, z]));
}
scene.add(car);

// Thin boxes rather than lines, because SwiftShader drops lines that pass behind the camera.
const DROPS = 6000;
const rain = new InstancedMesh(
  new BoxGeometry(0.012, 0.6, 0.012),
  new MeshBasicMaterial({ color: 0xc4d0d8, transparent: true, opacity: 0.35 }),
  DROPS,
);
rain.frustumCulled = false;
const place = new Matrix4();
for (let i = 0; i < DROPS; i++) {
  place.makeTranslation(Math.random() * 40 - 20, Math.random() * 20, Math.random() * -40);
  rain.setMatrixAt(i, place);
}
scene.add(rain);

let hours = 12;
let weather: Weather = 'clear';

function light(): void {
  const cloudy = weather !== 'clear' && weather !== 'brokenCloud';
  const wet = weather === 'drizzle' || weather === 'heavyRain' || weather === 'storm';
  // Rises in the east at 6, is highest in the south at 12 and sets in the west at 18.
  const angle = ((hours - 6) / 12) * Math.PI;
  sun.position.set(Math.cos(angle), Math.sin(angle) * 0.85, 0.5).normalize();
  const day = Math.min(Math.max(sun.position.y * 4 + 0.25, 0), 1);

  // Full cloud hides the sky, which then has the colour of the fog.
  sky.visible = !cloudy;
  sky.sunPosition.value.copy(sun.position);
  sky.cloudCoverage.value = weather === 'clear' ? 0.4 : 0.6;
  sun.position.multiplyScalar(120);
  sun.intensity = day * (cloudy ? 0.1 : 4);
  sun.color.set(0xffa860).lerp(new Color(0xfff4e4), day);
  skyLight.color.set(0x18202c).lerp(new Color(cloudy ? 0xb4bec6 : 0xa8c4e4), day);
  skyLight.groundColor.set(0x0c0c0e).lerp(new Color(0x5a554c), day);
  skyLight.intensity = 0.5 + day * 1.5;
  fog.color.copy(skyLight.color).multiplyScalar(0.6);
  scene.background = fog.color;
  fog.density = weather === 'fog' ? 0.04 : wet ? 0.012 : 0.0015;
  litWindow.emissiveIntensity = 1 - day;
  roadMaterial.color.set(wet ? 0x232527 : 0x3a3c3f);
  roadMaterial.roughness = wet ? 0.25 : 0.9;
  rain.visible = wet;
}
light();

/* eslint-disable @typescript-eslint/no-unsafe-class-instance-assignment -- three's types for TSL nodes trip this rule on correct code */
// FXAA needs the finished colours, so tone mapping happens before it instead of at the end.
const finished = fxaa(renderOutput(pass(scene, camera)));
const pipeline = new RenderPipeline(renderer, finished);
pipeline.outputColorTransform = false;
/* eslint-enable @typescript-eslint/no-unsafe-class-instance-assignment */

function resize(): void {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
}
window.addEventListener('resize', resize);
resize();

const start = performance.now();
await renderer.setAnimationLoop((now: number) => {
  const seconds = (now - start) / 1000;
  car.position.set(-2.2, 0, 12 - ((seconds * 10) % 80));
  rain.position.set(camera.position.x, -((seconds * 9) % 5), camera.position.z);
  pipeline.render();
});

exposeGame({
  renderer,
  setTime(value) {
    hours = value;
    light();
  },
  setWeather(value) {
    weather = value;
    light();
  },
  teleport({ position, target, fov }) {
    camera.position.set(...position);
    camera.lookAt(...target);
    camera.fov = fov ?? 60;
    camera.updateProjectionMatrix();
  },
});
