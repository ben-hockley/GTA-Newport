/**
 * The shortest legal way by car between two places, over the streets and lane directions in
 * `data/map/roads.json`.
 */
import { city, closestStreet, streetSpot, type Point, type Street } from '../map/city.ts';

export interface Route {
  readonly points: readonly Point[];
  /** Metres from each point to the end of the route. */
  readonly remaining: readonly number[];
}

interface Link {
  readonly street: Street;
  readonly to: string;
  readonly reversed: boolean;
}

const links = new Map<string, Link[]>();
for (const street of city.streets) {
  if (street.class === 'pedestrian') continue;
  const from = links.get(street.from) ?? [];
  const to = links.get(street.to) ?? [];
  links.set(street.from, from);
  links.set(street.to, to);
  if (street.forward) from.push({ street, to: street.to, reversed: false });
  if (street.backward) to.push({ street, to: street.from, reversed: true });
}

interface Reached {
  distance: number;
  /** How it was reached. Undefined for the junctions next to the start. */
  link: Link | undefined;
  previous: string | undefined;
  done: boolean;
}

/** Undefined if no legal way exists, which the tests rule out for the present map. */
export function findRoute(fromX: number, fromZ: number, toX: number, toZ: number): Route | undefined {
  const start = streetSpot();
  const end = streetSpot();
  closestStreet(fromX, fromZ, start, true);
  closestStreet(toX, toZ, end, true);
  const first = start.street;
  const last = end.street;
  if (!first || !last) return undefined;

  const reached = new Map<string, Reached>();
  const reach = (node: string, distance: number, link?: Link, previous?: string): void => {
    const known = reached.get(node);
    if (known && known.distance <= distance) return;
    reached.set(node, { distance, link, previous, done: false });
  };
  if (first.forward) reach(first.to, first.length - start.along);
  if (first.backward) reach(first.from, start.along);

  // Dijkstra. With about a hundred junctions, looking through them all is fast enough.
  for (;;) {
    let node: string | undefined;
    let best: Reached | undefined;
    for (const [id, entry] of reached) {
      if (!entry.done && (!best || entry.distance < best.distance)) {
        node = id;
        best = entry;
      }
    }
    if (node === undefined || !best) break;
    best.done = true;
    for (const link of links.get(node) ?? []) {
      reach(link.to, best.distance + link.street.length, link, node);
    }
  }

  const straight = last === first && (end.along >= start.along ? first.forward : first.backward);
  let shortest = straight ? Math.abs(end.along - start.along) : Infinity;
  let arrival: string | undefined;
  const arrive = (node: string, rest: number): void => {
    const distance = (reached.get(node)?.distance ?? Infinity) + rest;
    if (distance >= shortest) return;
    shortest = distance;
    arrival = node;
  };
  if (last.forward) arrive(last.from, end.along);
  if (last.backward) arrive(last.to, last.length - end.along);
  if (shortest === Infinity) return undefined;

  const from: Point = [start.x, start.z];
  const to: Point = [end.x, end.z];
  if (arrival === undefined) {
    const [low, high] = [start, end].sort((a, b) => a.along - b.along);
    const between = first.points.slice((low?.segment ?? 0) + 1, (high?.segment ?? 0) + 1);
    return measured([from, ...(low === start ? between : between.reverse()), to]);
  }

  // Backwards from the end.
  const legs: (readonly Point[])[] = [
    arrival === last.from
      ? last.points.slice(0, end.segment + 1)
      : last.points.slice(end.segment + 1).reverse(),
  ];
  let node = arrival;
  for (;;) {
    const entry = reached.get(node);
    if (!entry?.link || entry.previous === undefined) break;
    const { street, reversed } = entry.link;
    legs.unshift(reversed ? street.points.toReversed() : street.points);
    node = entry.previous;
  }
  legs.unshift(
    // A street that ends where it began could match both; then `to` was reached first.
    node === first.to && first.forward
      ? first.points.slice(start.segment + 1)
      : first.points.slice(0, start.segment + 1).reverse(),
  );
  return measured([from, ...legs.flat(), to]);
}

function measured(points: readonly Point[]): Route {
  // Legs share their junctions.
  const unique = points.filter((point, i) => {
    const before = points[i - 1];
    return before?.[0] !== point[0] || before[1] !== point[1];
  });
  const remaining = new Array<number>(unique.length).fill(0);
  for (let i = unique.length - 2; i >= 0; i--) {
    const a = unique[i];
    const b = unique[i + 1];
    if (a && b) remaining[i] = (remaining[i + 1] ?? 0) + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return { points: unique, remaining };
}
