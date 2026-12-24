/** Finds out whether the player can get over or on to what is in front of them, and how. */
import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three/webgpu';
import { CastHit } from '../../engine/physics.ts';
import { type CharacterBody, STEP } from './body.ts';
import type { LadderSpot } from './surroundings.ts';

/** Highest thing that can be climbed, in metres above the feet. A little over 2 m, so that a 2 m wall is certain. */
export const HIGHEST_CLIMB = 2.1;
const HIGHEST_VAULT = 1.3;
/** Thickest thing that is vaulted. Anything thicker is climbed on to. */
const THICKEST_VAULT = 0.85;
/** From the edge of a ledge to where the player stands on it. */
const FOOTING = 0.38;
/** From the far side of a wall to where the player lands. */
const LANDING = 0.45;
/** Lower ground than this behind a wall is fallen to, not landed on. */
const DEEPEST_LANDING = 1.1;
const UP = { x: 0, y: 1, z: 0 };

export interface Ledge {
  kind: 'vault' | 'climb';
  /** Height of its top above the feet. */
  height: number;
  /** World height of its top. */
  top: number;
  /** Unit vector into the wall. */
  readonly into: Vector3;
  /** Metres from the player to the wall. */
  distance: number;
  /** Where the player ends up. */
  readonly to: Vector3;
  /** There is only room to crouch. */
  low: boolean;
}

export class LedgeFinder {
  readonly ledge: Ledge = { kind: 'climb', height: 0, top: 0, into: new Vector3(), distance: 0, to: new Vector3(), low: false };
  readonly #body: CharacterBody;
  readonly #hit = new CastHit();
  readonly #ball = new RAPIER.Ball(0.1);
  readonly #from = new Vector3();
  readonly #face = new Vector3();
  readonly #across = new Vector3();

  constructor(body: CharacterBody) {
    this.#body = body;
  }

  /** `direction` is a level unit vector. Returns `ledge`, which is reused, or undefined. */
  find(direction: Vector3, reach: number, highest: number): Ledge | undefined {
    const { ledge } = this;
    const [body, hit, from] = [this.#body, this.#hit, this.#from];
    const feet = body.position;
    if (!body.sweep(feet, direction, reach, hit)) return undefined;
    const rigid = hit.collider?.parent();
    if (!rigid || (rigid.userData as { ladder?: LadderSpot } | undefined)?.ladder) return undefined;
    const speed = rigid.isFixed() ? 0 : Math.hypot(rigid.linvel().x, rigid.linvel().z);
    const flat = Math.hypot(hit.normal.x, hit.normal.z);
    // Nobody vaults a moving car, or someone's head.
    if (speed > 0.7 || flat < 0.25 || rigid.isKinematic()) return undefined;
    ledge.into.set(-hit.normal.x / flat, 0, -hit.normal.z / flat);
    if (ledge.into.dot(direction) < 0.5) return undefined;
    ledge.distance = hit.distance;
    this.#face.copy(hit.point);

    if (!this.#findTop(highest)) return undefined;
    ledge.height = ledge.top - feet.y;
    // Up along the wall, bent over if need be.
    if (body.sweep(feet, UP, Math.max(0.05, ledge.height - 0.2), hit, true)) return undefined;
    const thick = this.#thickness();
    if (ledge.height <= HIGHEST_VAULT && thick <= THICKEST_VAULT && this.#canVault(thick)) return ledge;

    ledge.kind = 'climb';
    ledge.to.copy(this.#face).addScaledVector(ledge.into, thick < FOOTING * 2 ? thick / 2 : FOOTING).setY(ledge.top + 0.02);
    ledge.low = !body.fits(ledge.to, false);
    if (ledge.low && !body.fits(ledge.to, true)) return undefined;
    // From above the player's head to the top, there must be a way.
    from.set(feet.x, ledge.top + 0.02, feet.z);
    return this.#clear(from, ledge.to) ? ledge : undefined;
  }

  /** The height of the wall, close behind its face. A railing is thin, so it looks closer and closer. */
  #findTop(highest: number): boolean {
    const [ledge, hit, body] = [this.ledge, this.#hit, this.#body];
    const start = body.position.y + highest + 0.25;
    for (const behind of [0.2, 0.07, 0.02]) {
      this.#from.copy(this.#face).addScaledVector(ledge.into, behind).setY(start);
      if (!body.drop(this.#from, this.#ball, highest + 0.15 - STEP, hit)) continue;
      if (hit.distance < 0.02) return false;
      ledge.top = start - hit.distance - 0.1;
      return hit.normal.y > 0.7 && ledge.top - body.position.y > STEP - 0.02 && ledge.top - body.position.y <= highest;
    }
    return false;
  }

  /** How far it is to the other side of the wall, or Infinity. */
  #thickness(): number {
    const [ledge, hit] = [this.ledge, this.#hit];
    for (let behind = 0.15; behind <= THICKEST_VAULT; behind += 0.1) {
      this.#from.copy(this.#face).addScaledVector(ledge.into, behind).setY(ledge.top + 0.3);
      if (!this.#body.drop(this.#from, this.#ball, 0.55, hit)) return behind;
    }
    return Infinity;
  }

  #canVault(thick: number): boolean {
    const [ledge, body, from, hit] = [this.ledge, this.#body, this.#from, this.#hit];
    const { to } = ledge;
    const feet = body.position;
    to.copy(this.#face).addScaledVector(ledge.into, thick + LANDING);
    // Over the top, bent forward.
    from.set(feet.x, ledge.top - 0.2, feet.z);
    to.y = from.y;
    if (!this.#clear(from, to)) return false;
    from.copy(to).y = ledge.top + 0.4;
    to.y = feet.y - DEEPEST_LANDING;
    if (body.drop(from, this.#ball, 0.3 + ledge.height + DEEPEST_LANDING, hit)) {
      to.y = from.y - 0.1 - hit.distance + 0.02;
      if (hit.normal.y < 0.7 || to.y > ledge.top - 0.25) return false;
    } else to.y = feet.y;
    if (!body.fits(to, false)) return false;
    ledge.kind = 'vault';
    ledge.low = false;
    return true;
  }

  /** Whether someone who is bent over can go straight from one place to another. */
  #clear(from: Vector3, to: Vector3): boolean {
    const across = this.#across.subVectors(to, from);
    const length = across.length();
    if (length < 1e-4) return true;
    return !this.#body.sweep(from, across.divideScalar(length), length, this.#hit, true);
  }
}
