import { Vector3 } from 'three/webgpu';
import { type Appearance, type Worn } from '../../characters/appearance/assemble.ts';
import { KITS, type KitName } from '../../characters/appearance/kit.ts';
import { createAppearance, createCrowd, PLAYER, ROLES } from '../../characters/appearance/outfits.ts';
import type { PoseName } from '../../characters/appearance/skeleton.ts';

export interface Placed {
  who: Appearance;
  at: Vector3;
  /** Radians. 0 faces the camera. */
  turn: number;
  pose: PoseName;
  frame: number;
  /** Forces a level of detail. */
  level?: number;
}

export interface View {
  people: Placed[];
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  /** Width of the area that needs shadows, in metres. */
  shadows: number;
  /** How many people to add in the distance, as pictures. */
  far?: number;
}

const place = (who: Appearance, x: number, z: number, pose: PoseName = 'idle', turn = 0, frame = 0, level?: number): Placed => ({
  who, at: new Vector3(x, 0, z), turn, pose, frame, ...(level === undefined ? {} : { level }),
});

const STANDING: readonly PoseName[] = ['idle', 'idle', 'talk', 'phone', 'folded', 'walk'];

/** Twenty random pedestrians in two rows. */
export function lineup(seed: number): View {
  const people = createCrowd(seed, 20).map((who, i) => {
    const back = i >= 10;
    return place(who, ((i % 10) - 4.5 + (back ? 0.5 : 0)) * 0.95, back ? -1.6 : 0, STANDING[(i * 5) % STANDING.length], ((i * 7) % 5) * 0.12 - 0.24, i % 8);
  });
  return { people, position: [0, 1.75, 9], target: [0, 0.9, -0.8], fov: 34, shadows: 16 };
}

export function faces(seed: number): View {
  const people = (['male', 'female'] as const).flatMap((kit, row) =>
    KITS[kit].faces.map((_, face) => {
      const who = createAppearance(seed * 100 + row * 10 + face, 'civilian', kit);
      return place({ ...who, face, worn: who.worn.filter(({ piece }) => !['beanie', 'baseball-cap'].includes(piece)) }, (face - 3) * 0.6 + row * 0.3, -row * 0.8);
    }),
  );
  return { people, position: [0, 1.75, 3.2], target: [0, 1.55, 0], fov: 36, shadows: 8 };
}

export function roles(seed: number): View {
  const people = ROLES.flatMap((role, i) => [0, 1].map((n) => place(createAppearance(seed + n * 31 + i * 7, role, n ? 'female' : 'male'), (i - (ROLES.length - 1) / 2) * 1.15 + n * 0.5, n ? -1.4 : 0, n ? 'folded' : 'idle')));
  return { people, position: [0, 1.7, 9], target: [0, 0.95, -0.6], fov: 34, shadows: 16 };
}

const plain = (piece: string, look = 'plain'): Worn => ({ piece, look, colors: [0x5f6d80, 0xa8a49a] });

/** Every top with changing legs and shoes, to look for skin or cloth that pokes through. */
export function clothes(kit: KitName, pose: PoseName, frame: number, body: number, turn: number, only = -1, level = 0): View {
  const { pieces, faces: list } = KITS[kit];
  const of = (slot: string): string[] => Object.keys(pieces).filter((name) => pieces[name]?.slot === slot);
  const [tops, overs, bottoms, shoes, hats, hair] = (['top', 'over', 'bottom', 'shoes', 'hat', 'hair'] as const).map(of);
  const nth = (names: string[] | undefined, i: number): string | undefined => names?.[i % Math.max(1, names.length)];
  const outfits = [...(tops ?? []).map((top) => ({ top, over: undefined as string | undefined })), ...(overs ?? []).map((over) => ({ top: nth(tops, 0) ?? '', over }))];
  const count = Math.max(outfits.length, (bottoms ?? []).length);
  const people = Array.from({ length: count }, (_, i) => {
    const { top, over } = outfits[i % outfits.length] ?? { top: '', over: undefined };
    const look = Object.keys(pieces[top]?.looks ?? {})[0];
    const names = [top, over, pieces[top]?.whole ? undefined : nth(bottoms, i), nth(shoes, i), i % 3 === 2 ? nth(hats, i) : undefined, nth(hair, i)];
    const worn = names.filter((name) => name !== undefined).map((name) => plain(name, name === top ? look : Object.keys(pieces[name]?.looks ?? {})[0]));
    const who: Appearance = { kit, body, face: i % list.length, hair: 0x2b1b12, eyes: 0x4f3a26, worn };
    const row = Math.floor(i / 9);
    return place(who, ((i % 9) - 4) * 1.15, -row * 2, pose, turn, frame);
  });
  const one = people[only];
  if (one) return { people: [{ ...one, at: new Vector3(), level }], position: [0.2, 1.2, 3.1], target: [0, 0.92, 0], fov: 36, shadows: 5 };
  return { people, position: [0, 2.4, 9.6], target: [0, 0.75, -0.6], fov: 38, shadows: 18 };
}

/** The player two metres from the camera. */
export function player(pose: PoseName, frame: number, turn: number, feet: boolean): View {
  if (feet) return { people: [place(PLAYER, 0, 0, pose, turn, frame)], position: [0.15, 0.6, 1.1], target: [0, 0.2, 0], fov: 45, shadows: 5 };
  return { people: [place(PLAYER, 0, 0, pose, turn, frame)], position: [0.25, 1.62, 2], target: [0, 1.12, 0], fov: 50, shadows: 5 };
}

export function portrait(who: Appearance, turn: number): View {
  return { people: [place(who, 0, 0, 'idle', turn)], position: [0.05, 1.66, 0.95], target: [0, who.kit === 'female' ? 1.5 : 1.6, 0], fov: 35, shadows: 4 };
}

/** The same people at each level of detail, at the distances where the levels change. */
export function levels(seed: number): View {
  const people = createCrowd(seed, 4).flatMap((who, i) => [0, 1, 2].map((level) => place(who, (i - 1.5) * 2.7 + (level - 1) * 0.8, 0, 'walk', 0.4, 1, level)));
  return { people, position: [0, 1.6, 8], target: [0, 0.95, 0], fov: 50, shadows: 14 };
}

/** A crowd that reaches into the distance. From 45 m on, everyone is a picture. */
export function far(seed: number): View {
  const people = createCrowd(seed, 16).map((who, i) => place(who, ((i * 0.618) % 1) * 24 - 12, -4 - i * 2.4, 'walk', (i % 2) * Math.PI + 0.2, i % 8));
  return { people, position: [0, 3.2, 9], target: [0, 1, -30], fov: 40, shadows: 60, far: 400 };
}
