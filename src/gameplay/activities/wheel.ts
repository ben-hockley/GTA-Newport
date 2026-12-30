import type { EntityId, World } from '../../engine/contracts.ts';
import { type Vehicle, vehicles } from '../../engine/vehicles.ts';

/** What the player sits in, if they drive it. */
export function drivenBy(world: World): Vehicle | undefined {
  const transform = world.get(world.player, 'transform');
  // Whoever sits in a vehicle has its transform.
  const vehicle = transform && 'entity' in transform ? vehicles.of(transform.entity as EntityId) : undefined;
  return vehicle?.occupants[0] === world.player ? vehicle : undefined;
}
