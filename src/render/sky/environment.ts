/**
 * Light from the sky on everything, as the prefiltered map that three's materials read.
 *
 * three's own `PMREMGenerator` redraws all of it at once, which would show as a stall. This one draws one small
 * piece at a time into the map that is in use. A whole round takes about a second, in which the sun moves by a
 * fraction of a degree, so nobody sees the seams.
 */
import {
  cos,
  cross,
  cubeTexture,
  float,
  Fn,
  If,
  log2,
  Loop,
  max,
  normalize,
  positionWorldDirection,
  select,
  sin,
  sqrt,
  uniform,
  vec3,
  vec4,
} from 'three/tsl';
import {
  BackSide,
  BoxGeometry,
  CubeCamera,
  CubeRenderTarget,
  type CubeTexture,
  HalfFloatType,
  LinearMipmapLinearFilter,
  LinearSRGBColorSpace,
  Mesh,
  NoBlending,
  type Node,
  NodeMaterial,
  type PerspectiveCamera,
  type WebGPURenderer,
} from 'three/webgpu';

/** three's materials work out the roughness of each level from the number of levels, down to 8 pixels. */
const SIZE = 128;
const LEVELS = 5;
const FACES = 6;
const SAMPLES = 48;
const GOLDEN_ANGLE = 2.399963229728653;

function target(mipmaps: boolean): CubeRenderTarget {
  return new CubeRenderTarget(SIZE, {
    minFilter: LinearMipmapLinearFilter,
    generateMipmaps: mipmaps,
    type: HalfFloatType,
    colorSpace: LinearSRGBColorSpace,
    depthBuffer: false,
  });
}

function material(name: string, fragment: Node): NodeMaterial {
  const created = new NodeMaterial();
  created.name = name;
  created.fragmentNode = fragment;
  created.side = BackSide;
  created.blending = NoBlending;
  created.depthTest = false;
  created.depthWrite = false;
  return created;
}

/** Marks the map as ready to use, which is how three tells it from an ordinary cube. */
interface FilteredTexture {
  isPMREMTexture?: boolean;
}

export class SkyEnvironment {
  readonly #renderer: WebGPURenderer;
  readonly #source = target(true);
  readonly #filtered = target(false);
  readonly #cameras: CubeCamera;
  readonly #box: Mesh<BoxGeometry, NodeMaterial>;
  readonly #sky: NodeMaterial;
  readonly #filter: NodeMaterial;
  readonly #roughness = uniform(0);
  #next = 0;

  /** `sky` gives the light from `positionWorldDirection`. */
  constructor(renderer: WebGPURenderer, sky: Node) {
    this.#renderer = renderer;
    this.#sky = material('Sky / Capture', sky);
    this.#filter = material('Sky / Filter', this.#filterNode());
    this.#box = new Mesh(new BoxGeometry(5, 5, 5), this.#sky);
    this.#cameras = new CubeCamera(1, 10, this.#source);
    this.#cameras.coordinateSystem = renderer.coordinateSystem;
    this.#cameras.updateCoordinateSystem();
    this.#cameras.updateMatrixWorld();

    const { texture } = this.#filtered;
    texture.name = 'Sky light';
    texture.mipmaps = Array.from({ length: LEVELS }, (_, level) => ({ width: SIZE >> level, height: SIZE >> level })) as typeof texture.mipmaps;
    (texture as FilteredTexture).isPMREMTexture = true;
    this.#source.texture.mipmapsAutoUpdate = false;
  }

  /** For `scene.environment`. Stays the same object. */
  get texture(): CubeTexture {
    return this.#filtered.texture;
  }

  /** How many calls of `step` make a full round. */
  static readonly STEPS = FACES + LEVELS * FACES;

  /** Draws the next piece. */
  step(): void {
    const index = this.#next;
    this.#next = (index + 1) % SkyEnvironment.STEPS;
    const face = index % FACES;
    if (index < FACES) {
      // The smaller copies that the filter reads are made once all six sides are new.
      this.#source.texture.mipmapsAutoUpdate = face === FACES - 1;
      this.#draw(this.#sky, this.#source, face, 0);
      return;
    }
    const level = Math.floor(index / FACES) - 1;
    // three reads the levels by the same rule: see `lodToRoughness` in its `PMREMGenerator.js`.
    this.#roughness.value = 1 - Math.sqrt(1 - level / (LEVELS - 1));
    this.#draw(this.#filter, this.#filtered, face, level);
  }

  /** Draws all of it now: at the start, and when the time jumps. */
  refresh(): void {
    this.#next = 0;
    for (let i = 0; i < SkyEnvironment.STEPS; i++) this.step();
  }

  dispose(): void {
    this.#source.dispose();
    this.#filtered.dispose();
    this.#sky.dispose();
    this.#filter.dispose();
    this.#box.geometry.dispose();
  }

  #draw(using: NodeMaterial, into: CubeRenderTarget, face: number, level: number): void {
    const renderer = this.#renderer;
    const before = renderer.getRenderTarget();
    const beforeFace = renderer.getActiveCubeFace();
    const beforeLevel = renderer.getActiveMipmapLevel();
    this.#box.material = using;
    renderer.setRenderTarget(into, face, level);
    renderer.render(this.#box, this.#cameras.children[face] as PerspectiveCamera);
    renderer.setRenderTarget(before, beforeFace, beforeLevel);
  }

  /** The same lobe as three's `ggxConvolution`, with fewer samples: a sky has no small, bright lights in it. */
  #filterNode(): Node {
    const source = cubeTexture(this.#source.texture);
    const roughness = this.#roughness;
    return Fn(() => {
      const normal = positionWorldDirection.toVar();
      const sum = vec3(0).toVar();
      If(roughness.lessThan(0.001), () => {
        sum.assign(source.sample(normal).level(float(0)).rgb);
      }).Else(() => {
        const alpha = roughness.mul(roughness).toVar();
        const alpha2 = alpha.mul(alpha).toVar();
        const up = select(normal.z.abs().lessThan(0.999), vec3(0, 0, 1), vec3(1, 0, 0));
        const right = normalize(cross(up, normal)).toVar();
        const forward = cross(normal, right).toVar();
        const total = float(0).toVar();
        Loop(SAMPLES, ({ i }) => {
          const x = float(i).add(0.5).div(SAMPLES).toVar();
          const spread = float(1).div(x.oneMinus().add(alpha2.mul(x))).toVar();
          const cosine = x.oneMinus().sub(alpha2.mul(x)).mul(spread).toVar();
          If(cosine.greaterThan(0), () => {
            const angle = float(i).mul(GOLDEN_ANGLE);
            const sine = alpha.mul(2).mul(sqrt(x.mul(x.oneMinus()))).mul(spread);
            const at = normal.mul(cosine).add(right.mul(cos(angle)).add(forward.mul(sin(angle))).mul(sine));
            // Reads a smaller copy where the samples lie further apart.
            const texels = alpha2.mul(spread).mul(spread).mul((6 * SIZE * SIZE) / SAMPLES);
            const level = max(log2(texels).mul(0.5).add(0.5), 0);
            sum.addAssign(source.sample(at).level(level).rgb.mul(cosine));
            total.addAssign(cosine);
          });
        });
        sum.divAssign(total);
      });
      return vec4(sum, 1);
    })();
  }
}
