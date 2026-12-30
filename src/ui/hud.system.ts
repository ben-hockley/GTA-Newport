import '@fontsource/barlow-semi-condensed/latin-500.css';
import '@fontsource/barlow-semi-condensed/latin-500-italic.css';
import '@fontsource/barlow-semi-condensed/latin-600.css';
import '@fontsource/barlow-semi-condensed/latin-ext-500.css';
import '@fontsource/barlow-semi-condensed/latin-ext-500-italic.css';
import '@fontsource/barlow-semi-condensed/latin-ext-600.css';
import type { System, World } from '../engine/contracts.ts';
import { graphics } from '../engine/graphics.ts';
import { type Goal, guidance } from '../engine/guidance.ts';
import { SystemOrder, systems } from '../engine/registry.ts';
import { gameState } from '../engine/state.ts';
import { add } from './dom.ts';
import { Hud } from './hud/hud.ts';
import type { MinimapPose } from './hud/minimap.ts';
import { headingOf } from './hud/projection.ts';
import { readings } from './hud/readings.ts';
import { Guide } from './nav/guide.ts';
import { PauseScreen } from './pause/pause.ts';
import { Stats } from './pause/stats.ts';
import './ui.css';

/** The HUD during play and the pause screen, on top of the game's canvas. */
class Interface implements System {
  #world: World | undefined;
  #root: HTMLElement | undefined;
  #hud: Hud | undefined;
  #pause: PauseScreen | undefined;
  #stats: Stats | undefined;
  readonly #guide = new Guide();
  /** The way to where an activity sends the player. */
  readonly #toGoal = new Guide();
  #goal: Goal | undefined;
  readonly #pose: MinimapPose = { x: 0, z: 0, heading: 0, facing: 0, speed: 0, health: -1 };
  #textScale = 0;
  #openMap = false;
  readonly #undo: (() => void)[] = [];

  async init(world: World): Promise<void> {
    this.#world = world;
    const root = add(document.body, 'div', 'ui');
    this.#root = root;
    const hud = new Hud(root);
    this.#hud = hud;
    this.#stats = new Stats(world);
    this.#pause = new PauseScreen(root, this.#guide, this.#stats, resume);

    const { events } = world;
    const onResize = (): void => {
      hud.minimap.resize();
    };
    window.addEventListener('resize', onResize);
    this.#undo.push(
      ...readings.follow(world),
      () => {
        window.removeEventListener('resize', onResize);
      },
      events.on('moneyChanged', ({ balance, previous }) => {
        hud.setMoney(balance, previous);
      }),
      events.on('timeChanged', ({ hours }) => {
        hud.setTime(hours);
      }),
      events.on('wantedChanged', ({ level }) => {
        hud.setWanted(level);
      }),
      events.on('subtitle', ({ speaker, text, seconds }) => {
        hud.say(speaker, text, seconds);
      }),
      gameState.onChange((state) => {
        root.dataset.state = state;
        if (state === 'paused') this.#open();
        else this.#pause?.close();
      }),
    );
    // Text drawn on a canvas does not wait for its font. Carry on without it if it is missing.
    await Promise.allSettled(
      ['600', '500', 'italic 500'].map((style) =>
        document.fonts.load(`${style} 16px 'Barlow Semi Condensed'`, 'Aŵŷ'),
      ),
    );
  }

  fixedUpdate(dt: number): void {
    this.#stats?.fixedUpdate(dt);
  }

  update(dt: number): void {
    const world = this.#world;
    const hud = this.#hud;
    const pause = this.#pause;
    if (!world || !hud || !pause) return;
    const { textScale, subtitles: showSubtitles } = world.settings.accessibility;
    if (textScale !== this.#textScale) {
      this.#textScale = textScale;
      this.#root?.style.setProperty('--text-scale', String(textScale));
      this.#root?.classList.toggle('ui-large', textScale > 1.2);
      hud.minimap.resize();
    }

    const mapPressed = world.input.pressed('map');
    if (pause.isOpen) {
      if (mapPressed) resume();
      else pause.update(world.input);
      return;
    }
    readings.update(world);
    this.#readPose(world);
    const { x, z } = this.#pose;
    this.#guide.update(x, z, dt);
    hud.update(this.#pose, this.#lead(x, z, dt), dt, world.input.held('weaponWheel'), showSubtitles);
    if (mapPressed) {
      this.#openMap = true;
      if (!gameState.set('paused')) this.#openMap = false;
    }
  }

  /** The way to where an activity sends the player goes before their own waypoint. */
  #lead(x: number, z: number, dt: number): Guide {
    const { goal } = guidance;
    if (goal !== this.#goal) {
      this.#goal = goal;
      if (goal) this.#toGoal.setWaypoint([goal.x, goal.z], x, z);
    } else if (goal) this.#toGoal.update(x, z, dt);
    return goal ? this.#toGoal : this.#guide;
  }

  dispose(): void {
    for (const undo of this.#undo) undo();
    this.#stats?.dispose();
    this.#pause?.dispose();
    this.#root?.remove();
  }

  #open(): void {
    // Copied, because the pose is reused.
    const { x, z, facing } = this.#pose;
    this.#pause?.open({ x, z, facing }, this.#openMap ? 'Map' : undefined);
    this.#openMap = false;
  }

  #readPose(world: World): void {
    const pose = this.#pose;
    const { camera } = world.camera;
    pose.heading = headingOf(camera.quaternion, pose.heading);
    const transform = world.get(world.player, 'transform');
    // Until there is a player, the map follows the camera.
    const position = transform?.position ?? camera.position;
    pose.x = position.x;
    pose.z = position.z;
    pose.facing = transform ? headingOf(transform.rotation, pose.facing) : pose.heading;
    const { vehicle } = readings;
    pose.speed = vehicle === undefined ? 0 : (world.get(vehicle, 'drivable')?.speed ?? 0);
    const body = world.get(world.player, 'damageable');
    pose.health = body ? Math.max(0, Math.min(1, body.health / body.maxHealth)) : -1;
  }
}

/** Ends the pause and takes the mouse back, if the browser allows it. */
function resume(): void {
  if (!gameState.set('playing')) return;
  // Refused just after Esc. A click on the game then does it.
  graphics.renderer.domElement.requestPointerLock().catch(() => undefined);
}

systems.register({ id: 'ui/hud', order: SystemOrder.ui, create: () => new Interface() });
