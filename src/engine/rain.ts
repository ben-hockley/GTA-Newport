/**
 * What rain does to surfaces, for materials in any folder:
 *
 *     const slope = rings(positionWorld);               // on standing water
 *     const { slope, water } = trickles(place, seed);  // on glass and paint, `place` in metres
 *
 * `src/render/weather/` writes to `rainState`. Everybody else only reads it.
 */
import { exp, float, floor, Fn, fract, fwidth, If, ivec2, max, mix, sin, smoothstep, textureLoad, uniform, vec2, vec3 } from 'three/tsl';
import { DepthTexture, FloatType, NearestFilter, type Node, Vector2 } from 'three/webgpu';

type Float = Node<'float'>;
type Vec2 = Node<'vec2'>;
type Vec3 = Node<'vec3'>;

export const rainState = {
  /** How hard it rains, 0 to 1. */
  rain: uniform(0),
  /** 0 dry to 1 soaked, as in `weatherChanged`. */
  wetness: uniform(0),
  /** Seconds. Stands still while the game is paused. */
  time: uniform(0),
};

/** The latest flash of lightning. `src/render/weather/` counts them, and `src/audio/` makes the thunder. */
export const lightning = {
  /** Flashes since the game began. */
  count: 0,
  /** Unit vector over the ground towards it. */
  x: 0,
  z: -1,
};

const ROOF_PIXELS = 1024;

/**
 * How high the topmost surface is at every place around the camera, as a picture taken from straight above. Below
 * it is shelter. `src/render/weather/shelter.ts` takes the picture, but only while it rains.
 */
export const roofs = {
  depth: new DepthTexture(ROOF_PIXELS, ROOF_PIXELS, FloatType),
  pixels: ROOF_PIXELS,
  /** Metres along each side. */
  side: 72,
  /** Metres from the top of what it sees to the bottom. */
  range: 260,
  /** North-west corner. */
  corner: uniform(new Vector2()),
  top: uniform(0),
};
roofs.depth.name = 'Roofs';
roofs.depth.minFilter = roofs.depth.magFilter = NearestFilter;

/** Height of the topmost surface, in metres. Outside the square it is that of the nearest place inside. */
export function roofAt(place: Vec2): Float {
  const pixel = ivec2(place.sub(roofs.corner).mul(roofs.pixels / roofs.side).clamp(0, roofs.pixels - 1));
  return roofs.top.sub(textureLoad(roofs.depth, pixel).r.mul(roofs.range));
}

/** Three numbers from 0 to 1 for each cell of a grid. */
const scatter = (cell: Vec3): Vec3 => {
  const p = fract(cell.mul(vec3(0.1031, 0.103, 0.0973)));
  const q = p.add(p.dot(p.yxz.add(33.33)));
  return fract(q.xxy.add(q.yxx).mul(q.zyx));
};

/** Metres between raindrops that land together, for the two layers of rings. */
const RING_CELLS = [0.4, 0.23] as const;
/** Rings that each place sees in a second. */
const RING_RATE = 1.5;

/**
 * How far standing water leans east and south, from the rings that raindrops make. Add it to the normal. It is 0
 * when it does not rain, and fades out where a ring would be smaller than a few pixels.
 */
export const rings = (position: Vec3): Vec2 =>
  Fn(() => {
    const place = position.xz;
    const slope = vec2(0).toVar();
    const pixel = max(fwidth(place.x), fwidth(place.y)).toVar();
    If(rainState.rain.greaterThan(0.02).and(pixel.lessThan(0.03)), () => {
      const layerOf = (size: number, layer: number, share: Float): void => {
        const at = place.div(size).add(layer * 17.3);
        const cell = floor(at);
        const offset = scatter(vec3(cell, layer * 7 + 1)).x;
        const beat = rainState.time.mul(RING_RATE).add(offset);
        const age = fract(beat);
        const drop = scatter(vec3(cell, floor(beat).mod(512).add(layer * 600))).toVar();
        // Kept away from the edges of the cell, because the next cell knows nothing about it.
        const from = fract(at).sub(drop.xy.mul(0.3).add(0.35)).toVar();
        const away = from.length().max(0.001).toVar();
        const front = age.mul(0.42);
        const wave = sin(away.sub(front).mul(46)).mul(exp(away.sub(front).mul(9).pow(2).negate()));
        const strength = age.oneMinus().pow(2).mul(smoothstep(0.02, 0.22, age)).mul(smoothstep(drop.z, drop.z.add(0.1), rainState.rain.mul(1.1))).mul(share);
        slope.addAssign(from.div(away).mul(wave).mul(strength));
      };
      layerOf(RING_CELLS[0], 0, float(1));
      // The small ones are gone sooner.
      If(pixel.lessThan(0.016), () => {
        layerOf(RING_CELLS[1], 1, smoothstep(0.016, 0.009, pixel));
      });
      slope.mulAssign(smoothstep(0.03, 0.01, pixel).mul(smoothstep(0.6, 0.3, roofAt(place).sub(position.y))).mul(0.4));
    });
    return slope;
  })();

/** Size of a cell in metres and slant, for the two grids of hanging drops. */
const BEADS = [[0.037, 0.45], [0.019, -0.3]] as const;

export interface Trickles {
  /** How far the water leans, to the right and up. */
  readonly slope: Vec2;
  /** 0 where the surface only has a film on it, to 1 on a drop or a running streak. */
  readonly water: Float;
}

/**
 * Drops that sit on an upright surface and streaks that run down it. `place` is in metres, to the right and up.
 * `seed` keeps neighbouring panes apart.
 */
export function trickles(place: Vec2, seed: Float = float(0)): Trickles {
  const result = Fn(() => {
    const sum = vec3(0).toVar();
    const wet = rainState.wetness;
    const pixel = max(fwidth(place.x), fwidth(place.y)).toVar();
    If(wet.greaterThan(0.05).and(pixel.lessThan(0.03)), () => {
      // Drops that hang still, a few millimetres wide.
      BEADS.forEach(([size, turn], layer) => {
        // Two grids at an angle to each other, each with many empty cells, or the grid would show.
        const at = vec2(place.x.add(place.y.mul(turn)), place.y.sub(place.x.mul(turn))).div(size);
        const cell = floor(at);
        const luck = scatter(vec3(cell, seed.mul(31).add(3 + layer * 9))).toVar();
        const own = scatter(vec3(cell.yx, seed.mul(13).add(21 + layer * 5))).toVar();
        const radius = own.z.mul(own.z).mul(0.17).add(0.08).toVar();
        const off = fract(at).sub(luck.xy.mul(0.5).add(0.25)).toVar();
        const there = smoothstep(luck.z, luck.z.add(0.08), wet.mul(0.6));
        const bead = smoothstep(radius, radius.mul(0.35), off.length()).mul(there).toVar();
        sum.addAssign(vec3(off.div(radius).mul(bead).mul(0.8), bead.mul(0.7)));
      });

      // Streaks: a drop runs down each lane in jerks and leaves a wet line above it.
      const lane = place.x.div(0.11);
      const column = floor(lane);
      const own = scatter(vec3(column, seed.mul(57).add(11), 5)).toVar();
      const run = rainState.time.mul(own.x.mul(0.1).add(0.07)).add(own.y.mul(9)).add(place.y.div(1.3)).toVar();
      const jerk = run.add(sin(run.mul(11).add(own.z.mul(6))).mul(0.035));
      const along = fract(jerk).toVar();
      const wander = sin(place.y.mul(17).add(own.y.mul(40))).mul(0.09).add(sin(place.y.mul(41).add(own.x.mul(20))).mul(0.04));
      const across = fract(lane).sub(own.z.mul(0.4).add(0.3)).sub(wander).toVar();
      // `along` is 0 at the running drop and grows upwards behind it.
      const width = mix(float(0.1), float(0.035), smoothstep(0, 0.12, along)).toVar();
      const line = smoothstep(width, width.mul(0.3), across.abs()).mul(smoothstep(0.75, 0.05, along)).mul(smoothstep(0, 0.012, along));
      const flowing = line.mul(smoothstep(own.y.mul(0.8), own.y.mul(0.8).add(0.2), rainState.rain.mul(1.2))).toVar();
      sum.addAssign(vec3(across.div(width).mul(flowing).mul(0.7), 0, flowing));
      sum.mulAssign(smoothstep(0.03, 0.008, pixel));
    });
    return sum;
  })();
  return { slope: result.xy, water: result.z.clamp(0, 1) };
}
