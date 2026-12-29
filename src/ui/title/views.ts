/** What is behind the title screen: views of the city that take turns, each in another weather the next time. */
import type { Weather } from '../../engine/events.ts';

type Point = readonly [x: number, y: number, z: number];

export interface Pose {
  readonly eye: Point;
  readonly target: Point;
}

export interface Conditions {
  /** Of the game's clock. */
  readonly hours: number;
  readonly weather: Weather;
  /** What it turns to while one watches. */
  readonly then: Weather;
}

export interface View {
  readonly name: string;
  /** The camera drifts from one to the other. */
  readonly from: Pose;
  readonly to: Pose;
  /** Vertical, in degrees. */
  readonly fov: number;
  /** Where the player waits, out of the picture: the streets are solid and busy only around them. */
  readonly player: Point;
  readonly conditions: readonly Conditions[];
}

export const VIEWS: readonly View[] = [
  {
    name: 'rowdy-parade',
    from: { eye: [325, 4.5, 336], target: [333, 9, 280] },
    to: { eye: [325.6, 4.5, 331], target: [333.6, 9, 275] },
    fov: 55,
    player: [324, 3, 348],
    conditions: [
      { hours: 17, weather: 'brokenCloud', then: 'overcast' },
      { hours: 11, weather: 'overcast', then: 'heavyRain' },
      { hours: 9, weather: 'fog', then: 'brokenCloud' },
    ],
  },
  {
    name: 'market',
    from: { eye: [-15, 3.8, 106], target: [-46, 12, 131] },
    to: { eye: [-16, 3.8, 109], target: [-47, 12, 133] },
    fov: 62,
    player: [-9, 4, 108],
    conditions: [
      { hours: 20.5, weather: 'heavyRain', then: 'drizzle' },
      { hours: 9.5, weather: 'brokenCloud', then: 'clear' },
      { hours: 16.8, weather: 'overcast', then: 'drizzle' },
    ],
  },
  {
    name: 'transporter-bridge',
    from: { eye: [300, 8, 1060], target: [236, 32, 1225] },
    to: { eye: [290, 8, 1070], target: [226, 32, 1235] },
    fov: 60,
    player: [404, 4, 1038],
    conditions: [
      { hours: 16.9, weather: 'brokenCloud', then: 'clear' },
      { hours: 14, weather: 'storm', then: 'heavyRain' },
      { hours: 19.4, weather: 'clear', then: 'brokenCloud' },
    ],
  },
];

/** The turn after `turn`s: which view, and in which conditions. Every round has another weather for each place. */
export function turnOf(turn: number, first: number, views: readonly View[] = VIEWS): { view: View; conditions: Conditions } {
  const view = views[(first + turn) % views.length];
  const conditions = view?.conditions[Math.floor(turn / views.length) % view.conditions.length];
  if (!view || !conditions) throw new Error('A view needs conditions');
  return { view, conditions };
}
