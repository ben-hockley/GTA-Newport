/** What traffic, weather and gas companies do to a road: tyre tracks, puddles, patches, covers and cracks. */
import type { DecalCell, DecalName } from '../../engine/materials.ts';
import type { Point } from '../../../tools/map/types.ts';
import type { Place } from '../../../tools/roads/types.ts';
import { stations } from './strips.ts';
import { laneAt, lanesOf, type ParkingStrip } from './lanes.ts';
import { type Layout, type Way, wayHeight } from './layout.ts';
import { lay, type On, Paint, PUDDLE, type Style, TRACK, TRACKS } from './paint.ts';
import { bays, puddlesOf } from './places.ts';
import { seeded } from './random.ts';
import type { Surface } from './surface.ts';

const RUBBER: Style = { colour: [0.018, 0.017, 0.016], kind: TRACK, wear: 0.4 };
const WATER: Style = { colour: [0.012, 0.013, 0.014], kind: PUDDLE, wear: 0 };

export function paintWear(paint: Paint, layout: Layout, parking: readonly ParkingStrip[], surface: Surface): void {
  for (const way of layout.ways) {
    const { road, line, half } = way;
    if (road.class === 'pedestrian') continue;
    const cuts = stations(way);
    const on: On = (along, left) => {
      const { x, z, tx, tz } = line.at(along);
      return lay(surface, x + tz * left, z - tx * left, wayHeight(way, along, left));
    };
    const strength = road.class === 'residential' || road.class === 'service' ? 0.13 : 0.22;
    for (const strip of lanesOf(road)) {
      const arm = way.arms[strip.forward ? 1 : 0];
      const waits = arm.control === 'signals' || arm.control === 'give-way' || arm.control === 'roundabout';
      const spots = parking.some((parked) => parked.way === way) ? cuts.flatMap((s, i) => split(cuts[i - 1] ?? s, s)) : cuts;
      paint.tracks(
        spots.map((along) => {
          // Cars brake for the junction ahead.
          const away = Math.abs(along - arm.along(arm.stop));
          const reach = half - TRACKS / 2 - 0.05;
          const { left } = laneAt(way, strip, along, parking);
          return { at: [along, Math.min(reach, Math.max(-reach, left))], aside: [0, 1], alpha: strength * (waits && away < 25 ? 1.5 : 1) };
        }),
        on,
        RUBBER,
      );
    }
  }
  for (const junction of layout.junctions) {
    const { node, radius, island } = junction;
    if (radius === 0 || node.junction !== 'roundabout') continue;
    const on: On = (x, z) => lay(surface, x, z, junction.height(x, z));
    for (const r of radius - island > 8 ? [radius - 2.6, island + 2.5] : [(radius + island) / 2]) {
      const steps = 48;
      paint.tracks(
        Array.from({ length: steps + 1 }, (_, i) => {
          const angle = (i / steps) * Math.PI * 2;
          const aside: Point = [Math.cos(angle), Math.sin(angle)];
          return { at: [node.x + aside[0] * r, node.z + aside[1] * r] as const, aside, alpha: 0.24 };
        }),
        on,
        RUBBER,
      );
    }
  }
  for (const { at: [x, y, z], radius, depth } of puddlesOf(layout)) {
    const random = seeded(`puddle ${String(x)} ${String(z)}`);
    const [p, q] = [random() * 6, random() * 6];
    // Level, so the road itself gives it its shore.
    const level = y + depth;
    paint.disc(x, z, radius * 1.5, (u, v) => [u, level, v], WATER, {
      rings: 3,
      sides: 14,
      alphas: [1, 1, 0.75, 0],
      outline: (angle) => 0.8 + Math.sin(angle * 2 + p) * 0.18 + Math.sin(angle * 3 + q) * 0.12,
    });
  }
}

const split = (from: number, to: number): number[] => {
  const count = Math.max(1, Math.ceil((to - from) / 4));
  return Array.from({ length: count }, (_, i) => from + ((to - from) * (i + 1)) / count);
};

/** Quads on the decal atlas, all in one mesh. */
export interface Decals {
  positions: number[];
  normals: number[];
  uvs: number[];
  index: number[];
}

export function placeDecals(layout: Layout, parking: readonly ParkingStrip[], surface: Surface, cell: (name: DecalName) => DecalCell): Decals {
  const decals: Decals = { positions: [], normals: [], uvs: [], index: [] };
  /** A quad whose picture's top points along the road. `turn` rotates it. */
  const put = (way: Way, name: DecalName, along: number, left: number, turn = 0, scale = 1): void => {
    const { width, height, u0, v0, u1, v1 } = cell(name);
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const corners = ([[-1, -1, u0, v1], [1, -1, u1, v1], [1, 1, u1, v0], [-1, 1, u0, v0]] as const).map(([right, up, u, v]): [Place, number, number] => {
      const [r, a] = [(right * width * scale) / 2, (up * height * scale) / 2];
      const [across, ahead] = [r * c - a * s, r * s + a * c];
      const { x, z, tx, tz } = way.line.at(along + ahead);
      const e = left - across;
      if (Math.abs(e) > way.half - 0.02) return [[NaN, 0, 0], u, v];
      return [lay(surface, x + tz * e, z - tx * e, wayHeight(way, along + ahead, e)), u, v];
    });
    if (corners.some(([[x]]) => Number.isNaN(x))) return;
    const first = decals.positions.length / 3;
    for (const [[x, y, z], u, v] of corners) {
      decals.positions.push(x, y + 0.004, z);
      decals.normals.push(0, 1, 0);
      decals.uvs.push(u, v);
    }
    decals.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  };
  const QUARTER = Math.PI / 2;
  for (const way of layout.ways) {
    const { road, half, start, end, line } = way;
    if (road.tunnel) continue;
    const random = seeded(`wear ${road.id}`);
    const grounded = (along: number): boolean => line.supportAt(along) === 'ground';
    const old = road.class === 'motorway' || road.class === 'trunk' ? 0.35 : road.class === 'residential' || road.class === 'service' ? 1.25 : 1;
    const inside = (along: number): boolean => along > start + 0.6 && along < end - 0.6;
    const paved = road.class === 'pedestrian';
    // Gullies where the water runs, on both sides.
    if (!paved) {
      for (const side of [1, -1]) {
        for (let along = start + 4 + random() * 14; along < end - 1; along += 24 + random() * 14) {
          if (grounded(along) && !way.drops.some(({ from, to }) => along > from - 1 && along < to + 1)) put(way, 'gully', along, side * (half - 0.3), side * QUARTER, 0.75);
        }
      }
    }
    const lanes = lanesOf(road);
    const somewhere = (margin: number): number => {
      const lane = lanes[Math.floor(random() * lanes.length)];
      return lane ? lane.left + (random() - 0.5) * Math.max(0, lane.width - margin * 2) : 0;
    };
    for (let along = start + random() * 30; along < end; along += 26 + random() * 50) {
      if (grounded(along) && inside(along)) put(way, random() < 0.6 ? 'manhole-round' : 'manhole-square', along, somewhere(0.6), random() < 0.5 ? 0 : QUARTER, 0.9);
    }
    if (paved) continue;
    for (let along = start + random() * 20; along < end; along += (14 + random() * 60) / old) {
      if (!inside(along)) continue;
      const luck = random();
      if (luck < 0.32) {
        // A trench dug and filled again is several patches long.
        const [left, size, count] = [somewhere(0.9), 0.9 + random() * 0.5, 1 + Math.floor(random() * 4)];
        for (let i = 0; i < count; i++) put(way, luck < 0.2 ? 'patch' : 'patch-worn', along + i * size * 0.93, left, 0, size);
      } else if (luck < 0.6) put(way, 'crack-long', along, somewhere(0.4), QUARTER + (random() - 0.5) * 0.3, 1 + random() * 0.4);
      else if (luck < 0.78) put(way, 'crack-web', along, somewhere(0.8), random() * 6, 0.9 + random() * 0.6);
      else if (luck < 0.9) put(way, 'oil-stain', along, somewhere(0.8), random() * 6, 0.7 + random() * 0.6);
      else put(way, random() < 0.5 ? 'broken-strip-1' : 'broken-strip-2', along, (random() < 0.5 ? 1 : -1) * (half - 0.35), QUARTER, 1);
    }
  }
  for (const strip of parking) {
    const random = seeded(`bays ${strip.way.road.id} ${String(strip.from)}`);
    for (const { along, left } of bays(strip)) if (random() < 0.55) put(strip.way, 'oil-stain', along + 1.2 + random(), left, random() * 6, 0.6 + random() * 0.5);
  }
  return decals;
}
