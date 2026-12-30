# Free-roam activities

Reasons to explore: stunt jumps and hidden dragons. `src/gameplay/activities/` has the code and `data/activities/` the places. The Stats tab of the pause screen lists what has been done.

To try them, open <http://localhost:5173/?jump=m4>, which starts beside a fast car in front of that ramp, or <http://localhost:5173/?dragon=castle>, a few steps from that dragon. The ids are in `jumps.json` and `dragons.json`.

| File | What it does |
| --- | --- |
| `jumps.ts` | The shape of a ramp, and `Flight`, which decides what is a jump |
| `jumps.system.ts` | Ramps to drive on, slow motion, pay, records and map markers |
| `jump-view.ts` | The camera beside a jump |
| `ramps.ts` | How the ramps look |
| `dragons.ts`, `dragons.system.ts` | Where the dragons are, and finding them |
| `statues.ts` | How they look |
| `book.ts` | What is saved of both |
| `notices.ts` | Short news in large letters: `notices.say({ about, title, text })` |
| `demo.system.ts` | `?jump=` and `?dragon=` |

## Stunt jumps

There are fifteen. Fourteen have a timber ramp, 10 m long and 2.45 m high, and the old conveyor at the steelworks needs none.

A jump begins when all wheels leave the edge at more than 8 m/s, and ends when two wheels are down again. It counts if the vehicle is upright 1.2 seconds later. The distance is measured along the ground from the edge. The first jump at a place pays £500, every longer one £100, and all fifteen £15,000.

Meanwhile the world runs at two fifths of its speed (`src/engine/pace.ts`), and the camera stands beside the flight. It looks for a place with a free view past walls and trees. If there is none, the usual camera stays. Getting out, dying, being arrested or loading a game ends all of it at once.

In the air the throttle tips the nose down and the brake lifts it, as everywhere in the game.

**Add or move a jump** in `jumps.json`. `x`, `z` is the middle of the edge that one jumps from, `heading` is in degrees clockwise from north, `run` the metres of run-up before the ramp, and `foot` and `lip` the heights of the ground under both ends of it. Use the highest ground across the ramp. The tests drive a hatchback and a sports car over every jump, through the whole solid city, and fail if one of them does not land on its wheels:

```bash
npx vitest run tests/gameplay/activities
```

Slow vehicles do not make every jump. A van falls short at some.

## Hidden dragons

Thirty red dragons stand on pieces of slate, one near each notable place, in corners that can be walked to. Each pays £250 and the last one £25,000 more. They are not on the map. The Stats tab says near which places one is still waiting.

**Move a dragon** in `dragons.json`. `y` is the height of its feet. The tests walk from the nearest pavement to each of them and back, with the player's own body and without jumping.

The shape is the dragon of the flag of Wales, in the public domain. `node tools/activities/dragon.ts` traces it into `dragon.json`. The drawing itself is recorded in `assets/landmarks/north/manifest.json`, because the hotel at Gaelic Manor flies it too.

## What is saved

`jumps` holds the longest jump at each place in metres, and `dragons` the ids of those that were found. [saves.md](saves.md) explains how.
