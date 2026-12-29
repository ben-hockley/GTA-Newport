# Newport station and its surroundings

The station between Queensway and Devon Place: two terminals, four platforms, a footbridge, a forecourt and the streets behind the tracks. [districts.md](districts.md) explains what all districts share, and [reference/station.md](reference/station.md) has the real buildings' sizes and sources.

## Where things are

| Place | Near (x, z) | To know it by |
| --- | --- | --- |
| South terminal | -178, -65 | A silver drum under a pale dome. Stairs climb round its hall to platform 1, a gallery and the bridge |
| Bridge between the terminals | -178, -92 | A silver tube over the tracks, with covered stairs down to the platforms |
| North terminal | -178, -119 | The same drum, up on the hill, with steps down to Devon Place |
| Platforms | -236, -72 to -104, -114 | Green canopies and yellow lines. The stone building is on platform 4 |
| Footbridge | -148, -101 | An orange floor between dark girders, and white ramps that wind down in front of the station |
| Forecourt | -160, -55 | Bus stops, cycle stands and the station's blue sign |
| Station Approach | -118, -45 to -89, -40 | A loop with the taxi rank and short-stay parking |
| Offices of 1928 | -103, -83 | Five storeys of red-brown brick with a round clock |
| Mill Street | -80, -151 to -126, -151 | The old sorting office behind orange hoardings |
| Devon Place | -126, -151 to -199, -145 | Terraces that climb the hill, facing the railway |

**On foot** one can go through all of it. From platform 1, stairs at -145, -83 and the hall of the terminal both lead down to the forecourt. High Street is over Queensway and past Old Green. For the castle, follow the front of the offices to the east and take the underpass at -71, -98.

Mill Street, Devon Place and Station Approach are not on the road map. One can drive there, but traffic stays on the map's roads.

## For the railway

`data/districts/station/platforms.json` says where trains stop. The models were built along the same line, and a test compares them.

| Field | What it means |
| --- | --- |
| `line` | The middle of the railway every `step` metres: `[x, z, height of the ballast]`. It starts at -275, -56 |
| `rail`, `platform` | Heights above the ballast: the top of the rails, and of the platforms |
| `platforms` | `from` and `to` are metres along `line`. `edge` and `track` are metres to the **south** of `line`: the platform's edge, and the middle of the track beside it. To the north they are negative |

- The four tracks spread by up to 4 m to leave room for the island between them. They need about 60 m at each end to come together again.
- `line` cuts the map's corners at -190, -90 and -90, -118 by about a metre, for a radius of over 180 m. Follow `line` here, not `data/map/rail.json`.
- Up to 5.6 m above the ballast is free for a carriage 2.8 m wide: the footbridge and the terminals' bridge are above that.
- The models end at the ballast. Rails, sleepers, wires, signals and trains are in [railway.md](railway.md). The ballast of the models runs from 14 to 206 m along the line.

## What it costs

Draw calls and triangles with shadows, without people and vehicles, in the busiest views from the street:

| View | Whole frame | Without the districts' buildings, models and paving | Share of the districts |
| --- | --- | --- | --- |
| Forecourt, towards the terminals | 207 / 1.77M | 75 / 0.71M | 132 / 1.06M |
| Queensway from the west | 224 / 1.69M | 116 / 1.36M | 108 / 0.32M |
| The approach from Queensway | 182 / 1.39M | 87 / 1.03M | 95 / 0.36M |
| Queensway from the east | 230 / 1.92M | 86 / 1.02M | 144 / 0.90M |
| Devon Place, by day | 314 / 2.47M | 128 / 1.57M | 186 / 0.90M |
| Devon Place, at night | 329 / 2.79M | 123 / 1.80M | 206 / 0.99M |

The budget for a district is 250 draw calls and 1.2M triangles, and all views are within it. The budget for a whole frame is 2.5M triangles: Devon Place is over it at night, where the ground, the roads and the street furniture alone take 1.8M. The models of the forecourt and the platforms cast shadows with their second level of detail, so a triangle saved there counts about three times.

## Change it

- Buildings, paving, furniture: `data/districts/station/plan.json`, then `node tools/districts/build.ts station` and `npm run crowd:build`.
- Models: `tools/blender/landmarks/station/`, then `npm run assets -- station-<name>` and build the district. `platforms.py` makes two models, one for each half, so that the distant half can be simpler.
- The terminals: `tools/blender/landmarks/station.py`, then `npm run assets -- landmark-station` and `node tools/districts/build.ts centre`, because they stand in the centre's list of landmarks.
- The taxis at the rank are in `placed` in `data/vehicle-spawns.json`.
- `npx vitest run tests/world/landmarks/station.test.ts` checks the line, looks for anything in the way of a train and walks everywhere, over both bridges.
- `npm run shot -- --cam station-forecourt,station-platforms,station-devon-place` shows the three main views. The others are in `data/districts/station/cameras.json`.
