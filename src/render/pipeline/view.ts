import { uniform } from 'three/tsl';
import type { PerspectiveCamera, UniformNode } from 'three/webgpu';
import { Vector3 } from 'three/webgpu';

/** The game's camera, for steps that draw a flat rectangle and so have a camera of their own. */
export interface View {
  /** World to view space. */
  readonly matrix: UniformNode<'mat4'>;
  readonly world: UniformNode<'mat4'>;
  readonly projection: UniformNode<'mat4'>;
  readonly projectionInverse: UniformNode<'mat4'>;
  readonly position: UniformNode<'vec3'>;
  readonly near: UniformNode<'float'>;
  readonly far: UniformNode<'float'>;
  /** Light that ends up nearly white in the picture. It changes by a factor of ten from noon to night. */
  readonly white: UniformNode<'float'>;
}

/** The matrices are the camera's own objects, so they follow it by themselves, jitter included. */
export function createView(camera: PerspectiveCamera): View {
  return {
    matrix: uniform(camera.matrixWorldInverse),
    world: uniform(camera.matrixWorld),
    projection: uniform(camera.projectionMatrix),
    projectionInverse: uniform(camera.projectionMatrixInverse),
    position: uniform(new Vector3()),
    near: uniform(camera.near),
    far: uniform(camera.far),
    white: uniform(1),
  };
}

export function updateView(view: View, camera: PerspectiveCamera, exposure: number): void {
  view.position.value.setFromMatrixPosition(camera.matrixWorld);
  view.near.value = camera.near;
  view.far.value = camera.far;
  view.white.value = 1 / Math.max(exposure, 0.001);
}
