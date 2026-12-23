# Roads, junctions and pavements

`src/world/roads/` turns the road graph in `data/map/roads.json` into everything you drive and walk on. All of it comes from the map: there is nothing to model by hand. It is about 350,000 triangles for the whole map, plus 150,000 of paint and wear, and the large parts are cut into tiles so that only those in view are drawn. In view they add 210,000 to 300,000 triangles and 35 to 55 draw calls.

## Changing a road

Edit `data/map/`, then run these in order and commit what they change:

```bash
npm run map:validate
```

```bash
npm run map:render
```

```bash
npm run terrain:build
```

```bash
npm run roads:build
```

`terrain:build` works out the height of every road and fits the ground under it. `roads:build` writes the lanes and paths below. The tests fail if the last one was forgotten.

## How it fits together

| File | What it does |
| --- | --- |
| `layout.ts` | Works out the shape: where each road stops at a junction, corners, crossings, islands, stop lines, signal phases and heights |
| `build.ts`, `tunnel.ts` | Makes the triangles from it |
| `markings.ts`, `letters.ts`, `paint.ts` | Paints lines, arrows and words |
| `wear.ts` | Tyre marks, puddles, patches, covers, gullies and cracks |
| `lanes.ts`, `places.ts` | Lanes, walking paths, parking bays and puddles for other systems |
| `surface.ts` | How high the road is at a place, without physics |

The kind of junction comes from the node in `roads.json`: `signals`, `priority`, `roundabout`, `mini-roundabout` or `grade-separated`. Main streets get a zebra or pelican crossing near the middle; the list is `CROSSED` in `layout.ts`.

## For other systems

**Height.** In the game, cast a ray with `queryGroups('static')`. In `src/world/`, `(await loadRoads()).surface.heightAt(x, z, ceiling)` answers without physics. Give a ceiling where there may be a bridge above.

**What is underfoot.** The rigid body that a ray or wheel hits has `userData.surface`: `asphalt`, `paving`, `concrete` or `grass`.

**Traffic, people and parked cars.** `data/generated/nav/` holds three files. The types, with a comment on each field, are in `tools/roads/types.ts`.

| File | What it holds |
| --- | --- |
| `lanes.json` | Every lane as points along its middle in the direction of travel, with length, width and speed, who may use it, the lanes after and beside it, and the lanes it crosses inside a junction. `stops` says where to wait, and why |
| `walk.json` | Pavements, pedestrian streets and crossings as a graph. `crossings` says which have signals or a zebra |
| `places.json` | Parking bays and puddles |

- Every lane can be reached from every other, except where roads leave the map.
- `road` and `forward` tie a lane to `roads.json`, so a route found on the map can be followed on the lanes.
- Bus lanes have `use: "bus"`. Everything else is for all vehicles.
- Signals: pass the `phase` and `phases` of a stop line or crossing to `signalState` in `src/world/props/streets.ts`. The lamps use the same answer.

**Rain.** Roads get wet, and puddles fill, from the `wetness` in `weatherChanged`. Puddles also have a place, size and depth in `places.json`, for splashes.

## What the tests check

`tests/world/roads/` checks the whole map: no holes, flipped or folded faces, no kerb or solid prop in a lane, no ground above a road, no step where pieces meet, and connected lanes and paths. A car on springs drives every fast lane at 100 km/h, or 1.3 times the lane's speed where that is lower, and must keep its wheels on the road. The last 20 m before a junction where it has to turn or wait are left out.

## Known gaps

- Six M4 slip roads cross the opposite carriageway at road level through gaps in the central reserve. [#92](https://github.com/ben-hockley/GTA-Newport/issues/92) replaces them with bridges. The lanes are marked `crossesMotorway`.
- Bridges have plain decks and parapets. The landmark bridges come with their districts.
