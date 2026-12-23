import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { banks, borderPoints, bounds, riverAt, roadPoints, water } from './geometry.ts';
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
    '.edge { font-size: 28px; fill: #555; }',
    '</style>',
    `<rect x="${String(viewBox[0])}" y="${String(viewBox[1])}" width="${String(viewBox[2])}" height="${String(viewBox[3])}" fill="#fafaf7"/>`,
  );

  for (const district of districts.districts) {
    const border = path(borderPoints(district.border, districts, river));
    const fill = fills[district.id] ?? '#dddddd';
    out.push(`<polygon points="${border}" fill="${fill}" stroke="#777" stroke-width="3" stroke-dasharray="14 8"/>`);
  }
  out.push(`<polygon points="${path(water(river))}" fill="#8fbcd9"/>`);
  for (const bank of Object.values(banks(river))) {
    out.push(`<polyline points="${path(bank)}" fill="none" stroke="#7a6a50" stroke-width="4"/>`);
  }

  for (const line of rail?.lines ?? []) {
    const points = path(line.points);
    out.push(
      `<polyline points="${points}" fill="none" stroke="#333" stroke-width="10"/>`,
      `<polyline points="${points}" fill="none" stroke="#fff" stroke-width="5" stroke-dasharray="16 16"/>`,
    );
  }
  if (roads) {
    const lines = roads.roads.map((road) => ({ road, points: path(roadPoints(road, roads) ?? []) }));
    // All casings first, so that junctions look joined.
    for (const { road, points } of lines) {
      const dash = road.tunnel ? ' stroke-dasharray="10 10"' : '';
      out.push(`<polyline points="${points}" fill="none" stroke="#555" stroke-width="${String(road.width + 5)}"${dash}/>`);
    }
    for (const { road, points } of lines) {
      const colour = roadColours[road.class];
      out.push(
        `<polyline points="${points}" fill="none" stroke="${colour}" stroke-width="${String(road.width)}"><title>${escape(road.name)}</title></polyline>`,
      );
    }
  }

  for (const district of districts.districts) {
    const border = borderPoints(district.border, districts, river);
    const xs = border.map(([x]) => x);
    const top = Math.min(...border.map(([, z]) => z));
    text((Math.min(...xs) + Math.max(...xs)) / 2, top + 45, 'district', district.name);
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
  out.push('</svg>');
  return `${out.join('\n')}\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(new URL('map.svg', mapFolder), renderMap(loadMap()));
  console.log('Wrote data/map/map.svg');
}
