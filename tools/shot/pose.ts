/** Types only, because pages in the browser use them too. */

export type Point = [x: number, y: number, z: number];

export interface CameraPose {
  position: Point;
  /** The point it looks at. */
  target: Point;
  /** Vertical field of view in degrees. */
  fov?: number;
}
