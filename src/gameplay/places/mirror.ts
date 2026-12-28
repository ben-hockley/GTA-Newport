/** Looks at the player from the street, so that they see what they try on. */
import { type PerspectiveCamera, Vector3 } from 'three/webgpu';
import type { CameraView, Vec3, World } from '../../engine/contracts.ts';
import { queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import { wayOf } from './places.ts';

const FIELD = 38;
/** Metres: from the player, above their feet, and to the side, so that they stand clear of the menu. */
const [AWAY, EYES, MIDDLE, ASIDE] = [3.9, 1.35, 0.98, 0.95];
/** Radians from straight ahead of them, best first, and heights that have to be in plain view. */
const TURNS = [0, 0.3, -0.3, 0.55, -0.55, 0.8, -0.8] as const;
const SEEN = [1.55, 0.95, 0.35] as const;
const SOLID = queryGroups('static', 'vehicles');

export class Mirror implements CameraView {
  readonly #from = new Vector3();
  readonly #to = new Vector3();

  constructor({ physics }: World, feet: Readonly<Vec3>, heading: number) {
    const hit = new CastHit();
    let [best, angle] = [0, heading];
    for (const turn of TURNS) {
      const free = this.#look(physics, feet, heading + turn, AWAY, hit);
      if (free > best + 0.4) {
        best = free;
        angle = heading + turn;
      }
      if (best >= AWAY) break;
    }
    this.#stand(feet, angle, Math.max(best, 1.2));
  }

  /** Metres that the camera can be away in this direction with nothing before it. */
  #look(physics: World['physics'], feet: Readonly<Vec3>, heading: number, away: number, hit: CastHit): number {
    this.#stand(feet, heading, away);
    const [origin, way] = [new Vector3(), new Vector3()];
    let free = away;
    for (const height of SEEN) {
      way.copy(this.#from).sub(origin.set(feet.x, feet.y + height, feet.z));
      const length = way.length();
      if (castRay(physics, origin, way.divideScalar(length), length + 0.3, SOLID, hit)) free = Math.min(free, Math.max(0, hit.distance - 0.3));
    }
    return free;
  }

  #stand({ x, y, z }: Readonly<Vec3>, heading: number, away: number): void {
    const out = wayOf(heading);
    // To the left of whoever looks at them, which moves them to the right. Less of it from close by.
    const aside = (ASIDE * away) / AWAY;
    const side = { x: -out.z * aside, z: out.x * aside };
    this.#to.set(x + side.x, y + MIDDLE, z + side.z);
    this.#from.set(x + out.x * away + side.x, y + EYES, z + out.z * away + side.z);
  }

  update(camera: PerspectiveCamera): void {
    camera.position.copy(this.#from);
    camera.lookAt(this.#to);
    camera.fov = FIELD;
  }
}
