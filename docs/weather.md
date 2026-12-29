# Weather

`src/render/weather/` decides the weather, draws the rain and makes the streets wet. What the sky looks like in each weather is in `src/render/sky/look.ts`: see [sky.md](sky.md).

## Look at a weather

Add `weather` to the game's address to keep one weather, for example <http://localhost:5173/?weather=heavyRain&time=21:00>. The names are `clear`, `brokenCloud`, `overcast`, `drizzle`, `heavyRain`, `fog` and `storm`. Without it the weather changes by itself.

`npm run shot -- --weather rain` works too, and so does the menu on <http://localhost:5173/dev/lighting>, where `rain` and `wet` in the address set each from 0 to 1. <http://localhost:5173/dev/streaming?weather=heavyRain&time=21:00> shows the rain on the real streets with made-up buildings.

## Use the weather

Everything outside `src/render/` listens for `weatherChanged`, which comes at the start, when the weather turns and while the values move:

| Value | Meaning |
| --- | --- |
| `weather` | The current weather, or the one being blended to |
| `wetness` | 0 dry to 1 soaked. Heavy rain takes about a minute to soak a street, which then takes 6 to 14 minutes to dry |
| `roadGrip` | Multiplies tyre grip: 1 when dry, about 0.7 in heavy rain |
| `visibility` | How far drivers and people can see, in metres: about 3,500 when clear, 700 in heavy rain and 150 in fog. It does not count darkness |

It follows the game's clock, so a night's sleep dries the streets. Inside `src/render/`, `currentClimate()` in `weather.system.ts` also has `rain`, from 0 to 1.

`KINDS` in `climate.ts` holds how long each weather lasts, what may follow it, how hard it rains and how fast streets dry. It is cloudy more than half of the time and rains for a quarter to a third of it. The seed is fixed, so every new game begins with the same weather. A saved game goes on with the weather that it would have had.

## Make something wet

`src/engine/rain.ts` works from any folder:

```ts
import { rings, trickles } from '../../engine/rain.ts';

const lean = rings(positionWorld);                 // Rings on standing water
const { slope, water } = trickles(place, seed);    // Drops and streaks on glass and paint
```

Both return how far the water leans, to add to the normal, and fade out with distance. Materials from `materials.get`, windows, props and road puddles have them already. **Cars** (#23) should use `trickles` on paint and glass, and make paint darker and shinier with `rainState.wetness`.

Leaves and other things that rain falls through need `userData.leaky = true` on their mesh.

## How it works

- **Falling rain** (`drops.ts`) is one draw call of up to 20,000 streaks, and one of up to 5,000 splashes. The vertex shader works out every place from the drop's number and the time. The 10 closest lamps light the drops, headlights included.
- **Drawn late** (`src/render/pipeline/air.ts`): the upscaler would take rain for noise and wipe it out, so rain is drawn after upscaling, at 1080 lines at most. Other small, fast things in the air can use `air.add` too.
- **Shelter** (`shelter.ts`): a depth picture from straight above covers 72 m around the camera. Rain and rings below the topmost surface are left out. It is taken again after 10 m, after 4 seconds and when a chunk loads.
- **Lightning** (`lightning.ts`) lights the clouds and streets from time to time in a storm, never more than once in 7 seconds. `lightning` in `src/engine/rain.ts` counts the flashes, and `src/audio/` makes the thunder.

## Speed

Measured on the reference laptop on 24 December 2026, on mains power, at 1920x1080 on Medium with `npm run bench`, on `/dev/lighting` at 21:00 with wet streets. Four runs each: 11.0 ms of GPU time without rain and 10.9 ms with full rain. In neighbouring runs rain never cost more than 0.4 ms. Equal runs differ by about 1 ms, so its exact cost is not known, only that it is under the limit of 2 ms. The wet look is not in this figure, because the streets were wet in every run.

The first version cost 2.3 ms in the same test.

## Known limits

- Shelter is all or nothing for each place, seen from above. Slanting rain does not blow in under a roof.
- Glass and paint get drops under awnings too.
- Splashes and rings are only drawn within about 15 m.
