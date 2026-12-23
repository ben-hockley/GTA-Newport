# Buildings

`src/world/buildings/` makes every ordinary building in the game from a plot: a style, a place, a size and a seed. The same plot always gives the same building. Landmarks have models of their own.

See them at <http://localhost:5173/dev/buildings> with `npm run dev` running. The panel changes the view, light, level of detail, wear and seed, and counts draw calls.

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
field.update(camera);            // Every frame. It swaps levels of detail, one block at a time.
const body = addBuildings(physics, plots);
```

- `buildingRow` rerolls a building until it differs from its neighbour in at least three visible things. Pass one `names` set to several rows to keep shop names apart.
- For full control, write a `Plot` yourself: storeys, shopfront, trade, sign, wear and more. `plot.ts` explains each field.
- To stream blocks yourself, use `BuildingBlock` and its `show(level)`.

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

| Level | From a block's edge | What is drawn |
| --- | --- | --- |
| 0 | 0 to 26 m | Every part of the kit, one mesh per material |
| 1 | 26 to 75 m | Simpler parts; materials that look alike share one |
| 2 | 75 to 340 m | One mesh for the whole block, with windows as flat panes |
| 3 | further | One mesh of plain boxes and roofs, with windows drawn by the shader |

At levels 0 and 1 one more mesh, which is a level simpler and draws nothing itself, throws the shadow for the block.

## Windows and night

Windows show a room that the shader works out, with curtains, blinds, shelves or desks. Nobody can walk in. `windowLight` in `night.ts` holds the share of homes, shops and offices that are lit; `buildings.system.ts` follows the clock and weather. `generateBuilding(...).windows` is the night-light mask: each window's place, size, group and the share above which it is lit.

## Change the kit or the signs

- Parts: edit `tools/blender/buildings/kit.py`, then run `npm run assets -- building-kit`. A part's name holds its size and the margin that does not stretch, and its materials are slots that a style fills. See `looks.ts`.
- Signs: edit `tools/blender/buildings/sign-art.ts` and follow the comment at its top. All names are invented.
