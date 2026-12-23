/** Map markers. Each kind has its own shape as well as its own colour. */
export type MarkerKind =
  | 'player'
  | 'waypoint'
  | 'landmark'
  | 'objective'
  | 'friend'
  | 'enemy'
  | 'police'
  | 'shop'
  | 'garage'
  | 'safehouse'
  | 'activity';

export interface Marker {
  readonly kind: MarkerKind;
  readonly label: string;
  readonly x: number;
  readonly z: number;
}

interface Style {
  readonly label: string;
  readonly colour: string;
  /** SVG path data in a box from -10 to 10. */
  readonly shape: string;
}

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
  garage: { label: 'Garage', colour: '#cc9fd0', shape: 'M-8-3 0-8 8-3 8 7 4.5 7 4.5 0-4.5 0-4.5 7-8 7Z' },
  safehouse: { label: 'Safehouse', colour: '#3fc79a', shape: 'M0-9 9 0 6 0 6 8-6 8-6 0-9 0Z' },
  activity: {
    label: 'Activity',
    colour: '#f0e442',
    shape: 'M0-9.5 2.6-3.2 9.5-2.6 4.2 1.9 5.9 8.5 0 5-5.9 8.5-4.2 1.9-9.5-2.6-2.6-3.2Z',
  },
};

const paths = new Map<MarkerKind, Path2D>();

export function markerLabel(kind: MarkerKind): string {
  return STYLES[kind].label;
}

/** Draws a marker at a place in pixels. `size` is about its width; `angle` turns it clockwise. */
export function paintMarker(
  context: CanvasRenderingContext2D,
  kind: MarkerKind,
  x: number,
  y: number,
  size: number,
  angle = 0,
): void {
  const { colour, shape } = STYLES[kind];
  let path = paths.get(kind);
  if (!path) {
    path = new Path2D(shape);
    paths.set(kind, path);
  }
  const scale = size / 20;
  const cos = Math.cos(angle) * scale;
  const sin = Math.sin(angle) * scale;
  context.setTransform(cos, sin, -sin, cos, x, y);
  context.lineJoin = 'round';
  context.lineWidth = 5;
  context.strokeStyle = '#11161a';
  context.stroke(path);
  context.fillStyle = colour;
  context.fill(path);
}
