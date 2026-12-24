import { dot, exp, float, normalWorldGeometry, positionWorld, sign, step, vec3 } from 'three/tsl';
import { type Material, MeshBasicNodeMaterial, MeshStandardNodeMaterial, type Node, type Texture } from 'three/webgpu';
import { baseColour } from '../../buildings/looks.ts';
import { hex } from '../../buildings/colour.ts';
import { storedTint } from '../../buildings/glass.ts';
import type { MaterialName } from '../../../engine/materials.ts';
import { Looks } from '../centre/looks.ts';
import type { Drawn } from '../centre/slots.ts';
import { AT, TOWER } from './frame.ts';
import { createFarLattice, createSheets } from './lattice.ts';
import { createLineMaterial } from './lines.ts';

const STEEL = hex('#74858f');

/**
 * Floodlights in the grass on the land side of each leg. They reach too far for real lamps, so the steel works out their
 * light by itself. `flat` is for sheets, which have no sides that could face a lamp.
 */
function floodlight(dark: Node<'float'>, flat: boolean): Node<'vec3'> {
  const at = positionWorld.sub(vec3(...AT));
  const lamp = vec3(sign(at.x).mul(TOWER + 16), 0.5, sign(at.z).mul(27));
  const line = lamp.sub(at);
  const away = line.length();
  const facing = flat ? float(0.4) : dot(normalWorldGeometry, line.div(away)).max(0).add(0.12);
  // Two beams: one that climbs the tower, and a narrow one along the boom.
  const reach = exp(away.div(-46)).mul(2.1).add(exp(at.y.sub(53).abs().div(-4)).mul(0.22));
  const inside = float(1).sub(at.z.abs().sub(14).div(4).clamp(0, 1)).mul(at.y.sub(1).div(3).clamp(0, 1));
  // The gondola and what stands on the landings have lamps of their own.
  const steel = step(at.x.abs().sub(TOWER).abs(), 9).mul(step(7.3, at.z.abs()).max(step(12, at.y))).max(step(40, at.y));
  return vec3(1, 0.74, 0.46).mul(reach).mul(facing).mul(inside).mul(steel).mul(dark).mul(0.5);
}

/** The bridge's materials. Most are the centre's, and share the buildings' textures. */
export class BridgeLooks {
  readonly lines = createLineMaterial();
  readonly sheets = createSheets({ 'lattice-mesh': hex('#8c979b'), 'lattice-bars': hex('#2b6aa0'), 'lattice-grate': hex('#596368') });
  readonly far: Material;
  /** Draws nothing itself, but still casts a shadow. */
  readonly unseen = new MeshBasicNodeMaterial({ name: 'transporter-shadow', colorWrite: false, depthWrite: false });
  readonly #centre = new Looks();
  readonly #lit = new Map<string, Promise<Material>>();
  readonly #light = floodlight(this.#centre.dark, false);
  readonly #picture: Texture;

  constructor() {
    const colour = vec3(...STEEL);
    const { material, picture } = createFarLattice(colour, colour.mul(floodlight(this.#centre.dark, true)));
    this.far = material;
    this.#picture = picture;
  }

  /** 0 by day, 1 at night. */
  set dark(value: number) {
    this.#centre.dark.value = value;
  }

  get(look: Drawn): Promise<Material> {
    if (look.kind !== 'building') return this.#centre.get(look);
    const made = this.#lit.get(look.name) ?? this.#flood(look, look.name);
    this.#lit.set(look.name, made);
    return made;
  }

  /** A copy that the floodlights reach. */
  async #flood(look: Drawn, name: MaterialName): Promise<Material> {
    const copy = new MeshStandardNodeMaterial().copy(await this.#centre.get(look));
    copy.name = `transporter-${name}`;
    copy.emissiveNode = storedTint().mul(vec3(...baseColour(name))).mul(this.#light);
    return copy;
  }

  dispose(): void {
    for (const material of [this.lines, this.sheets, this.far, this.unseen]) material.dispose();
    for (const made of this.#lit.values()) made.then((material) => { material.dispose(); }, () => undefined);
    this.#picture.dispose();
    this.#centre.dispose();
  }
}
