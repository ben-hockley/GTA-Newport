import { existsSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { Line3, Quaternion, Ray, Triangle, Vector3 } from 'three/webgpu';
import { type Appearance, assemble, coverOf, Kind, pieceInfo } from '../../../src/characters/appearance/assemble.ts';
import { cellOf, LOOKS, viewFrom } from '../../../src/characters/appearance/far-crowd.ts';
import { BONES, KITS, type KitLevel, type KitName, LAYERS, PARENTS } from '../../../src/characters/appearance/kit.ts';
import { createAppearance, createCrowd, PLAYER, ROLES } from '../../../src/characters/appearance/outfits.ts';
import { applyPose, createSkeleton, POSES, QUATERNIUS } from '../../../src/characters/appearance/skeleton.ts';
import { version } from '../../../tools/blender/characters/build.ts';
import { readManifest } from '../../../tools/assets/manifest.ts';
import { readKit } from './kits.ts';

const root = new URL('../../../', import.meta.url);
const kits = {} as Record<KitName, KitLevel[]>;
beforeAll(async () => {
  for (const kit of ['male', 'female', 'player'] as const) kits[kit] = await readKit(kit);
});

const triangles = (who: Appearance, level: number): number => {
  const pieces = kits[who.kit][level];
  if (!pieces) throw new Error('no such level');
  return assemble(pieces, who).index.length / 3;
};
const everyone = ROLES.flatMap((role) => Array.from({ length: 30 }, (_, seed) => createAppearance(seed, role)));

describe('kits', () => {
  it('hold what the issue asks for', () => {
    const { male, female } = KITS;
    expect(male.bodies.length + female.bodies.length).toBeGreaterThanOrEqual(12);
    expect(male.faces.length + female.faces.length).toBeGreaterThanOrEqual(10);
    const clothes = new Set([male, female].flatMap(({ pieces }) => Object.entries(pieces).filter(([, { slot }]) => slot !== 'hair').map(([name]) => name)));
    expect(clothes.size).toBeGreaterThanOrEqual(30);
  });

  it('share one skeleton, with parents before children', () => {
    expect(BONES).toHaveLength(52);
    PARENTS.forEach((parent, i) => {
      expect(parent).toBeLessThan(i);
    });
    for (const { bodies, joints } of Object.values(KITS)) {
      expect(joints).toHaveLength(bodies.length);
      for (const body of joints) expect(body).toHaveLength(BONES.length);
    }
    expect(new Set(Object.values(QUATERNIUS))).toEqual(new Set(BONES));
  });

  it('have a texture for every layer that a piece uses', () => {
    for (const [kit, info] of Object.entries(KITS)) {
      const set = kit === 'player' ? 'player' : 'crowd';
      const cells = [info.limbs, info.eyes, ...info.faces.map(({ look }) => look), ...Object.values(info.pieces).flatMap(({ looks }) => Object.values(looks))];
      for (const [layer] of cells) {
        expect(layer).toBeLessThan(LAYERS[set]);
        expect(existsSync(new URL(`assets/characters/textures/${set}-${String(layer).padStart(2, '0')}-color.ktx2`, root))).toBe(true);
      }
    }
  });

  it('were built by the scripts as they are now', () => {
    const params = readManifest().assets.flatMap(({ id, source }) => (id.startsWith('characters-') && source.type === 'blender' ? [source.params?.scripts] : []));
    expect(params).toEqual([version(), version(), version()]);
  });

  it('credit everyone whose licence asks for it', () => {
    const credits = readFileSync(new URL('assets/characters/CREDITS.md', root), 'utf8');
    expect(credits).toContain('CC-BY-4.0');
    for (const line of credits.split('\n').filter((row) => row.startsWith('| ') && !/^\| (Item|---)/.test(row))) {
      expect(line).toMatch(/\| (CC0-1\.0|CC-BY-4\.0|original) \|/);
    }
  });
});

describe('appearances', () => {
  it('follow from the seed and use only what the kit has', () => {
    expect(createAppearance(7, 'student')).toEqual(createAppearance(7, 'student'));
    for (const who of everyone) {
      const slots = who.worn.map(({ piece, look = 'plain' }) => {
        const info = pieceInfo(who.kit, piece);
        expect(Object.keys(info.looks)).toContain(look);
        return info.slot;
      });
      expect(new Set(slots).size).toBe(slots.length);
      expect(slots).toContain('top');
      expect(slots).toContain('shoes');
      expect(slots.includes('bottom')).toBe(!who.worn.some(({ piece }) => pieceInfo(who.kit, piece).whole));
    }
  });

  it('give each uniformed role its uniform', () => {
    for (let seed = 0; seed < 30; seed++) {
      expect(createAppearance(seed, 'armedPolice').worn.map(({ piece }) => piece)).toEqual(expect.arrayContaining(['body-armour', 'helmet']));
      expect(createAppearance(seed, 'paramedic').worn).toContainEqual(expect.objectContaining({ piece: 'parka', look: 'ambulance' }));
    }
  });

  it('put no doubles in a crowd of twenty', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const crowd = createCrowd(seed, 20);
      const seen = crowd.map(({ kit, face, hair, worn }) => [kit, face, hair, worn[0]?.piece, worn[0]?.look, worn[0]?.colors[0]].join());
      expect(new Set(seen).size).toBe(20);
      const tops = crowd.map(({ worn }) => [worn[0]?.piece, worn[0]?.look, worn[0]?.colors[0]].join());
      expect(new Set(tops).size).toBeGreaterThanOrEqual(19);
    }
  });
});

describe('assembled people', () => {
  it('stay within the triangle budgets', () => {
    [12_000, 4000, 1000].forEach((budget, level) => {
      expect(Math.max(...everyone.map((who) => triangles(who, level)))).toBeLessThanOrEqual(budget);
    });
    expect(triangles(PLAYER, 0)).toBeLessThanOrEqual(25_000);
    expect(triangles(PLAYER, 0)).toBeGreaterThan(12_000);
  });

  it('have sound vertices', () => {
    for (const who of [...everyone.slice(0, 40), PLAYER]) {
      const pieces = kits[who.kit][0];
      if (!pieces) throw new Error('no level');
      const built = assemble(pieces, who);
      const count = built.position.length / 3;
      expect(built.position.every(Number.isFinite)).toBe(true);
      expect(Math.max(...built.index)).toBe(count - 1);
      expect(built.floor).toBeGreaterThan(-0.12);
      for (let i = 0; i < count; i++) {
        expect((built.skinWeight[i * 4] ?? 0) + (built.skinWeight[i * 4 + 1] ?? 0) + (built.skinWeight[i * 4 + 2] ?? 0) + (built.skinWeight[i * 4 + 3] ?? 0)).toBe(255);
      }
      const kinds = new Set(Array.from({ length: count }, (_, i) => built.tintB[i * 4 + 3]));
      expect(kinds).toContain(Kind.skin);
      expect(kinds).toContain(Kind.eye);
    }
  }, 20_000);

  it('leave out skin that clothes hide', () => {
    const dressed = createAppearance(3, 'dockWorker', 'male');
    const pieces = kits.male[0];
    if (!pieces) throw new Error('no level');
    const skin = (who: Appearance): number => {
      const { index, tintB } = assemble(pieces, who);
      return index.reduce((sum, vertex) => sum + (tintB[vertex * 4 + 3] === Kind.skin ? 1 : 0), 0) / 3;
    };
    const lighter = { ...dressed, worn: [{ piece: 'tee', colors: [0, 0] as const }, { piece: 'shorts', colors: [0, 0] as const }] };
    expect(skin(dressed)).toBeLessThan(skin(lighter) * 0.85);
    expect(coverOf('male', dressed.worn).some((bits) => bits !== 0)).toBe(true);
  });
});

describe('skin under clothes', () => {
  /** How far beyond the bone's skin a garment may hang, and how far from its edge skin may still show. */
  const [REACH, EDGE] = [0.07, 0.04];
  const LIMBS: Record<string, string> = { UpLeg: 'Leg', Leg: 'Foot', Arm: 'ForeArm', ForeArm: 'Hand' };

  /** Skin that a loose garment surrounds pushes through it as soon as the limb bends, so none may be left. */
  function wrapped(who: Appearance): number {
    const pieces = kits[who.kit][0];
    if (!pieces) throw new Error('no level');
    const { position, index, tintB, skinIndex, skinWeight } = assemble(pieces, who);
    const joints = KITS[who.kit].joints[who.body] ?? [];
    const point = (i: number): Vector3 => new Vector3().fromArray(position, i * 3);
    const cloth: Record<string, Triangle[]> = {};
    const bare = new Map<number, string>();
    const skin: (readonly number[])[] = [];
    for (let i = 0; i < index.length; i += 3) {
      const corners = [index[i] ?? 0, index[i + 1] ?? 0, index[i + 2] ?? 0] as const;
      const kind = tintB[corners[0] * 4 + 3];
      if (kind === Kind.skin) skin.push(corners);
      for (const corner of corners) {
        const bone = BONES[skinIndex[corner * 4] ?? 0] ?? '';
        if (!LIMBS[bone.replace(/^Left|^Right/, '')] || (skinWeight[corner * 4] ?? 0) < 200) continue;
        if (kind === Kind.skin) bare.set(corner, bone);
        else if (kind === Kind.cloth) (cloth[bone] ??= []).push(new Triangle(point(corners[0]), point(corners[1]), point(corners[2])));
      }
    }
    const surrounded = new Set<number>();
    const [ray, hit] = [new Ray(), new Vector3()];
    for (const [vertex, bone] of bare) {
      const [from, to] = [bone, bone.slice(0, bone.startsWith('Left') ? 4 : 5) + (LIMBS[bone.replace(/^Left|^Right/, '')] ?? '')].map((name) => new Vector3(...(joints[BONES.indexOf(name)] ?? [0, 0, 0])));
      if (!from || !to) continue;
      const at = point(vertex);
      const middle = new Line3(from, to).closestPointToPoint(at, true, new Vector3());
      const axis = to.clone().sub(from).normalize();
      const out = at.clone().sub(middle);
      const reach = out.length() + REACH;
      const inside = [-EDGE, EDGE].every((shift) => {
        ray.set(middle.clone().addScaledVector(axis, shift), out.clone().normalize());
        return (cloth[bone] ?? []).some(({ a, b, c }) => ray.intersectTriangle(a, b, c, false, hit) !== null && hit.distanceTo(ray.origin) < reach);
      });
      if (inside) surrounded.add(vertex);
    }
    return skin.filter((corners) => corners.every((corner) => surrounded.has(corner))).length;
  }

  it('is left out wherever a sleeve or a leg surrounds it', () => {
    // Skirts show the legs inside them when a knee comes up.
    const tested = [PLAYER, ...ROLES.flatMap((role) => [0, 1, 2, 3].map((seed) => createAppearance(seed, role)))].filter(
      ({ worn }) => !worn.some(({ piece }) => piece.includes('skirt')),
    );
    expect(tested.map((who) => [wrapped(who), who.worn.map(({ piece }) => piece).join()]).filter(([count]) => count !== 0)).toEqual([]);
  }, 30_000);
});

describe('skeleton', () => {
  it('stands at rest without turning a bone', () => {
    const skeleton = createSkeleton('female', 2);
    skeleton.bones[0]?.updateMatrixWorld(true);
    skeleton.update();
    const at = new Vector3(0.1, 1.2, 0.05);
    const moved = at.clone();
    skeleton.bones.forEach((bone, i) => {
      const inverse = skeleton.boneInverses[i];
      if (!inverse) throw new Error('no inverse');
      moved.copy(at).applyMatrix4(inverse).applyMatrix4(bone.matrixWorld);
      expect(moved.distanceTo(at)).toBeLessThan(1e-4);
    });
  });

  it('has poses that keep both feet near the ground and the head up', () => {
    for (const [name, frames] of Object.entries(POSES)) {
      expect(frames.length, name).toBeGreaterThan(0);
      for (const pose of frames) {
        expect(pose.turns).toHaveLength(BONES.length * 4);
        const skeleton = createSkeleton('male', 0);
        const hips = skeleton.bones[0];
        if (!hips) throw new Error('no hips');
        applyPose(skeleton, hips.position.clone(), pose);
        hips.updateMatrixWorld(true);
        const place = (bone: string): Vector3 => new Vector3().setFromMatrixPosition(skeleton.bones[BONES.indexOf(bone)]?.matrixWorld ?? hips.matrixWorld);
        const [left, right, head] = [place('LeftFoot'), place('RightFoot'), place('Head')];
        expect(Math.min(left.y, right.y), name).toBeGreaterThan(-0.06);
        expect(Math.min(left.y, right.y), name).toBeLessThan(name === 'run' ? 0.45 : 0.3);
        expect(head.y - hips.position.y, name).toBeGreaterThan(0.4);
        const facing = new Vector3(0, 0, -1).applyQuaternion(skeleton.bones[BONES.indexOf('Head')]?.getWorldQuaternion(new Quaternion()) ?? new Quaternion());
        expect(Math.abs(facing.y), name).toBeLessThan(0.1);
      }
    }
  });
});

describe('far crowd', () => {
  it('gives every look, side and step a picture of its own', () => {
    const cells = new Set<string>();
    for (let look = 0; look < LOOKS; look++) for (let view = 0; view < 8; view++) for (let frame = 0; frame < 9; frame++) cells.add(cellOf(look, view, frame).join());
    expect(cells.size).toBe(LOOKS * 8 * 9);
  });

  it('shows someone walking away from their back', () => {
    // People face -z at no rotation, so a camera at +z sees their back, which is the first picture.
    expect(viewFrom(0, 0, 10)).toBe(0);
    expect(viewFrom(Math.PI, 0, 10)).toBe(4);
    expect(viewFrom(Math.PI / 2, 10, 0)).toBe(0);
    expect(viewFrom(-0.1, 0, 10)).toBe(0);
  });
});
