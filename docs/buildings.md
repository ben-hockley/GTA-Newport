# Buildings

`src/world/buildings/` makes every ordinary building in the game from a plot: a style, a place, a size and a seed. The same plot always gives the same building. Landmarks have models of their own.

See them at <http://localhost:5173/dev/buildings> with `npm run dev` running. The panel changes the view, light, level of detail, wear and seed, and counts draw calls. Shadows are those of the approved Medium preset: three maps out to 220 m that take turns.

## Fill a street

```ts
const factory = await BuildingFactory.load(); // One for the whole game, in a system's `init`.
const plots = buildingRow({
  style: 'bay-terrace',          // Or several: [['high-street', 0.8], ['civic-stone', 0.2]]
  from: [-40, -6], to: [40, -6], // The line of the front walls, from left to right as seen from the road.
  seed: 12,
  ground: (x, z) => heightAt(x, z),
});
const field = new BuildingField(factory, plots);
scene.add(field.object);
field.update(camera);            // Every frame. It swaps levels of detail, one thing at a time.
const body = addBuildings(physics, plots);
```

- `buildingRow` rerolls a building until it differs from its neighbour in at least three visible things. Pass one `names` set to several rows to keep shop names apart.
- For full control, write a `Plot` yourself: storeys, shopfront, trade, sign, wear and more. `plot.ts` explains each field.
- In the game, districts do none of this themselves: they pass their plots to `streaming.addBuildings`, which draws them and makes them solid as the player comes near. See [streaming.md](streaming.md). `BuildingField` is for pages that show a few streets.

| Style | Typical width | Notes |
| --- | --- | --- |
| `victorian-terrace` | 4.4 to 5.2 m | Two floors, flat front, door on the street |
| `bay-terrace` | 5.6 to 6.4 m | Bay windows and a front wall; needs 1.9 m in front |
| `high-street` | 5.4 to 8.5 m | Shop below, two to four ornate floors |
| `concrete-block` | 16 to 28 m | 1960s offices or flats over shops |
| `modern-retail` | 14 to 30 m | Glass and cladding |
| `warehouse` | 12 to 18 m | Brick, gable to the street, loading doors |
| `industrial-shed` | 18 to 32 m | Steel on a block wall |
| `semi-detached` | 13.5 to 15.5 m | A pair, with a front garden wall |
| `civic-stone` | 16 to 24 m | Bath stone with pediments, sometimes a portico |

## Levels of detail

| Level | From the nearest wall | What is drawn |
| --- | --- | --- |
| 0 | 0 to 26 m | Every part of the kit, one mesh per material |
| 1 | 26 to 75 m | Simpler parts; materials that look alike share one |
| 2 | 75 to 340 m | One mesh for all, with windows as flat panes |
| 3 | further | One mesh of plain boxes and roofs, with windows drawn by the shader |

Buildings are joined by the 96 m square they stand in. A square that comes within 75 m of the camera falls into 48 m parts, each at its own level.

Each mesh is drawn only in the views that need it (`ViewMesh` in `block.ts`):

- **What the player sees:** the square, or its parts close by.
- **The sharp shadow map around the camera:** at levels 0 and 1, one plain mesh for each part, which is a level simpler and never seen.
- **Shadow maps wider than 140 m:** always the whole square at level 2.

It tells the sun's shadow maps from the camera by their parallel sides, so buildings close by throw no shadow from lamps.

## What it costs

A district may use 250 draw calls and 1.2 million triangles in any street view, with shadows. These are the worst frames of `view=district` (1,311 buildings on nine streets), with a flat ground of 4 calls:

| Camera | Draw calls | Million triangles |
| --- | --- | --- |
| Along a street | 139 | 0.87 |
| Across a street, at an angle | 131 | 0.93 |
| From the end of a street, 1,054 buildings in view | 164 | 0.93 |
| From inside a building, which hides nothing | 162 | 1.00 |
| Over the roofs, from 30 m up | 115 | 0.65 |

That leaves about 85 draw calls and 0.2 million triangles for the ground, roads, props and landmarks. A test keeps it so.

### Why merged, and not `BatchedMesh`

No two buildings share a shape, and `BatchedMesh` makes a draw call for each different shape. The same 1,311 buildings, from the end of a street:

| Way | Draw calls, worst frame | Main thread to draw, relative |
| --- | --- | --- |
| Merged blocks, as in the game | 170 | 1 |
| One `BatchedMesh` per material, a shape per building | 3,354 | 0.7 to 1.0 |
| A mesh per building and material | 3,354 | 6 to 7 |

Calls inside a `BatchedMesh` cost the main thread little: about 3,300 took no longer than 170 ordinary ones. They still count towards the limit, and the browser's graphics process and the driver handle every one, which was not measured. So merged blocks are the only way of the three that keeps to the limit. Props that repeat a shape are different, and should be instanced.

The times come from a cloud machine without a graphics card (medians of 5 to 6 ms, 4 to 5 ms and 37 to 39 ms). Only their ratio means anything. To measure on another machine, open `/dev/buildings?view=district&draw=merged`, then `batched` and `separate`: the panel shows the milliseconds.

## Windows and night

Windows show a room that the shader works out, with curtains, blinds, shelves or desks. Nobody can walk in. `windowLight` in `night.ts` holds the share of homes, shops and offices that are lit; `buildings.system.ts` follows the clock and weather. `generateBuilding(...).windows` is the night-light mask: each window's place, size, group and the share above which it is lit.

## Change the kit or the signs

- Parts: edit `tools/blender/buildings/kit.py`, then run `npm run assets -- building-kit`. A part's name holds its size and the margin that does not stretch, and its materials are slots that a style fills. See `looks.ts`.
- Signs: edit `tools/blender/buildings/sign-art.ts` and follow the comment at its top. All names are invented.
