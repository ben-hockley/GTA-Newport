import type { System, World } from '../../engine/contracts.ts';
import { queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { saves } from '../../engine/saves.ts';
import { sounds } from '../../engine/sounds.ts';
import { gameState } from '../../engine/state.ts';
import { armoury } from '../../engine/weapons.ts';
import { Arsenal } from './arsenal.ts';
import { Ballistics } from './ballistics.ts';
import { Effects } from './effects/effects.ts';
import { Fighter } from './fighter.ts';
import { Fires } from './fires.ts';
import { Guns } from './guns.ts';
import { seeded } from './random.ts';
import { Crosshair } from './screen/crosshair.ts';
import { Wheel } from './screen/wheel.ts';
import './screen/screen.css';

/** Seconds between two cases that are heard falling. */
const CLINK = 0.11;
const GROUND = queryGroups('static');

/** The player's weapons, and the guns of everyone else. docs/weapons.md explains it. */
class Weapons implements System {
  #world: World | undefined;
  #root: HTMLElement | undefined;
  #parts: { arsenal: Arsenal; ballistics: Ballistics; effects: Effects; guns: Guns; fires: Fires; fighter: Fighter; crosshair: Crosshair; wheel: Wheel } | undefined;
  /** What is held has to be told to the others. */
  #told = false;
  #held = 'fists';
  #clink = 0;
  #textScale = 0;
  readonly #ground = new CastHit();
  #stop: (() => void)[] = [];

  init(world: World): void {
    this.#world = world;
    const random = seeded(32);
    const arsenal = new Arsenal();
    const ballistics = new Ballistics(world);
    const effects = new Effects(world, random);
    const guns = new Guns(world, ballistics, effects, random);
    const fires = new Fires(world, ballistics, effects, random);
    const fighter = new Fighter(world, { arsenal, ballistics, guns, fires, effects, random });
    const root = document.createElement('div');
    root.className = 'arms';
    document.body.append(root);
    this.#root = root;
    const crosshair = new Crosshair(root);
    const wheel = new Wheel(root, arsenal);
    this.#parts = { arsenal, ballistics, effects, guns, fires, fighter, crosshair, wheel };

    guns.onHurt = (killed, head) => {
      crosshair.hit(killed, head);
    };
    effects.cases.onLand = (at) => {
      if (this.#clink > 0) return;
      this.#clink = CLINK;
      sounds.play('shell-case', { at });
    };
    arsenal.onChange = () => {
      this.#told = false;
      if (arsenal.held.id === this.#held) return;
      wheel.changed(this.#held);
      this.#held = arsenal.held.id;
      fighter.changed();
    };
    armoury.provide({
      shoot: (shot) => {
        guns.shoot(shot);
      },
      give: (weapon, rounds) => {
        arsenal.give(weapon, rounds);
      },
      take: (weapon) => {
        arsenal.take(weapon);
      },
      hold: (weapon) => {
        arsenal.hold(weapon);
      },
      carried: () => arsenal.carried(),
    });
    const undoSave = saves.add('weapons', {
      read: () => arsenal.saved,
      write: (data) => {
        arsenal.restore(data);
      },
    });
    const undoScorch = world.events.on('explosion', ({ position, radius }) => {
      if (castRay(world.physics, position, { x: 0, y: -1, z: 0 }, radius * 0.4, GROUND, this.#ground)) effects.marks.add('scorch', this.#ground.point, this.#ground.normal, radius * 0.95, random() * 6);
    });
    this.#stop = [undoSave, undoScorch];
  }

  fixedUpdate(dt: number): void {
    const parts = this.#parts;
    if (!parts) return;
    this.#clink = Math.max(0, this.#clink - dt);
    parts.ballistics.harm.fixedUpdate(dt);
    parts.guns.fixedUpdate(dt);
    parts.fighter.fixedUpdate(dt);
    parts.fires.fixedUpdate(dt);
  }

  update(dt: number): void {
    const [world, parts] = [this.#world, this.#parts];
    if (!world || !parts) return;
    const { arsenal, fighter, fires, effects, crosshair, wheel } = parts;
    const playing = gameState.current === 'playing';
    const chosen = wheel.update(dt, world.input, playing);
    fighter.choosing = wheel.open;
    if (chosen !== undefined) arsenal.hold(chosen);
    this.#tell(world, arsenal);
    fighter.update(dt);
    fires.update(dt);
    effects.update(dt);
    crosshair.update(dt, fighter.sight, arsenal.held, world.camera.camera, playing);
    const { textScale } = world.settings.accessibility;
    if (textScale === this.#textScale) return;
    this.#textScale = textScale;
    this.#root?.style.setProperty('--text-scale', String(textScale));
  }

  #tell({ events }: World, arsenal: Arsenal): void {
    if (this.#told) return;
    this.#told = true;
    const { held, loaded, spare } = arsenal;
    events.emit('weaponChanged', { weapon: held.id, name: held.name, loaded, spare });
  }

  dispose(): void {
    for (const stop of this.#stop) stop();
    armoury.provide(undefined);
    this.#parts?.fighter.dispose();
    this.#parts?.fires.dispose();
    this.#parts?.effects.dispose();
    this.#root?.remove();
  }
}

systems.register({ id: 'gameplay/weapons', order: SystemOrder.gameplay, create: () => new Weapons() });
