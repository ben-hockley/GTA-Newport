/** What the player can see, so that nobody comes or goes before their eyes. */
import { Frustum, Matrix4, Sphere, Vector3 } from 'three/webgpu';
import type { World } from '../../engine/contracts.ts';
import { queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';

const SOLID = queryGroups('static');
/** Its roof, and both ends of a car however it stands. */
const CORNERS = [[0, 0, 1.9], [2.3, 2.3, 1], [-2.3, -2.3, 1], [2.3, -2.3, 1], [-2.3, 2.3, 1]] as const;
/** Metres from the camera within which nothing changes, even behind its back: it may be in the mirror or be heard. */
const CLOSE = 45;

export class Sight {
  readonly #world: World;
  readonly #eye = new Vector3();
  readonly #way = new Vector3();
  readonly #frustum = new Frustum();
  readonly #matrix = new Matrix4();
  readonly #ball = new Sphere(new Vector3(), 4.5);
  readonly #hit = new CastHit();

  constructor(world: World) {
    this.#world = world;
  }

  /** Once per fixed step, before anyone asks. */
  look(): void {
    const { camera } = this.#world.camera;
    this.#eye.setFromMatrixPosition(camera.matrixWorld);
    this.#frustum.setFromProjectionMatrix(this.#matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
  }

  /** Whether anything as big as a car there is in the picture, with nothing solid in front of it. */
  readonly visible = (x: number, y: number, z: number): boolean => {
    if (Math.hypot(x - this.#eye.x, z - this.#eye.z) < CLOSE) return true;
    this.#ball.center.set(x, y + 1, z);
    if (!this.#frustum.intersectsSphere(this.#ball)) return false;
    for (const [dx, dz, up] of CORNERS) {
      const way = this.#way.set(x + dx, y + up, z + dz).sub(this.#eye);
      const length = way.length();
      if (!castRay(this.#world.physics, this.#eye, way.divideScalar(length), length - 0.5, SOLID, this.#hit)) return true;
    }
    return false;
  };
}
