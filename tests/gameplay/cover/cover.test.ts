import { describe, expect, it } from 'vitest';
import { PROP_LIST, type PropName } from '../../../src/world/props/catalogue.ts';
import { Breakables } from '../../../src/world/props/breakables.ts';
import { PropField } from '../../../src/world/props/field.ts';
import { buildMeshes } from '../../../src/world/props/library.ts';
import { vehicles } from '../../../src/engine/vehicles.ts';
import { Dummy, Stage } from '../weapons/stage.ts';

const stageOf = (stage: Stage): string => stage.fighter.cover.stage;
const feet = (stage: Stage): { x: number; z: number } => stage.motor.body.position;

/** Takes cover, and waits until it is reached. */
function hide(stage: Stage): void {
  stage.tap('KeyQ');
  stage.run(2.5, () => undefined);
}

describe('cover', () => {
  it('is taken behind a low wall, crouching, and behind a tall one, standing', async () => {
    for (const [height, tall] of [[0.5, false], [1.3, true]] as const) {
      const stage = await Stage.create();
      stage.box([2, height, 0.15], [0, height, -2]);
      stage.stand(0, 0, 'pistol');
      hide(stage);
      expect(stageOf(stage)).toBe('lean');
      expect(stage.fighter.cover.spot.tall).toBe(tall);
      expect(stage.motor.crouched).toBe(!tall);
      expect(feet(stage).z).toBeGreaterThan(-1.6);
      expect(feet(stage).z).toBeLessThan(-1.3);
      stage.tap('KeyQ');
      stage.run(0.2);
      expect(stageOf(stage)).toBe('none');
    }
  });

  it('is not taken where there is nothing, or only a kerb or a lamp post', async () => {
    const stage = await Stage.create();
    stage.box([4, 0.1, 0.3], [0, 0.1, -1.5]);
    stage.box([0.06, 2, 0.06], [1, 2, -1]);
    stage.stand(0, 0, 'pistol');
    hide(stage);
    expect(stageOf(stage)).toBe('none');
  });

  it('lets the player along it, but not past its end', async () => {
    const stage = await Stage.create();
    stage.box([1.5, 0.5, 0.15], [0, 0.5, -2]);
    stage.stand(0, 0, 'pistol');
    hide(stage);
    stage.press('KeyD');
    stage.run(3);
    stage.press('KeyD', false);
    expect(stageOf(stage)).toBe('lean');
    expect(feet(stage).x).toBeGreaterThan(0.9);
    expect(feet(stage).x).toBeLessThan(1.5);
  });

  it('is left to aim over it, and taken again after', async () => {
    const stage = await Stage.create();
    stage.box([2, 0.5, 0.15], [0, 0.5, -2]);
    const target = new Dummy(stage.world, 0.4, -14);
    stage.stand(0, 0, 'pistol');
    hide(stage);
    stage.press('Mouse2');
    stage.run(1);
    expect(stageOf(stage)).toBe('peek');
    expect(stage.motor.crouched).toBe(false);
    // The soft lock has found someone behind the wall.
    stage.view.look(Math.atan2(stage.camera.position.x - 0.4, stage.camera.position.z + 14), -0.02);
    stage.step();
    stage.tap('Mouse0');
    expect(target.hits).toHaveLength(1);
    stage.press('Mouse2', false);
    stage.run(1);
    expect(stageOf(stage)).toBe('lean');
    expect(stage.motor.crouched).toBe(true);
  });

  it('is left round the end of something tall, on the side that is near', async () => {
    for (const side of [-1, 1]) {
      const stage = await Stage.create();
      stage.box([2, 1.4, 0.15], [-side * 1.6, 1.4, -2]);
      stage.stand(0, 0, 'rifle');
      hide(stage);
      const { x } = feet(stage);
      stage.press('Mouse2');
      stage.run(1);
      expect(stageOf(stage)).toBe('peek');
      expect(stage.fighter.cover.out).toBe(true);
      expect((feet(stage).x - x) * side).toBeGreaterThan(0.3);
      stage.tap('Mouse0');
      expect(stage.events.some(({ kind }) => kind === 'shot')).toBe(true);
      stage.press('Mouse2', false);
      stage.run(1.2);
      expect(stageOf(stage)).toBe('lean');
      expect(Math.abs(feet(stage).x - x)).toBeLessThan(0.2);
    }
  });

  it('allows shooting without looking, but wide of the mark and from behind the wall', async () => {
    const stage = await Stage.create();
    stage.box([2, 0.5, 0.15], [0, 0.5, -2]);
    stage.stand(0, 0, 'smg');
    hide(stage);
    stage.press('Mouse0');
    stage.run(1);
    expect(stageOf(stage)).toBe('blind');
    expect(stage.motor.crouched).toBe(true);
    expect(stage.fighter.sight.spread).toBeGreaterThan(0.08);
    expect(stage.impacts.length).toBeGreaterThan(3);
    // None in the wall that they hide behind.
    for (const { z } of stage.impacts) expect(z).toBeLessThan(-2.2);
  });

  it('can be changed for the next one in one run', async () => {
    const stage = await Stage.create();
    stage.box([1, 0.5, 0.15], [0, 0.5, -2]);
    stage.box([1, 0.5, 0.15], [0.3, 0.5, -9]);
    stage.stand(0, 0, 'pistol');
    hide(stage);
    // Round the first one first.
    stage.motor.place({ x: 0, y: 0, z: -2.6 }, 0);
    stage.run(0.1);
    stage.tap('KeyQ');
    stage.run(3);
    expect(stageOf(stage)).toBe('lean');
    expect(feet(stage).z).toBeLessThan(-8);
  });

  it('works behind a car, and ends when it drives away', async () => {
    const stage = await Stage.create();
    const car = vehicles.spawn('hatchback', { x: 0, y: 0.1, z: -2.4 }, Math.PI / 2);
    stage.stand(0, 0, 'pistol');
    stage.run(0.5);
    hide(stage);
    expect(stageOf(stage)).toBe('lean');
    vehicles.remove(car.entity);
    stage.run(0.5);
    expect(stageOf(stage)).toBe('none');
  });

  const meshes = buildMeshes(PROP_LIST);
  it.each(['bin-wheelie', 'bin-twin', 'post-box', 'cabinet-green', 'bench-timber', 'phone-box', 'skip', 'barrier-concrete', 'sand-bag', 'tree-plane', 'hedge-low'] as const satisfies readonly PropName[])('works behind a %s', async (prop) => {
    const stage = await Stage.create();
    const field = new PropField(meshes, () => 0);
    field.add([{ prop, x: 0, z: -2, turn: 0 }]);
    const breakables = new Breakables(stage.world, field);
    breakables.fixedUpdate(1 / 60, { x: 0, y: 0, z: 0 });
    stage.stand(0, 0, 'pistol');
    hide(stage);
    expect(stageOf(stage)).toBe('lean');
  });
});
