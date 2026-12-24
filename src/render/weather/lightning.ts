/** Sheet lightning: the clouds light up from behind, and the streets with them. There is no bolt to see. */
import { cameraPosition, exp, positionWorld, sin, smoothstep, uniform, vec3, vec4 } from 'three/tsl';
import { AdditiveBlending, BackSide, Color, IcosahedronGeometry, Mesh, MeshBasicNodeMaterial, type Scene, Vector3 } from 'three/webgpu';
import { lightning } from '../../engine/rain.ts';
import { skyUniforms } from '../sky/shader.ts';

/** Radiance of the brightest part of the sky. */
const BRIGHT = 0.5;
const COLOUR = new Color(0.72, 0.82, 1);
/** Seconds between two flashes in a full storm. Never several in a second, which can be harmful to some players. */
const GAP = { least: 7, most: 24 };

/** How bright a flash is, 0 to 1, some seconds after it began: two slow pulses. */
export function pulse(seconds: number): number {
  if (seconds < 0 || seconds > 1.4) return 0;
  const beat = (from: number, rise: number, fall: number): number => (seconds < from ? 0 : Math.min(1, (seconds - from) / rise) * Math.exp(-(seconds - from) / fall));
  return Math.min(1, 0.55 * beat(0, 0.05, 0.13) + 1.15 * beat(0.42, 0.06, 0.24));
}

export class Lightning {
  readonly #scene: Scene;
  readonly #mesh: Mesh;
  readonly #strength = uniform(0);
  readonly #from = uniform(new Vector3(0, 0, -1));
  readonly #added = new Color();
  /** Seconds since the last flash began. */
  #since = Infinity;
  #wait = 4;

  constructor(scene: Scene) {
    this.#scene = scene;
    const direction = positionWorld.sub(cameraPosition).normalize();
    const near = exp(direction.dot(this.#from).sub(1).mul(4.5));
    // Folds in the cloud, so that it does not look like a lamp behind a sheet.
    const folds = sin(direction.x.mul(9).add(sin(direction.y.mul(14)).mul(1.3))).mul(sin(direction.z.mul(11).add(direction.y.mul(8)))).mul(0.22).add(0.78);
    const material = new MeshBasicNodeMaterial({ name: 'Lightning', side: BackSide, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false });
    material.colorNode = vec4(vec3(COLOUR.r, COLOUR.g, COLOUR.b).mul(near.mul(0.85).add(0.15)).mul(folds).mul(smoothstep(-0.05, 0.05, direction.y)).mul(this.#strength), 1);
    this.#mesh = new Mesh(new IcosahedronGeometry(1, 3), material);
    this.#mesh.name = 'Lightning';
    this.#mesh.frustumCulled = false;
    // Right after the sky.
    this.#mesh.renderOrder = 1001;
    this.#mesh.visible = false;
    scene.add(this.#mesh);
  }

  /** Call it after the sky has set its light for this frame. `storm` is 0 to 1. */
  update(eye: Readonly<Vector3>, storm: number, dt: number): void {
    this.#since += dt;
    this.#wait -= dt * storm;
    if (this.#wait <= 0) {
      this.#since = 0;
      this.#wait = GAP.least + Math.random() * (GAP.most - GAP.least);
      const angle = Math.random() * Math.PI * 2;
      this.#from.value.set(Math.cos(angle), 0.35, Math.sin(angle)).normalize();
      lightning.count++;
      [lightning.x, lightning.z] = [Math.cos(angle), Math.sin(angle)];
    }
    const strength = pulse(this.#since) * BRIGHT;
    const mesh = this.#mesh;
    // In a storm it stays in the scene, or its shader would only be ready after the first flash.
    mesh.visible = storm > 0.3;
    mesh.position.copy(eye);
    mesh.scale.setScalar(strength > 0 ? 5000 : 0);
    this.#strength.value = strength;
    if (strength === 0) return;

    // The light of the sky on the streets, compared with what it is without the flash.
    const { layerColour, hazeAway, hazeSide, hazeSun } = skyUniforms;
    const dim = Math.max(0.004, layerColour.value.g);
    this.#scene.environmentIntensity *= 1 + Math.min(60, (strength * 0.35) / dim);
    this.#added.copy(COLOUR).multiplyScalar(strength * 0.25);
    for (const haze of [hazeAway, hazeSide, hazeSun]) haze.value.add(this.#added);
  }

  dispose(): void {
    this.#mesh.removeFromParent();
    this.#mesh.geometry.dispose();
    (this.#mesh.material as MeshBasicNodeMaterial).dispose();
  }
}
