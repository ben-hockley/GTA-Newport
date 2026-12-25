/** The police helicopter: it circles over the player, keeps them in its searchlight and tells everyone where they are. */
import RAPIER, { type RigidBody, type World as PhysicsWorld } from '@dimforge/rapier3d-compat';
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshBasicNodeMaterial, MeshStandardNodeMaterial, PlaneGeometry, Quaternion, Shape, SphereGeometry, TorusGeometry, Vector2, Vector3,
} from 'three/webgpu';
import { abs, cameraPosition, distance, dot, normalView, positionGeometry, positionViewDirection, positionWorld, smoothstep } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Damageable, DamageHit, EntityId, Vec3, World } from '../../engine/contracts.ts';
import { effects, type Plume } from '../../engine/effects.ts';
import { type Lamp, lamps } from '../../engine/lamps.ts';
import { collisionGroups, queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import { type Officer as Duty, police } from '../../engine/police.ts';
import { perception } from '../perception/perception.ts';
import type { Intel } from './intel.ts';
import { letter } from './lettering.ts';

/** Metres above the ground, metres round the player, and m/s. */
const [HIGH, ROUND, TOP] = [44, 38, 34];
/** Metres at which it comes into the world. */
const FROM = 620;
/** Metres that those on board see. The roofs hide a lot. */
const RANGE = 150;
const HEALTH = 900;
const WALLS = queryGroups('static');
const BEAM = { candela: 2600, angle: 0.085, range: 120 } as const;
const DOWN = { x: 0, y: -1, z: 0 };
const UP = new Vector3(0, 1, 0);

const [goal, wish, way] = [new Vector3(), new Vector3(), new Vector3()];
const [lean, face] = [new Quaternion(), new Quaternion()];
const hit = new CastHit();

const plain = (shape: BufferGeometry): BufferGeometry => {
  const made = shape.index ? shape.toNonIndexed() : shape;
  made.deleteAttribute('uv');
  return made;
};
const coloured = (shape: BufferGeometry, { r, g, b }: Color): BufferGeometry =>
  shape.setAttribute('color', new BufferAttribute(Float32Array.from({ length: (shape.attributes.position?.count ?? 0) * 3 }, (_, i) => [r, g, b][i % 3] ?? 0), 3));
const box = (wide: number, high: number, long: number, x: number, y: number, z: number): BufferGeometry => plain(new BoxGeometry(wide, high, long).translate(x, y, z));
const pipe = (radius: number, from: Vector3, to: Vector3): BufferGeometry => {
  const along = to.clone().sub(from);
  const shape = new CylinderGeometry(radius, radius, along.length(), 8);
  return plain(shape.applyQuaternion(new Quaternion().setFromUnitVectors(UP, along.clone().normalize())).translate(...from.clone().add(to).divideScalar(2).toArray()));
};
/** A fin, drawn from the side: z and y. */
function fin(points: readonly (readonly [z: number, y: number])[], thick: number): BufferGeometry {
  const shape = new Shape(points.map(([z, y]) => new Vector2(-z, y)));
  return plain(new ExtrudeGeometry(shape, { depth: thick, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }).translate(0, 0, -thick / 2).rotateY(Math.PI / 2));
}

/** A piece of the cabin's side, a finger's width outside of it, with a picture on it. */
function patch(outline: readonly (readonly [radius: number, along: number])[], side: number): BufferGeometry {
  const [front, back, low, high] = [-1.05, 1.35, -0.06, 0.3];
  const shape = new PlaneGeometry(1, 1, 16, 4).toNonIndexed();
  const { position, uv } = shape.attributes;
  if (!position || !uv) return shape;
  for (let i = 0; i < position.count; i++) {
    const [u, v] = [uv.getX(i), uv.getY(i)];
    // Read from the front to the back on its left, and the other way round on its right.
    const along = side < 0 ? front + (back - front) * u : back + (front - back) * u;
    const after = Math.max(1, outline.findIndex(([, z]) => z >= along));
    const [[r0, z0], [r1, z1]] = [outline[after - 1] ?? [1, 0], outline[after] ?? [1, 1]];
    const radius = r0 + ((r1 - r0) * (along - z0)) / (z1 - z0) + 0.012;
    const angle = low + (high - low) * v;
    position.setXYZ(i, side * Math.cos(angle) * radius * 0.86, 1.55 + Math.sin(angle) * radius * 0.94, along);
  }
  shape.computeVertexNormals();
  return shape;
}

/** About 10 m long, and it faces -z. An invented type, a little like the ones that the police fly. */
function build(): { object: Group; rotor: Group; tail: Group; lens: Mesh; beacon: Mesh } {
  const object = new Group();
  // One mesh for all that is painted, because each costs a draw call for the picture and one for every shadow.
  const paint = new MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.15 });
  const glass = new MeshStandardNodeMaterial({ color: 0x0a0f14, roughness: 0.06, metalness: 0.5 });

  // The cabin: a drop, wider than it is high, that runs out into the boom.
  const outline: readonly (readonly [radius: number, along: number])[] = [[0, -2.72], [0.4, -2.62], [0.72, -2.3], [0.93, -1.75], [1.02, -1.05], [1.03, -0.2], [0.97, 0.7], [0.76, 1.5], [0.46, 2.15], [0.27, 2.7]];
  const drop = (from: number, to: number, grow: number): BufferGeometry =>
    plain(new LatheGeometry(outline.slice(from, to).map(([radius, along]) => new Vector2(radius * grow, along)), 28).rotateX(Math.PI / 2).scale(0.86, 0.94, 1).translate(0, 1.55, 0));
  const hull = mergeGeometries([
    drop(3, 10, 1),
    plain(new CylinderGeometry(0.13, 0.25, 4.3, 14).rotateX(Math.PI / 2).translate(0, 1.72, 4.7)),
    // Under the rotor sits the engine.
    plain(new SphereGeometry(1, 20, 12).scale(0.52, 0.36, 1.45).translate(0, 2.55, 0.35)),
  ]);
  const nose = drop(0, 5, 1.012);
  const trim = mergeGeometries([
    fin([[6.15, 1.6], [7.2, 3.05], [7.62, 3.05], [7.25, 1.75], [7.4, 0.95], [7.1, 0.95], [6.6, 1.55]], 0.09),
    box(2.1, 0.05, 0.42, 0, 1.78, 5.9), box(0.04, 0.5, 0.5, 1.05, 1.86, 5.9), box(0.04, 0.5, 0.5, -1.05, 1.86, 5.9),
    plain(new CylinderGeometry(0.262, 0.268, 0.5, 14).rotateX(Math.PI / 2).translate(0, 1.72, 3.0)),
  ]);
  const skids: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    skids.push(pipe(0.045, new Vector3(side * 1.02, 0.06, -1.75), new Vector3(side * 1.02, 0.06, 1.5)), pipe(0.045, new Vector3(side * 1.02, 0.06, -1.75), new Vector3(side * 1.0, 0.3, -2.15)));
    for (const z of [-1, 0.85]) skids.push(pipe(0.036, new Vector3(side * 0.5, 0.75, z), new Vector3(side * 1.02, 0.06, z)));
  }
  skids.push(pipe(0.07, new Vector3(0, 2.7, 0.1), new Vector3(0, 3.14, 0.1)), plain(new SphereGeometry(0.2, 12, 8).translate(0.42, 0.62, -1.75)), plain(new CylinderGeometry(0.19, 0.17, 0.36, 14).rotateX(1.1).translate(-0.42, 0.62, -1.6)));
  // White stripes with a chequered band, as on the cars.
  const band: BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) for (const side of [-1, 1]) band.push(box(0.012, 0.13, 0.16, side * 0.252 * (1 - i * 0.022), 1.72 + (i % 2 === 0 ? 0.065 : -0.065), 3.45 + i * 0.16));
  const painted = mergeGeometries([coloured(hull, new Color(0x0d1a33)), coloured(trim, new Color(0xe2b400)), coloured(mergeGeometries(skids), new Color(0x24272b)), coloured(mergeGeometries(band), new Color(0xe9edf2))]);
  for (const [shape, material] of [[painted, paint], [nose, glass]] as const) {
    const mesh = new Mesh(shape, material);
    mesh.castShadow = mesh.receiveShadow = true;
    object.add(mesh);
  }

  // Along the cabin, and round it with its skin.
  const words = letter({ lines: ['HEDDLU  POLICE'], wide: 1024, high: 160, ink: '#eef0f2' });
  if (words) {
    const skin = new MeshStandardNodeMaterial({ map: words, transparent: true, roughness: 0.4, depthWrite: false });
    object.add(new Mesh(mergeGeometries([1, -1].map((side) => patch(outline, side))), skin));
  }
  // Red on the left, green on the right and white at the tail, as on every aircraft.
  const small = ([[[6, 0.2, 0.1], -1.08, 1.86, 5.65], [[0.1, 5, 0.6], 1.08, 1.86, 5.65], [[5, 5, 5], 0, 3.12, 7.62]] as const)
    .map(([colour, x, y, z]) => coloured(plain(new SphereGeometry(0.045, 8, 6).translate(x, y, z)), new Color(...colour)));
  object.add(new Mesh(mergeGeometries(small), new MeshBasicNodeMaterial({ vertexColors: true })));

  const blur = new MeshBasicNodeMaterial({ color: 0x0b0c0e, transparent: true, opacity: 0.13, depthWrite: false, side: DoubleSide });
  const blade = new MeshStandardNodeMaterial({ color: 0x141619, roughness: 0.6 });
  const rotor = new Group();
  rotor.position.set(0, 3.17, 0.1);
  rotor.add(new Mesh(plain(new CircleGeometry(4.9, 40).rotateX(-Math.PI / 2)), blur));
  rotor.add(new Mesh(mergeGeometries([0, 1, 2, 3].map((i) => box(4.75, 0.03, 0.22, 2.45, 0, 0).rotateY((i * Math.PI) / 2)).concat(plain(new CylinderGeometry(0.2, 0.24, 0.16, 12)))), blade));
  const tail = new Group();
  tail.position.set(0.16, 2.2, 7.05);
  tail.add(new Mesh(plain(new CircleGeometry(0.72, 24).rotateY(Math.PI / 2)), blur));
  tail.add(new Mesh(mergeGeometries([box(0.03, 1.4, 0.1, 0, 0, 0), box(0.03, 0.1, 1.4, 0, 0, 0), plain(new TorusGeometry(0.76, 0.035, 6, 28).rotateY(Math.PI / 2))]), blade));
  const lens = new Mesh(new CircleGeometry(0.16, 16), new MeshBasicNodeMaterial({ color: new Color(6, 6.2, 6.6) }));
  lens.position.set(-0.42, 0.5, -1.8);
  const beacon = new Mesh(new SphereGeometry(0.07, 8, 6).translate(0, 0.68, 0.4), new MeshBasicNodeMaterial({ color: new Color(8, 0.3, 0.2) }));
  object.add(rotor, tail, lens, beacon);
  return { object, rotor, tail, lens, beacon };
}

/** The light in the haze: soft at the sides, gone before the ground, and never seen by whoever stands in it. */
function haze(): MeshBasicNodeMaterial {
  const material = new MeshBasicNodeMaterial({ color: new Color(0.55, 0.62, 0.75), transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false });
  const faces = abs(dot(normalView, positionViewDirection));
  const near = smoothstep(9, 48, distance(cameraPosition, positionWorld));
  material.opacityNode = faces.pow(1.6).mul(positionGeometry.y.add(1).pow(1.3)).mul(near).mul(0.17);
  return material;
}

export class Helicopter implements Duty, Damageable {
  readonly entity: EntityId;
  readonly onFoot = false;
  readonly position = new Vector3();
  readonly velocity = new Vector3();
  readonly maxHealth = HEALTH;
  health = HEALTH;
  /** On the ground in pieces, or far away and no longer needed. */
  done = false;
  readonly #world: World;
  readonly #parts = build();
  readonly #body: RigidBody;
  readonly #lamp: Lamp;
  readonly #cone: Mesh;
  readonly #leave: () => void;
  readonly #before = new Vector3();
  readonly #target = new Vector3();
  readonly #turn = new Quaternion();
  readonly #was = new Quaternion();
  /** Where its light falls, which follows the player with a delay. */
  readonly #lit = new Vector3();
  #angle: number;
  #yaw = 0;
  #floor = 0;
  #steps = 0;
  #spins = 0;
  #smoke: Plume | undefined;
  #dark = 0;
  #seconds = 0;

  constructor(world: World, physics: PhysicsWorld, intel: Intel, from: number, stage: { add(object: Group | Mesh): unknown }) {
    this.#world = world;
    this.entity = world.createEntity();
    const { truth } = intel;
    this.position.set(truth.x + Math.cos(from) * FROM, truth.y + HIGH + 30, truth.z + Math.sin(from) * FROM);
    this.#before.copy(this.position);
    this.#angle = from;
    this.#floor = truth.y;
    this.#lit.copy(truth);
    this.#yaw = Math.atan2(-(truth.x - this.position.x), -(truth.z - this.position.z));
    this.#body = physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(this.position.x, this.position.y, this.position.z));
    this.#body.userData = { entity: this.entity };
    physics.createCollider(RAPIER.ColliderDesc.capsule(1.6, 1).setRotation(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2)).setTranslation(0, 1.6, -0.2).setCollisionGroups(collisionGroups('vehicles')), this.#body);
    physics.createCollider(RAPIER.ColliderDesc.cuboid(0.22, 0.25, 2.3).setTranslation(0, 1.75, 4.8).setCollisionGroups(collisionGroups('vehicles')), this.#body);
    this.#lamp = lamps.add({ position: [0, 0, 0], colour: '#eef3ff', candela: BEAM.candela, range: BEAM.range, angle: BEAM.angle, penumbra: 0.25, shadows: true });
    const shape = new ConeGeometry(Math.tan(BEAM.angle), 1, 40, 8, true).translate(0, -0.5, 0);
    this.#cone = new Mesh(shape, haze());
    this.#cone.frustumCulled = false;
    stage.add(this.#parts.object);
    stage.add(this.#cone);
    world.attach(this.entity, 'damageable', this);
    world.attach(this.entity, 'mapMarker', { kind: 'police', label: 'Police helicopter', position: this.position });
    this.#leave = police.join(this);
    this.#pose();
  }

  get awake(): boolean {
    return this.health > 0;
  }

  sees(place: Readonly<Vec3>): boolean {
    if (this.position.distanceTo(place) > Math.min(RANGE, perception.range * 2.5)) return false;
    // From below the hull, so that it does not look through itself.
    return perception.clear(way.copy(this.position), place);
  }

  applyDamage(blow: Readonly<DamageHit>): void {
    if (this.health <= 0 || blow.amount <= 0) return;
    const lost = Math.min(this.health, blow.amount);
    this.health -= lost;
    this.#world.events.emit('damage', { target: this.entity, hit: blow, healthLost: lost });
    if (this.health > 0) return;
    this.#lamp.on = false;
    this.#smoke = effects.plume(this.position);
    Object.assign(this.#smoke, { smoke: 1, shade: 0.95, flames: 0.7, size: 1.2 });
    this.#world.events.emit('death', { entity: this.entity, killer: blow.source, cause: blow.type, position: this.position });
  }

  /** In every fixed step. `stays` is false when it is not needed any more. */
  step(dt: number, intel: Intel, stays: boolean, dark: number): void {
    this.#before.copy(this.position);
    this.#was.copy(this.#turn);
    this.#dark = dark;
    this.#seconds += dt;
    if (this.health <= 0) {
      this.#fall(dt);
      return;
    }
    const { here } = intel;
    if (stays) {
      this.#angle += (dt * 13) / ROUND;
      goal.set(here.x + intel.velocity.x * 0.8 + Math.cos(this.#angle) * ROUND, 0, here.z + intel.velocity.z * 0.8 + Math.sin(this.#angle) * ROUND);
      // Wider while it searches.
      if (intel.unseen > 5) goal.set(intel.centre.x + Math.cos(this.#angle * 0.6) * intel.radius * 0.45, 0, intel.centre.z + Math.sin(this.#angle * 0.6) * intel.radius * 0.45);
    } else {
      goal.copy(this.position).addScaledVector(way.set(-Math.sin(this.#yaw), 0, -Math.cos(this.#yaw)), 200);
      if (Math.hypot(this.position.x - intel.truth.x, this.position.z - intel.truth.z) > FROM) this.done = true;
    }
    if (this.#steps++ % 15 === 0 && castRay(this.#world.physics, way.set(this.position.x, this.position.y - 3, this.position.z), DOWN, 260, WALLS, hit)) this.#floor += (Math.max(hit.point.y, here.y - 4) - this.#floor) * 0.35;
    wish.copy(goal).sub(this.position).setY(0);
    const far = wish.length();
    wish.multiplyScalar(Math.min(TOP, far * 0.7) / (far || 1));
    wish.y = Math.max(-6, Math.min(8, (this.#floor + (stays ? HIGH : HIGH + 40) - this.position.y) * 0.5));
    // It is heavy.
    way.copy(wish).sub(this.velocity);
    const push = way.length();
    if (push > 0) this.velocity.addScaledVector(way, Math.min(1, (7 * dt) / push));
    this.position.addScaledVector(this.velocity, dt);
    // Flies where it looks, and once it is there it looks at the player.
    const looks = far > 90 || !stays ? Math.atan2(-this.velocity.x, -this.velocity.z) : Math.atan2(-(here.x - this.position.x), -(here.z - this.position.z)) + 0.5;
    let left = (looks - this.#yaw) % (Math.PI * 2);
    if (left > Math.PI) left -= Math.PI * 2;
    if (left < -Math.PI) left += Math.PI * 2;
    this.#yaw += Math.sign(left) * Math.min(Math.abs(left), 1.1 * dt);
    this.#pose();
    if (stays) this.#target.copy(intel.unseen < 3 ? here : goal.set(intel.centre.x + Math.sin(this.#seconds * 0.55) * 24, intel.centre.y, intel.centre.z + Math.cos(this.#seconds * 0.38) * 24));
    this.#lit.lerp(this.#target, Math.min(1, dt * 3.2));
    this.#lamp.on = stays;
  }

  /** Leans into where it flies. */
  #pose(): void {
    const [sin, cos] = [Math.sin(this.#yaw), Math.cos(this.#yaw)];
    const ahead = -this.velocity.x * sin - this.velocity.z * cos;
    const right = this.velocity.x * cos - this.velocity.z * sin;
    lean.setFromAxisAngle(way.set(1, 0, 0), -ahead * 0.0085).multiply(face.setFromAxisAngle(way.set(0, 0, 1), -right * 0.014));
    this.#turn.setFromAxisAngle(UP, this.#yaw).multiply(lean);
    this.#body.setNextKinematicTranslation(this.position);
    this.#body.setNextKinematicRotation(this.#turn);
  }

  #fall(dt: number): void {
    this.#spins = Math.min(4.5, this.#spins + dt * 2);
    this.velocity.y = Math.max(-26, this.velocity.y - 7 * dt);
    this.velocity.x *= 1 - dt * 0.2;
    this.velocity.z *= 1 - dt * 0.2;
    this.#yaw += this.#spins * dt;
    way.copy(this.velocity);
    const fast = way.length() || 1;
    const lands = castRay(this.#world.physics, this.position, way.divideScalar(fast), fast * dt + 0.8, WALLS, hit);
    this.position.addScaledVector(this.velocity, dt);
    this.#pose();
    if (this.#smoke) {
      Object.assign(this.#smoke.position, { x: this.position.x, y: this.position.y + 2, z: this.position.z });
      Object.assign(this.#smoke.velocity, { x: this.velocity.x, y: this.velocity.y, z: this.velocity.z });
    }
    if (!lands && this.position.y > -30) return;
    this.#world.events.emit('explosion', { position: this.position, radius: 9, damage: 160, source: null });
    effects.debris('metal', this.position, { x: 0, y: 7, z: 0 }, 26, 3);
    this.done = true;
  }

  /** Once a frame. */
  update(dt: number, alpha: number): void {
    const { object, rotor, tail, lens, beacon } = this.#parts;
    object.position.lerpVectors(this.#before, this.position, alpha);
    object.quaternion.slerpQuaternions(this.#was, this.#turn, alpha);
    rotor.rotation.y += dt * 31;
    tail.rotation.x += dt * 47;
    beacon.visible = this.#seconds % 1.1 < 0.12;
    lens.getWorldPosition(way);
    const lit = this.#lamp.on;
    const { position, direction } = this.#lamp;
    position.copy(way);
    direction.copy(this.#lit).sub(way);
    const far = direction.length() || 1;
    direction.divideScalar(far);
    lens.quaternion.copy(object.quaternion).invert().multiply(face.setFromUnitVectors(BACK, direction));
    lens.visible = lit;
    this.#cone.visible = lit && this.#dark > 0.25;
    this.#cone.position.copy(way);
    this.#cone.quaternion.setFromUnitVectors(DOWNWARDS, direction);
    this.#cone.scale.setScalar(far);
  }

  dispose(): void {
    this.#leave();
    this.#smoke?.stop();
    lamps.remove(this.#lamp);
    this.#world.physics.removeRigidBody(this.#body);
    this.#parts.object.traverse((part) => { if (part instanceof Mesh) (part.geometry as BufferGeometry).dispose(); });
    this.#parts.object.removeFromParent();
    this.#cone.geometry.dispose();
    this.#cone.removeFromParent();
    this.#world.destroyEntity(this.entity);
  }
}

const BACK = new Vector3(0, 0, 1);
const DOWNWARDS = new Vector3(0, -1, 0);
