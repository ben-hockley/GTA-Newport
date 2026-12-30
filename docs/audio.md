# Sound

`src/audio/` makes all sound with the browser's own Web Audio. Browsers allow no sound before the first click or key, so it loads its files then.

These sound by themselves, and nothing needs to call them: engines, tyres, wind, gears, horns and crashes of every vehicle; explosions, guns, blows and fires; rain, thunder and wind; and the city around the player.

## Make a sound

Any folder can, through `src/engine/sounds.ts`:

```ts
import { sounds } from '../../engine/sounds.ts';

sounds.play('glass-break', { at: window.position });

const siren = sounds.play('siren', { at: car.position });
siren.move(car.position); // in every frame
siren.stop();

sounds.step(foot, 3.5, 'paving'); // speed in m/s, then what is under the foot
```

`SOUND_NAMES` lists what there is. A sound with a place gets quieter and duller with distance, dull behind walls, and higher or lower as it passes by. Without `at` it has no place. Loops, such as `siren` and `car-horn`, go on until `stop()`.

Calls are cheap for sounds that nobody can hear, and do nothing before the first click. `playing` on the handle says whether a sound has ended.

People talk through `barks` in `src/engine/barks.ts` instead: see [voices.md](voices.md).

## Add a sound

1. Download it by hand, as [`tools/assets/README.md`](../tools/assets/README.md#downloads) describes.
2. Say in [`tools/audio/sounds.ts`](../tools/audio/sounds.ts) which part to use, and whether it is a loop.
3. Add an entry of kind `sound` to `assets/manifest.json`, then run `npm run assets -- <id>`. This needs [FFmpeg](https://ffmpeg.org/download.html).
4. If other folders play it, add its name to `SOUND_NAMES`, and its volume, reach and priority to `LOOKS` in `src/audio/catalogue.ts`.

Loops made from short recordings are woven from many pieces, chosen so that they fit. If one can be heard to repeat, try another `seed`.

## How it works

| Part | What it does |
| --- | --- |
| `mixer.ts` | A bus each for the world, vehicles, weapons, voices, radio and interface; the echo of tunnels and narrow places; and a limiter, so that nothing is louder than 97% |
| `voices.ts` | Up to 32 sounds at once. When there are more, the ones that matter least fade out. Priority times loudness decides |
| `surroundings.ts` | Four rays in each frame find roofs, tunnels, walls close by, and what is hidden from the ear |
| `engine-mix.ts` | Blends six recordings of engines by rpm and load, each played at the speed that gives the right pitch |
| `traffic.ts`, `car.ts` | The seven vehicles nearest to the ear, and crashes, from sudden changes of speed |
| `ambience.ts`, `city.ts` | Gulls, people, distant traffic, wind, rain, river and the cathedral's bells, by district, hour and weather. It reads the roads and river from `data/map/`. Trains bring their own sounds: see [railway.md](railway.md) |
| `glide.ts` | Moves every volume and pitch smoothly. A sudden change clicks, so never set an audio parameter directly |

A vehicle that only follows a line has no simulated engine, so its rpm comes from its speed. Vehicles with a red line below 4,800 rpm sound like diesels.

Footsteps of the player come from `src/characters/player/`. Those of other people need a call to `sounds.step` when a foot lands.

## Test it

<http://localhost:5173/dev/audio> plays every sound, and has an engine with a throttle. Its long drive takes a car through Newport for 10 minutes in changing weather, faster than real time, with explosions and pile-ups on the way. It looks for clicks, measures the volume, and times the work on the main thread. It drives twice, the second time with pure tones in place of the recordings, because small clicks hide in the noise of tyres and rain.

It cannot tell whether the game sounds good. Only listening can.
