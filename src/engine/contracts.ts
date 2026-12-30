/**
 * The interfaces that feature folders share. Types only: no logic, no values.
 *
 * Units are metres, kilograms, seconds and radians. +x is east, +z is south, y is up.
 * Vehicles and characters face -z (north) at zero rotation.
 *
 * Changing this file needs a pull request labelled `contract-change`. See AGENTS.md.
 */
import type { World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import type { PerspectiveCamera, Scene } from 'three/webgpu';
import type { EventBus } from './events.ts';

/** Satisfied by three's `Vector3` and by Rapier's vectors. */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Satisfied by three's `Quaternion` and by Rapier's rotations. */
export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

declare const entityBrand: unique symbol;

/** Identifies a character, vehicle, prop or place. Get one from `World.createEntity`. */
export type EntityId = number & { readonly [entityBrand]: true };

// --- Systems and the world ---------------------------------------------------------------------

/** A unit of game code that the main loop runs. Register it through `registry.ts`. */
export interface System {
  /** Runs once, in system order, before the first update. Subscribe to events here. */
  init(world: World): void | Promise<void>;
  /** Runs at a fixed 60 Hz. `dt` is the step in seconds. All simulation belongs here. */
  fixedUpdate?(dt: number): void;
  /**
   * Runs once per drawn frame. `dt` is the frame time in seconds. `alpha`, from 0 to 1, is how far
   * the frame lies between the last two fixed steps; use it to interpolate what is drawn.
   */
  update?(dt: number, alpha: number): void;
  /** Undoes `init`: unsubscribes, and frees GPU and physics objects. */
  dispose(): void;
}

/** What an entity can have attached to it. Other folders look these up through `World`. */
export interface Components {
  transform: Transform;
  damageable: Damageable;
  interactable: Interactable;
  drivable: Drivable;
  mapMarker: MapMarker;
}

/** The shared state that every system receives in `init`. */
export interface World {
  readonly events: EventBus;
  readonly input: InputState;
  readonly camera: CameraRig;
  readonly settings: Settings;
  readonly scene: Scene;
  readonly physics: PhysicsWorld;
  /** Always exists. The player system attaches its components. */
  readonly player: EntityId;

  createEntity(): EntityId;
  /** Detaches all components. The systems that made them free their own resources. */
  destroyEntity(entity: EntityId): void;

  /** Attaches a component, replacing any of the same kind. */
  attach<K extends keyof Components>(entity: EntityId, kind: K, component: Components[K]): void;
  detach(entity: EntityId, kind: keyof Components): void;
  get<K extends keyof Components>(entity: EntityId, kind: K): Components[K] | undefined;
  /** Calls `visit` for every entity that has the component. */
  each<K extends keyof Components>(
    kind: K,
    visit: (component: Components[K], entity: EntityId) => void,
  ): void;
}

/** Where an entity is after the latest fixed step. Only the system that attached it writes to it. */
export interface Transform {
  readonly position: Readonly<Vec3>;
  readonly rotation: Readonly<Quat>;
}

// --- Input and camera --------------------------------------------------------------------------

export type InputAction =
  | 'sprint'
  | 'jump'
  | 'crouch'
  | 'cover'
  | 'interact'
  | 'enterVehicle'
  | 'fire'
  | 'aim'
  | 'reload'
  | 'weaponWheel'
  | 'handbrake'
  | 'horn'
  | 'headlights'
  | 'radioWheel'
  | 'lookBack'
  | 'changeCamera'
  | 'pause'
  | 'map';

export type InputAxis =
  /** -1 left to 1 right. */
  | 'moveX'
  /** -1 backwards to 1 forwards. */
  | 'moveY'
  /** Radians since the last frame, positive to the right. */
  | 'lookX'
  /** Radians since the last frame, positive upwards. */
  | 'lookY'
  /** -1 left to 1 right. */
  | 'steer'
  /** 0 to 1. */
  | 'accelerate'
  /** 0 to 1. */
  | 'brake';

/** Keyboard, mouse and gamepad as named actions. Never read devices directly. */
export interface InputState {
  held(action: InputAction): boolean;
  /** True for one fixed step when asked in `fixedUpdate`, and for one frame in `update`. */
  pressed(action: InputAction): boolean;
  /** Timed like `pressed`. */
  released(action: InputAction): boolean;
  axis(axis: InputAxis): number;
}

/** One way of placing the camera, such as over the shoulder, chase, bonnet or free. */
export interface CameraView {
  /** Runs once per frame while this view is active. Sets position, rotation and field of view. */
  update(camera: PerspectiveCamera, dt: number, alpha: number): void;
}

/** Owns the game camera and decides which view controls it. */
export interface CameraRig {
  /** Read it freely. Only the active view may move it. */
  readonly camera: PerspectiveCamera;
  /** Puts a view on top of the stack; the top one is active. Returns a function that removes it. */
  pushView(view: CameraView): () => void;
  /** Adds shake on top of the active view. `strength` is 0 to 1. */
  shake(strength: number, seconds: number): void;
}

// --- Things in the world -----------------------------------------------------------------------

export type DamageType = 'melee' | 'bullet' | 'explosion' | 'fire' | 'collision' | 'fall' | 'drowning';

export type BodyPart = 'head' | 'torso' | 'arm' | 'leg';

export interface DamageHit {
  /** Health points, before armour and body part are taken into account. */
  amount: number;
  type: DamageType;
  /** Who is to blame, or null if nobody is. */
  source: EntityId | null;
  /** World position of the hit. */
  point: Readonly<Vec3>;
  /** Push to apply at `point`, in kg m/s. */
  impulse: Readonly<Vec3>;
  /** Characters only, when known. */
  bodyPart?: BodyPart;
}

/** Anything that can be hurt or broken. */
export interface Damageable {
  /** 0 is dead or destroyed. */
  readonly health: number;
  readonly maxHealth: number;
  /** 0 to 100. Left out by things that cannot wear armour. */
  readonly armour?: number;
  /**
   * The only way to hurt something. The implementation emits `damage`, and `death` when health
   * reaches 0, so callers must not. Does nothing if health is already 0.
   */
  applyDamage(hit: Readonly<DamageHit>): void;
}

/** Something the player can use when close to it, such as a door, shop or pickup. */
export interface Interactable {
  readonly position: Readonly<Vec3>;
  /** How close the actor must be, in metres. */
  readonly radius: number;
  /** Shown to the player, for example "Open the garage". */
  readonly prompt: string;
  canInteract(actor: EntityId): boolean;
  interact(actor: EntityId): void;
}

export interface DriveControls {
  /** -1 full reverse to 1 full forward. */
  throttle: number;
  /** 0 to 1. */
  brake: number;
  /** -1 full left to 1 full right. */
  steer: number;
  handbrake: boolean;
}

/** Seat 0 is the driver, on the right. Seat 1 is the front passenger. */
export type SeatIndex = number;

/** A vehicle, whoever drives it: the player, traffic or police. */
export interface Drivable {
  /** The invented make and model, shown to the player on getting in. */
  readonly name?: string;
  /** Forward speed in m/s. Negative in reverse. */
  readonly speed: number;
  readonly locked: boolean;
  /** One entry per seat; null is empty. */
  readonly occupants: readonly (EntityId | null)[];
  /** The values are copied, and stay in force until the next call. */
  setControls(controls: Readonly<DriveControls>): void;
}

export type MapMarkerKind =
  | 'objective'
  | 'friend'
  | 'enemy'
  | 'police'
  | 'shop'
  | 'clothes'
  | 'weapons'
  | 'garage'
  | 'safehouse'
  | 'activity'
  /** A stunt jump, a street race and a time trial. */
  | 'jump'
  | 'race'
  | 'trial'
  /** Where a shift as a taxi driver or a vigilante can begin. */
  | 'taxi'
  | 'vigilante'
  | 'respray';

/** The best that the player has done at an activity. */
export type Medal = 'none' | 'bronze' | 'silver' | 'gold';

/** Shows an entity on the minimap and the pause map for as long as it is attached. */
export interface MapMarker {
  readonly kind: MapMarkerKind;
  /** Such as the shop's name. */
  readonly label: string;
  /** One or two short sentences on what the player can do there. The pause map shows them. Leave it out for whatever moves. */
  readonly description?: string;
  /** Colours the marker of an activity that has medals. Leave it out for anything else. Read every frame, so it may change. */
  readonly medal?: Medal;
  /** Read every frame, so it may move. */
  readonly position: Readonly<Vec3>;
}

/** A square of the map. Its colliders and navigation data exist while it is loaded. */
export interface StreamedChunk {
  /** Unique and stable between runs. */
  readonly id: string;
  /** North-west corner, in world metres. */
  readonly minX: number;
  readonly minZ: number;
  /** Length of a side in metres. */
  readonly size: number;
}

// --- Settings ----------------------------------------------------------------------------------

/** The player's preferences. Read them when needed instead of copying them: they change in play. */
export interface Settings {
  readonly graphics: {
    readonly preset: 'low' | 'medium' | 'high';
    /** Internal resolution as a fraction of the output, for example 0.67. */
    readonly resolutionScale: number;
  };
  /** Volumes from 0 to 1. */
  readonly audio: {
    readonly master: number;
    readonly effects: number;
    readonly voices: number;
    readonly radio: number;
  };
  readonly controls: {
    /** Multiplies look input. 1 is the default. */
    readonly lookSensitivity: number;
    readonly invertLookY: boolean;
  };
  readonly camera: {
    /** Vertical field of view in degrees, as three uses it. */
    readonly fieldOfView: number;
    /** Multiplies camera shake. 0 turns it off. */
    readonly shake: number;
  };
  readonly accessibility: {
    readonly subtitles: boolean;
    /** Multiplies interface text size. */
    readonly textScale: number;
  };
}
