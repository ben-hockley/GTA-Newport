# Celtic Manor

The hilltop above the river in the north-east: a hotel, a golf clubhouse, four pieces of golf course, a lookout, and the lanes, hedges and woods round them. It belongs to issue #49. Sizes and photographs are in [reference/north.md](reference/north.md).

## What is where

| Place | Where | Model |
| --- | --- | --- |
| Hotel | 1022, -596 | `north/hotel`, from `resort.py` |
| Clubhouse | 1012, -715, the course side looks west | `north/clubhouse` |
| Last hole, below the hotel | from 1097, -788 to 1068, -688 | `north/golf-home`, from `golf.py` |
| Short hole | from 1117, -668 to 1123, -770 | `north/golf-short` |
| Long hole | from 1213, -551 to 1300, -641 | `north/golf-long` |
| Practice green | 1003, -541 | `north/golf-lawn` |
| Lookout over the city | 978, -523 | `north/lookout`, from `grounds.py` |
| Stone with the name at the gate | 1046, -485 | `north/gate` |

The scripts are in `tools/blender/landmarks/north/`. The hilltop was levelled in `data/terrain/terrain.json` (`celtic-manor` and `celtic-clubhouse`), because the hill used to end in a ridge west of the hotel that hid the city.

## Golf buggies

Five stand outside the clubhouse, at 1034, -722, and one beside each tee. Walk up to one and press F. They are never locked. `BUGGIES` in `src/vehicles/interaction/bays.ts` lists them.

| What | Real one | In the game |
| --- | --- | --- |
| Size | 2.3 to 2.4 m long, 1.2 m wide, 1.8 m high | 2.36 by 1.22 by 1.82 m |
| Wheelbase and wheels | 1.66 m, tyres of 46 cm | Same |
| Top speed | 24 km/h, held back by a governor | About 38 km/h, or the long hole would be a bore |

`data/handling/golf-buggy.json` says how it drives, and `golf_buggy` in `tools/blender/vehicles/cars.py` draws it. A lap from the clubhouse to the last tee, up the hole and back over the bank is a test, in `tests/world/landmarks/celtic.test.ts`. Traffic never uses them: `OFF_ROAD` in `src/ai/traffic/models.ts` keeps them off the roads.

## Grass that lies on the ground

A hole is a sheet a few centimetres above the terrain. `golf.py` cuts it along the terrain's own triangles, so no hump comes through. It reads the heights from `course.json`, which `node tools/districts/slopes.ts` writes. After a change to the terrain there:

1. `node tools/districts/slopes.ts`
2. `npm run assets -- landmark-celtic-golf-home landmark-celtic-golf-short landmark-celtic-golf-long landmark-celtic-golf-lawn`
3. `node tools/districts/build.ts celtic`

`tests/world/districts/planting.test.ts` fails if step 1 was forgotten. `SLOPES` in `tools/districts/heights.ts` lists the places, for other models that are to lie on a slope.

The second level of a hole casts the shadows of the first, and would darken it if it were higher. So both are cut along the same triangles, and the second lies 5 cm lower.

## Budgets

Everything in view, on Medium without a graphics card, with the same view before the district was built:

| View | Draw calls | Of these new | Triangles | Of these new |
| --- | --- | --- | --- | --- |
| `celtic-golf` | 237 | 25 | 2,016,000 | 408,000 |
| `celtic-doors` | 199 | 23 | 1,521,000 | 346,000 |
| `celtic-overlook` | 253 | 17 | 2,178,000 | 427,000 |
| The five buggies at the clubhouse, close by | 226 | 21 for the buggies | 2,450,000 | 321,000 for the buggies |

Shadows are included. The district adds about 40 MB to the memory of the graphics card.
