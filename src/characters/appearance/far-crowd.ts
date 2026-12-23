/**
 * People too far away for a mesh: pictures of real ones, from eight sides and in every step of a walk.
 * The pictures are taken in the game while it runs, so they always match the clothes. Everyone in the far
 * crowd is one draw call of two triangles each.
 */
import { attribute, cameraPosition, cameraViewMatrix, float, normalView, positionGeometry, texture, vec2, vec3, vec4 } from 'three/tsl';
import {
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  MeshBasicNodeMaterial,
  MeshStandardNodeMaterial,
  NearestFilter,
  NoColorSpace,
  OrthographicCamera,
  PlaneGeometry,
  RenderTarget,
  Scene,
  type Vector3,
  type WebGPURenderer,
} from 'three/webgpu';
import type { Appearance } from './assemble.ts';
import type { Surface } from './material.ts';
import type { PeopleFactory, Person } from './person.ts';
import { type Pose, POSES } from './skeleton.ts';

/** People in one set of pictures. */
export const LOOKS = 16;
const VIEWS = 8;
/** The walk, and then one standing still. */
const FRAMES: readonly Pose[] = [...POSES.walk, ...POSES.idle];
export const WALK_FRAMES = POSES.walk.length;
/** Pixels. A person 60 m away is about 30 pixels tall. */
const CELL = [40, 72] as const;
/** Metres that a picture shows. */
const AREA = [1.2, 2.16] as const;
const BLOCKS = 4;
const COLUMNS = BLOCKS * VIEWS;
const ROWS = (LOOKS / BLOCKS) * FRAMES.length;

/** Where the picture of this look, side and step is, in cells from the top left. */
export function cellOf(look: number, view: number, frame: number): readonly [column: number, row: number] {
  return [(look % BLOCKS) * VIEWS + view, Math.floor(look / BLOCKS) * FRAMES.length + frame];
}

/** Which picture shows someone turned by `turn` to a camera in the direction (x, z) from them. */
export function viewFrom(turn: number, x: number, z: number): number {
  const step = Math.round((turn - Math.atan2(x, z)) / ((2 * Math.PI) / VIEWS));
  return ((step % VIEWS) + VIEWS) % VIEWS;
}

export class FarCrowd {
  /** Add this to the scene once. */
  readonly object: Mesh;
  readonly looks: readonly Appearance[];
  readonly #factory: PeopleFactory;
  readonly #color = new RenderTarget(COLUMNS * CELL[0], ROWS * CELL[1], { colorSpace: NoColorSpace });
  readonly #normal = new RenderTarget(COLUMNS * CELL[0], ROWS * CELL[1], { colorSpace: NoColorSpace });
  readonly #studio = new Scene();
  readonly #camera = new OrthographicCamera(-AREA[0] / 2, AREA[0] / 2, AREA[1] - 0.12, -0.12, 0.1, 10);
  readonly #paints: readonly [MeshBasicNodeMaterial, MeshBasicNodeMaterial];
  readonly #place: InstancedBufferAttribute;
  readonly #state: InstancedBufferAttribute;
  readonly #geometry: InstancedBufferGeometry;
  #person: Person | undefined;
  #taken = 0;

  /** `looks` are the people to take pictures of. Meshes of the same people can replace them close up. */
  constructor(factory: PeopleFactory, looks: readonly Appearance[], capacity: number) {
    if (looks.length === 0 || looks.length > LOOKS) throw new Error(`the far crowd has 1 to ${String(LOOKS)} looks`);
    this.#factory = factory;
    this.looks = looks;
    for (const target of [this.#color, this.#normal]) {
      target.texture.minFilter = target.texture.magFilter = NearestFilter;
      target.scissorTest = true;
    }
    this.#camera.position.z = 5;
    const surface = factory.crowdSurface;
    this.#paints = [paintColor(surface), paintNormal(surface)];

    const quad = new PlaneGeometry(AREA[0], AREA[1]).translate(0, AREA[1] / 2 - 0.12, 0);
    this.#geometry = new InstancedBufferGeometry();
    this.#geometry.index = quad.index;
    this.#geometry.setAttribute('position', quad.getAttribute('position'));
    this.#geometry.setAttribute('normal', quad.getAttribute('normal'));
    this.#place = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage);
    this.#state = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage);
    this.#geometry.setAttribute('place', this.#place);
    this.#geometry.setAttribute('state', this.#state);
    this.#geometry.instanceCount = 0;
    this.object = new Mesh(this.#geometry, createFarMaterial(this.#color, this.#normal));
    this.object.frustumCulled = false;
    this.object.visible = false;
  }

  /** Whether every picture has been taken. Until then the crowd stays hidden. */
  get ready(): boolean {
    return this.#taken >= this.looks.length * FRAMES.length;
  }

  /** Takes the pictures of a few steps, eight sides each. Call it once a frame until `ready`. */
  photograph(renderer: WebGPURenderer, steps = 1): void {
    if (this.ready) return;
    const target = renderer.getRenderTarget();
    const clearColor = renderer.getClearColor(new Color());
    const clearAlpha = renderer.getClearAlpha();
    const { autoClear } = renderer;
    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = this.#taken === 0;
    const last = Math.min(this.#taken + steps, this.looks.length * FRAMES.length);
    while (this.#taken < last) this.#take(renderer);
    renderer.setRenderTarget(target);
    renderer.setClearColor(clearColor, clearAlpha);
    renderer.autoClear = autoClear;
    this.object.visible = this.ready;
  }

  #take(renderer: WebGPURenderer): void {
    const look = Math.floor(this.#taken / FRAMES.length);
    const frame = this.#taken % FRAMES.length;
    const [appearance, pose] = [this.looks[look], FRAMES[frame]];
    if (!appearance || !pose) return;
    if (!this.#person) {
      this.#person = this.#factory.create(appearance, 1);
      this.#studio.add(this.#person.object);
    }
    this.#person.pose(pose);
    for (let view = 0; view < VIEWS; view++) {
      this.#person.object.rotation.y = (view * 2 * Math.PI) / VIEWS;
      const [column, row] = cellOf(look, view, frame);
      [this.#color, this.#normal].forEach((target, i) => {
        target.viewport.set(column * CELL[0], row * CELL[1], CELL[0], CELL[1]);
        target.scissor.copy(target.viewport);
        this.#studio.overrideMaterial = this.#paints[i] ?? null;
        renderer.setRenderTarget(target);
        renderer.render(this.#studio, this.#camera);
      });
      renderer.autoClear = false;
    }
    this.#taken++;
    if (this.#taken % FRAMES.length === 0) {
      this.#person.dispose();
      this.#person = undefined;
    }
  }

  /** How many of the crowd to draw. */
  set count(value: number) {
    this.#geometry.instanceCount = Math.min(value, this.#place.count);
  }

  get count(): number {
    return this.#geometry.instanceCount;
  }

  /**
   * Places one person. `turn` is their rotation about y; `step` is 0 to 1 through the walk, or below zero
   * to stand still. Call `commit` after the last one.
   */
  set(index: number, at: Vector3, turn: number, look: number, step: number, camera: Vector3): void {
    const view = viewFrom(turn, camera.x - at.x, camera.z - at.z);
    const frame = step < 0 ? WALK_FRAMES : Math.floor(step * WALK_FRAMES) % WALK_FRAMES;
    const [column, row] = cellOf(look % this.looks.length, view, frame);
    this.#place.setXYZW(index, at.x, at.y, at.z, 1);
    this.#state.setXYZW(index, column, row, 0.86 + 0.28 * ((index * 0.618) % 1), 0);
  }

  commit(): void {
    this.#place.needsUpdate = this.#state.needsUpdate = true;
  }

  dispose(): void {
    this.#person?.dispose();
    this.#color.dispose();
    this.#normal.dispose();
    this.#geometry.dispose();
    (this.object.material as MeshStandardNodeMaterial).dispose();
    for (const paint of this.#paints) paint.dispose();
    this.object.removeFromParent();
  }
}

/** Colours are kept as square roots, so that dark clothes do not band. */
function paintColor({ color, shade }: Surface): MeshBasicNodeMaterial {
  const material = new MeshBasicNodeMaterial({ alphaTest: 0.42 });
  material.colorNode = vec4(color.rgb.mul(shade).sqrt(), color.a);
  return material;
}

function paintNormal({ color }: Surface): MeshBasicNodeMaterial {
  const material = new MeshBasicNodeMaterial({ alphaTest: 0.42 });
  material.colorNode = vec4(normalView.mul(0.5).add(0.5), color.a);
  return material;
}

function createFarMaterial(color: RenderTarget, normal: RenderTarget): MeshStandardNodeMaterial {
  const place = attribute<'vec4'>('place', 'vec4');
  const state = attribute<'vec4'>('state', 'vec4');
  const toCamera = cameraPosition.xz.sub(place.xz).normalize();
  const right = vec3(toCamera.y, 0, toCamera.x.negate());
  const material = new MeshStandardNodeMaterial({ name: 'far-crowd', alphaTest: 0.5, roughness: 0.85 });
  material.positionNode = place.xyz.add(right.mul(positionGeometry.x)).add(vec3(0, positionGeometry.y, 0));

  const inside = vec2(positionGeometry.x.div(AREA[0]).add(0.5), positionGeometry.y.add(0.12).div(AREA[1]).oneMinus());
  const at = state.xy.add(inside).div(vec2(COLUMNS, ROWS)).toVarying('v_far_uv');
  const picture = texture(color.texture, at);
  const bent = texture(normal.texture, at).xyz.mul(2).sub(1);
  const world = right.toVarying('v_far_right').mul(bent.x).add(vec3(0, bent.y, 0)).add(vec3(toCamera.x, 0, toCamera.y).toVarying('v_far_out').mul(bent.z));
  material.colorNode = vec4(picture.rgb.mul(picture.rgb).mul(state.z.toVarying('v_far_shade')), picture.a);
  material.normalNode = cameraViewMatrix.mul(vec4(world, float(0))).xyz.normalize();
  return material;
}
