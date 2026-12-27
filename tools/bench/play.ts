/**
 * Plays the game in a busy place, through a gamepad that does not exist. Playwright copies the functions into the page
 * as text, so they use nothing from outside their bodies.
 */
import type { Vehicle } from '../../src/engine/vehicles.ts';
import type { Scene } from './scenes.ts';
import './watch.ts';

declare global {
  interface Window {
    __pad?: { axes: number[]; buttons: { value: number }[] };
    /** The car of the last `drive`, to be taken away. */
    __car?: Vehicle | undefined;
  }
}

/** Runs before the game. */
export function installPad(): void {
  const pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0 })) };
  window.__pad = pad;
  navigator.getGamepads = () => [pad as unknown as Gamepad, null, null, null];
}

/** Puts the player in the place of the scene, in a car if it needs one, and waits until all is there. */
export async function goTo(scene: Scene): Promise<void> {
  const [{ __pad: pad, __watch: watch }, load] = [window, (file: string): Promise<unknown> => import(/* @vite-ignore */ file)];
  const world = watch?.world;
  if (!world || !pad) throw new Error('The game has not started');
  window.dispatchEvent(new Event('gamepadconnected'));
  const [{ teleportPlayer }, { streaming }, { crowd }, { vehicles }] = await Promise.all([
    load('/src/engine/teleport.ts'), load('/src/world/streaming/index.ts'), load('/src/ai/crowd/index.ts'), load('/src/engine/vehicles.ts'),
  ]) as [typeof import('../../src/engine/teleport.ts'), typeof import('../../src/world/streaming/index.ts'), typeof import('../../src/ai/crowd/index.ts'), typeof import('../../src/engine/vehicles.ts')];
  const wait = (seconds: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

  pad.axes.fill(0);
  for (const button of pad.buttons) button.value = 0;
  if (window.__car) {
    vehicles.eject();
    await wait(1);
    if (vehicles.of(window.__car.entity)) vehicles.remove(window.__car.entity);
    window.__car = undefined;
  }
  const [from, to] = scene.way;
  if (!from || !to) throw new Error('The scene has no way');
  const driving = scene.action === 'drive';
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  const [ahead, side] = [{ x: (to.x - from.x) / length, z: (to.z - from.z) / length }, 1.7];
  // The driver's door is on the right.
  const at = driving ? { x: from.x - ahead.z * side, y: from.y + 0.3, z: from.z + ahead.x * side } : { ...scene.at, y: scene.at.y + 0.3 };
  await Promise.all([streaming.arrive(at.x, at.z), crowd.arrive(at.x, at.z)]);
  teleportPlayer(at);
  await wait(1);
  await Promise.all([streaming.arrive(at.x, at.z), crowd.arrive(at.x, at.z)]);
  if (!driving) return;

  const car = vehicles.spawn('hatchback', { x: from.x, y: from.y + 0.1, z: from.z }, Math.atan2(ahead.x, -ahead.z));
  window.__car = car;
  await wait(1);
  for (let tries = 0; tries < 4; tries++) {
    const button = pad.buttons[3];
    if (button) button.value = 1;
    await wait(0.2);
    if (button) button.value = 0;
    for (let waited = 0; waited < 8 && car.occupants[0] !== world.player; waited += 0.25) await wait(0.25);
    if (car.occupants[0] === world.player) return;
    teleportPlayer(at);
    await wait(1);
  }
  throw new Error('The player did not get into the car');
}

/** Plays for a while. Resolves to how often the car had to be put back on its way. */
export async function play({ scene, seconds }: { scene: Scene; seconds: number }): Promise<number> {
  const { __pad: pad, __watch: watch, __car: car } = window;
  const world = watch?.world;
  if (!world || !pad) throw new Error('The game has not started');
  /** Undoes the dead zone in the middle of the stick. */
  const stick = (value: number): number => (Math.abs(value) < 0.01 ? 0 : Math.sign(value) * (0.15 + 0.85 * Math.min(1, Math.abs(value))));
  const turn = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));
  const { camera } = world.camera;
  const yaw = (): number => {
    const e = camera.matrixWorld.elements;
    return Math.atan2(-e[8], e[10]);
  };
  const { way, speed } = scene;
  const began = performance.now();
  const first = yaw();
  let next = 1;
  let rescues = 0;
  let stuckSince = began;

  const look = (share: number): void => {
    pad.axes[2] = stick(turn(yaw(), first + share * Math.PI * 2) * 2);
  };
  const drive = (now: number): void => {
    if (!car) return;
    const { x, z } = car.position;
    const far = 5 + Math.max(0, car.speed) * 0.5;
    for (let i = 0; i < way.length; i++) {
      const point = way[next % way.length];
      if (!point || Math.hypot(point.x - x, point.z - z) > far) break;
      next++;
    }
    const goal = way[next % way.length];
    if (!goal) return;
    const { x: qx, y: qy, z: qz, w: qw } = car.rotation;
    const facing = -Math.atan2(2 * (qx * qz + qw * qy), 1 - 2 * (qx * qx + qy * qy));
    const off = turn(facing, Math.atan2(goal.x - x, z - goal.z));
    pad.axes[0] = stick(Math.max(-1, Math.min(1, off * 2.5)));
    const wanted = speed * (1 - 0.55 * Math.min(1, Math.abs(off)));
    const [brake, throttle] = [pad.buttons[6], pad.buttons[7]];
    if (throttle) throttle.value = car.speed < wanted ? 0.7 : 0;
    if (brake) brake.value = car.speed > wanted + 2 ? 0.5 : 0;
    // Behind a queue, against a wall, or at the end of its way.
    const lost = Math.hypot(goal.x - x, goal.z - z) > 40;
    if (Math.abs(car.speed) > 0.7 && !lost) stuckSince = now;
    if (now - stuckSince < 5000 && !lost) return;
    stuckSince = now;
    rescues++;
    const index = (next % way.length) + (lost ? 0 : 3);
    const [to, after] = [way[index % way.length], way[(index + 1) % way.length]];
    if (!to || !after) return;
    next = index + 1;
    car.place({ x: to.x, y: to.y + 0.2, z: to.z }, Math.atan2(after.x - to.x, to.z - after.z));
  };

  await new Promise<void>((resolve) => {
    const tick = (now: number): void => {
      if (now - began > seconds * 1000) {
        resolve();
        return;
      }
      if (scene.action === 'stand') look((now - began) / 1000 / seconds);
      else drive(now);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  pad.axes.fill(0);
  for (const button of pad.buttons) button.value = 0;
  return rescues;
}
