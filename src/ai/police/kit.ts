/** What officers hold: a baton, a stun gun or a carbine. Simple shapes, because they are small and mostly far away. */
import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, Line, LineBasicNodeMaterial, Mesh, MeshStandardNodeMaterial, Object3D, Vector3 } from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Vec3 } from '../../engine/contracts.ts';
import type { PersonAnimator } from '../../engine/people.ts';
import { effects } from '../../engine/effects.ts';

export type Tool = 'baton' | 'stun' | 'rifle';

const HANDS = { baton: 'palm', stun: 'pistol', rifle: 'rifle' } as const;
const box = (wide: number, high: number, long: number, x: number, y: number, z: number): BufferGeometry => new BoxGeometry(wide, high, long).translate(x, y, z);
const tube = (radius: number, long: number, x: number, y: number, z: number): BufferGeometry => new CylinderGeometry(radius, radius, long, 8).rotateX(Math.PI / 2).translate(x, y, z);

interface Look {
  readonly shape: BufferGeometry;
  readonly material: MeshStandardNodeMaterial;
}

let looks: Readonly<Record<Tool, Look>> | undefined;
/** Barrels point along -z, and the hand is at the origin. */
function lookOf(tool: Tool): Look {
  looks ??= {
    // An extendable one: a thick grip, two tubes and a tip.
    baton: { shape: mergeGeometries([tube(0.016, 0.16, 0, 0, 0), tube(0.0105, 0.2, 0, 0, -0.18), tube(0.0075, 0.17, 0, 0, -0.36), tube(0.011, 0.02, 0, 0, -0.45)]), material: new MeshStandardNodeMaterial({ color: 0x0c0d0f, roughness: 0.38, metalness: 0.6 }) },
    // Bright yellow, so that nobody takes it for a gun.
    stun: { shape: mergeGeometries([box(0.034, 0.045, 0.17, 0, 0.035, -0.055), box(0.03, 0.105, 0.045, 0, -0.035, 0.012), box(0.037, 0.05, 0.035, 0, 0.035, -0.155)]), material: new MeshStandardNodeMaterial({ color: 0xd9b400, roughness: 0.55 }) },
    rifle: {
      shape: mergeGeometries([
        box(0.045, 0.07, 0.24, 0, 0.045, -0.06), box(0.034, 0.1, 0.045, 0, -0.035, 0.015), box(0.03, 0.17, 0.06, 0, -0.07, -0.12), box(0.05, 0.055, 0.2, 0, 0.05, -0.27),
        tube(0.009, 0.16, 0, 0.055, -0.44), tube(0.014, 0.045, 0, 0.055, -0.52), box(0.032, 0.035, 0.12, 0, 0.05, 0.12), box(0.034, 0.11, 0.05, 0, 0.02, 0.2), box(0.03, 0.045, 0.075, 0, 0.105, -0.07),
      ]),
      material: new MeshStandardNodeMaterial({ color: 0x15171a, roughness: 0.5, metalness: 0.35 }),
    },
  };
  return looks[tool];
}

const SPARK = 0.55;

export class Kit {
  readonly #animator: PersonAnimator;
  readonly #all = new Map<Tool, Mesh>();
  #tool: Tool | undefined;
  /** The wires of the stun gun, while they glow. */
  #wire: Line | undefined;
  #glows = 0;

  constructor(animator: PersonAnimator) {
    this.#animator = animator;
  }

  show(tool: Tool | undefined): void {
    if (tool === this.#tool) return;
    const old = this.#tool && this.#all.get(this.#tool);
    if (old) old.visible = false;
    this.#tool = tool;
    if (!tool) return;
    let mesh = this.#all.get(tool);
    if (!mesh) {
      const { shape, material } = lookOf(tool);
      mesh = new Mesh(shape, material);
      this.#animator.grip(HANDS[tool]).add(mesh);
      this.#all.set(tool, mesh);
    }
    mesh.visible = true;
  }

  /** Two wires fly to someone, and crackle if they hit. */
  crackle(from: Readonly<Vec3>, to: Readonly<Vec3>, hits: boolean): void {
    const mesh = this.#all.get('stun');
    if (!mesh) return;
    const scene = top(mesh);
    const wire = (this.#wire ??= new Line(new BufferGeometry(), new LineBasicNodeMaterial({ color: new Color(0.7, 0.85, 1.6), transparent: true })));
    const start = mesh.getWorldPosition(new Vector3());
    if (start.distanceToSquared(from) > 9) start.copy(from).setY(from.y + 1.4);
    const end = new Vector3().copy(to).setY(to.y + (hits ? 1.15 : 0.05));
    // It hangs through a little.
    wire.geometry.setFromPoints(Array.from({ length: 9 }, (_, i) => start.clone().lerp(end, i / 8).setY(start.y + (end.y - start.y) * (i / 8) - Math.sin((i / 8) * Math.PI) * 0.12)));
    wire.frustumCulled = false;
    scene.add(wire);
    this.#glows = SPARK;
    if (hits) effects.sparks(end, { x: 0, y: 1, z: 0 }, 8);
  }

  update(dt: number): void {
    if (this.#glows <= 0 || (this.#glows -= dt) > 0) return;
    this.#wire?.removeFromParent();
  }

  dispose(): void {
    for (const mesh of this.#all.values()) mesh.removeFromParent();
    this.#wire?.removeFromParent();
    this.#wire?.geometry.dispose();
  }
}

function top(object: Object3D): Object3D {
  let each = object;
  while (each.parent) each = each.parent;
  return each;
}
