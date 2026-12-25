/** Draws the city on a 2D canvas. Used by the minimap and the pause map. */
import { bounds } from '../../../tools/map/geometry.ts';
import { city, type Point, type Roundabout, type Street } from './city.ts';

/** Colours that stay apart for all common kinds of colour blindness, after Okabe and Ito. */
export const COLOURS = {
  land: '#2c3335',
  outside: '#1b2022',
  water: '#4f7186',
  bank: '#7f8f92',
  casing: '#171b1d',
  rail: '#8d969a',
  motorway: '#f3f0e6',
  main: '#d9d8d0',
  street: '#a9aeac',
  pedestrian: '#737c7d',
  route: '#f0a30a',
  text: '#f6f4ec',
  outline: '#11161a',
} as const;

const STREET_COLOURS: Readonly<Record<Street['class'], string>> = {
  motorway: COLOURS.motorway,
  trunk: COLOURS.motorway,
  primary: COLOURS.main,
  secondary: COLOURS.main,
  residential: COLOURS.street,
  service: COLOURS.street,
  pedestrian: COLOURS.pedestrian,
};

/** The part of the world to draw, in metres. */
export interface Extent {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export function trace(points: readonly Point[], closed = false): Path2D {
  const path = new Path2D();
  for (const [x, z] of points) path.lineTo(x, z);
  if (closed) path.closePath();
  return path;
}

interface Shapes {
  readonly land: Path2D;
  readonly water: Path2D;
  readonly docks: readonly Path2D[];
  readonly banks: readonly Path2D[];
  readonly rail: readonly Path2D[];
  readonly streets: ReadonlyMap<Street, Path2D>;
}

let made: Shapes | undefined;

/** Made on first use, because there is no Path2D outside a browser. */
function shapes(): Shapes {
  made ??= {
    land: city.areas.reduce((all, { border }) => {
      all.addPath(trace(border, true));
      return all;
    }, new Path2D()),
    water: trace(city.water, true),
    docks: city.docks.map((dock) => trace(dock, true)),
    banks: city.banks.map((bank) => trace(bank)),
    rail: city.rail.map((line) => trace(line)),
    streets: new Map(city.streets.map((street) => [street, trace(street.points)])),
  };
  return made;
}

const SOLID: number[] = [];

/**
 * Draws everything but markers and names. The context must already turn metres into pixels, with
 * `scale` pixels to the metre. Streets are as wide as they are in the world, but never hair-thin.
 */
export function paintCity(context: CanvasRenderingContext2D, extent: Extent, scale: number): void {
  const { land, water, docks, banks, rail, streets } = shapes();
  const pixel = 1 / scale;
  context.save();
  context.beginPath();
  context.rect(bounds.minX, bounds.minZ, bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ);
  context.clip();
  context.lineJoin = 'round';
  context.lineCap = 'butt';
  context.fillStyle = COLOURS.land;
  context.fill(land);
  context.fillStyle = COLOURS.water;
  context.fill(water);
  for (const dock of docks) context.fill(dock);
  context.strokeStyle = COLOURS.bank;
  context.lineWidth = Math.max(1.5, pixel);
  for (const bank of banks) context.stroke(bank);
  for (const dock of docks) context.stroke(dock);

  const paintStreets = (overRail: boolean): void => {
    let start = 0;
    const list = city.streets;
    // Streets of one level together, all their edges first, so that junctions look joined.
    while (start < list.length) {
      const first = list[start];
      if (!first) break;
      let end = start;
      while (sameLevel(list[end], first)) end++;
      for (const casing of [true, false]) {
        for (let i = start; i < end; i++) {
          const street = list[i];
          const path = street && streets.get(street);
          if (!street || !path || street.overRail !== overRail || !overlaps(street, extent)) continue;
          paintStreet(context, street, path, casing, pixel);
        }
      }
      start = end;
    }
    context.setLineDash(SOLID);
    context.lineCap = 'butt';
    context.globalAlpha = 1;
  };

  paintStreets(false);
  for (const roundabout of city.roundabouts) paintRoundabout(context, roundabout, pixel);
  for (const line of rail) {
    context.strokeStyle = COLOURS.casing;
    context.lineWidth = Math.max(9, 4 * pixel);
    context.stroke(line);
    context.strokeStyle = COLOURS.rail;
    context.lineWidth = Math.max(4, 2 * pixel);
    const dash = Math.max(10, 5 * pixel);
    context.setLineDash([dash, dash]);
    context.stroke(line);
    context.setLineDash(SOLID);
  }
  paintStreets(true);
  context.restore();
}

function sameLevel(street: Street | undefined, other: Street): boolean {
  return street?.level === other.level && street.tunnel === other.tunnel;
}

function overlaps(street: Street, extent: Extent): boolean {
  return (
    street.minX < extent.maxX &&
    street.maxX > extent.minX &&
    street.minZ < extent.maxZ &&
    street.maxZ > extent.minZ
  );
}

function paintStreet(
  context: CanvasRenderingContext2D,
  street: Street,
  path: Path2D,
  casing: boolean,
  pixel: number,
): void {
  const width = Math.max(street.width, (street.class === 'pedestrian' ? 1.5 : 2.2) * pixel);
  context.globalAlpha = street.tunnel ? 0.45 : 1;
  if (street.tunnel) context.setLineDash([12, 8]);
  else if (street.class === 'pedestrian' && !casing) context.setLineDash([5, 3]);
  else context.setLineDash(SOLID);
  context.strokeStyle = casing ? COLOURS.casing : STREET_COLOURS[street.class];
  // Rounded ends close the gap between two streets that meet at an angle.
  context.lineCap = casing || street.tunnel || street.class === 'pedestrian' ? 'butt' : 'round';
  context.lineWidth = casing ? width + 2 * Math.max(1, pixel) : width;
  context.stroke(path);
}

function paintRoundabout(context: CanvasRenderingContext2D, { x, z, radius, island, class: kind }: Roundabout, pixel: number): void {
  const disc = (size: number, colour: string): void => {
    context.beginPath();
    context.arc(x, z, size, 0, 2 * Math.PI);
    context.fillStyle = colour;
    context.fill();
  };
  disc(radius, STREET_COLOURS[kind]);
  // Too small to see when the whole city is in view.
  if (island > 1.5 * pixel) {
    disc(island, COLOURS.casing);
    disc(island - Math.max(1, pixel), COLOURS.land);
  }
}

/** Draws the area that the police are searching. */
export function paintSearch(
  context: CanvasRenderingContext2D,
  { x, z, radius }: { readonly x: number; readonly z: number; readonly radius: number },
  lineWidth: number,
): void {
  context.beginPath();
  context.arc(x, z, radius, 0, 2 * Math.PI);
  context.fillStyle = 'rgb(86 180 233 / 28%)';
  context.fill();
  context.strokeStyle = '#56b4e9';
  context.lineWidth = lineWidth;
  context.stroke();
}

/** Draws a route in metres. `width` is in metres too. */
export function paintRoute(context: CanvasRenderingContext2D, path: Path2D, width: number): void {
  context.lineJoin = 'round';
  context.lineCap = 'round';
  context.strokeStyle = COLOURS.outline;
  context.lineWidth = width * 1.6;
  context.stroke(path);
  context.strokeStyle = COLOURS.route;
  context.lineWidth = width;
  context.stroke(path);
}
