# Lighting and post-processing

`src/render/lighting/` lights the scene and `src/render/pipeline/` turns it into the finished picture. The sky and the sun come from `src/render/sky/`: see [sky.md](sky.md).

## Look at it

With the game running, <http://localhost:5173/dev/lighting> shows a street of generated buildings with everything switched on. Add these to its address:

| Part | Values |
| --- | --- |
| `view` | `street`, `corner`, `sun`, `above` or `car` |
| `time`, `season`, `weather` | Hours such as `20.5`, a season, and a name from `Weather` in `src/engine/events.ts` |
| `wet`, `rain` | 0 to 1 each. They follow the weather if left out |
| `car=1` | Sends a plain car past at 100 km/h, to look for trails |

These work here and in the game:

| Part | Values |
| --- | --- |
| `graphics` | `low`, `medium` or `high` |
| `with`, `without` | Names of effects with commas between them: `shadows`, `lamp-shadows`, `lamps`, `occlusion`, `reflections`, `bounce`, `contact-shadows`, `bloom`, `upscaling`, `motion-blur`, `depth-of-field` |

For example, <http://localhost:5173/dev/lighting?time=21&weather=heavyRain&car=1&view=car&without=bloom>. To measure what an effect costs, run `npm run bench` with and without it.

## Add a lamp

Any folder can do this. It is meant for street lamps, headlights and lit signs:

```ts
import { lamps } from '../../engine/lamps.ts';

const lamp = lamps.add({ position: [4, 6, -2], colour: '#ffd9a0', candela: 30, range: 25 });
lamp.on = false;
lamps.remove(lamp);
```

- Move `lamp.position` and `lamp.direction` as often as needed. Give a headlight a narrow `angle` and a direction.
- There may be thousands. The closest 192 are lit on Medium, and the two closest cast shadows. Keep `range` short, because each pixel pays for every lamp that reaches it.
- Lamps go out by day unless `always` is set.
- Do not add lights with `castShadow` to the scene. Each one makes three rebuild every shader. Plain point and spot lights are fine for a flash.

`src/street-lamps.ts` gives every lamp post its light. A post that is knocked over keeps its light for now.

## How it works

- **Sun shadows** (`cascades.ts`): three maps reach 220 m. The first is drawn every frame, the second every other frame and the third every fourth.
- **Lamps** (`lamp-lights.ts`): a fixed set of lights moves from lamp to lamp. three sorts them into clusters, so a pixel only counts those near it.
- **Bounced light** (`probe-bake.ts`, `probe-field.ts`, `bounce.ts`): when `chunkLoaded` is sent, rays through the chunk's colliders find how much sky each place sees and how much sunlight the walls around it throw back, for five times of day. This takes 1 ms per frame until it is done. The game blends the times by the clock. Solid ground and walls must therefore be in the `static` collision group before `chunkLoaded`.
- **The picture** (`pipeline.ts`): its first comment lists the steps in order. `quality.ts` holds the presets.

## Reflections that do not blind

`glare` in `bounce.ts` holds how much to do about it. `Picture` sets it every frame.

- **Sunlight on anything** mirrors at most 3 times white by day, and 0.9 times white on level ground and water. Lamps at night are left alone.
- **The lacquer on vehicles** has the same limit of 3 times white. three keeps the light in a clear coat in `clearcoatSpecularDirect`, apart from the rest, so it needs its own line.
- **Wet, level ground below a clear sky** mirrors 19 to 42% of the sky (`WET_SKY`), and less where buildings hide it. Below a grey sky, and at night, it mirrors all of it.
- **Lit signs and windows** in wet ground are held to 1.7 times white and smeared upright (`smearReflections` in `reflections.ts`), or the single ray per pixel would leave ragged white patches.

A single pixel that is thousands of times brighter than white is enough to hide a building, because the upscaler enlarges it and bloom spreads it. Two things guard against that:

- `Pipeline` counts nothing in the scene as brighter than 64 (`BRIGHTEST` in `pipeline.ts`). This is a safety net. It does not repair the material, which still shows as a bright patch.
- A shader must not divide by, or raise to a power, something that can run away. The white disc over the Riverfront Theatre (#164) came from `glass.ts`: from eye level with the sill of a window, the room behind it was worked out as lying far in front of the glass, where its daylight grew without end.

The software browser that takes shots draws such a pixel dark, so look for this on a real graphics card.

`BounceNode` changes `totalScatteringDielectric` and `clearcoatSpecularDirect` of three's `PhysicalLightingModel`, which three does not document. Check them after updating three.

## Rules for materials

- **A material can read 16 textures**, and this uses about 6 of them: sun shadows, lamp shadows, probes, clusters, the sky's light and haze. `shadow-layers.ts` keeps each kind of shadow map in one texture for that reason. A material with more than 10 textures of its own fails to compile in some views.
- **Movement**: materials with a `positionNode` count as standing still. One that moves its vertices a lot smears a little.
- **Wet ground** reflects if it is flat, `surfaceState.wetness` is above 0 and its roughness is below about 0.4.
- Draw without multisampling. The upscaler smooths edges.

## Known limits

- Reflections only hold what is on screen. Elsewhere wet ground reflects the sky.
- Motion blur and depth of field are only in the address until `Settings` has fields for them (#41).
- The first time a street is seen, the game still pauses for up to about 0.2 s on Medium while detailed building meshes are made (#13).

## Speed

Measured on the reference laptop on 23 December 2026, on battery, at 1920x1080. The budget is 28 ms of GPU time, 30 fps and 1% lows above 25.

| Where | GPU time | Average | 1% lows |
| --- | --- | --- | --- |
| `/dev/lighting`, Medium, noon | 13.1 ms | 73 fps | see below |
| `/dev/lighting`, Medium, 21:00 in heavy rain | 13.7 ms | 70 fps | see below |
| The game, Medium, 21:00 | 8.7 ms | 112 fps | 39 fps |

On `/dev/lighting` in heavy rain, the first trip along the street has 1% lows of 7 to 9 fps because of those pauses. The second has 48 to 57 fps. On High the second trip averages 54 fps with 1% lows of 33 to 37.

`Picture.prepare()` compiles the shaders of everything in the scene in the background, in view or not, and of one hidden thing of each kind (`unseen.ts`). The game calls it after every `chunkLoaded`. Something whose shaders are not ready yet is left out of the picture until they are.
