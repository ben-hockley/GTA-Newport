# Sky and time of day

`src/render/sky/` keeps the time, draws the sky and lights the scene. A game day takes 48 minutes and starts at 09:30 on an autumn day. Times are GMT all year.

## Look at an hour

Add these to the game's address, for example <http://localhost:5173/?time=17:15&day-minutes=6>:

| Part | Values |
| --- | --- |
| `time` | `00:00` to `23:59` |
| `season` | `spring`, `summer`, `autumn` or `winter`. Changes the path of the sun and the length of the day |
| `day-minutes` | Real minutes in a game day |
| `weather` | A name from `Weather` in `src/engine/events.ts`. Keeps that weather. Without it the weather changes by itself: see [weather.md](weather.md) |

`npm run shot -- --time 17:15 --weather overcast` works too.

## Use the time

Everything outside `src/render/` listens for `timeChanged`, which comes every game minute and at once after a jump. Inside `src/render/`, and in `src/main.ts`:

```ts
import { clock } from '../sky/clock.ts';

clock.hours;     // 0 up to 24
clock.set(7);    // Jump to a time of the same day
clock.skip(8);   // Sleep for eight hours
```

## For the lighting pipeline

[lighting.md](lighting.md) describes what uses these.

`currentSky()` in `sky.system.ts` gives the running sky.

- `light` is one `DirectionalLight` that is the sun by day and the moon at night. It changes from one to the other while it gives no light, so one set of shadow maps does for both.
- `darkness` goes from 0 by day to 1 when lamps are needed.
- The haze is `scene.fogNode`. It takes its colour from the horizon, so far hills end in the sky behind them.
- Exposure, AgX and the colour grade happen in the renderer's tone mapping (`grade.ts`). A `RenderPipeline` that ends with three's own output step gets all three. One with its own output step should call `applyGrade` after tone mapping.

## Weather

[weather.md](weather.md) describes what decides the weather. After a `weatherChanged` the sky turns towards that weather's row of `WEATHER_LOOKS` in `look.ts` over about 25 seconds.

## Change the look

`KEYS` in `look.ts` holds colours, haze, exposure and grade for eight heights of the sun, from deep night to a summer noon. Values between them are blended, and a test fails if the light would jump.

## How it stays cheap

- The air and the clouds are drawn into a flat map of the whole sky, one of 64 tiles per frame (`map.ts`). The last finished map is on show meanwhile, so the dome only reads a picture. It moves the clouds on between maps, so they do not jump when a new one arrives. All the layers cross the view at the same speed for this reason.
- The sun, the moon and the stars are drawn afresh every frame, to keep them sharp.
- The light that the sky gives (`scene.environment`) reads the same map. It is redrawn one small piece at a time, every other frame. A full round takes 72 frames.
- After a jump in time or an instant change of weather, the map and the light are redrawn at once. With a short `day-minutes`, more tiles are drawn per frame.
- The sky is drawn after everything solid, so hidden parts cost nothing.
- To measure it, time `Sky.update` and the picture separately. `GPUTimer` counts from the first pass to the last, and the pieces are drawn early in the frame, so one timer around both also counts the wait between them.
- The clouds are flat patterns shaded as if they had depth. They cannot be flown through, and they cast no shadows on the ground.
