/** How long it takes from a key until the player is seen to move. */
import { Quaternion, Vector3 } from 'three/webgpu';
import { afterEach, expect, test } from 'vitest';
import type { EntityId, System, World } from '../../../src/engine/contracts.ts';
import { Game } from '../../../src/engine/game.ts';
import { InterpolatedTransform } from '../../../src/engine/interpolation.ts';
import { SystemOrder } from '../../../src/engine/registry.ts';
import { GameStateMachine } from '../../../src/engine/state.ts';
import { Motor } from '../../../src/characters/player/motor.ts';
import { PlayerPose } from '../../../src/characters/player/pose.ts';
import { buildCourse } from '../../../src/dev/gym/course.ts';
import { Walker } from '../animation/people.ts';
import { still } from './gym.ts';

const UP = new Vector3(0, 1, 0);
const SEEN = ['Head', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'];
/** Metres. Five pixels of a 1080p picture from where the camera is. */
const VISIBLE = 0.02;
const BEFORE = 90;

/** The player as in the game, without a picture. */
class Player implements System {
  readonly walker = new Walker();
  readonly #drawn = new InterpolatedTransform();
  readonly #turn = new Quaternion();
  #world: World | undefined;
  #motor: Motor | undefined;
  #pose: PlayerPose | undefined;

  init(world: World): void {
    this.#world = world;
    buildCourse(world.physics);
    world.physics.step();
    this.#motor = new Motor(world.physics, 1 as EntityId);
    this.#motor.place({ x: 0, y: 0, z: 14 }, 0);
    this.#pose = new PlayerPose(this.#motor, this.walker.animator);
    this.#drawn.snap(this.#motor.body.position, this.#turn);
  }

  fixedUpdate(dt: number): void {
    const [world, motor] = [this.#world, this.#motor];
    if (!world || !motor) return;
    const ahead = world.input.axis('moveY');
    motor.step(dt, { ...still(), z: -ahead, ahead, jump: world.input.pressed('jump') });
    this.#pose?.step(dt);
    this.#drawn.record(motor.body.position, this.#turn.setFromAxisAngle(UP, motor.heading));
  }

  update(dt: number, alpha: number): void {
    this.#drawn.apply(this.walker.object, alpha);
    this.#pose?.update(dt, 0, 0);
    this.walker.animator.update(dt);
  }

  dispose(): void {
    this.#motor?.dispose();
  }

  joints(): Vector3[] {
    return SEEN.map((name) => this.walker.at(name));
  }
}

let game: Game | undefined;
afterEach(() => {
  game?.dispose();
  game = undefined;
});

/** Milliseconds from the key, pressed at `moment` of a frame (0 to 1), until a moved picture is on the screen. */
async function delay(key: string, fps: number, moment: number): Promise<number> {
  const player = new Player();
  game = new Game({ systems: [{ id: 'player', order: SystemOrder.characters, create: () => player }], state: new GameStateMachine() });
  await game.start();
  const frame = 1000 / fps;
  for (let i = 0; i <= BEFORE; i++) game.frame(i * frame);
  const before = player.joints();
  const pressed = (BEFORE + moment) * frame;
  game.input.set(key, 1);
  for (let i = BEFORE + 1; i < BEFORE + 60; i++) {
    game.frame(i * frame);
    const moved = player.joints().some((joint, j) => joint.distanceTo(before[j] ?? joint) > VISIBLE);
    // Another frame goes by while the graphics card draws it.
    if (moved) return (i + 1) * frame - pressed;
  }
  return Infinity;
}

test.each([['KeyW', 60], ['KeyW', 30], ['Space', 60], ['Space', 30]])('%s shows within 100 ms at %i fps, whenever in a frame it is pressed', async (key, fps) => {
  for (const moment of [0.01, 0.25, 0.5, 0.75, 0.99]) {
    const time = await delay(key, fps, moment);
    game?.dispose();
    expect(time).toBeLessThan(100);
  }
});
