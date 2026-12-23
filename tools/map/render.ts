import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import {
  banks,
  borderPoints,
  bounds,
  contains,
  distanceToLine,
  length,
  riverAt,
  roadPoints,
  segments,
  water,
} from './geometry.ts';
import { loadMap, mapFolder } from './load.ts';
import type { MapData, Point, Road } from './types.ts';

const margin = 90;
const fills: Record<string, string> = {
  centre: '#f2c9a1',
  riverfront: '#f5e3a3',
  stowhill: '#d9c7e8',
  pill: '#f0b8b0',
  docks: '#c9ced6',
  maindee: '#f7d7c4',
  ring: '#d5dccb',
  spytty: '#c5e0dc',
  steelworks: '#d8cfc4',
  caerleon: '#c3dcb4',
  celtic: '#b4d4a5',
  tredegar: '#dfe6b5',
};
const roadColours: Record<Road['class'], string> = {
  motorway: '#2f6db5',
  trunk: '#2f8a4e',
  primary: '#c8553d',
  secondary: '#d99a2b',
  residential: '#ffffff',
  service: '#efefef',
  pedestrian: '#b9a7d6',
};

function escape(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
}

function path(points: readonly Point[]): string {
  return points.map(([x, z]) => `${x.toFixed(1)},${z.toFixed(1)}`).join(' ');
}

function drawOrder(road: Road): number {
  return road.tunnel ? -1 : (road.level ?? 0);
}

/** The clearest place in a district for its name: inside the border and off everything else. */
function labelSpot(name: string, border: readonly Point[], map: MapData): Point {
  const outline = [...border, ...border.slice(0, 1)];
  const river = water(map.river);
  const lines = map.roads.roads.map((road) => roadPoints(road, map.roads) ?? []);
  const reach = name.length * 8;
  let best: Point = border[0] ?? [0, 0];
  let most = -Infinity;
  for (let x = bounds.minX; x <= bounds.maxX; x += 25) {
    for (let z = bounds.minZ; z <= bounds.maxZ; z += 25) {
      const spots = [-1, -0.5, 0, 0.5, 1].map((t): Point => [x + t * reach, z - 10]);
      if (!spots.every((spot) => contains(border, spot) && !contains(river, spot))) continue;
      const gaps = spots.flatMap((spot) => [
        distanceToLine(spot, outline),
        ...lines.map((line) => distanceToLine(spot, line)),
        ...map.landmarks.map((l) => Math.hypot((l.x - spot[0]) / 3, l.z - 10 - spot[1])),
      ]);
      const room = Math.min(...gaps);
      if (room > most) {
        most = room;
        best = [x, z];
      }
    }
  }
  return best;
}

interface RoadLabel {
  name: string;
  at: Point;
  angle: number;
  /** Half the length of the text. */
  reach: number;
}

/** Names each road once, along its longest straight, where that does not cover another name. */
function roadLabels(
  lines: readonly { road: Road; points: Point[] }[],
  landmarks: MapData['landmarks'],
): RoadLabel[] {
  const labels: RoadLabel[] = [];
  const straights = lines
    .flatMap(({ road, points }) => segments(points).map((side) => ({ name: road.name, side })))
    .sort((a, b) => length(b.side) - length(a.side));
  /** Points along a label, close enough together to compare with those of another. */
  const spread = ({ at, angle, reach }: RoadLabel): Point[] =>
    [-1, -0.5, 0, 0.5, 1].map((t) => [
      at[0] + t * reach * Math.cos((angle * Math.PI) / 180),
      at[1] + t * reach * Math.sin((angle * Math.PI) / 180),
    ]);

  for (const { name, side } of straights) {
    if (labels.some((label) => label.name === name)) continue;
    const [a, b] = side;
    const reach = name.length * 4.2;
    if (length(side) < reach * 1.4) continue;
    let angle = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    if (angle > 90) angle -= 180;
    if (angle <= -90) angle += 180;
    const label: RoadLabel = { name, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], angle, reach };
    const own = spread(label);
    const covers =
      labels.some((other) =>
        spread(other).some((p) => own.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 22)),
      ) ||
      landmarks.some((l) =>
        own.some((q) => Math.abs(l.x - q[0]) < l.name.length * 5 && Math.abs(l.z - 15 - q[1]) < 18),
      );
    if (!covers) labels.push(label);
  }
  return labels;
}

/** Draws the whole map from above, north up, at one unit to the metre. */
export function renderMap(map: MapData): string {
  const { river, districts, landmarks, roads, rail } = map;
  const width = bounds.maxX - bounds.minX;
  const height = bounds.maxZ - bounds.minZ;
  const out: string[] = [];
  const text = (x: number, z: number, className: string, label: string, extra = ''): void => {
    const at = `x="${x.toFixed(1)}" y="${z.toFixed(1)}"`;
    out.push(`<text ${at} class="${className}"${extra}>${escape(label)}</text>`);
  };

  const viewBox = [bounds.minX - margin, bounds.minZ - margin, width + 2 * margin, height + 2 * margin];
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox.join(' ')}">`,
    '<style>',
    'text { font-family: Arial, sans-serif; fill: #222; text-anchor: middle; }',
    '.district { font-size: 30px; font-weight: bold; fill-opacity: 0.45; }',
    '.label { font-size: 21px; paint-order: stroke; stroke: #fff; stroke-width: 5px; }',
    '.crossing { font-size: 19px; font-style: italic; fill: #12466b; paint-order: stroke; stroke: #fff; stroke-width: 5px; text-anchor: start; }',
    '.road { font-size: 15px; paint-order: stroke; stroke: #fff; stroke-width: 4px; }',
    '.edge { font-size: 28px; fill: #555; }',
    '</style>',
    `<rect x="${String(viewBox[0])}" y="${String(viewBox[1])}" width="${String(viewBox[2])}" height="${String(viewBox[3])}" fill="#fafaf7"/>`,
  );

  for (const district of districts.districts) {
    const border = path(borderPoints(district.border, map));
    const fill = fills[district.id] ?? '#dddddd';
    out.push(`<polygon points="${border}" fill="${fill}" stroke="#777" stroke-width="3" stroke-dasharray="14 8"/>`);
  }
  out.push(`<polygon points="${path(water(river))}" fill="#8fbcd9"/>`);
  for (const bank of Object.values(banks(river))) {
    out.push(`<polyline points="${path(bank)}" fill="none" stroke="#7a6a50" stroke-width="4"/>`);
  }

  // Lowest first. The railway is drawn after the roads it crosses over.
  const lines = roads.roads
    .map((road) => ({ road, points: roadPoints(road, roads) ?? [] }))
    .sort((a, b) => drawOrder(a.road) - drawOrder(b.road));
  const drawRoads = (which: (road: Road) => boolean): void => {
    const chosen = lines.filter(({ road }) => which(road));
    for (const level of new Set(chosen.map(({ road }) => drawOrder(road)))) {
      const same = chosen.filter(({ road }) => drawOrder(road) === level);
      // All casings first, so that junctions look joined.
      for (const { road, points } of same) {
        const dash = road.tunnel ? ' stroke-dasharray="10 10"' : '';
        out.push(
          `<polyline points="${path(points)}" fill="none" stroke="#555" stroke-width="${String(road.width + 5)}" stroke-linejoin="round"${dash}/>`,
        );
      }
      for (const { road, points } of same) {
        const dash = road.tunnel ? ' stroke-opacity="0.45"' : '';
        out.push(
          `<polyline points="${path(points)}" fill="none" stroke="${roadColours[road.class]}" stroke-width="${String(road.width)}" stroke-linejoin="round"${dash}><title>${escape(road.name)}</title></polyline>`,
        );
      }
    }
  };
  drawRoads((road) => road.rail !== 'over');
  for (const line of rail.lines) {
    const points = path(line.points);
    out.push(
      `<polyline points="${points}" fill="none" stroke="#333" stroke-width="10"/>`,
      `<polyline points="${points}" fill="none" stroke="#fff" stroke-width="5" stroke-dasharray="16 16"/>`,
    );
  }
  drawRoads((road) => road.rail === 'over');

  for (const { x, z, junction } of roads.nodes) {
    if (junction !== 'roundabout' && junction !== 'mini-roundabout') continue;
    const radius = junction === 'roundabout' ? 17 : 10;
    out.push(
      `<circle cx="${String(x)}" cy="${String(z)}" r="${String(radius)}" fill="#cfe3c0" stroke="#555" stroke-width="4"/>`,
    );
  }

  for (const district of districts.districts) {
    const [x, z] = labelSpot(district.name, borderPoints(district.border, map), map);
    text(x, z, 'district', district.name);
  }
  for (const { name, at, angle } of roadLabels(lines, landmarks)) {
    const [x, z] = at;
    const turn = ` transform="rotate(${angle.toFixed(1)} ${x.toFixed(1)} ${z.toFixed(1)})"`;
    text(x, z + 5, 'road', name, turn);
  }
  for (const crossing of river.crossings) {
    const { x, width: across } = riverAt(river, crossing.z);
    const z = crossing.z.toFixed(1);
    const from = (x - across / 2 - 12).toFixed(1);
    const to = (x + across / 2 + 12).toFixed(1);
    // The line only marks the place: the road or railway has its own course.
    out.push(`<line x1="${from}" y1="${z}" x2="${to}" y2="${z}" stroke="#12466b" stroke-width="7"/>`);
    text(x + across / 2 + 18, crossing.z + 7, 'crossing', crossing.name);
  }
  for (const { name, x, z } of landmarks) {
    out.push(`<circle cx="${String(x)}" cy="${String(z)}" r="9" fill="#b3261e" stroke="#fff" stroke-width="3"/>`);
    text(x, z - 15, 'label', name);
  }

  const middle = { x: bounds.minX + width / 2, z: bounds.minZ + height / 2 };
  for (const { side, barrier } of districts.edges) {
    if (side === 'north') text(middle.x, bounds.minZ - 35, 'edge', barrier);
    else if (side === 'south') text(middle.x, bounds.maxZ + 60, 'edge', barrier);
    else {
      const x = side === 'west' ? bounds.minX - 35 : bounds.maxX + 60;
      text(x, middle.z, 'edge', barrier, ` transform="rotate(-90 ${String(x)} ${String(middle.z)})"`);
    }
  }
  const barStart = bounds.minX + 40;
  const barZ = bounds.maxZ - 40;
  out.push(
    `<path d="M${String(barStart)} ${String(barZ - 14)}v14h500v-14" fill="none" stroke="#222" stroke-width="5"/>`,
  );
  text(barStart + 250, barZ - 12, 'label', '500 m');
  const key = { Motorway: 'motorway', 'A48 dual carriageway': 'trunk', 'A road': 'primary', 'B road': 'secondary', 'Other street': 'residential', Pedestrian: 'pedestrian' } as const;
  Object.entries(key).forEach(([label, roadClass], i) => {
    const x = 640 + (i % 3) * 235;
    const z = bounds.maxZ + 28 + Math.floor(i / 3) * 28;
    out.push(
      `<path d="M${String(x)} ${String(z)}h45" stroke="#555" stroke-width="14"/><path d="M${String(x)} ${String(z)}h45" stroke="${roadColours[roadClass]}" stroke-width="10"/>`,
      `<text x="${String(x + 55)}" y="${String(z + 6)}" class="road" style="text-anchor: start">${label}</text>`,
    );
  });
  text(bounds.minX + 330, bounds.maxZ + 60, 'road', 'Street layout adapted from OpenStreetMap, © OpenStreetMap contributors, ODbL');
  out.push('</svg>');
  return `${out.join('\n')}\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(new URL('map.svg', mapFolder), renderMap(loadMap()));
  console.log('Wrote data/map/map.svg');
}
