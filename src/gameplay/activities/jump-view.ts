/** The camera at a stunt jump: it stands to one side of the flight, and turns with the vehicle. */
import RAPIER, { type Ball } from '@dimforge/rapier3d-compat';
import { MathUtils, Object3D, type PerspectiveCamera, Vector3 } from 'three/webgpu';
import type { CameraView, Vec3, World } from '../../engine/contracts.ts';
import { queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import type { Vehicle } from '../../engine/vehicles.ts';
import { forwardOf, type Jump } from './jumps.ts';

/** Shares of the flight where it may stand, metres to the side, and metres above the edge of the ramp. */
const [ALONG, ASIDE, ABOVE] = [[0.62, 0.45, 0.85], [9, 12, 15], [0.6, 2.5, 5]] as const;
/** Seconds that a flight is expected to take, and metres of air around the camera. */
const [SECONDS, ROOM] = [1.35, 0.6];
/** How much of the picture's height the vehicle fills, in metres around it. */
const FRAME = 5.4;
const SOLID = queryGroups('static', 'water');
/** Shares of the flight that have to be in sight. */
const FLIGHT = [0, 0.25, 0.5, 0.75, 1] as const;
/** Metres from a trunk that leaves reach. Trunks are solid and leaves are not. */
const CROWN = 3;
const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 };

/** The trunks around a place. Lamp posts are thinner, and drums and bins lower. */
function treesNear(physics: World['physics'], at: Readonly<Vec3>, reach: number): readonly Vec3[] {
  const trees: Vec3[] = [];
  physics.intersectionsWithShape(at, UPRIGHT, new RAPIER.Ball(reach), (collider) => {
    if (collider.shapeType() === RAPIER.ShapeType.Cylinder && collider.radius() > 0.125 && collider.halfHeight() > 1) trees.push(collider.translation());
    return true;
  }, undefined, SOLID);
  return trees;
}

export class JumpView implements CameraView {
  readonly #vehicle: Vehicle;
  readonly #body = new Object3D();
  readonly #place: Vector3;
  readonly #aim = new Vector3();

  private constructor(vehicle: Vehicle, place: Vector3) {
    this.#vehicle = vehicle;
    this.#place = place;
  }

  /** Undefined if there is nowhere to see the whole flight from. */
  static of(world: World, jump: Jump, vehicle: Vehicle, ball: Ball): JumpView | undefined {
    const { physics } = world;
    const { x, z } = forwardOf(jump);
    const [from, way, hit] = [new Vector3(), new Vector3(), new CastHit()];
    const start = new Vector3().copy(vehicle.position);
    const length = Math.hypot(vehicle.velocity.x, vehicle.velocity.z) * SECONDS;
    const trees = treesNear(physics, start, length + 30);
    const sees = (share: number): boolean => {
      // As good as the path of the flight: up a little, and down again.
      way.set(start.x + x * length * share, start.y + 1 + 1.5 * share * (1 - share) * 4 - share * share * 2, start.z + z * length * share).sub(from);
      const distance = way.length();
      return !castRay(physics, from, way.divideScalar(distance), distance, SOLID, hit);
    };
    /** How many trees stand before the flight, or infinity if the camera would be in one. */
    const hidden = (): number => {
      let count = 0;
      for (const tree of trees) {
        if (Math.hypot(tree.x - from.x, tree.z - from.z) < CROWN * 1.6) return Infinity;
        for (const share of FLIGHT) {
          const [dx, dz] = [start.x + x * length * share - from.x, start.z + z * length * share - from.z];
          const along = Math.min(1, Math.max(0, ((tree.x - from.x) * dx + (tree.z - from.z) * dz) / (dx * dx + dz * dz)));
          if (Math.hypot(from.x + dx * along - tree.x, from.z + dz * along - tree.z) < CROWN) count++;
        }
      }
      return count;
    };
    let [best, least] = [undefined as Vector3 | undefined, Infinity];
    for (const above of ABOVE) {
      for (const aside of ASIDE) {
        for (const along of ALONG) {
          for (const side of [1, -1]) {
            from.set(start.x + x * length * along - z * side * aside, start.y + above, start.z + z * length * along + x * side * aside);
            const behind = hidden();
            if (behind >= least || physics.intersectionWithShape(from, UPRIGHT, ball, undefined, SOLID) !== null || !FLIGHT.every(sees)) continue;
            best = (best ?? new Vector3()).copy(from);
            if (behind === 0) return new JumpView(vehicle, best);
            least = behind;
          }
        }
      }
    }
    return best && new JumpView(vehicle, best);
  }

  static readonly room = ROOM;

  update(camera: PerspectiveCamera, _dt: number, alpha: number): void {
    this.#vehicle.applyBody(this.#body, alpha);
    const aim = this.#aim.copy(this.#body.position);
    aim.y += 0.7;
    camera.position.copy(this.#place);
    camera.up.set(0, 1, 0);
    camera.lookAt(aim);
    camera.fov = MathUtils.clamp((2 * Math.atan(FRAME / Math.max(4, this.#place.distanceTo(aim))) * 180) / Math.PI, 22, 62);
  }
}
