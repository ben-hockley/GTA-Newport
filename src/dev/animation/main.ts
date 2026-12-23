/**
 * /dev/animation: the player and pedestrians in motion, under stand-in light.
 *
 * `view=play` hands you the controls and `view=crowd` measures 80 people. Any other view is a row of one person
 * at moments a fraction of a second apart, from left to right, like frames of a film: see `scenes.ts` for the
 * names. `view=clip&clip=vault` shows a whole clip. `live=1` lets the row move, `angle` turns the camera in
 * degrees, `zoom` brings it closer, `light` is noon, overcast or dusk, and `panel=0` hides the panel.
 */
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  AgXToneMapping, BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardNodeMaterial, PerspectiveCamera, PlaneGeometry, Quaternion, Scene, TorusGeometry,
  Vector3, WebGPURenderer,
} from 'three/webgpu';
import { exposeGame } from '../../../tools/shot/expose.ts';
import { CharacterAnimator } from '../../characters/animation/animator.ts';
import { loadClips } from '../../characters/animation/clips.ts';
import { AnimatedCrowd } from '../../characters/animation/crowd.ts';
import { CLIP_NAMES } from '../../characters/animation/names.ts';
import { createCrowd } from '../../characters/appearance/outfits.ts';
import { PeopleFactory } from '../../characters/appearance/person.ts';
import { MaterialLibrary } from '../../render/materials/source.ts';
import { createLighting, LIGHTS } from '../materials/light.ts';
import { Controls } from './controls.ts';
import { Actor, COURSE, courseAt, PLAYER_LOOK, type Scene as Row, SCENES, type SceneName, vary } from './scenes.ts';

const VIEWS = ['play', 'crowd', ...(Object.keys(SCENES) as SceneName[])] as const;
const STEP = 1 / 60;

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`the page has no ${selector}`);
  return element;
}

const query = new URLSearchParams(location.search);
const choose = <T extends string>(key: string, options: readonly T[], fallback: T): T =>
  options.find((option) => option === query.get(key)) ?? fallback;
const number = (key: string, fallback = 0): number => Number(query.get(key) ?? fallback) || 0;

const dark = new MeshStandardNodeMaterial({ color: 0x1b1c1e, roughness: 0.45, metalness: 0.4 });
const block = (x: number, y: number, z: number, at: [number, number, number]): Mesh => {
  const mesh = new Mesh(new BoxGeometry(x, y, z), dark);
  mesh.position.set(...at);
  mesh.castShadow = true;
  return mesh;
};

/** Plain shapes to judge hands by, until #32 brings the real ones. TODO-ART: #32. */
function createProp(kind: NonNullable<Row['prop']>): Group {
  const prop = new Group();
  if (kind === 'pistol') prop.add(block(0.028, 0.035, 0.19, [0, 0.045, -0.07]), block(0.026, 0.11, 0.04, [0, -0.02, 0]));
  else if (kind === 'rifle') prop.add(block(0.035, 0.05, 0.75, [0, 0.045, -0.25]), block(0.03, 0.12, 0.04, [0, -0.04, 0]), block(0.03, 0.16, 0.05, [0, -0.06, -0.12]), block(0.05, 0.05, 0.22, [0, 0.03, -0.38]), block(0.035, 0.1, 0.22, [0, 0.01, 0.22]));
  else if (kind === 'phone') prop.add(block(0.01, 0.07, 0.15, [0.012, 0, -0.03]));
  else prop.add(new Mesh(new CylinderGeometry(0.03, 0.018, 0.85).translate(0, 0.35, 0), dark));
  return prop;
}

/** Where the left hand holds the rifle above. */
const FORE_END = new Vector3(0, 0.01, -0.36);

/** The strip of slopes and steps as a solid. */
function createCourse(): BufferGeometry {
  const corners: number[] = [];
  for (let i = 1; i < COURSE.length; i++) {
    const [[a, low], [b, high]] = [COURSE[i - 1] ?? [0, 0], COURSE[i] ?? [0, 0]];
    corners.push(-3, low, -a, 3, low, -a, 3, high, -b, -3, low, -a, 3, high, -b, -3, high, -b);
    corners.push(3, low, -a, 3, -1, -a, 3, -1, -b, 3, low, -a, 3, -1, -b, 3, high, -b);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(corners, 3));
  geometry.computeVertexNormals();
  return geometry;
}

async function start(status: HTMLElement): Promise<void> {
  const adapter = 'gpu' in navigator ? await navigator.gpu.requestAdapter() : null;
  if (!adapter) throw new Error('WebGPU is not available. Use an up-to-date desktop Chrome or Edge.');
  const canvas = find('#game', HTMLCanvasElement);
  const renderer = new WebGPURenderer({ canvas, antialias: false });
  renderer.toneMapping = AgXToneMapping;
  renderer.shadowMap.enabled = true;
  await renderer.init();

  const view = choose('view', VIEWS, 'play');
  const light = choose('light', LIGHTS, 'overcast');
  const clipName = choose('clip', CLIP_NAMES, 'vault');
  const panel = find('#panel', HTMLFormElement);
  panel.hidden = query.get('panel') === '0';
  find('#help', HTMLParagraphElement).hidden = view !== 'play';
  const fill = (key: string, options: readonly string[], value: string): void => {
    find(`#panel [name=${key}]`, HTMLSelectElement).replaceChildren(...options.map((option) => new Option(option, option, false, option === value)));
  };
  fill('view', VIEWS, view);
  fill('light', LIGHTS, light);
  fill('clip', CLIP_NAMES, clipName);
  panel.addEventListener('change', (event) => {
    for (const [key, value] of new FormData(panel)) if (typeof value === 'string') query.set(key, value);
    if (event.target instanceof HTMLSelectElement && event.target.name === 'clip') query.set('view', 'clip');
    location.search = query.toString();
  });

  const scene = new Scene();
  const lighting = createLighting(renderer, scene);
  lighting.set(light, 0.25);
  const camera = new PerspectiveCamera(40, 1, 0.1, 500);
  const orbit = new OrbitControls(camera, canvas);
  orbit.enabled = view !== 'play';
  const resize = (): void => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  };
  window.addEventListener('resize', resize);
  resize();

  let frame: (dt: number) => string = () => '';
  const ready = (async () => {
    const library = new MaterialLibrary(renderer);
    const [factory, clips, paving] = await Promise.all([PeopleFactory.load(renderer), loadClips(), library.get('paving-slabs', { mapping: 'world' })]);
    const floor = new Mesh(new PlaneGeometry(160, 160).rotateX(-Math.PI / 2), paving);
    floor.receiveShadow = true;
    scene.add(floor);

    if (view === 'play') {
      const course = new Mesh(createCourse(), paving);
      course.receiveShadow = course.castShadow = true;
      course.position.y = 0.002;
      scene.add(course);
      const person = factory.create(PLAYER_LOOK);
      scene.add(person.object);
      const animator = new CharacterAnimator(person, clips);
      animator.ground = courseAt;
      const controls = new Controls(canvas, animator, camera, createProp);
      lighting.aim(new Vector3(0, 1, -4), 40);
      frame = (dt) => controls.update(dt);
      return;
    }

    if (view === 'crowd') {
      const crowd = new AnimatedCrowd();
      const actors = createCrowd(3, 80).map((who, i) => {
        const person = factory.create(who, 1);
        const animator = new CharacterAnimator(person, clips, i);
        const angle = i * 2.4;
        const out = 2.5 + Math.sqrt(i) * 2.6;
        person.object.position.set(Math.cos(angle) * out, 0, Math.sin(angle) * out - 12);
        const heading = i * 1.7;
        person.object.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), heading);
        const speed = i % 4 === 0 ? 0 : 1.1 + (i % 5) * 0.12;
        animator.velocity.set(-Math.sin(heading) * speed, 0, -Math.cos(heading) * speed);
        if (i % 12 === 0) animator.play('phone-talk', { over: 'upper' });
        if (i % 12 === 4) animator.play('talk', { over: 'upper' });
        crowd.add(animator);
        scene.add(person.object);
        return { person, animator };
      });
      camera.position.set(0, 2.4, 8);
      orbit.target.set(0, 1, -8);
      lighting.aim(new Vector3(0, 0, -10), 60);
      let [cost, shown, frames] = [0, 0, 0];
      frame = (dt) => {
        for (const { person, animator } of actors) {
          const { position } = person.object;
          position.addScaledVector(animator.velocity, dt);
          if (Math.hypot(position.x, position.z + 12) > 28) position.set(-position.x * 0.98, 0, -24 - position.z * 0.98);
          if ((++frames & 31) === 0) person.updateLevel(camera);
        }
        const before = performance.now();
        crowd.update(dt, camera);
        cost += (performance.now() - before - cost) * 0.03;
        shown = cost;
        return `80 people, ${shown.toFixed(2)} ms of processor time a frame for their animation`;
      };
      return;
    }

    const row: Row = SCENES[view];
    const clip = clips.get(clipName);
    const gap = row.gap ?? 0.85;
    const angle = (number('angle', 90) * Math.PI) / 180;
    // The row runs across the picture, whichever side the camera is on.
    const across = new Vector3(-Math.cos(angle), 0, -Math.sin(angle));
    const actors = Array.from({ length: row.count }, (_, i) => {
      const place = new Group();
      const person = factory.create(row.who ?? PLAYER_LOOK);
      place.add(person.object);
      scene.add(place);
      const animator = new CharacterAnimator(person, clips);
      const actor = new Actor(animator);
      if (row.course) {
        actor.course = true;
        animator.object.position.x = 2.6;
        animator.ground = courseAt;
      }
      if (row.prop) {
        animator.grip(row.prop === 'pistol' || row.prop === 'rifle' ? row.prop : 'palm').add(createProp(row.prop));
        if (row.prop === 'rifle') animator.support = FORE_END;
      }
      const share = i / Math.max(1, row.count - 1);
      row.begin?.(actor);
      if (view === 'drive') putOnWheel(place, actor, (share - 0.5) * 3);
      vary(view, actor, share, clipName, clip.last);
      const until = row.from + i * row.every;
      while (actor.time < until) {
        row.act?.(actor);
        actor.step(STEP);
      }
      return { place, actor, i };
    });
    const settle = (): void => {
      for (const { place, actor, i } of actors) {
        if (row.course) continue;
        // Keeps the hips in their place in the row, but leaves jumps their height.
        const { x, z } = actor.animator.object.position;
        place.position.copy(across).multiplyScalar((i - (row.count - 1) / 2) * gap).add(new Vector3(-x, 0, -z));
      }
    };
    settle();
    if (row.course) {
      const course = new Mesh(createCourse(), paving);
      course.receiveShadow = course.castShadow = true;
      course.position.y = 0.002;
      scene.add(course);
    }
    const middle = row.course ? new Vector3(2.6, 0.95, -7.2) : new Vector3(0, view === 'jump' || view === 'leap' ? 1.3 : 0.92, 0);
    const wide = row.course ? 10 : row.count * gap + 0.4;
    const away = wide / 2 / Math.tan((camera.fov * Math.PI) / 360) / Math.min(camera.aspect, 1.9) / (number('zoom', 1) || 1);
    // At 90 degrees people walk to the right.
    camera.position.set(-Math.sin(angle) * -away, middle.y + away * 0.08, -Math.cos(angle) * away).add(new Vector3(middle.x, 0, middle.z));
    orbit.target.copy(middle);
    lighting.aim(middle, wide + 3);
    if (query.get('live') === '1') {
      frame = (dt) => {
        for (const { actor } of actors) {
          row.act?.(actor);
          actor.step(dt);
        }
        settle();
        return '';
      };
    }
  })();

  exposeGame({
    renderer,
    ready,
    teleport: ({ position, target, fov }) => {
      if (position[0] === 0 && position[2] === 40) return; // The shot tool's default camera.
      camera.position.set(...position);
      orbit.target.set(...target);
      if (fov) camera.fov = fov;
      orbit.update();
      camera.updateProjectionMatrix();
    },
  });
  await ready;
  status.textContent = '';
  if (orbit.enabled) orbit.update();
  let before = performance.now();
  let count = 0;
  await renderer.setAnimationLoop((now: number) => {
    const dt = Math.min(0.05, Math.max(0, (now - before) / 1000));
    before = now;
    const text = frame(dt);
    if (++count % 20 === 0) status.textContent = panel.hidden ? '' : text;
    renderer.render(scene, camera);
  });
}

/** A steering wheel turned by `turned` radians, with both hands on it. */
function putOnWheel(place: Group, actor: Actor, turned: number): void {
  const wheel = new Group();
  const tilt = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -0.45);
  wheel.position.set(0, 0.98, -0.5);
  wheel.quaternion.copy(tilt).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), turned));
  const ring = new Mesh(new TorusGeometry(0.19, 0.014, 8, 32), dark);
  ring.castShadow = true;
  wheel.add(ring, block(0.36, 0.03, 0.02, [0, 0, 0]));
  place.add(wheel);
  wheel.updateMatrix();
  [1, -1].forEach((side, i) => {
    // Hands slide back round the wheel instead of crossing over.
    const at = Math.PI / 2 + side * 1.3 + Math.max(-0.9, Math.min(0.9, turned));
    const position = new Vector3(Math.cos(at) * 0.19, Math.sin(at) * 0.19, 0.06).applyQuaternion(tilt).add(wheel.position);
    actor.animator.hands[i] = { position, grip: true };
  });
}

const status = find('#status', HTMLParagraphElement);
start(status).catch((error: unknown) => {
  console.error(error);
  status.textContent = error instanceof Error ? error.message : String(error);
});
