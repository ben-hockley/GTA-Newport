# Map data

The one source of truth for where everything goes. Metres, +x east, +z south, origin at Old Green.

| File | What it holds |
| --- | --- |
| `landmarks.json` | Each landmark's position, bank, district and the issue that builds it |
| `river.json` | The Usk's centreline with widths, and its crossings |
| `districts.json` | Districts, their mixes and streaming priority (1 loads first), and what closes off each map edge |
| `roads.json` | The road graph, the ring road and the five routes into the centre |
| `rail.json` | The main line and its station |
| `map.svg` | Drawn from the files above by `npm run map:render`. Do not edit it by hand |

The formats are the types in `tools/map/types.ts`. After any change run `npm run map:validate`, then `npm run map:render`, and commit the new `map.svg`.

## District borders

A border lists its corners in order, clockwise on the map. Neighbours must share the same corners, so that moving one moves both districts and no gap can open. The districts tile the whole map, river included.

| Corner | Meaning |
| --- | --- |
| `west-n` | A name from `vertices` |
| `node:risca` | A road node |
| `road:cardiff-1` | Every point of that road, so the border follows it. `road:-cardiff-1` runs it backwards |
| `river@460` | The river's centreline at z 460. Between two of these the border follows the river |

A road on a border is in both districts. `issue` says who builds the landmarks and buildings; the ring road and its junctions belong to #47 wherever they run.

## Roads

- Lanes are counted from the driver's side of `from` to `to`: `forward` lanes run that way. Drive on the left.
- `width` is kerb to kerb, including `centralReserve` and any hard shoulder. Pavements are extra.
- Roads that cross without a junction need a different `level`, and the higher one is on top. Where a road crosses the railway, `rail` says whether the road goes `over` or `under`.
- One-way slip roads leave and join the motorway at a `grade-separated` node, on the left of the traffic they serve. `map:validate` finds any that would have to cross the other carriageway.
- A dead end needs a `deadEnd` reason on its node. Roads that leave the map end at a node tagged `map-edge`, so no road stops at an invisible wall. `transporter-bridge` marks the two landings of the Transporter Bridge, whose gondola #42 builds.
- `via` points are corners, not a smooth curve. `roadPoints` in `tools/map/geometry.ts` rounds them, and everything else follows its line.

## Where it comes from

Landmark, river and crossing coordinates are the design targets in [#58](https://github.com/ben-hockley/GTA-Port-City/issues/58). `caerleon-bridge` is an addition, because #49 needs it.

The street layout is hand-drawn after studying Newport in OpenStreetMap (Geofabrik's Wales extract of 22 December 2026). Order, bends, names, one-way streets and bus lanes follow the real streets, and speed limits mostly do. Distances shrink to about two thirds in the centre and a third at the edges, and most repeated streets are cut. © OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright).
