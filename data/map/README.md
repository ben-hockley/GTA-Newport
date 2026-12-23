# Map data

The one source of truth for where everything goes. Metres, +x east, +z south, origin at Old Green.

| File | What it holds |
| --- | --- |
| `landmarks.json` | Each landmark's position, bank, district and the issue that builds it |
| `river.json` | The Usk's centreline with widths, and its crossings |
| `districts.json` | Districts, their mixes and streaming priority (1 loads first), and what closes off each map edge |
| `roads.json` | Road graph. **Not made yet**: it needs the real street layout from OpenStreetMap |
| `rail.json` | Railway. **Not made yet**, for the same reason |
| `map.svg` | Drawn from the files above by `npm run map:render`. Do not edit it by hand |

The formats are the types in `tools/map/types.ts`. After any change run `npm run map:validate`, then `npm run map:render`, and commit the new `map.svg`.

**District borders** list corners in order. A corner is a name from `vertices`, or `river@Z`: the point on the river's centreline at that z. Between two `river@` corners the border follows the river. Neighbours must use the same corners, so moving a vertex moves both districts and no gap can open. The districts tile the whole map, river included.

**Dead ends** in the road graph need a `deadEnd` reason on their node. Roads that leave the map end at a node with `"deadEnd": "map-edge"`, so nothing is stopped by an invisible wall.
