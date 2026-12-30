# The ring road

The A48 from the Coldra to Tredegar Park with City Bridge, and the M4 with the Brynglas Tunnels: district `ring`, which belongs to issue #47. It lies across the whole map and goes through other districts, so its `area` is everywhere and it is always near. Sizes and references are in [reference/ring.md](reference/ring.md).

## What is where

| Place | Where | Model |
| --- | --- | --- |
| City Bridge | 400, 800 | `ring/city-bridge` |
| Gridlock (Brynglas) Tunnels | from -160 to 40, z -381 | `ring/tunnel` |
| Tunnels at the edges of the map | -1150, 1250 and 1350, -400 | `ring/m4-end-west`, `ring/m4-end-east` |
| Eight gantries over the M4 | `GANTRIES` in `tools/landmarks/ring.ts` | `ring/gantry-*` |
| Signs beside the M4 and before each roundabout | `POSTS` there | one model each |
| Barriers and noise fences | `BARRIERS` and `FENCES` there | `ring/barrier-*`, `ring/fence-*` |
| Retail park with a chip shop | -385, 1052 and -318, 1084 | `ring/parade`, `ring/dragon`, `ring/board` |
| Filling station | -336, 1176 | `ring/fuel`, `ring/prices` |

## Change it

Signs, gantries, barriers and fences follow the road. `tools/landmarks/ring.ts` holds what they say and where along a road they stand, and writes their entries in the manifest, `landmarks.json`, and the `reserved` places that start with `road-` and `props.clear` in `plan.json`. The rest of `plan.json` is written by hand.

1. `node tools/landmarks/ring.ts`
2. `npm run assets`. It says so if a model's `size` in the manifest is wrong.
3. `node tools/districts/build.ts ring`, then `npm run crowd:build`

The models that follow a road depend on `data/terrain/profiles.json` and `data/map/roads.json`, so `npm run assets` builds them again when the road moves.

Names that the player sees come from `data/map/names.json`. Welsh stands above English, as on the real signs.

## The edge of the map

The M4 leaves the map at both ends inside a tunnel that bends away, 48 m before the edge. Traffic comes and goes in there, where nobody sees it. Past the edge red crosses, a sign and concrete blocks close the road, and the ground goes on below them.

## Light and sound in the tunnels

The lamps stand closer together within 28 m of each portal and burn by day, so that the way in does not go straight from sun to dark. The echo needs nothing of its own: `src/audio/surroundings.ts` feels the walls and fades over a third of a second.

Losing the radio in the tunnels was part of the issue. There is no radio (#39 was closed), so that is left out.

## What it costs

Draw calls and million triangles in software shots at 13:00 on Medium, with whatever traffic was there. They differ by up to a fifth from run to run. "Before" is the same place without this district.

| View | Before | Now |
| --- | --- | --- |
| `ring-gantry` | 213 and 1.66 | 246 and 1.82 |
| `ring-city-bridge` | 213 and 1.51 | 253 and 1.91 |
| `ring-portal` | 154 and 1.22 | 218 and 1.75 |
| `ring-in-tunnel` | 151 and 1.16 | 198 and 1.57 |
| `ring-usk` | 164 and 1.33 | 152 and 1.33 |
| `ring-junction-28`, the most | | 307 and 1.76 |

At night, when lamps throw shadows, `ring-city-bridge` had 358 and 3.0, over the 2.5 of the frame budget. It was not measured before the district was built.

## A lap

A lap over the M4, the Coldra and the A48 is 6.9 km along the lanes: four minutes and ten seconds at a steady 100 km/h. A careful driver who never goes faster and slows down for every roundabout needs about five and a quarter.

`tests/world/landmarks/ring.test.ts` drives that lap with the game's own car, sends a lorry's shape through every lane, and drives off both ends of the M4.

Two laps on `/dev/streaming?laps=2&draw=0&without=dev/city`, which drives round the finished city at 180 km/h without drawing it: in none of 15,984 frames was anything missing under the car or 100 m ahead. Streaming took 0.2 ms a frame and 2.7 at worst, and 3 frames took over 50 ms. This was in the cloud, without a graphics card. Laps on the reference laptop, with a much bigger made-up city, are in [streaming.md](streaming.md#what-it-costs).
