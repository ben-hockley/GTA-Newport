/** A plain car at 100 km/h with its lights on, to look for smears behind it. Not the game's: see #23. */
import { BoxGeometry, type BufferGeometry, CylinderGeometry, Group, Mesh, MeshStandardNodeMaterial } from 'three/webgpu';
import { type Lamps } from '../../engine/lamps.ts';

export const SPEED = 100 / 3.6;

export interface MovingCar {
  readonly object: Group;
  /** Puts it `x` metres along the road. */
  place(x: number): void;
}

export function createCar(lamps: Lamps, z: number, y: number): MovingCar {
  const object = new Group();
  const paint = new MeshStandardNodeMaterial({ color: 0x8c1f1a, roughness: 0.32, metalness: 0.1 });
  const glass = new MeshStandardNodeMaterial({ color: 0x0c1012, roughness: 0.08 });
  const rubber = new MeshStandardNodeMaterial({ color: 0x111111, roughness: 0.9 });
  const front = new MeshStandardNodeMaterial({ color: 0xffffff, emissive: 0xfff0d8, emissiveIntensity: 9 });
  const back = new MeshStandardNodeMaterial({ color: 0x400000, emissive: 0xff1a0a, emissiveIntensity: 4 });
  const add = (material: MeshStandardNodeMaterial, geometry: BufferGeometry, at: readonly [number, number, number]): void => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(...at);
    mesh.castShadow = mesh.receiveShadow = true;
    object.add(mesh);
  };
  add(paint, new BoxGeometry(4.2, 0.62, 1.74), [0, 0.62, 0]);
  add(glass, new BoxGeometry(2.1, 0.5, 1.5), [-0.25, 1.15, 0]);
  add(paint, new BoxGeometry(1.8, 0.05, 1.46), [-0.25, 1.42, 0]);
  for (const x of [-1.32, 1.32]) for (const side of [-0.8, 0.8]) add(rubber, new CylinderGeometry(0.32, 0.32, 0.2, 20).rotateX(Math.PI / 2), [x, 0.32, side]);
  for (const side of [-0.62, 0.62]) {
    add(front, new BoxGeometry(0.03, 0.14, 0.3), [2.1, 0.7, side]);
    add(back, new BoxGeometry(0.03, 0.14, 0.3), [-2.1, 0.74, side]);
  }
  const beams = [-0.62, 0.62].map((side) => ({ side, lamp: lamps.add({ position: [0, y + 0.7, z + side], direction: [1, -0.09, 0], colour: '#fff0d8', candela: 900, range: 45, angle: 0.5, penumbra: 0.9 }) }));
  object.position.set(0, y, z);
  return {
    object,
    place(x) {
      object.position.x = x;
      for (const { lamp } of beams) lamp.position.x = x + 2.2;
    },
  };
}
