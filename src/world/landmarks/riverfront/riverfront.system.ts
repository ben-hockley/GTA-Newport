/** What moves by the river: match nights at Rodney Parade and boats on the tide. See docs/riverfront.md. */
import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshBasicNodeMaterial, Vector3 } from 'three/webgpu';
import type { System, World } from '../../../engine/contracts.ts';
import { type Lamp, lamps } from '../../../engine/lamps.ts';
import { SystemOrder, systems } from '../../../engine/registry.ts';
import places from '../../../../data/districts/riverfront/landmarks.json' with { type: 'json' };
import { waterState } from '../../water/state.ts';
import { loadTerrain } from '../../terrain/load.ts';
import { turnOf } from '../places.ts';
import { BridgeLooks } from '../transporter/looks.ts';
import { MatchCrowd } from './crowd.ts';
import { FLOODLIGHTS, spectators } from './ground.ts';
import { attendance, floodlit } from './match.ts';
import { Moorings } from './moorings.ts';

const SEED = 1877;
/** Nobody can make out the crowd from further away than this. */
const CROWD_SEEN = 480;

function standing(model: string): { at: Vector3; turn: number } {
  const place = places.find((each) => each.model === model);
  if (!place) throw new Error(`${model} stands nowhere`);
  const [x = 0, y = 0, z = 0] = place.at;
  return { at: new Vector3(x, y, z), turn: turnOf(place.faces) };
}

class Riverfront implements System {
  readonly #ground = new Group();
  readonly #floodlights: Lamp[] = [];
  readonly #glow = new MeshBasicNodeMaterial({ name: 'floodlight-glass', color: new Color(1, 0.98, 0.92).multiplyScalar(9) });
  #world: World | undefined;
  #crowd: MatchCrowd | undefined;
  #glass: Mesh | undefined;
  #looks: BridgeLooks | undefined;
  #moorings: Moorings | undefined;
  #unsubscribe: (() => void) | undefined;
  #share = 0;
  #seconds = 0;

  async init(world: World): Promise<void> {
    this.#world = world;
    const { at, turn } = standing('riverfront/pitch');
    this.#ground.name = 'rodney parade';
    this.#ground.position.copy(at);
    this.#ground.rotation.y = turn;
    this.#crowd = new MatchCrowd(spectators(SEED), SEED);
    this.#glass = new Mesh(glassOf(), this.#glow);
    this.#glass.name = 'floodlight glass';
    this.#ground.add(this.#crowd.object, this.#glass);
    this.#ground.updateMatrixWorld(true);
    world.scene.add(this.#ground);
    for (const { x, y, z, out } of FLOODLIGHTS) {
      const from = new Vector3(x + out * 0.3, y, z).applyMatrix4(this.#ground.matrixWorld);
      const aim = new Vector3(x + out * 40, 0, z * 0.75).applyMatrix4(this.#ground.matrixWorld).sub(from).normalize();
      this.#floodlights.push(lamps.add({ position: from.toArray(), direction: aim.toArray(), colour: '#f3f6ff', candela: 1150, range: 115, angle: 0.82, penumbra: 0.8, shadows: false }));
    }
    this.#unsubscribe = world.events.on('timeChanged', ({ day, hours }) => { this.#setTime(day, hours); });
    this.#setTime(0, 9.5);
    this.#looks = new BridgeLooks();
    this.#moorings = await Moorings.make(world.physics, (await loadTerrain()).near, this.#looks);
    world.scene.add(this.#moorings.object);
  }

  fixedUpdate(): void {
    this.#moorings?.fixedUpdate(waterState.level.value);
  }

  update(dt: number): void {
    if (!this.#world) return;
    this.#seconds += dt;
    const eye = this.#world.camera.camera.position;
    this.#moorings?.update(eye, waterState.level.value, this.#seconds);
    if (this.#crowd) this.#crowd.object.visible = this.#share > 0 && eye.distanceTo(this.#ground.position) < CROWD_SEEN;
  }

  dispose(): void {
    this.#unsubscribe?.();
    for (const lamp of this.#floodlights) lamps.remove(lamp);
    this.#moorings?.dispose();
    this.#looks?.dispose();
    this.#crowd?.dispose();
    this.#glass?.geometry.dispose();
    this.#glow.dispose();
    this.#ground.removeFromParent();
  }

  #setTime(day: number, hours: number): void {
    this.#share = attendance(day, hours);
    this.#crowd?.fill(this.#share);
    const lit = floodlit(day, hours);
    for (const lamp of this.#floodlights) lamp.on = lit;
    if (this.#glass) this.#glass.visible = lit;
  }
}

/** The lit fronts of the floodlights, just before the dull ones of the stands' models. */
function glassOf(): BufferGeometry {
  const [position, index]: [number[], number[]] = [[], []];
  for (const { x, y, z, out } of FLOODLIGHTS) {
    for (const row of [-0.44, 0.44]) {
      for (const along of [-1.5, -0.5, 0.5, 1.5]) {
        const first = position.length / 3;
        for (const [dz, dy] of [[-0.32, -0.26], [0.32, -0.26], [0.32, 0.26], [-0.32, 0.26]] as const) position.push(x + out * 0.02, y + row + dy, z + along + dz * -out);
        index.push(first, first + 1, first + 2, first, first + 2, first + 3);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(position), 3));
  geometry.setIndex(index);
  return geometry;
}

systems.register({ id: 'world/landmarks/riverfront', order: SystemOrder.world + 55, create: () => new Riverfront() });
