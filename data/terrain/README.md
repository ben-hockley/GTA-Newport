# Terrain data

The ground of the whole map: real hills, moved to where the game has them. World metres; y 0 is about the level of Old Green.

| File | What it holds |
| --- | --- |
| `terrain.json` | The settings. The only file here to edit by hand |
| `heights.bin` | Heights every 2 m, the hills beyond the map every 32 m, and where there is mud and built-up ground |
| `profiles.json` | The height of every road and railway along its length |
| `quays.json` | The lines of the quay walls |

After changing `terrain.json` or anything in `data/map/`, run `npm run terrain:build`, then `npm run roads:build` and `node tools/districts/build.ts`, and commit the results. If two branches changed the ground, see [docs/districts.md](../../docs/districts.md#files-that-clash). The first run downloads about 40 MB into `.cache/`, and needs nothing installed. Behind a proxy, set `NODE_USE_ENV_PROXY=1`.

## Settings

- `points` tie a place in the game to the same place on the ground, in British National Grid metres. The rest of the map is stretched between them. Positions come from OpenStreetMap.
- `summits` raise or lower a hilltop to a height.
- `pads` are level ground for a landmark. Their height follows from the hill and the nearest road.
- `quays` replace the mud bank with a wall.
- `basins` are docks, with a quay wall and a dredged way in, and lakes, which have neither. See [docs/water.md](../../docs/water.md).
- `underpasses` cut a trench for a subway, also under roads. A model in `assets/landmarks/centre/` lines and covers each one, so change its `floor` in the `manifest.json` there as well.

## Using the heights

- **Roads and rails.** Each sample in `profiles.json` is `[x, z, y, support]`. That is the height of the road's edges; its middle is a little higher, and [docs/roads.md](../../docs/roads.md) says how to find the exact surface. The ground under a `ground` sample lies just below the road, pavements included. `bridge` and `tunnel` mean that a structure has to carry the line: the ground there does its own thing.
- **Tunnels.** The terrain has no holes, so it has a trench where a tunnel runs. The road code puts the lining and a roof of earth over it.
- **Everything else in the game.** Cast a ray down with `queryGroups('static')`. In `src/world/`, `loadTerrain()` gives the same heights without physics.
- **In tools.** `unpack` in `src/world/terrain/format.ts` reads `heights.bin` once it is inflated.
- **Tide.** High water is at y -2.5 and low water at y -8.5: `HIGH_WATER` and `LOW_WATER` in `format.ts`. The river bed is below that, and dry land is always above high water. [docs/water.md](../../docs/water.md) says how the water moves between them.

## Where it comes from

LiDAR terrain model, 1 m, Welsh Government and Natural Resources Wales, from [DataMapWales](https://datamap.gov.wales/). Contains Natural Resources Wales information © Natural Resources Wales and database right. Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).

Heights above the lower slopes are squeezed and the river is redrawn, so nothing here is fit for navigation or planning.
