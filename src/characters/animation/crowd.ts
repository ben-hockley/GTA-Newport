/** Updates everyone's animation: close people in every frame, and others less often the further away they are. */
import { type Camera, Frustum, Matrix4, PerspectiveCamera, Sphere, Vector3 } from 'three/webgpu';
import type { CharacterAnimator, Detail } from './animator.ts';

/** Metres, at a 50° view. */
const RINGS: readonly { within: number; every: number; detail: Detail }[] = [
  { within: 10, every: 1, detail: 0 },
  { within: 20, every: 2, detail: 1 },
  { within: 35, every: 3, detail: 2 },
  { within: Infinity, every: 4, detail: 2 },
];
/** People who are off screen still walk, so that they are in step when they come back. */
const HIDDEN = { every: 10, detail: 2 } as const;
const REFERENCE_VIEW = Math.tan((25 * Math.PI) / 180);

interface Member {
  readonly animator: CharacterAnimator;
  readonly always: boolean;
  /** Seconds since the last update. */
  waited: number;
  /** Spreads the work over frames. */
  readonly turn: number;
}

const view = new Matrix4();
const frustum = new Frustum();
const eye = new Vector3();
const body = new Sphere(new Vector3(), 1.6);

export class AnimatedCrowd {
  readonly #members: Member[] = [];
  #frame = 0;
  #next = 0;

  get size(): number {
    return this.#members.length;
  }

  /** `always` updates in every frame at full detail, wherever they are: the player, or whoever a clip moves. */
  add(animator: CharacterAnimator, always = false): void {
    if (this.#members.some((member) => member.animator === animator)) return;
    this.#members.push({ animator, always, waited: 0, turn: this.#next++ });
  }

  remove(animator: CharacterAnimator): void {
    const index = this.#members.findIndex((member) => member.animator === animator);
    if (index >= 0) this.#members.splice(index, 1);
  }

  /** Call once a frame, after everyone has been moved. */
  update(dt: number, camera: Camera): void {
    this.#frame++;
    eye.setFromMatrixPosition(camera.matrixWorld);
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(view, camera.coordinateSystem, camera.reversedDepth);
    const zoom = camera instanceof PerspectiveCamera ? Math.tan((camera.fov * Math.PI) / 360) / REFERENCE_VIEW : 1;
    for (const member of this.#members) {
      member.waited += dt;
      const { animator, turn } = member;
      const { position } = animator.object;
      const distance = eye.distanceTo(position) * zoom;
      let every = 1;
      let detail: Detail = 0;
      if (!member.always) {
        body.center.copy(position).y += 0.9;
        // Shadows of people just off screen still show.
        const ring = distance < 6 || frustum.intersectsSphere(body) ? RINGS.find(({ within }) => distance < within) : HIDDEN;
        if (ring) ({ every, detail } = ring);
        // Whoever a clip moves needs its movement in every frame.
        if (animator.moves) every = 1;
      }
      if ((this.#frame + turn) % every !== 0) continue;
      animator.detail = detail;
      animator.update(Math.min(member.waited, 0.25));
      member.waited = 0;
    }
  }
}

/** Everyone in the game. Add an animator to have it updated, and remove it before disposing of the person. */
export const animators = new AnimatedCrowd();
