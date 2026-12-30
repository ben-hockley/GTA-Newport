import type { MapMarkerKind, Medal } from '../../engine/contracts.ts';

/** Map markers. Each kind has its own shape as well as its own colour. */
export type MarkerKind = MapMarkerKind | 'player' | 'waypoint' | 'landmark';

interface Style {
  readonly label: string;
  readonly colour: string;
  /** SVG path data in a box from -10 to 10. */
  readonly shape: string;
  /** Drawn over it in the colour of the outline. */
  readonly detail?: string;
  /** Instead of the colour of the outline. */
  readonly detailColour?: string;
  /** Times the usual size, for shapes with small parts. */
  readonly scale?: number;
}

const STAR = 'M0-9.5 2.6-3.2 9.5-2.6 4.2 1.9 5.9 8.5 0 5-5.9 8.5-4.2 1.9-9.5-2.6-2.6-3.2Z';

/** For the kinds whose colour is their medal, where there is none to show, as in the key. */
const NEUTRAL = '#f6f4ec';
/** Every other square of the flag, four by three, which waves as its edge does. */
const CHECKS = 'M-7-10.3C-5.6-10.9-4.2-10.9-2.8-10.7L-2.8-5.9C-4.2-6.1-5.6-6.1-7-5.5ZM1.5-9.6C2.9-9.2 4.3-8.9 5.8-8.9L5.8-4.1C4.3-4.1 2.9-4.4 1.5-4.8ZM-2.8-5.9C-1.4-5.7 0-5.3 1.5-4.8L1.5-.8C0-1.3-1.4-1.7-2.8-1.9ZM5.8-4.1C7.2-4.1 8.8-4.5 10.8-5.2L10.8-1.2C8.6-.5 7.2-.1 5.8-.1ZM-7-1.5C-5.6-2.1-4.2-2.1-2.8-1.9L-2.8 2.9C-4.2 2.7-5.6 2.7-7 3.3ZM1.5-.8C2.9-.4 4.3-.1 5.8-.1L5.8 4.7C4.3 4.7 2.9 4.4 1.5 4Z';

/** Silver is far lighter than no medal, so that they differ without their hue too. */
export const MEDALS: Readonly<Record<Medal, { readonly label: string; readonly colour: string }>> = {
  none: { label: 'No medal yet', colour: '#858d91' },
  bronze: { label: 'Bronze medal', colour: '#d58645' },
  silver: { label: 'Silver medal', colour: '#c3d2e0' },
  gold: { label: 'Gold medal', colour: '#ffcf33' },
};

const STYLES: Readonly<Record<MarkerKind, Style>> = {
  player: { label: 'You', colour: '#ffffff', shape: 'M0-10 7.5 9 0 5-7.5 9Z' },
  waypoint: {
    label: 'Waypoint',
    colour: '#f0a30a',
    shape: 'M0 10C-2 5-7.5 1-7.5-3.5A7.5 7.5 0 1 1 7.5-3.5C7.5 1 2 5 0 10Z',
  },
  landmark: { label: 'Landmark', colour: '#f6f4ec', shape: 'M0-6 6 0 0 6-6 0Z' },
  objective: {
    label: 'Objective',
    colour: '#f0e442',
    shape: 'M0-8A8 8 0 1 1 0 8 8 8 0 1 1 0-8Z',
  },
  friend: { label: 'Friend', colour: '#56b4e9', shape: 'M0-7A7 7 0 1 1 0 7 7 7 0 1 1 0-7Z' },
  enemy: { label: 'Enemy', colour: '#ff7a33', shape: 'M0 9-8.5-6 8.5-6Z' },
  police: {
    label: 'Police',
    colour: '#56b4e9',
    shape: 'M0-9 7.5-6 7.5 1C7.5 5 4 8 0 10-4 8-7.5 5-7.5 1L-7.5-6Z',
  },
  shop: { label: 'Shop', colour: '#3fc79a', shape: 'M-7-7 7-7 7 7-7 7Z' },
  clothes: { label: 'Clothes shop', colour: '#3fc79a', shape: 'M-4-8.5-10-4.5-7.5 1-5-.5-5 8.5 5 8.5 5-.5 7.5 1 10-4.5 4-8.5C2.5-5.5-2.5-5.5-4-8.5Z', scale: 1.4 },
  weapons: { label: 'Weapon shop', colour: '#3fc79a', shape: 'M-10.5-6.5 8.5-6.5 9.5-3 8-1.5 10.5 8 4.5 8 3 2.5-1.5 2.5-2.5-1-10.5-1Z', scale: 1.4 },
  garage: { label: 'Garage', colour: '#cc9fd0', shape: 'M-8-3 0-8 8-3 8 7 4.5 7 4.5 0-4.5 0-4.5 7-8 7Z' },
  safehouse: { label: 'Safehouse', colour: '#3fc79a', shape: 'M0-9 9 0 6 0 6 8-6 8-6 0-9 0Z' },
  activity: { label: 'Activity', colour: '#f0e442', shape: STAR },
  jump: {
    label: 'Stunt jump',
    colour: NEUTRAL,
    shape: 'M-10 7C-3 6.4 4 3.4 9.5-3L10-3 10 9.5-10 9.5ZM-10-2.4C-6.5-7.2-2-9.4 2-9.4L2-12 8.5-7.8 2-3.6 2-6.4C-1.6-6.4-5-4.8-7.6-1.2Z',
    scale: 1.4,
  },
  race: {
    label: 'Street race',
    colour: NEUTRAL,
    shape: 'M-9.5-9.5-7-9.5C-2-11.5 3-6.5 10-9L10 3C3 5.5-2 .5-7 2.5L-7 10-9.5 10Z',
    detail: CHECKS,
    scale: 1.4,
  },
  trial: {
    label: 'Time trial',
    colour: NEUTRAL,
    shape: 'M-3-10.5 3-10.5 3-8 1.5-8 1.5-5.9A8 8 0 0 1 5-4.4L6.5-6.2 8.5-4.4 6.9-2.4A8 8 0 1 1-1.5-5.9L-1.5-8-3-8Z',
    detail: 'M-1.2-3 1.2-3 1.2 1.2 4.5 3.8 3 5.7-1.2 2.6Z',
    scale: 1.4,
  },
  taxi: {
    label: 'Taxi',
    colour: '#f0e442',
    shape: 'M-3.5-10.5 3.5-10.5 3.5-7.5 5.5-7.5 7.5-1.5 10 .5 10 9.5 5.8 9.5 5.8 7.5-5.8 7.5-5.8 9.5-10 9.5-10 .5-7.5-1.5-5.5-7.5-3.5-7.5Z',
    detail: 'M-4-5.5 4-5.5 5.2-1.3-5.2-1.3ZM-7.8 1.6-4 2.6-4 4.8-7.8 4.8ZM7.8 1.6 4 2.6 4 4.8 7.8 4.8Z',
    scale: 1.4,
  },
  // The crown and star of a police badge, unlike the shield of the officers who are after the player.
  vigilante: {
    label: 'Vigilante',
    colour: '#f6f4ec',
    shape: 'M3.7 -5.9L4.8 -1.8L8.9 -0.7L6.8 3L8.9 6.7L4.8 7.8L3.7 11.9L0 9.8L-3.7 11.9L-4.8 7.8L-8.9 6.7L-6.8 3L-8.9 -0.7L-4.8 -1.8L-3.7 -5.9L0 -3.8ZM-6-13-2.8-10.8 0-13.6 2.8-10.8 6-13 5-7.6-5-7.6Z',
    detail: 'M0-1.6A4.6 4.6 0 1 1 0 7.6 4.6 4.6 0 1 1 0-1.6Z',
    detailColour: '#1c5fc4',
    scale: 1.4,
  },
  respray: {
    label: 'Respray',
    colour: '#ff70b0',
    // A spray can with a drop on it, and two jets of paint that leave it to the left.
    shape: 'M-2.5 10-2.5-1C-2.5-3.2-.5-3.6-.5-4.6L6.5-4.6C6.5-3.6 8.5-3.2 8.5-1L8.5 10ZM1-5.8 1-9.6 5-9.6 5-5.8ZM-1.2-9-9.5-11.2-9.5-8.9-1.2-8.2ZM-1.2-7.4-9.5-6.7-9.5-4.4-1.2-6.6Z',
    detail: 'M-2.5-.8 8.5-.8 8.5 .8-2.5 .8ZM3 2.4C4.8 4.6 5.5 5.5 5.5 6.6A2.5 2.5 0 0 1 .5 6.6C.5 5.5 1.2 4.6 3 2.4Z',
    scale: 1.4,
  },
};

const paths = new Map<string, Path2D>();

function pathOf(shape: string): Path2D {
  let path = paths.get(shape);
  if (!path) {
    path = new Path2D(shape);
    paths.set(shape, path);
  }
  return path;
}

export function markerLabel(kind: MarkerKind): string {
  return STYLES[kind].label;
}

/** How large it is drawn, times the size asked for. */
export function markerScale(kind: MarkerKind): number {
  return STYLES[kind].scale ?? 1;
}

/** Draws a marker at a place in pixels. `size` is about its width, before its scale; `angle` turns it clockwise, and a medal colours it. */
export function paintMarker(
  context: CanvasRenderingContext2D,
  kind: MarkerKind,
  x: number,
  y: number,
  size: number,
  angle = 0,
  medal?: Medal,
): void {
  const { colour, shape, detail, detailColour = '#11161a', scale: times = 1 } = STYLES[kind];
  const path = pathOf(shape);
  const scale = (size * times) / 20;
  const cos = Math.cos(angle) * scale;
  const sin = Math.sin(angle) * scale;
  context.setTransform(cos, sin, -sin, cos, x, y);
  context.lineJoin = 'round';
  context.lineWidth = 5 / times;
  context.strokeStyle = '#11161a';
  context.stroke(path);
  context.fillStyle = medal ? MEDALS[medal].colour : colour;
  context.fill(path);
  if (detail === undefined) return;
  context.fillStyle = detailColour;
  context.fill(pathOf(detail));
}
