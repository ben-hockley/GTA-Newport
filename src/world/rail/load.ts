import type { ProfileSample } from '../roads/line.ts';
import stationFile from '../../../data/districts/station/platforms.json';
import { Railway } from './line.ts';

export function railwayOf(profiles: { readonly lines: readonly { readonly id?: string; readonly samples: readonly ProfileSample[] }[] }): Railway {
  const line = profiles.lines.find(({ id }) => id === 'main-line');
  if (!line) throw new Error('data/terrain/profiles.json has no main line');
  return new Railway(line.samples, stationFile);
}

let railway: Promise<Railway> | undefined;

/** The main line. Worked out once, however often it is asked for. */
export function loadRailway(): Promise<Railway> {
  railway ??= import('../../../data/terrain/profiles.json').then(({ default: profiles }) => railwayOf(profiles));
  return railway;
}
