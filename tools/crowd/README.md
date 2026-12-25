# Navigation data for pedestrians

`npm run crowd:build` writes `data/generated/crowd/`. It opens the game's world in three browser pages at once, so it needs the assets that `npm run dev` needs.

1. `places.ts` picks the squares of the map worth walking on: those near pavements and places to go.
2. For each square, `src/dev/nav/` loads the real colliders of the terrain, roads, buildings and props, and `solids.ts` reads their triangles. What people walk on is grass, pavement, road or crossing.
3. `tile.ts` turns them into navigation meshes with Recast, for someone 0.3 m wide each way. Tiles are 32 m, and a file holds those of one chunk.
4. `streets.ts` joins `data/generated/nav/walk.json` with the `footpaths`, `doors` and `activities` of every district's `spots.json`, and finds the way from each place to its pavement. It lists the places that nobody can reach.

`npm run crowd:build -- --at -66,275` builds only the square there and writes nothing.

The same world gives the same files. Commit them.
