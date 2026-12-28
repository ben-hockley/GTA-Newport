# Spytty and Llanwern steelworks

The south-east of the map: a velodrome, a stadium and a retail park beside the A48, then the steelworks and the levels with their ditches. Two districts, `spytty` and `steelworks`, which belong to issue #48. Sizes and photographs are in [reference/east.md](reference/east.md).

## What is where

| Place | Where | Model |
| --- | --- | --- |
| Newport Velodrome | 772, 860, its front looks south | `east/velodrome` |
| Newport Stadium | 745, 1085 | `east/athletics-*` |
| Retail park | shops from 955, 829 to 955, 1086, which look west over the car park | `east/retail-*` |
| Footbridge over the A48 | 911, 711 | `east/retail-bridge` |
| Strip mill | 1095, 900. The road through it is at x 1116 | `east/mill` |
| Blast furnace, stoves, steel plant | 1161, 565; 1206, 545; 1062, 515 | `east/furnace`, `east/stoves`, `east/melt` |
| Coil yard with two cranes | 1168, from 842 to 1012 | `east/coils`, `east/goliath` |
| Conveyor jump and slag bank | 1245, from 598 to 680, and from 707 | `east/jump`, `east/slag` |
| Ditches and the pond | `monks-ditch`, `traston-reen` and `mill-pond` | `basins` in `data/terrain/terrain.json` |

The scripts are in `tools/blender/landmarks/east/`. `yard.py` holds most of what stands about, and its `shed` takes a size, a colour and a number of gables.

## Things to do

- **Lap the Velodrome.** Drive in at the left of its front, up the passage and on to the boards. Turn right and stay on them: at 45 km/h and more the car holds itself high in the bends. A second door at the back leads out, down a ramp.
- **Jump over Queen's Way.** Start at 1245, 516 and drive south up the old conveyor, flat out. It ends 9 m above the ground. In the air, the throttle tips the nose down and the brake lifts it, as everywhere in the game: ease off, or the car lands on its nose. The slag bank on the other side falls away from you.
- **Drive through the strip mill**, along the glowing strip, from the gate on Queen's Way to its far end.
- **Climb the blast furnace.** Stairs lead to platforms at 13, 25, 37 and 49 m. Others lead on to both roofs of the mill, at its south end.
- **The car park** at the shops has two trailers with their ramps down and a steel ramp.

`tests/world/landmarks/east.test.ts` does all of these but the last with the game's own cars and the player's own body.

## How the ditches work

A basin without a `wall` is a ditch: its sides slope, its bed is mud and it has no quay. `tools/terrain/basin.ts` cuts it. After a change, build the terrain, the roads and the districts, as in [districts.md](districts.md#files-that-clash). There is no prop for reeds: `grass-long` at twice its size stands in for them, because it has the same dry heads.
