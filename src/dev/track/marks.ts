/** Tyre marks, to show when and where the tyres let go. TODO-ART: the game's own come with #34. */
import { DynamicDrawUsage, InstancedMesh, Matrix4, MeshStandardNodeMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three/webgpu';
import type { Vehicle } from '../../engine/vehicles.ts';

const MOST = 3000;
const SLIDING = 1.6;
const UP = new Vector3(0, 1, 0);

export class TyreMarks {
  readonly object: InstancedMesh;
  #next = 0;
  readonly #last = [0, 1, 2, 3].map(() => ({ at: new Vector3(), on: false }));
  readonly #matrix = new Matrix4();
  readonly #turn = new Quaternion();
  readonly #middle = new Vector3();
  readonly #size = new Vector3();

  constructor() {
    const material = new MeshStandardNodeMaterial({ color: 0x050505, roughness: 0.75, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.object = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material, MOST);
    this.object.instanceMatrix.setUsage(DynamicDrawUsage);
    this.object.frustumCulled = false;
    this.object.count = 0;
    this.object.receiveShadow = true;
  }

  /** Once per fixed step. */
  add(vehicle: Vehicle): void {
    vehicle.wheels.forEach((wheel, i) => {
      const last = this.#last[i];
      if (!last) return;
      const on = wheel.grounded && wheel.slip > SLIDING;
      const { x, y, z } = wheel.contact;
      if (on && last.on) {
        const [dx, dz] = [x - last.at.x, z - last.at.z];
        const length = Math.hypot(dx, dz);
        if (length < 0.3) return;
        if (length < 3) {
          this.#middle.set((x + last.at.x) / 2, (y + last.at.y) / 2 + 0.012, (z + last.at.z) / 2);
          this.#turn.setFromAxisAngle(UP, Math.atan2(dx, dz));
          this.#size.set(0.17, 1, length);
          this.object.setMatrixAt(this.#next, this.#matrix.compose(this.#middle, this.#turn, this.#size));
          this.#next = (this.#next + 1) % MOST;
          this.object.count = Math.min(MOST, Math.max(this.object.count, this.#next));
          this.object.instanceMatrix.needsUpdate = true;
        }
      }
      last.on = on;
      last.at.set(x, y, z);
    });
  }
}
