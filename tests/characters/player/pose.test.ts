import { Quaternion, Vector3 } from 'three/webgpu';
import { expect, test } from 'vitest';
import { PlayerPose } from '../../../src/characters/player/pose.ts';
import { Walker } from '../animation/people.ts';
import { DT, enterGym } from './gym.ts';

const UP = new Vector3(0, 1, 0);

/** Climbs on to a block in the gym, and gives how deep the deepest sole is in it at every frame. */
async function climb(x: number, height: number): Promise<{ time: number; sunk: number }[]> {
  const { motor, position, run } = await enterGym(x, 0, -1);
  const walker = new Walker();
  const { animator, object } = walker;
  const pose = new PlayerPose(motor, animator);
  motor.events.began = (_, script) => {
    pose.begin(script);
  };
  motor.events.ended = () => {
    pose.end();
  };
  const frames: { time: number; sunk: number }[] = [];
  const draw = (time: number): undefined => {
    pose.step(DT);
    object.position.copy(position).y += pose.offset;
    object.quaternion.copy(new Quaternion().setFromAxisAngle(UP, motor.heading));
    pose.update(DT, 0, 0);
    animator.update(DT);
    const edge = motor.script.to.z + 0.38;
    const soles = (['Left', 'Right'] as const).flatMap((side) => Object.values(walker.soles(side)));
    if (motor.script.kind === 'climb' && motor.script.time > 0) frames.push({ time, sunk: Math.max(0, ...soles.map((sole) => Math.min(edge - sole.z, height - sole.y))) });
    return undefined;
  };
  run(1, { z: -1, ahead: 1 }, draw);
  frames.length = 0;
  run(1.8, { jump: true }, draw);
  return frames;
}

test.each([[-7.7, 0.6], [-4.3, 1.2], [-0.9, 1.6], [2.5, 2]])('the feet stay out of the block at x %f, %f m high', async (x, height) => {
  const frames = await climb(x, height);
  // The toes may brush the wall as the climb begins.
  for (const { time, sunk } of frames) expect(sunk, `${time.toFixed(2)} s`).toBeLessThan(time < 0.15 ? 0.18 : 0.05);
});
