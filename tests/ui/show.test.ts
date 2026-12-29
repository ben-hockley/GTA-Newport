import type { PerspectiveCamera } from 'three/webgpu';
import { expect, test } from 'vitest';
import type { CameraRig, CameraView } from '../../src/engine/contracts.ts';
import { onTeleport } from '../../src/engine/teleport.ts';
import { Show } from '../../src/ui/title/show.ts';
import { VIEWS } from '../../src/ui/title/views.ts';

/** The show on a stage that writes down what it is told. */
function stage(): { show: Show; log: string[]; arrive: () => Promise<void>; play: (seconds: number) => void; views: CameraView[] } {
  const log: string[] = [];
  const views: CameraView[] = [];
  let arrive: (() => void) | undefined;
  const camera = { position: { set: () => undefined }, lookAt: () => undefined, fov: 0 } as unknown as PerspectiveCamera;
  const rig = { pushView: (view: CameraView) => {
    views.push(view);
    return () => views.pop();
  } } as unknown as CameraRig;
  const show = new Show({
    camera: rig,
    surround: () => new Promise<void>((resolve) => { arrive = resolve; }),
    setTime: (hours) => log.push(`time ${String(hours)}`),
    setWeather: (weather, atOnce) => log.push(`${atOnce ? 'is' : 'turns'} ${weather}`),
    freeWeather: () => log.push('free'),
  }, (dark) => log.push(dark ? 'dark' : 'light'), false, 0);
  return {
    show, log, views,
    arrive: async () => { arrive?.(); await Promise.resolve(); await Promise.resolve(); },
    play: (seconds) => { for (let i = 0; i < seconds * 10; i++) views.at(-1)?.update(camera, 0.1, 0); },
  };
}

test('a view stays dark until it is loaded, and the next one comes only after it', async () => {
  const { show, log, arrive, play } = stage();
  const places: number[] = [];
  const stop = onTeleport(({ x }) => { places.push(x); });
  let up = false;
  void show.start().then(() => { up = true; });
  play(30);
  expect(log).toEqual(['time 17', 'is brokenCloud']);
  await arrive();
  play(1);
  await Promise.resolve();
  expect(up).toBe(true);
  play(3);
  expect(log.splice(0)).toEqual(['time 17', 'is brokenCloud', 'light', 'turns overcast']);
  play(30);
  expect(log).toEqual(['dark', 'time 20.5', 'is heavyRain']);
  expect(places).toEqual([VIEWS[0]?.player[0], VIEWS[1]?.player[0]]);
  stop();
});

test('once stopped it changes nothing, and waits for what is on its way', async () => {
  const { show, log, arrive, play, views } = stage();
  void show.start();
  log.length = 0;
  let stopped = false;
  void show.stop().then(() => { stopped = true; });
  expect(views).toHaveLength(0);
  await Promise.resolve();
  expect(stopped).toBe(false);
  await arrive();
  await new Promise((resolve) => setTimeout(resolve));
  expect(stopped).toBe(true);
  play(60);
  expect(log).toEqual(['free']);
});
