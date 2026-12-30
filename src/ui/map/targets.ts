/** What the pause map can say something about: every landmark and every marker. */
import type { MapMarker, MapMarkerKind, Medal } from '../../engine/contracts.ts';
import { areaAt, type City } from './city.ts';
import { markerLabel, MEDALS, type MarkerKind } from './markers.ts';

export interface Target {
  readonly kind: MarkerKind;
  readonly name: string;
  readonly welsh: string | undefined;
  readonly description: string | undefined;
  /** Of an activity that has them. */
  readonly medal?: Medal | undefined;
  /** What it is and which part of the city it is in, such as "Weapon shop, City centre". Without the part if the name says it. Then the medal. */
  readonly about: string;
  readonly x: number;
  readonly z: number;
  /** Whether the player can choose it as the destination. Not if it may drive off. */
  readonly fixed: boolean;
  /** Whether x, z is a door, so that the way leads right up to it. Otherwise it is the middle of something large. */
  readonly door: boolean;
}

const MOVING: ReadonlySet<MapMarkerKind> = new Set<MapMarkerKind>(['objective', 'friend', 'enemy', 'police']);

export function targetsOf(landmarks: City['landmarks'], markers: readonly MapMarker[]): Target[] {
  const about = (kind: MarkerKind, name: string, x: number, z: number): string => {
    const area = areaAt(x, z)?.english;
    return area === undefined || name.toLowerCase().includes(area.toLowerCase()) ? markerLabel(kind) : `${markerLabel(kind)}, ${area}`;
  };
  return [
    ...landmarks.map(({ english, welsh, description, x, z }): Target => {
      return { kind: 'landmark', name: english, welsh, description, about: about('landmark', english, x, z), x, z, fixed: true, door: false };
    }),
    ...markers.map(({ kind, label, description, medal, position: { x, z } }): Target => {
      const fixed = !MOVING.has(kind);
      const what = fixed ? about(kind, label, x, z) : markerLabel(kind);
      return { kind, name: label, welsh: undefined, description, medal, about: medal ? `${what} · ${MEDALS[medal].label}` : what, x, z, fixed, door: fixed };
    }),
  ];
}

/** The closest one to x, z that is no more than `reach` metres away. */
export function closestTarget(targets: readonly Target[], x: number, z: number, reach: number): Target | undefined {
  let found: Target | undefined;
  let least = reach;
  for (const target of targets) {
    const away = Math.hypot(target.x - x, target.z - z);
    if (away > least) continue;
    least = away;
    found = target;
  }
  return found;
}
