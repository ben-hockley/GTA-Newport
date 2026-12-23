/**
 * Has every building material on the graphics card before play starts. The first time a material is
 * drawn, its shader compiles and its textures upload, which can stop the game for a fifth of a second.
 */
import { Group } from 'three/webgpu';
import { BASE_COLOURS, type SurfaceName } from '../buildings/looks.ts';
import type { Shape, Surface } from './build.ts';
import type { Looks } from './looks.ts';
import { casterGeometry, StreamMesh, surfaceGeometry } from './mesh.ts';

const NAMES = [...(Object.keys(BASE_COLOURS) as SurfaceName[]), 'glass', 'sign', 'decal', 'patches'] as const satisfies readonly (SurfaceName | 'patches')[];
/** The slower shadow maps are drawn only every fourth frame. */
const FRAMES = 6;

const shape = (): Shape => ({ position: new Float32Array(9), index: new Uint16Array(3), sphere: [0, 0, 0, 1] });

/** One triangle without a size, with the same kinds of numbers as a real mesh, because shaders depend on them. */
function sampleOf(name: SurfaceName | 'patches'): Surface {
  return {
    ...shape(),
    name: name === 'patches' ? 'far' : name,
    normal: new Int8Array(12),
    uv: new Float32Array(6),
    tint: new Uint8Array(12),
    grime: new Float32Array(3),
    ...(name === 'glass' ? { room: new Float32Array(12), pane: new Float32Array(12) } : {}),
  };
}

/** Is drawn in every view, wherever the camera looks. */
class Sample extends StreamMesh {
  override intersectsFrustum(): boolean {
    return true;
  }
}

export class Samples {
  readonly group = new Group();
  #frames = 0;

  constructor() {
    this.group.name = 'streaming-samples';
  }

  /** Loads all materials. They are ready once they have been in the scene for a few frames. */
  async load(looks: Looks): Promise<void> {
    const found = await Promise.all(NAMES.map((name) => looks.get(name)));
    NAMES.forEach((name, i) => {
      const look = found[i];
      if (!look) return;
      for (const material of [look.solid, look.fading]) this.#add(new Sample(surfaceGeometry(sampleOf(name)), { solid: material, fading: material }), name === 'patches');
    });
    this.#add(new Sample(casterGeometry(shape()), looks.unseen), true);
  }

  #add(mesh: StreamMesh, castShadow: boolean): void {
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.send(true);
    this.group.add(mesh);
  }

  /** Once per frame. Afterwards they stay in the scene unseen, or three.js would let go of the shaders. */
  update(): void {
    if (this.#frames < FRAMES && ++this.#frames === FRAMES) this.group.visible = false;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const mesh of this.group.children) if (mesh instanceof StreamMesh) mesh.geometry.dispose();
  }
}
