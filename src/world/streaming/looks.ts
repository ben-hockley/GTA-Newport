import {
  abs,
  attribute,
  cameraPosition,
  clamp,
  float,
  floor,
  Fn,
  fract,
  fwidth,
  interleavedGradientNoise,
  max,
  mix,
  normalWorldGeometry,
  positionLocal,
  positionWorld,
  screenCoordinate,
  select,
  sin,
  smoothstep,
  step,
  uniform,
  uv,
  varying,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { type Material, MeshBasicNodeMaterial, MeshStandardNodeMaterial, type Node, type NodeMaterial, Vector4 } from 'three/webgpu';
import { FarKind } from '../buildings/builder.ts';
import { litShare } from '../buildings/glass.ts';
import type { SurfaceName } from '../buildings/looks.ts';
import type { BuildingMaterials } from '../buildings/materials.ts';
import { windowLight } from '../buildings/night.ts';
import { MOST_PATCHES } from './build.ts';
import { type Look, PatchMesh, StreamMesh, viewOfCamera } from './mesh.ts';

/**
 * Whether to draw a pixel of something that is fading: see `StreamMesh.fade`. What fades in and what
 * fades out in its place together fill every pixel once, so nothing is blended or sorted.
 */
const dither = Fn(([state]: [Node<'float'>]) => {
  const noise = interleavedGradientNoise(screenCoordinate.xy);
  return select(state.greaterThanEqual(0), noise.lessThan(state), noise.greaterThanEqual(state.add(1)));
});

const meshFade = uniform(1).onObjectUpdate(({ object }) => (object instanceof StreamMesh ? object.fade : 1));

/** The states of all patches, four to a vector. */
const patchStates = Array.from({ length: MOST_PATCHES / 4 }, (_, i) =>
  uniform(new Vector4()).onObjectUpdate(({ object, camera }, self) => {
    if (!(object instanceof PatchMesh)) return self.value.setScalar(1);
    const view = viewOfCamera(camera);
    return self.value.set(object.stateFor(i * 4, view), object.stateFor(i * 4 + 1, view), object.stateFor(i * 4 + 2, view), object.stateFor(i * 4 + 3, view));
  }),
);

/** The state of the patch that a vertex belongs to. */
function patchState(): Node<'float'> {
  const patch = attribute<'vec4'>('tint', 'vec4').a.mul(255);
  return patchStates
    .map((states, i): Node<'float'> => {
      const own = abs(vec4(0, 1, 2, 3).add(i * 4).sub(patch)).lessThan(0.5);
      return vec4(own).dot(states);
    })
    .reduce((sum, value) => sum.add(value));
}

/** How bright a wall is whose lit windows are too small to tell apart, compared with their average. */
const VEIL = 0.2;

/** How deep glass sits in a wall close by, and how wide a usual window is, in metres. */
const RECESS = 0.15;
const PANE = 0.9;

/** One lit window in eight or so is wide or shallow enough to be seen from any side, though only a strip of it. */
const WIDE = 0.07;
const STRIP = 0.6;

/**
 * How much of a window can be seen from the camera's side. From level 2 on the glass is flush with the
 * wall, so along a street it would shine where the same window close by is hidden in its recess.
 * `chance` is what decides when the window is lit, from 0 to 1.
 */
function inRecess(chance: Node<'float'>): Node<'float'> {
  const view = positionWorld.sub(cameraPosition);
  const out = normalWorldGeometry;
  const across = abs(view.x.mul(out.z).sub(view.z.mul(out.x)));
  const into = max(abs(view.x.mul(out.x).add(view.z.mul(out.z))), 0.01);
  return clamp(float(1).sub(across.div(into).mul(RECESS / PANE)), step(chance, WIDE).mul(STRIP), 1);
}

/**
 * Light from the windows that the shader draws on walls in the far ring. `far.ts` spreads it over the
 * whole wall as soon as windows get small, which is right on average, but night scenes are shown so
 * bright that such walls glow like lamps, and a street would change as it comes nearer.
 */
function farWindows(others: Node<'vec3'>): Node<'vec3'> {
  const code = attribute<'float'>('grime', 'float');
  const group = floor(code.sub(FarKind.pattern).add(0.5));
  const share = litShare(group);
  const at = uv();
  const spot = abs(fract(at).sub(0.5));
  const drawn = step(spot.x, 0.23).mul(step(spot.y, 0.26));
  // The same windows as in `far.ts` are lit.
  const place = vec2(floor(at.x).add(floor(positionWorld.x.div(9))), floor(at.y).add(floor(positionWorld.z.div(9))));
  const chance = fract(sin(place.x.mul(12.99).add(place.y.mul(78.23))).mul(4375.85));
  const small = smoothstep(0.55, 1.2, max(fwidth(at.x), fwidth(at.y)));
  const lit = mix(drawn.mul(step(chance, share)).mul(inRecess(chance)), share.mul(0.24 * VEIL).mul(inRecess(float(1))), small);
  const warm = select(group.lessThan(0.5), vec3(1, 0.62, 0.32), vec3(0.9, 0.92, 0.85));
  const light = warm.mul(lit).mul(mix(float(0.05), float(0.42), windowLight.dark));
  return select(code.greaterThan(FarKind.pattern - 0.001), light, others.mul(inRecess(fract(code))));
}

function withMask(material: Material, mask: Node<'bool'>): NodeMaterial {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- three's types for TSL nodes trip this rule on correct code
  const copy = material.clone() as NodeMaterial;
  copy.name = `${material.name}-fading`;
  copy.maskNode = mask;
  // Fading takes a third of a second, and what replaces it throws a shadow already.
  copy.maskShadowNode = null;
  return copy;
}

/** The materials of the buildings, each with a version that can fade. */
export class Looks {
  readonly #materials: Pick<BuildingMaterials, 'get'>;
  readonly #made = new Map<SurfaceName | 'patches', Promise<Look>>();
  readonly #own: Material[] = [];
  /** Draws nothing itself, but still casts a shadow. */
  readonly unseen: Look;

  constructor(materials: Pick<BuildingMaterials, 'get'>) {
    this.#materials = materials;
    const unseen = new MeshBasicNodeMaterial({ name: 'streaming-shadow', colorWrite: false, depthWrite: false });
    this.unseen = { solid: unseen, fading: unseen };
    this.#own.push(unseen);
  }

  /** `patches` is for `PatchMesh`. */
  get(name: SurfaceName | 'patches'): Promise<Look> {
    let look = this.#made.get(name);
    if (!look) {
      look = name === 'patches' ? this.#patches() : this.#plain(name);
      look.catch(() => this.#made.delete(name));
      this.#made.set(name, look);
    }
    return look;
  }

  async #plain(name: SurfaceName): Promise<Look> {
    const solid = await this.#materials.get(name);
    const fading = withMask(solid, dither(meshFade));
    this.#own.push(fading);
    return { solid, fading };
  }

  async #patches(): Promise<Look> {
    const far = await this.#materials.get('far');
    // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- three's types for TSL nodes trip this rule on correct code
    const solid = far.clone() as NodeMaterial;
    solid.name = 'streaming-patches';
    // A hidden patch shrinks to a point, so that its pixels cost nothing.
    if (solid instanceof MeshStandardNodeMaterial && solid.emissiveNode) solid.emissiveNode = farWindows(solid.emissiveNode as Node<'vec3'>);
    solid.positionNode = select(patchState().equal(0), positionLocal.mul(0), positionLocal);
    const fading = withMask(solid, dither(varying(patchState())));
    this.#own.push(solid, fading);
    return { solid, fading };
  }

  dispose(): void {
    for (const material of this.#own) material.dispose();
    this.#made.clear();
  }
}
