import { actors } from '../../engine/actors.ts';
import type { EntityId, Interactable, System, Vec3, World } from '../../engine/contracts.ts';
import { health } from '../../engine/health.ts';
import { queryGroups } from '../../engine/layers.ts';
import { menus } from '../../engine/menus.ts';
import { police } from '../../engine/police.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { saves } from '../../engine/saves.ts';
import { sounds } from '../../engine/sounds.ts';
import { gameState } from '../../engine/state.ts';
import { teleportPlayer } from '../../engine/teleport.ts';
import { time } from '../../engine/time.ts';
import { type Vehicle, vehicles } from '../../engine/vehicles.ts';
import { wallet } from '../../engine/wallet.ts';
import { wardrobe } from '../../engine/wardrobe.ts';
import { armoury } from '../../engine/weapons.ts';
import { tills } from '../economy/tills.ts';
import type { DeathOverlay } from '../health/screen.ts';
import { CarsOut, objection, respray, SEEN, store } from './bay.ts';
import { closet, Fitting } from './closet.ts';
import { shopPage } from './counter.ts';
import type { Fronts } from './fronts.ts';
import { CarStore, conditionOf } from './garage.ts';
import { COATS, type Coat } from './goods.ts';
import { homePage, hoursUntil } from './home.ts';
import type { Marks } from './marks.ts';
import type { Mirror } from './mirror.ts';
import { type Outcome, type Page, refuse, type Screen } from './page.ts';
import { type Garage, type Home, markerOf, type Place, PLACES, type Shop, wayOf } from './places.ts';
import { boxIsFree } from './room.ts';
import type { Hint } from './screen/hint.ts';
import type { Panel } from './screen/panel.ts';
import { Interlude, Visit } from './visit.ts';

/** Metres: from the door to where one stands, how close is close enough, and how far from its bay a vehicle may stop. */
const [STEP, NEAR, BAY] = [1, 1.9, 4.2];
/** Metres up or down that still count as the same floor, and metres a second that count as standing. */
const [FLOOR, STILL] = [3, 2.5];
const TAKEN = queryGroups('vehicles', 'characters');

/** Everything that a page on the screen needs. Missing without one. */
interface Stage {
  readonly panel: Panel;
  readonly hint: Hint;
  readonly curtain: DeathOverlay;
  readonly marks: Marks;
  readonly fronts: Fronts;
  readonly interlude: Interlude;
  mirror(world: World, feet: Readonly<Vec3>, heading: number): Mirror;
}

/** Shops, garages and safehouses. docs/economy.md explains them. */
class Places implements System {
  #world: World | undefined;
  #stage: Stage | undefined;
  readonly #cars = new CarStore();
  readonly #out = new CarsOut(this.#cars);
  #visit: Visit | undefined;
  #fitting: Fitting | undefined;
  /** Where the player looks while they try on clothes, and what puts the camera back. */
  #facing: number | undefined;
  #leaveMirror: (() => void) | undefined;
  readonly #entities: EntityId[] = [];
  /** The garage that the player's vehicle stands at. */
  #at: Garage | undefined;
  #offer = '';
  /** The same button turns on the headlights of a vehicle. */
  #lit = false;
  #stop: (() => void)[] = [];

  async init(world: World): Promise<void> {
    this.#world = world;
    for (const place of PLACES) this.#open(world, place);
    this.#stop = [
      gameState.onChange((state) => {
        if (state === 'playing' || state === 'paused') return;
        this.#visit?.end();
        this.#stage?.interlude.cancel();
      }),
      world.events.on('wantedChanged', ({ level, previous }) => {
        if (level > previous) this.#visit?.end();
      }),
      world.events.on('damage', ({ target }) => {
        if (target === world.player) this.#visit?.end();
      }),
      world.events.on('chunkUnloaded', ({ chunk: { minX, minZ, size } }) => {
        this.#out.collect(({ position: { x, z } }) => x >= minX && x < minX + size && z >= minZ && z < minZ + size);
      }),
      saves.add('garage', {
        read: () => this.#out.saved,
        write: (data) => {
          this.#out.restore(data);
        },
      }),
      saves.add('clothes', {
        read: () => ({ own: closet.saved, worn: wardrobe.worn }),
        write: (data) => {
          this.#dress(data);
        },
      }),
    ];
    if (typeof document === 'undefined') return;
    const [{ Panel }, { pictureOf }, { Hint }, { DeathOverlay }, { Marks }, { Fronts }, { Mirror }] = await Promise.all([
      import('./screen/panel.ts'), import('./screen/pictures.ts'), import('./screen/hint.ts'), import('../health/screen.ts'), import('./marks.ts'), import('./fronts.ts'), import('./mirror.ts'),
      // Letters on a canvas do not wait for their font.
      Promise.allSettled(['600', '500'].map((weight) => document.fonts.load(`${weight} 40px 'Barlow Semi Condensed'`))),
    ]);
    const curtain = new DeathOverlay();
    const marks = new Marks(PLACES);
    const fronts = new Fronts(PLACES);
    world.scene.add(marks.object, fronts.object);
    const panel = new Panel({
      choose: (choice) => {
        this.#visit?.choose(choice);
      },
      back: () => {
        this.#visit?.back();
      },
      picture: pictureOf,
    });
    this.#stage = { panel, hint: new Hint(), curtain, marks, fronts, interlude: new Interlude(curtain), mirror: (...from) => new Mirror(...from) };
  }

  fixedUpdate(dt: number): void {
    const [world, stage] = [this.#world, this.#stage];
    if (!world || !stage) return;
    stage.interlude.step(dt);
    const guard = actors.of(world.player)?.guard;
    if (guard && this.#facing !== undefined) guard.face = this.#facing;
    const vehicle = this.#driven(world);
    this.#at = vehicle && this.#bayOf(vehicle);
    this.#offer = '';
    if (!vehicle || !this.#at) return;
    if (gameState.current === 'playing' && !menus.isOpen && !stage.interlude.active) {
      this.#offer = this.#at.kind === 'garage' ? 'Leave it in the lock-up' : 'Have it resprayed';
      if (world.input.pressed('interact')) {
        vehicle.lights.head = this.#lit;
        this.#driveIn(world, stage, vehicle, this.#at);
      }
    }
    this.#lit = vehicle.lights.head;
  }

  update(dt: number): void {
    const [world, stage, visit] = [this.#world, this.#stage, this.#visit];
    if (!world || !stage) return;
    stage.marks.update(world.camera.camera.position, this.#facing === undefined);
    stage.fronts.update(world.camera.camera.position);
    stage.hint.update(dt, this.#offer);
    if (visit?.input && gameState.current === 'playing') stage.panel.update(visit.input, dt);
  }

  dispose(): void {
    this.#visit?.end();
    for (const stop of this.#stop) stop();
    for (const entity of this.#entities) this.#world?.destroyEntity(entity);
    const stage = this.#stage;
    stage?.interlude.cancel();
    stage?.panel.dispose();
    stage?.hint.dispose();
    stage?.curtain.dispose();
    stage?.marks.dispose();
    stage?.fronts.dispose();
  }

  // --- Doors ----------------------------------------------------------------------------------

  /** Puts it on the map, and lets the player use it on foot. */
  #open(world: World, place: Place): void {
    const out = wayOf(place.heading);
    const step = place.kind === 'shop' || place.kind === 'home' ? STEP : 0;
    const position = { x: place.x + out.x * step, y: place.y + 0.9, z: place.z + out.z * step };
    const entity = world.createEntity();
    this.#entities.push(entity);
    world.attach(entity, 'mapMarker', { kind: markerOf(place), label: place.name, description: place.description, position });
    const prompt = { shop: `Shop at ${place.name}`, home: 'Go inside', garage: 'Look into the lock-up', respray: 'Ask about a respray' }[place.kind];
    const thing: Interactable = {
      position,
      radius: step > 0 ? NEAR : BAY * 0.8,
      prompt,
      canInteract: () => !menus.isOpen && !(this.#stage?.interlude.active ?? true),
      interact: () => {
        this.#enter(world, place);
      },
    };
    world.attach(entity, 'interactable', thing);
  }

  #enter(world: World, place: Place): void {
    const hint = this.#stage?.hint;
    if (place.kind === 'respray') {
      hint?.tell('Drive a car in, and it comes out another colour.');
      return;
    }
    if (police.level > 0 && place.kind !== 'garage') {
      hint?.tell(place.kind === 'shop' ? 'Nobody will serve you while the police are after you.' : 'You cannot lead the police to your own door.');
      return;
    }
    if (place.kind === 'shop' && !tills.isOpen(place.id, time.total)) {
      hint?.tell('Shut after a robbery. They open again tomorrow.');
      return;
    }
    if (place.kind === 'shop') this.#shop(world, place);
    else if (place.kind === 'home') this.#home(world, place);
    else this.#begin(place, this.#lockUp(world, place));
  }

  #begin(place: Place, screen: Screen): void {
    const panel = this.#stage?.panel;
    if (!panel || this.#visit) return;
    const visit = new Visit(panel, place, screen, () => {
      this.#visit = undefined;
      this.#fitting?.end();
      this.#leaveFitting();
    });
    if (!visit.input) return;
    this.#visit = visit;
    // Looks at the door and the sign above it.
    const player = this.#world && actors.of(this.#world.player);
    if (player && !(player.held ?? false)) player.view?.look(place.heading + Math.PI, -0.04);
  }

  // --- Shops ----------------------------------------------------------------------------------

  #shop(world: World, shop: Shop): void {
    const customer = { entity: world.player, body: () => world.get(world.player, 'damageable') };
    const fitting = shop.sells !== 'weapons' ? this.#fit(world, shop.heading) : undefined;
    this.#begin(shop, shopPage(shop, customer, fitting, () => this.#rob(world, shop)));
    if (!this.#visit) this.#leaveFitting();
  }

  #rob(world: World, shop: Shop): Outcome {
    const loot = tills.empty(shop.id, time.total);
    if (loot === 0) return refuse('There is nothing left in it.');
    const { player } = world;
    const position = world.get(player, 'transform')?.position ?? shop;
    const best = armoury.carried().findLast(({ weapon }) => weapon !== 'fists');
    if (best) armoury.hold(best.weapon);
    wallet.earn(loot);
    world.events.emit('crime', { type: 'robbery', offender: player, victim: null, position });
    police.report('robbery', position);
    this.#stage?.hint.tell(`You take £${String(loot)} from the till.`);
    return { leave: true };
  }

  /** The player turns round to the street, and the camera with them. */
  #fit(world: World, heading: number): Fitting {
    const feet = actors.of(world.player)?.feet;
    this.#leaveFitting();
    this.#fitting = new Fitting();
    this.#facing = heading;
    if (feet && this.#stage) this.#leaveMirror = world.camera.pushView(this.#stage.mirror(world, feet, heading));
    return this.#fitting;
  }

  #leaveFitting(): void {
    this.#fitting = undefined;
    this.#facing = undefined;
    this.#leaveMirror?.();
    this.#leaveMirror = undefined;
  }

  #dress(data: unknown): void {
    if (typeof data !== 'object' || data === null) return;
    const { own, worn } = data as Readonly<Record<string, unknown>>;
    closet.restore(own);
    if (!Array.isArray(worn)) return;
    // Only what hangs in the wardrobe.
    const garments = closet.clothes.filter(({ piece, colours }) => worn.some((garment: unknown) => {
      const { piece: name, colours: dyes } = (garment ?? {}) as { piece?: unknown; colours?: unknown };
      return name === piece && Array.isArray(dyes) && dyes[0] === colours[0];
    }));
    wardrobe.wear(garments);
    // Only a hat comes off.
    for (const { piece } of wardrobe.worn) if (!garments.some((garment) => garment.piece === piece)) wardrobe.remove(piece);
  }

  // --- Safehouses -----------------------------------------------------------------------------

  #home(world: World, home: Home): void {
    this.#begin(home, homePage(home, (until) => this.#sleep(world, until), (screen) => ({ next: screen(this.#fit(world, home.heading)) })));
  }

  #sleep(world: World, until: number): Outcome {
    this.#stage?.interlude.begin(() => {
      time.skip(hoursUntil(until, time.hours));
      health.heal(world.player, Infinity);
      const text = saves.save() ? 'You slept well. Your game is saved.' : 'You slept well.';
      return { title: `${String(until).padStart(2, '0')}:00`, text };
    });
    return { leave: true };
  }

  // --- Vehicles -------------------------------------------------------------------------------

  #driven(world: World): Vehicle | undefined {
    const transform = world.get(world.player, 'transform');
    // Whoever sits in a vehicle has its transform.
    const vehicle = transform && 'entity' in transform ? vehicles.of(transform.entity as EntityId) : undefined;
    return vehicle?.occupants[0] === world.player ? vehicle : undefined;
  }

  #bayOf({ position: { x, y, z }, speed }: Vehicle): Garage | undefined {
    if (Math.abs(speed) > STILL) return undefined;
    for (const place of PLACES) {
      if (place.kind !== 'garage' && place.kind !== 'respray') continue;
      if (Math.abs(place.y - y) < FLOOR && Math.hypot(place.x - x, place.z - z) < BAY) return place;
    }
    return undefined;
  }

  #driveIn(world: World, stage: Stage, vehicle: Vehicle, place: Garage): void {
    const no = objection(world, vehicle) ?? (place.kind === 'garage' && this.#cars.isFull ? 'All four places are taken.' : undefined) ?? (police.level > 0 && police.seen ? SEEN : undefined);
    if (no !== undefined) {
      stage.hint.tell(no);
      return;
    }
    vehicle.setControls({ throttle: 0, brake: 1, steer: 0, handbrake: true });
    if (place.kind === 'respray') this.#begin(place, this.#coats(world, stage, vehicle, place));
    else {
      stage.interlude.begin(() => {
        // On the far side of the light, so that they can go straight back to the menu.
        const failed = store(world, this.#cars, vehicle);
        if (failed === undefined) teleportPlayer({ x: place.x, y: place.y + 0.5, z: place.z });
        stage.hint.tell(failed ?? 'It is in the lock-up, just as it is.');
        return undefined;
      });
    }
  }

  #coats(world: World, stage: Stage, vehicle: Vehicle, { name, where }: Garage): Screen {
    const now = vehicles.painter?.read(vehicle);
    const choose = (coat: Coat): Outcome => {
      if (wallet.balance < coat.price) return refuse(`You are £${String(coat.price - wallet.balance)} short.`);
      if (police.level > 0 && police.seen) return refuse(SEEN);
      stage.interlude.begin(() => {
        const wanted = police.level > 0;
        const failed = respray(world, vehicle, coat);
        if (failed === undefined) sounds.play('car-door-close', { volume: 0.5 });
        stage.hint.tell(failed ?? (wanted ? `${coat.name}. Nobody is looking for one of those.` : `${coat.name}, and not a dent in it.`));
        return undefined;
      });
      return { leave: true };
    };
    return (): Page => ({
      title: name,
      under: where,
      choices: COATS.map((coat) => ({
        group: coat.metallic > 0 ? 'Metallic, with repairs' : 'Plain, with repairs',
        label: coat.name,
        swatch: coat.colour,
        price: coat.price,
        ...(now && now.colour === coat.colour ? { note: 'The colour it has' } : {}),
        choose: () => choose(coat),
      })),
    });
  }

  #lockUp(world: World, place: Garage): Screen {
    return (): Page => ({
      title: place.name,
      under: place.where,
      choices: this.#cars.bays.map((car, bay, bays) =>
        car
          ? { label: car.name, note: conditionOf(car.state), mark: 'Take it out', ...(car.state.paint ? { swatch: car.state.paint.colour } : {}), choose: () => this.#takeOut(world, place, bay) }
          : { label: 'Empty', ...(bays.indexOf(undefined) === bay ? { note: 'Drive a car up to the door to leave it here' } : {}), choose: () => refuse('Drive a car up to the door to leave it here.') },
      ),
    });
  }

  #takeOut(world: World, place: Garage, bay: number): Outcome {
    // Beside the player, who stands in the light: the car comes out where the next one would go in.
    const out = wayOf(place.heading);
    const road = { x: place.x + out.z * 3.2, y: place.y + 0.05, z: place.z - out.x * 3.2 };
    if (!boxIsFree(world.physics, road, -place.heading, TAKEN)) return refuse('Something is in the way outside.');
    this.#stage?.interlude.begin(() => {
      if (!boxIsFree(world.physics, road, -place.heading, TAKEN)) {
        this.#stage?.hint.tell('Something is in the way outside.');
        return undefined;
      }
      this.#out.take(bay, road, -place.heading);
      return undefined;
    });
    return { leave: true };
  }
}

// After crime, which knows by then whether the player is wanted.
systems.register({ id: 'gameplay/places', order: SystemOrder.gameplay + 40, create: () => new Places() });
