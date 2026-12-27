import {
  abs,
  attribute,
  cameraPosition,
  clamp,
  dot,
  exp,
  float,
  floor,
  fract,
  fwidth,
  max,
  min,
  mix,
  normalWorldGeometry,
  normalize,
  positionWorld,
  select,
  sin,
  smoothstep,
  step,
  transformNormalToView,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { MeshPhysicalNodeMaterial, type Node } from 'three/webgpu';
import { trickles } from '../../engine/rain.ts';
import { ROOM_KINDS, type RoomKind, SEEDS } from './builder.ts';
import { TINT_RANGE } from './merge.ts';
import { windowLight } from './night.ts';

type Float = Node<'float'>;
type Vec2 = Node<'vec2'>;
type Vec3 = Node<'vec3'>;

const hash = (x: Float): Float => fract(sin(x.mul(127.1).add(11.7)).mul(4375.5453));
const hash2 = (p: Vec2): Float => hash(p.x.mul(0.731).add(p.y.mul(5.317)));

/** The colour stored in a building's mesh. */
export const storedTint = (): Vec3 => {
  const stored = attribute<'vec4'>('tint', 'vec4').rgb;
  return stored.mul(stored).mul(TINT_RANGE);
};

/** 1 inside a rectangle, 0 outside. */
const inside = (p: Vec2, x0: Float | number, x1: Float | number, y0: Float | number, y1: Float | number): Float =>
  step(x0, p.x).mul(step(p.x, x1)).mul(step(y0, p.y)).mul(step(p.y, y1));

/** Share of a light group that is lit. Groups are in the order of `LIGHT_GROUPS`. */
export function litShare(group: Float): Float {
  const { home, shop, office } = windowLight;
  return select(group.lessThan(0.5), home, select(group.lessThan(1.5), shop, select(group.lessThan(2.5), office, select(group.lessThan(3.5), float(1), float(0)))));
}

/**
 * Window glass with a room behind it. There is no geometry inside: the shader works out where the line
 * of sight meets the walls, floor and ceiling of a box, and draws furniture, goods and curtains there.
 *
 * Attributes: `uv` is the place on the glass in metres from the room's lower left corner; `room` holds
 * its width, height and depth and `kind + seed`; `pane` holds the opening's left, bottom and width, and
 * `height + 100 * light group`; `tint` is the colour of the curtains.
 */
export function createGlass(): MeshPhysicalNodeMaterial {
  const room = attribute<'vec4'>('room', 'vec4');
  const pane = attribute<'vec4'>('pane', 'vec4');
  const size = room.xyz;
  const kind = floor(room.w);
  // Rounded, because the hashes below would turn the smallest error into noise.
  const seed = floor(fract(room.w).mul(SEEDS)).add(0.5).div(SEEDS);
  const [r1, r2, r3, r4] = [hash(seed), hash(seed.add(3.1)), hash(seed.add(7.7)), hash(seed.add(12.9))];
  const group = floor(pane.w.div(100));
  const opening = vec4(pane.xyz, pane.w.sub(group.mul(100)));
  const is = (name: RoomKind): Float => {
    const at = ROOM_KINDS.indexOf(name);
    return step(at - 0.5, kind).mul(step(kind, at + 0.5));
  };
  const [shop, office, store] = [is('shop'), is('office'), is('store')];

  // The line of sight: x to the right, y up and z into the room.
  const out = normalWorldGeometry;
  const along = normalize(vec3(out.z, 0, out.x.negate()));
  const view = positionWorld.sub(cameraPosition);
  const raw = normalize(vec3(dot(view, along), view.y, dot(view, out).negate().max(0.02)));
  const safe = (v: Float): Float => select(abs(v).lessThan(1e-4), float(1e-4), v);
  const ray = vec3(safe(raw.x), safe(raw.y), raw.z);
  // Rain on the glass bends what is seen through it.
  const rain = trickles(uv(), seed);
  const start = uv().add(rain.slope.mul(0.035));

  // What a shop sells: goods on shelves, a few things on show, or coffee at tables.
  const shelves = shop.mul(step(r4, 0.55));
  const cafe = shop.mul(step(0.8, r4));
  const boutique = shop.sub(shelves).sub(cafe);

  // --- The box ------------------------------------------------------------------------------------
  const tx = step(0, ray.x).mul(size.x).sub(start.x).div(ray.x);
  const ty = step(0, ray.y).mul(size.y).sub(start.y).div(ray.y);
  const tz = size.z.div(ray.z);
  // Never in front of the glass. Some panes start a little below the floor of the room behind them. From eye level with that
  // strip the sight line would meet the floor far in front of the window, where the daylight below grows without end.
  const reach = min(tx, min(ty, tz)).max(0);
  const hit = vec3(start, 0).add(ray.mul(reach));
  const onBack = step(tz, min(tx, ty));
  const onFloor = step(ty, min(tx, tz)).mul(step(ray.y, 0));
  const onCeiling = step(ty, min(tx, tz)).mul(step(0, ray.y));

  const paper = mix(mix(vec3(0.42, 0.38, 0.3), vec3(0.3, 0.35, 0.34), r1), vec3(0.42, 0.29, 0.24), step(0.7, r2));
  const plain = mix(paper, vec3(0.44, 0.44, 0.42), max(office, shop));
  const wall = mix(plain, vec3(0.16, 0.12, 0.1), store);
  // A door, two pictures and a skirting board on the back wall.
  const doorAt = r3.mul(size.x.sub(1.2)).add(0.2);
  const pictureAt = fract(r3.add(0.5)).mul(size.x.sub(1)).add(0.2);
  const door = inside(hit.xy, doorAt, doorAt.add(0.82), 0, 2.02);
  const picture = inside(hit.xy, pictureAt, pictureAt.add(r4.mul(0.5).add(0.35)), 1.25, r2.mul(0.4).add(1.6));
  let back: Vec3 = mix(wall, wall.mul(0.45).add(0.05), door);
  back = mix(back, mix(vec3(0.08, 0.1, 0.13), vec3(0.3, 0.22, 0.12), r1), picture.mul(float(1).sub(max(shop, store))));

  const cloth = (at: Float): Vec3 => mix(mix(vec3(0.17, 0.12, 0.09), vec3(0.12, 0.15, 0.2), at), vec3(0.24, 0.07, 0.06), step(0.8, at));

  /** Rows of goods: boxes and tins on shelves. */
  const goods = (p: Vec2, salt: number): Vec3 => {
    const shelf = fract(p.y.div(0.38));
    const cell = vec2(floor(p.x.div(0.17)), floor(p.y.div(0.38)));
    const pick = hash2(cell.add(seed.mul(31).add(salt)));
    const colour = vec3(hash(pick.add(0.13)), hash(pick.add(0.51)), hash(pick.add(0.89)));
    const muted = mix(vec3(dot(colour, vec3(0.33))), colour, 0.35).mul(0.3).add(0.015);
    const tall = step(shelf, hash(pick.add(0.7)).mul(0.45).add(0.4));
    // Too small to tell apart from across the street, where they would only flicker.
    const clear = smoothstep(0.75, 0.2, max(fwidth(p.x).div(0.17), fwidth(p.y).div(0.38)));
    return mix(vec3(0.09, 0.085, 0.08), mix(vec3(0.03, 0.027, 0.025), muted, tall.mul(step(0.08, shelf))), clear);
  };
  back = mix(back, goods(hit.xy, 0), shelves.mul(step(hit.y, 2.1)));
  const board = step(0.12, fract(hit.x.div(1.3))).mul(inside(hit.xy, 0, size.x, 1.5, 2.3));
  back = mix(back, mix(vec3(0.05, 0.055, 0.05), cloth(r1), 0.4), cafe.mul(board));
  // Clothes on two rails, one above the other.
  const garments = cloth(hash(floor(hit.x.div(0.07)).mul(0.37).add(seed))).mul(hash(floor(hit.x.div(0.07)).mul(0.11)).mul(0.7).add(0.5));
  const rails = max(inside(hit.xy, 0, size.x, 0.25, 1.05), inside(hit.xy, 0, size.x, 1.3, 2.15)).mul(step(0.15, fract(hit.x.div(1.9))));
  const farGarments = mix(vec3(0.12, 0.09, 0.08), garments, smoothstep(0.7, 0.2, fwidth(hit.x).div(0.07)));
  back = mix(back, mix(back.mul(0.6), farGarments, rails), boutique);
  const lining = mix(wall.mul(mix(float(0.85), mix(float(0.3), float(0.6), step(0.5, fract(hit.z.div(1.5)))), shop)), goods(vec2(hit.z, hit.y), 5), shelves.mul(step(hit.y, 1.9)).mul(0.9));
  const carpet = mix(mix(vec3(0.13, 0.09, 0.06), vec3(0.13, 0.13, 0.14), r2), vec3(0.24, 0.23, 0.21), shop);
  const rows = step(0.72, fract(hit.z.div(1.8))).mul(step(0.18, fract(hit.x.div(1.6)))).mul(max(office, shop));
  const bulb = exp(vec2(hit.x.sub(size.x.mul(0.5)), hit.z.sub(size.z.mul(0.5))).length().mul(-5));
  const lamp = mix(bulb, rows, max(office, shop)).mul(onCeiling);
  let inner: Vec3 = select(onBack.greaterThan(0.5), back, select(onFloor.greaterThan(0.5), carpet, select(onCeiling.greaterThan(0.5), vec3(0.5), lining)));

  // --- Things standing in the room, on an upright sheet part of the way in ---------------------------
  const standing = (depth: Float): { p: Vec2; there: Float } => {
    const t = depth.div(ray.z);
    return { p: start.add(ray.xy.mul(t)), there: step(t, reach) };
  };
  const mid = standing(mix(size.z.mul(0.5), float(1.1), shop));
  const sofaAt = r1.mul(size.x.sub(2)).max(0.1);
  const sofa = max(inside(mid.p, sofaAt, sofaAt.add(1.75), 0.1, 0.48), inside(mid.p, sofaAt.add(0.08), sofaAt.add(1.67), 0.1, 0.86));
  const lampAt = fract(sofaAt.div(size.x).add(0.55)).mul(size.x);
  const lampX = abs(mid.p.x.sub(lampAt));
  const stand = max(step(lampX, 0.015).mul(step(mid.p.y, 1.45)), step(lampX, float(1.62).sub(mid.p.y).mul(0.35).add(0.12)).mul(step(1.38, mid.p.y)).mul(step(mid.p.y, 1.66)));
  const furnished = float(1).sub(max(max(office, shop), store));
  const desk = max(inside(mid.p, 0.2, size.x.sub(0.2), 0.68, 0.74), step(fract(mid.p.x.div(1.45)), 0.4).mul(inside(mid.p, 0.1, size.x, 0.82, 1.18)));
  const racks = step(0.24, fract(mid.p.x.div(1.7).add(r1))).mul(inside(mid.p, 0, size.x, 0.02, mix(float(1.05), float(1.5), r2)));
  const crates = step(mid.p.y, floor(hash(floor(mid.p.x.div(0.8)).add(seed.mul(9))).mul(3)).mul(0.62)).mul(step(0.06, fract(mid.p.x.div(0.8))));
  // Dressed figures and plinths in a shop window, and tables with chairs in a café.
  const slot = floor(mid.p.x.div(0.95));
  const luck = hash(slot.add(seed.mul(13)));
  const off = abs(fract(mid.p.x.div(0.95)).sub(0.5)).mul(0.95);
  const y = mid.p.y;
  // Half as wide as the figure at each height: legs, hips, waist, shoulders and neck.
  const outline = mix(
    mix(mix(float(0.13), float(0.17), smoothstep(0.35, 0.95, y)), float(0.12), smoothstep(0.98, 1.16, y)),
    mix(float(0.2), float(0.045), smoothstep(1.4, 1.5, y)),
    smoothstep(1.16, 1.36, y),
  );
  const legs = float(1).sub(step(off, 0.02).mul(step(y, 0.85)));
  const standHere = step(0.45, luck);
  const figure = step(off, outline).mul(inside(mid.p, 0, size.x, 0.32, 1.56)).mul(legs).mul(standHere);
  const head = step(vec2(off.mul(1.3), y.sub(1.67)).length(), 0.115).mul(standHere);
  const plinth = step(off, 0.3).mul(step(mid.p.y, luck.mul(0.5).add(0.45))).mul(step(luck, 0.32));
  const table = max(step(off, 0.36).mul(inside(mid.p, 0, size.x, 0.7, 0.74)), step(off, 0.03).mul(step(mid.p.y, 0.72)));
  const chair = max(inside(vec2(off, mid.p.y), 0.36, 0.4, 0, 0.92), inside(vec2(off, mid.p.y), 0.24, 0.4, 0.42, 0.46));
  const show = (cover: Float, colour: Vec3): void => {
    inner = mix(inner, colour, cover.mul(mid.there));
  };
  show(sofa.mul(furnished), cloth(r4));
  show(stand.mul(furnished), vec3(0.42, 0.36, 0.24));
  show(desk.mul(office), vec3(0.09, 0.09, 0.1));
  show(racks.mul(shelves), goods(mid.p, 9));
  show(figure.mul(boutique), cloth(hash(luck.add(2.3))).mul(select(y.greaterThan(0.98), float(0.75), float(0.3))));
  show(head.mul(boutique), vec3(0.3, 0.28, 0.25));
  show(plinth.mul(boutique), vec3(0.4, 0.39, 0.36));
  show(max(table, chair).mul(cafe), vec3(0.1, 0.06, 0.035));
  show(crates.mul(store), vec3(0.2, 0.14, 0.08));

  // Daylight fades towards the back, and lamps light what is near them.
  const daylight = exp(hit.z.mul(-0.42)).mul(0.36).add(0.015).mul(mix(float(1), float(0.45), store));
  const below = vec3(size.x.mul(0.5), size.y, size.z.mul(0.5)).sub(hit).length();
  const lamplight = mix(float(1.5).div(below.mul(below).mul(0.35).add(1)), mix(float(0.95), float(0.45), smoothstep(1, 5, hit.z)), max(office, shop));

  // --- Curtains, nets and blinds, just behind the glass ------------------------------------------------
  const near = start.add(ray.xy.div(ray.z).mul(0.09));
  const across = near.x.sub(opening.x).div(opening.z);
  const up = near.y.sub(opening.y).div(opening.w);
  const folds = sin(near.x.mul(58).add(sin(near.x.mul(17).add(seed.mul(40))).mul(2))).mul(0.5).add(0.5);
  const drape = step(across, r2.mul(0.13).add(0.13)).add(step(float(1).sub(across), r3.mul(0.13).add(0.13))).min(1);
  const shut = float(1).sub(step(abs(across.sub(0.5)), step(0.6, r3).mul(0.035)));
  const net = smoothstep(0.25, 1, folds).mul(0.2).add(0.6).mul(step(up, select(r4.greaterThan(0.6), float(0.52), float(1))));
  const roller = step(float(1).sub(up), r2.mul(0.6).add(0.12));
  const slat = fract(near.y.div(0.05));
  const slats = step(float(1).sub(up), select(r3.greaterThan(0.35), float(1), r2)).mul(smoothstep(0.62, 0.78, slat.add(r4.mul(0.25))).oneMinus());
  const heavy = clamp(is('curtains').add(is('nets')).mul(drape).add(is('drawn').mul(shut)), 0, 1);
  const cover = clamp(heavy.add(is('blind').mul(roller)).add(is('slats').mul(slats)), 0, 1);
  const tint = storedTint();
  const pale = mix(tint, vec3(0.5, 0.49, 0.45), is('slats').mul(0.8));
  const hanging = pale.mul(mix(float(1), folds.mul(0.6).add(0.45), heavy)).mul(mix(float(1), slat.mul(0.35).add(0.7), is('slats')));

  const threshold = seed;
  const lit = step(threshold, litShare(group));
  const warmth = mix(mix(vec3(1, 0.62, 0.3), vec3(1, 0.78, 0.5), r1), vec3(0.85, 0.97, 1), max(office, shop).mul(0.75));
  const veil = is('nets').mul(net).mul(float(1).sub(cover));
  const byDay = mix(mix(inner.mul(daylight), vec3(0.27, 0.275, 0.26), veil), hanging.mul(0.5), cover);
  const glow = inner.mul(lamplight).add(lamp.mul(vec3(3)));
  const byLamp = mix(mix(glow, vec3(0.42), veil.mul(0.7)), hanging.mul(0.55), cover).mul(warmth);
  const strength = mix(float(0.22), float(1), windowLight.dark).mul(mix(float(1), float(0.6), shop));

  // --- The glass itself ---------------------------------------------------------------------------------
  // Dirt gathers in the corners, and old panes are never quite flat.
  const edge = min(min(start.x.sub(opening.x), opening.x.add(opening.z).sub(start.x)), min(start.y.sub(opening.y), opening.y.add(opening.w).sub(start.y)));
  const film = exp(edge.mul(-14)).mul(0.35).add(0.035).mul(mix(float(1), float(2.2), store));
  const material = new MeshPhysicalNodeMaterial({ name: 'building-glass' });
  material.colorNode = vec4(mix(byDay.mul(0.8), vec3(0.2, 0.19, 0.17), film), 1);
  material.emissiveNode = byLamp.mul(lit).mul(strength).mul(float(1).sub(film)).mul(float(1).sub(rain.water.mul(0.4)));
  material.roughnessNode = mix(film.mul(0.9).add(0.06).min(0.6), float(0.04), rain.water);
  material.metalnessNode = float(0);
  // Two or four surfaces reflect, not one, so more than plain glass would.
  material.ior = 1.95;
  const wave = vec2(
    sin(start.y.mul(3.1).add(seed.mul(50))).add(sin(start.x.mul(5.3).add(start.y.mul(2)))),
    sin(start.x.mul(2.7).add(seed.mul(70))).add(sin(start.y.mul(4.9).sub(start.x))),
  ).mul(0.006).add(vec2(r1.sub(0.5), r2.sub(0.5)).mul(0.03)).add(rain.slope.mul(0.4));
  material.normalNode = transformNormalToView(normalize(out.add(along.mul(wave.x)).add(vec3(0, wave.y, 0))));
  return material;
}
