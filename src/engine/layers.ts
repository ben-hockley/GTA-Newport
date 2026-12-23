/**
 * Physics collision groups. Give every collider `collisionGroups(...)` for its layer; a collider
 * without groups hits everything.
 *
 * Changing this file needs a pull request labelled `contract-change`. See AGENTS.md.
 */

/** One bit each. Rapier has room for 16. */
export const Layer = {
  /** Ground, roads, buildings and fixed props. */
  static: 1 << 0,
  vehicles: 1 << 1,
  /** Living characters: the player's and pedestrians' capsules. */
  characters: 1 << 2,
  ragdolls: 1 << 3,
  /** Thrown objects and slow projectiles. Bullets are ray casts: use `queryGroups`. */
  projectiles: 1 << 4,
  /** Sensors that notice characters and vehicles. */
  triggers: 1 << 5,
  /** The river, as a sensor. */
  water: 1 << 6,
} as const;

export type LayerName = keyof typeof Layer;

const ALL = 0xffff;

/** Pairs that touch. Each is listed once and works both ways, because Rapier needs both sides to agree. */
const PAIRS: readonly (readonly [LayerName, LayerName])[] = [
  ['static', 'vehicles'],
  ['static', 'characters'],
  ['static', 'ragdolls'],
  ['static', 'projectiles'],
  ['vehicles', 'vehicles'],
  ['vehicles', 'characters'],
  ['vehicles', 'ragdolls'],
  ['vehicles', 'projectiles'],
  ['vehicles', 'triggers'],
  ['vehicles', 'water'],
  ['characters', 'characters'],
  ['characters', 'projectiles'],
  ['characters', 'triggers'],
  ['characters', 'water'],
  ['ragdolls', 'ragdolls'],
  ['ragdolls', 'projectiles'],
  ['ragdolls', 'water'],
  ['projectiles', 'water'],
];

/** Rapier's format: what the collider is in the high 16 bits, what it touches in the low 16. */
function pack(membership: number, filter: number): number {
  return ((membership << 16) | filter) >>> 0;
}

/** For `ColliderDesc.setCollisionGroups`. */
export function collisionGroups(layer: LayerName): number {
  let filter = 0;
  for (const [a, b] of PAIRS) {
    if (a === layer) filter |= Layer[b];
    if (b === layer) filter |= Layer[a];
  }
  return pack(Layer[layer], filter);
}

/**
 * For the `filterGroups` of ray casts and shape casts: hits only the given layers. Work it out once
 * and keep it, rather than on every cast.
 */
export function queryGroups(...layers: LayerName[]): number {
  return pack(
    ALL,
    layers.reduce((filter, layer) => filter | Layer[layer], 0),
  );
}
