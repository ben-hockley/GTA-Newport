/** Where the cars for the taxi and the vigilante stand, for the map. */
import type { MapMarker, World } from '../../engine/contracts.ts';
import spawns from '../../../data/vehicle-spawns.json';

type Job = 'taxi' | 'vigilante';

/** In the middle of all cars of the model that have a place of their own. */
function stand(kind: Job, model: string, label: string, description: string): MapMarker {
  const cars = spawns.placed.filter((car) => car.model === model);
  const middle = (axis: number): number => cars.reduce((sum, { at }) => sum + (at[axis] ?? 0), 0) / cars.length;
  return { kind, label, description, position: { x: middle(0), y: middle(1), z: middle(2) } };
}

export const STANDS: Readonly<Record<Job, MapMarker>> = {
  taxi: stand('taxi', 'taxi', 'Taxi rank', 'Get into a taxi and hold Z to drive passengers for money. Any other taxi will do too.'),
  vigilante: stand('vigilante', 'police-car', 'Vigilante patrol car', 'Get into the police car and hold Z to chase criminals for money.'),
};

/** Puts one on the map. Returns what takes it off again. */
export function markStand(world: World, job: Job): () => void {
  const marker = world.createEntity();
  world.attach(marker, 'mapMarker', STANDS[job]);
  return () => { world.destroyEntity(marker); };
}
