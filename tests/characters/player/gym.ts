import type { EntityId } from '../../../src/engine/contracts.ts';
import { createPhysicsWorld } from '../../../src/engine/physics.ts';
import { type Intent, Motor } from '../../../src/characters/player/motor.ts';
import { buildCourse } from '../../../src/dev/gym/course.ts';

export const DT = 1 / 60;
export const still = (): Intent => ({ x: 0, z: 0, ahead: 0, sprint: false, jump: false, crouch: false, reach: false });

/** The player in the gym, without a picture. */
export async function enterGym(x: number, y: number, z: number, heading = 0) {
  const physics = await createPhysicsWorld();
  buildCourse(physics);
  physics.step();
  const motor = new Motor(physics, 1 as EntityId);
  physics.step();
  motor.place({ x, y, z }, heading);
  const { position } = motor.body;
  /** Runs for a while with the same controls. Presses last for the first step. */
  const run = (seconds: number, wish: Partial<Intent> = {}, each?: (time: number) => boolean | undefined): void => {
    const intent = { ...still(), ...wish };
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      motor.step(DT, intent);
      physics.step();
      intent.jump = intent.crouch = false;
      if (each?.(i * DT) === false) return;
    }
  };
  return { physics, motor, position, run };
}
