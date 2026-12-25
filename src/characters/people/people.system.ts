import type { System, World } from '../../engine/contracts.ts';
import { graphics } from '../../engine/graphics.ts';
import { people, type PeopleSource, type Person, type PersonOptions } from '../../engine/people.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import type { ClipLibrary } from '../animation/clips.ts';
import type { PeopleFactory } from '../appearance/person.ts';
import type { PersonBody } from './body.ts';
import type { CrowdMesh } from './crowd-mesh.ts';

/** People whose level of detail is looked at in each frame. No more than one changes, because building it takes a millisecond. */
const LEVELS_A_FRAME = 6;

/** Makes the people that other folders ask for, and draws them where those folders say. */
class PeopleSystem implements System, PeopleSource {
  #world: World | undefined;
  #factory: PeopleFactory | undefined;
  #clips: ClipLibrary | undefined;
  #parts: { PersonBody: typeof PersonBody; createRiderHelmet: typeof import('../appearance/rider-helmet.ts').createRiderHelmet; createAppearance: typeof import('../appearance/outfits.ts').createAppearance } | undefined;
  #mesh: CrowdMesh | undefined;
  readonly #all: PersonBody[] = [];
  #next = 0;

  async init(world: World): Promise<void> {
    this.#world = world;
    // Loaded here so that importing this file stays quick: they bring in most of three.js.
    const [{ PeopleFactory }, { loadClips }, { createAppearance }, { PersonBody }, { CrowdMesh }, { createRiderHelmet }] = await Promise.all([
      import('../appearance/person.ts'), import('../animation/clips.ts'), import('../appearance/outfits.ts'), import('./body.ts'), import('./crowd-mesh.ts'), import('../appearance/rider-helmet.ts'),
    ]);
    [this.#factory, this.#clips] = await Promise.all([PeopleFactory.shared(graphics.renderer), loadClips()]);
    this.#parts = { PersonBody, createAppearance, createRiderHelmet };
    this.#mesh = new CrowdMesh(this.#factory.createCrowdMaterial);
    world.scene.add(this.#mesh.mesh);
    people.provide(this);
  }

  create({ seed, role = 'civilian', level = 2 }: Readonly<PersonOptions>): Person {
    const [world, factory, clips, parts] = [this.#world, this.#factory, this.#clips, this.#parts];
    if (!world || !factory || !clips || !parts) throw new Error('People are not ready');
    const appearance = parts.createAppearance(seed, role);
    const body = new parts.PersonBody(world, factory.create(appearance, level, this.#mesh), clips, seed, role, appearance.kit === 'female');
    if (role === 'motorcyclist') body.animator.socket('Head').add(parts.createRiderHelmet(seed));
    this.#all.push(body);
    body.onDispose = () => {
      const at = this.#all.indexOf(body);
      const last = this.#all.pop();
      if (last && last !== body) this.#all[at] = last;
    };
    return body;
  }

  update(_dt: number, alpha: number): void {
    const camera = this.#world?.camera.camera;
    if (!camera) return;
    for (const body of this.#all) body.draw(alpha);
    for (let i = 0; i < Math.min(LEVELS_A_FRAME, this.#all.length); i++) {
      this.#next = (this.#next + 1) % this.#all.length;
      const drawn = this.#all[this.#next]?.drawn;
      const before = drawn?.level;
      drawn?.updateLevel(camera);
      if (drawn?.level !== before) return;
    }
  }

  /** Called after everyone has been animated. */
  show(): void {
    const camera = this.#world?.camera.camera;
    if (camera) this.#mesh?.update(camera);
  }

  dispose(): void {
    people.provide(undefined);
    for (const body of [...this.#all]) body.dispose();
    this.#mesh?.dispose();
  }
}

let running: PeopleSystem | undefined;

/** Draws them, once the camera has moved. */
class PeopleView implements System {
  init(): void {
    if (!running) throw new Error('characters/people must start first');
  }

  update(): void {
    running?.show();
  }

  dispose(): void {
    running = undefined;
  }
}

// Before vehicles, which put the people that they hold into their seats.
systems.register({ id: 'characters/people', order: SystemOrder.characters + 10, create: () => (running = new PeopleSystem()) });
systems.register({ id: 'characters/people-view', order: SystemOrder.render + 6, create: () => new PeopleView() });
