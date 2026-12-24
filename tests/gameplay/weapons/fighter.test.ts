import { Vector3 } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { vehicles } from '../../../src/engine/vehicles.ts';
import { WEAPONS } from '../../../src/gameplay/weapons/catalogue.ts';
import { Dummy, Stage } from './stage.ts';

/** How far the middle of the picture is from a point, in metres at that distance. */
function offCentre(stage: Stage, point: Vector3): number {
  const way = stage.camera.getWorldDirection(new Vector3());
  const to = point.clone().sub(stage.camera.position);
  return to.addScaledVector(way, -to.dot(way)).length();
}

/** Turns the camera so that the crosshair is on a point. */
function aimAt(stage: Stage, x: number, y: number, z: number): void {
  for (let i = 0; i < 40; i++) {
    const { position } = stage.camera;
    const [dx, dy, dz] = [x - position.x, y - position.y, z - position.z];
    stage.view.look(Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz)));
    stage.step();
  }
}

describe('aiming', () => {
  it.each([5, 25, 80])('puts the first shot where the crosshair is, at %i m', async (metres) => {
    for (const weapon of ['pistol', 'smg', 'rifle'] as const) {
      const stage = await Stage.create();
      const wall = stage.box([20, 10, 0.5], [0, 5, -metres - 0.5]);
      stage.stand(0, 0, weapon);
      stage.press('Mouse2');
      aimAt(stage, 1.3, 1.7, -metres);
      stage.tap('Mouse0');
      expect(wall.isValid()).toBe(true);
      expect(stage.impacts).toHaveLength(1);
      const { aimed } = WEAPONS.find(({ id }) => id === weapon)?.gun?.spread ?? { aimed: 0 };
      // The spread of the gun, and two centimetres.
      expect(stage.impacts[0] ? Math.hypot(stage.impacts[0].x - 1.3, stage.impacts[0].y - 1.7) : Infinity).toBeLessThan(Math.tan((aimed * Math.PI) / 180) * (metres + 2) + 0.02);
    }
  });

  it('does not shoot through a post beside the player, and says that something is in the way', async () => {
    const stage = await Stage.create();
    const target = new Dummy(stage.world, 0.5, -12);
    // In front of the gun, but not of the camera.
    stage.box([0.12, 1.5, 0.12], [0.1, 1.5, -0.9]);
    stage.stand(0, 0, 'pistol');
    stage.press('Mouse2');
    aimAt(stage, 0.5, 1.2, -12);
    expect(stage.fighter.sight.blocked).toBe(true);
    stage.tap('Mouse0');
    expect(target.hits).toHaveLength(0);
  });

  it('turns to someone near the middle of the picture, and no further', async () => {
    const stage = await Stage.create();
    new Dummy(stage.world, 0.4, -20);
    stage.stand(0, 0, 'pistol', 0.03, -0.02);
    stage.press('Mouse2');
    stage.run(0.6);
    expect(offCentre(stage, new Vector3(0.4, 1.12, -20))).toBeLessThan(0.1);
    expect(stage.fighter.sight.onTarget).toBe(true);
    // Someone off to the side is left alone.
    const other = await Stage.create();
    new Dummy(other.world, 6, -20);
    other.stand(0, 0, 'pistol');
    other.press('Mouse2');
    other.run(0.6);
    expect(other.view.yaw).toBeCloseTo(0, 5);
  });

  it('kicks the view up and lets most of it settle', async () => {
    const stage = await Stage.create();
    stage.stand(0, 0, 'shotgun');
    stage.press('Mouse2');
    stage.run(0.5);
    const before = stage.view.pitch;
    stage.tap('Mouse0');
    const top = stage.view.pitch;
    expect(top - before).toBeGreaterThan(0.03);
    stage.run(0.6);
    expect(stage.view.pitch - before).toBeLessThan((top - before) * 0.4);
  });
});

describe('guns', () => {
  it('shoot at their own pace, stop when they are empty, and reload', async () => {
    const stage = await Stage.create();
    stage.stand(0, 0, 'smg');
    stage.press('Mouse2');
    stage.run(0.5);
    stage.press('Mouse0');
    stage.run(1);
    // 840 a minute.
    expect(stage.events.filter(({ kind }) => kind === 'shot').length).toBeGreaterThanOrEqual(13);
    expect(stage.events.filter(({ kind }) => kind === 'shot').length).toBeLessThanOrEqual(15);
    stage.run(1.4);
    expect(stage.arsenal.loaded).toBe(0);
    stage.press('Mouse0', false);
    stage.tap('KeyR');
    stage.run(2.3);
    expect(stage.arsenal.loaded).toBe(30);
  });

  it('that are not automatic fire once for each press', async () => {
    const stage = await Stage.create();
    stage.stand(0, 0, 'pistol');
    stage.press('Mouse2');
    stage.run(0.4);
    stage.press('Mouse0');
    stage.run(1);
    expect(stage.events.filter(({ kind }) => kind === 'shot')).toHaveLength(1);
  });

  it('tell the others about shots and crimes, but not of every bullet', async () => {
    const stage = await Stage.create();
    const target = new Dummy(stage.world, 0, -10);
    stage.stand(0, 0, 'rifle');
    stage.press('Mouse2');
    aimAt(stage, 0, 1.2, -10);
    stage.press('Mouse0');
    stage.run(0.6);
    expect(target.health).toBe(0);
    const crimes = stage.events.filter(({ kind }) => kind === 'crime').map(({ type }) => type);
    expect(crimes.filter((type) => type === 'shooting')).toHaveLength(1);
    expect(crimes).toContain('murder');
    expect(crimes.length).toBeLessThanOrEqual(3);
  });
});

describe('blows', () => {
  it.each(['fists', 'bat', 'knife'] as const)('with %s hurt someone within reach', async (weapon) => {
    const stage = await Stage.create();
    const near = new Dummy(stage.world, 0, -1);
    const far = new Dummy(stage.world, 0, -5);
    stage.stand(0, 0, weapon);
    stage.tap('Mouse0');
    stage.run(1.5);
    expect(near.hits).toHaveLength(1);
    expect(near.hits[0]?.type).toBe('melee');
    expect(far.hits).toHaveLength(0);
    expect(stage.events.some(({ type }) => type === 'assault')).toBe(true);
  });

  it('face someone who stands to the side', async () => {
    const stage = await Stage.create();
    const beside = new Dummy(stage.world, 0.9, -0.5);
    stage.stand(0, 0, 'bat');
    stage.tap('Mouse0');
    stage.run(1.5);
    expect(beside.hits).toHaveLength(1);
  });
});

describe('a petrol bomb', () => {
  it('flies to about where the crosshair is, and burns whoever stands there', async () => {
    const stage = await Stage.create();
    const target = new Dummy(stage.world, 0, -14);
    stage.stand(0, 0, 'petrol-bomb');
    stage.press('Mouse2');
    aimAt(stage, 0, 0.6, -14);
    stage.tap('Mouse0');
    stage.press('Mouse2', false);
    stage.run(4);
    expect(target.hits.length).toBeGreaterThan(3);
    expect(target.hits.every(({ type }) => type === 'fire')).toBe(true);
    expect(stage.events).toContainEqual({ kind: 'crime', type: 'explosion' });
    stage.run(9);
    expect(stage.fires.burning).toBe(0);
  });
});

describe('in a car', () => {
  async function drive(weapon: 'pistol' | 'rifle'): Promise<{ stage: Stage; broken: number[] }> {
    const stage = await Stage.create();
    const car = vehicles.spawn('hatchback', { x: 0, y: 0.1, z: 0 }, 0);
    const broken: number[] = [];
    vehicles.breakWindow = (_, side, out) => {
      broken.push(side);
      [out.x, out.y, out.z] = [side * 0.72, 0.6, -0.1];
      return true;
    };
    stage.stand(0, 0, weapon);
    stage.actor.hold();
    stage.world.events.emit('vehicleEntered', { vehicle: car.entity, occupant: stage.world.player, seat: 0 });
    stage.run(0.5);
    return { stage, broken };
  }
  const shots = (stage: Stage): number => stage.events.filter(({ kind }) => kind === 'shot').length;

  it('shoots out of the window on the side that the camera looks to', async () => {
    for (const side of [1, -1]) {
      const { stage, broken } = await drive('pistol');
      const target = new Dummy(stage.world, side * 9, 0);
      stage.press('Mouse2');
      aimAt(stage, side * 9, 1.1, 0);
      expect(broken).toEqual([side]);
      expect(stage.fighter.sight.shown).toBe(true);
      stage.tap('Mouse0');
      expect(shots(stage)).toBe(1);
      expect(target.hits).toHaveLength(1);
    }
  });

  it('does not shoot through the windscreen, nor with a long gun', async () => {
    const { stage, broken } = await drive('pistol');
    stage.press('Mouse2');
    aimAt(stage, 0, 1, -30);
    stage.tap('Mouse0');
    expect([shots(stage), broken.length]).toEqual([0, 0]);
    const other = await drive('rifle');
    other.stage.press('Mouse2');
    aimAt(other.stage, 9, 1, 0);
    other.stage.tap('Mouse0');
    expect(shots(other.stage)).toBe(0);
  });
});
