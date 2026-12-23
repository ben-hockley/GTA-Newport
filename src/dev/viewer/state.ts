import { LIGHTS, type Light } from './stage.ts';

export const VIEWS = ['lit', 'wireframe', 'collider'] as const;
export type View = (typeof VIEWS)[number];

/** Everything the page shows. Kept in the address, so that a link or a shot always gives the same picture. */
export interface State {
  asset: string;
  light: Light;
  view: View;
  /** A level, or every level side by side. */
  lod: number | 'all';
  /** Camera direction in degrees: 0 looks at the front, 90 at the side towards +x. */
  yaw: number;
  pitch: number;
  /** 1 fits the asset in the picture; 2 is twice as close. */
  zoom: number;
  /** Set to 0 to hide the panel. */
  panel: boolean;
}

function choice<T extends string>(value: string | null, options: readonly T[], fallback: T): T {
  return options.find((option) => option === value) ?? fallback;
}

function number(value: string | null, fallback: number): number {
  const parsed = Number(value);
  return value === null || value === '' || !Number.isFinite(parsed) ? fallback : parsed;
}

export function parseState(search: string, firstAsset: string): State {
  const query = new URLSearchParams(search);
  const lod = query.get('lod');
  return {
    asset: query.get('asset') ?? firstAsset,
    light: choice(query.get('light'), LIGHTS, 'neutral'),
    view: choice(query.get('view'), VIEWS, 'lit'),
    lod: lod === 'all' ? 'all' : Math.max(0, Math.floor(number(lod, 0))),
    yaw: number(query.get('yaw'), 35),
    pitch: number(query.get('pitch'), 14),
    zoom: Math.max(0.05, number(query.get('zoom'), 1)),
    panel: query.get('panel') !== '0',
  };
}

export function formatState({ panel, ...state }: State): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(state)) {
    query.set(name, typeof value === 'number' ? String(Number(value.toFixed(2))) : value);
  }
  if (!panel) query.set('panel', '0');
  return `?${query.toString()}`;
}
