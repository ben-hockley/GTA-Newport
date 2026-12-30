/** Lights on the road: where a race starts, and the next gates of the one that is on. One draw call. */
import { type BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, InstancedMesh, Matrix4, MeshBasicNodeMaterial, SRGBColorSpace } from 'three/webgpu';
import type { Vec3 } from '../../engine/contracts.ts';

/** Metres from the camera at which a starting light is drawn. */
const FAR = 220;
const MARKED = 500;
/** Metres: how wide and tall a starting light is, the next gate, the one after it, and a stop of the taxi. */
const SIZES = { start: [2.6, 0.7], next: [5.5, 5], after: [3.6, 2.6], stop: [4.2, 2.6] } as const;
const COLOURS = { start: new Color(0xf0a30a), next: new Color(0xf0a30a), after: new Color(0x8a6a2a), finish: new Color(0xf6f4ec) } as const;
/** Metres under the road at which the light begins, for roads that slope. */
const SUNK = 0.5;

/** Strong at the ground, and gone at the top. */
function glow(): CanvasTexture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [4, 128];
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot draw the gates');
  const fade = context.createLinearGradient(0, 0, 0, 128);
  for (const [at, alpha] of [[0, 0], [0.4, 0.26], [0.85, 0.55], [0.92, 0.95], [1, 0.95]] as const) fade.addColorStop(at, `rgb(255 255 255 / ${String(alpha)})`);
  context.fillStyle = fade;
  context.fillRect(0, 0, 4, 128);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export class Gates {
  readonly object: InstancedMesh<BufferGeometry, MeshBasicNodeMaterial>;
  readonly #starts: readonly Readonly<Vec3>[];
  readonly #matrix = new Matrix4();
  #count = 0;

  constructor(starts: readonly Readonly<Vec3>[]) {
    this.#starts = starts;
    const light = new MeshBasicNodeMaterial({ map: glow(), transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true });
    this.object = new InstancedMesh(new CylinderGeometry(1, 1, 1, 48, 1, true).translate(0, 0.5, 0), light, starts.length + 2);
    this.object.name = 'race-gates';
    // Culling would have to know where all of them are.
    this.object.frustumCulled = false;
    this.object.setColorAt(0, COLOURS.start);
    this.object.count = 0;
    this.object.visible = false;
  }

  /** Once a frame, for whoever has only one place to go to. */
  mark(eye: Readonly<Vec3>, at: Readonly<Vec3> | undefined): void {
    this.#count = 0;
    if (at && Math.hypot(at.x - eye.x, at.z - eye.z) < MARKED) this.#put(at, SIZES.stop, COLOURS.start);
    this.#send();
  }

  /** Once a frame. Without a race, `next` is undefined and the starts are lit. */
  update({ x, z }: Readonly<Vec3>, next: Readonly<Vec3> | undefined, after: Readonly<Vec3> | undefined, lit: boolean): void {
    this.#count = 0;
    if (next) {
      this.#put(next, SIZES.next, after ? COLOURS.next : COLOURS.finish);
      if (after) this.#put(after, SIZES.after, COLOURS.after);
    } else if (lit) for (const start of this.#starts) if (Math.hypot(start.x - x, start.z - z) < FAR) this.#put(start, SIZES.start, COLOURS.start);
    this.#send();
  }

  #send(): void {
    const { object } = this;
    object.visible = this.#count > 0;
    if (object.count === 0 && this.#count === 0) return;
    object.count = this.#count;
    object.instanceMatrix.needsUpdate = true;
    if (object.instanceColor) object.instanceColor.needsUpdate = true;
  }

  #put({ x, y, z }: Readonly<Vec3>, [radius, rise]: readonly [number, number], colour: Color): void {
    this.#matrix.makeScale(radius, rise + SUNK, radius).setPosition(x, y - SUNK, z);
    this.object.setMatrixAt(this.#count, this.#matrix);
    this.object.setColorAt(this.#count++, colour);
  }

  dispose(): void {
    this.object.removeFromParent();
    this.object.geometry.dispose();
    this.object.material.map?.dispose();
    this.object.material.dispose();
    this.object.dispose();
  }
}
