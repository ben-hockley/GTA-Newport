/**
 * One material for cloth, skin, hair and eyes, so that a whole person is one draw call. Two tints per
 * vertex colour the greyscale clothes, and carry the texture layer and the kind of surface.
 */
import {
  attribute,
  cameraPosition,
  dFdx,
  dFdy,
  diffuseColor,
  float,
  mix,
  modelWorldMatrixInverse,
  normalMap,
  normalView,
  normalViewGeometry,
  positionLocal,
  positionView,
  positionViewDirection,
  select,
  texture,
  uv,
  vec3,
  vec4,
} from 'three/tsl';
import { DoubleSide, MeshPhysicalNodeMaterial, type Node, type NodeBuilder, PhysicalLightingModel } from 'three/webgpu';
import { Kind } from './assemble.ts';
import type { CharacterTextures } from './textures.ts';

type Float = Node<'float'>;
type V3 = Node<'vec3'>;
type Direct = Parameters<PhysicalLightingModel['direct']>[0];

/** Light scatters furthest in red, so shade on skin starts red. */
const SCATTER = vec3(1, 0.32, 0.18);

/** The way strands run: down the texture. Three's own `bitangentViewFrame` has no types yet. */
function strandDirection(): V3 {
  const down = uv().y;
  const [across, along] = [dFdx(positionView), dFdy(positionView)];
  return along.cross(normalView).mul(dFdx(down)).add(normalView.cross(across).mul(dFdy(down))).normalize();
}

/** Adds light under the skin, and highlights that run across strands of hair. */
class PersonLightingModel extends PhysicalLightingModel {
  readonly #skin: Float;
  readonly #hair: Float;
  readonly #strand: Float;

  constructor(skin: Float, hair: Float, strand: Float) {
    super();
    this.#skin = skin;
    this.#hair = hair;
    this.#strand = strand;
  }

  override direct(input: Direct, builder: NodeBuilder): void {
    super.direct(input, builder);
    const lightDirection = input.lightDirection as V3;
    const lightColor = input.lightColor as V3;
    const { directDiffuse, directSpecular } = input.reflectedLight as unknown as Record<'directDiffuse' | 'directSpecular', V3>;

    const facing = normalViewGeometry.dot(lightDirection);
    const wrap = 0.45;
    const around = facing.add(wrap).div(1 + wrap).saturate();
    const under = around.mul(around).sub(facing.saturate()).max(0);
    directDiffuse.addAssign(lightColor.mul(diffuseColor.rgb).mul(SCATTER).mul(under).mul(this.#skin).mul(0.9 / Math.PI));

    // Kajiya and Kay's highlight, moved along each strand by its brightness so that it breaks up.
    const strand = strandDirection();
    const along = (shift: number): Float => {
      const tangent = strand.add(normalView.mul(this.#strand.sub(0.5).mul(0.7).add(shift))).normalize();
      const across = tangent.dot(lightDirection.add(positionViewDirection).normalize());
      return across.mul(across).oneMinus().max(0).sqrt();
    };
    const sheen = vec3(along(0.08).pow(90).mul(0.02)).add(diffuseColor.rgb.mul(along(-0.12).pow(26)).mul(0.14));
    const lit = facing.mul(0.5).add(0.5).saturate();
    directSpecular.addAssign(lightColor.mul(sheen).mul(lit).mul(this.#hair));
  }
}

class PersonMaterial extends MeshPhysicalNodeMaterial {
  model: () => PersonLightingModel = () => new PersonLightingModel(float(0), float(0), float(0.5));
  /** For `src/render/pipeline/velocity.ts`. */
  movedNode: V3 | undefined;

  override setupLightingModel(): PersonLightingModel {
    return this.model();
  }
}

export interface Surface {
  color: Node<'vec4'>;
  normal: V3;
  roughness: Float;
  shade: Float;
  kind: Float;
  strand: Float;
}

const is = (kind: Float, value: number): Float => select(kind.sub(value).abs().lessThan(0.5), float(1), float(0));

/** Metres. */
const SET_BACK = 0.022;

/** Reads the textures and tints. The far crowd's pictures use this too. */
export function personSurface(textures: CharacterTextures): Surface {
  const first = attribute<'vec4'>('tintA', 'vec4');
  const second = attribute<'vec4'>('tintB', 'vec4');
  const layer = first.a.mul(255).add(0.5).floor().toVarying('v_layer');
  const kind = second.a.mul(255).add(0.5).floor().toVarying('v_kind');
  const read = (map: keyof CharacterTextures): Node<'vec4'> => texture(textures[map], uv()).depth(layer.add(0.5).floor().toInt());

  const color = read('color');
  const normal = read('normal');
  const data = read('data');
  const [one, two] = [data.g, data.b];
  // Tints are stored as square roots, which keeps dark colours apart in a byte.
  const tint = first.rgb.mul(first.rgb).mul(one).add(second.rgb.mul(second.rgb).mul(two)).mul(2);
  const tinted = color.rgb.mul(tint.add(one.add(two).oneMinus().max(0)));
  return {
    // Only hair is cut out. Far away, the empty space around other pieces in the texture would open their seams.
    color: vec4(tinted, mix(float(1), color.a, is(kind, Kind.hair))),
    normal: vec3(normal.xy, normal.xy.mul(2).sub(1).lengthSq().oneMinus().max(0.01).sqrt().mul(0.5).add(0.5)),
    roughness: data.r,
    shade: normal.b,
    kind,
    strand: color.g,
  };
}

/** `crowd` is for a mesh of many people: where each vertex is in the world, and how far it has moved since the last frame. */
export function createPersonMaterial(textures: CharacterTextures, crowd?: { position: V3; moved: V3 }): MeshPhysicalNodeMaterial {
  const surface = personSurface(textures);
  const skin = is(surface.kind, Kind.skin);
  const hair = is(surface.kind, Kind.hair);
  const eye = is(surface.kind, Kind.eye);
  // Moves layers that lie under others away from the camera, straight along the line of sight, so that nothing on
  // screen moves.
  const camera = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz;
  const place = crowd ? crowd.position.toVar() : positionLocal;
  const setBack = attribute<'vec4'>('normal', 'vec4').w.mul(SET_BACK);
  // Hair cards and hems show their backs.
  const material = new PersonMaterial({ name: 'person', side: DoubleSide, alphaTest: 0.42 });
  material.model = () => new PersonLightingModel(skin, hair, surface.strand);
  material.positionNode = place.add(place.sub(camera).normalize().mul(setBack));
  if (crowd) material.movedNode = crowd.moved;
  material.colorNode = surface.color;
  material.normalNode = normalMap(vec3(surface.normal)).xyz;
  material.roughnessNode = mix(surface.roughness.max(0.05), 0.75, hair);
  material.metalnessNode = float(0);
  material.aoNode = surface.shade;
  // A wet eye reflects the most. Hair has its own highlights, so the smooth ones would look like plastic.
  material.specularIntensityNode = mix(mix(mix(float(0.6), 0.75, skin), 1, eye), 0.25, hair);
  return material;
}
