# Districts

A district is a folder of data, `data/districts/<id>/`. The game, the builder and the tests find it by themselves: there is no list of districts or landmarks in the code to add it to. `<id>` is one from `data/map/districts.json`, or a new name for something smaller, such as `transporter`.

[centre.md](centre.md) describes the first one. Copy from its plan.

## Add a district

1. **Describe it.** Write `plan.json`, and `landmarks.json` if it has landmarks. Everything in them may be left out, and a district may have only one of the two. `Plan` in `src/world/districts/types.ts` explains every field.
2. **Build it.** Run `node tools/districts/build.ts <id>`. It takes a few seconds and prints what does not fit: buildings without room, buildings in the way of a street and props that stand in something.
3. **Test it.** Run `npx vitest run tests/world/districts tests/world/landmarks`.
4. **Look at it.** Add its cameras (below), then run `npm run shot -- --cam pill-yard`, for example. Give it at least one thing at each view that says where in Newport one is.
5. Run `npm run crowd:build`, so that people walk round what is new ([pedestrians.md](pedestrians.md)).
6. Commit the files that you wrote and the ones that were built.

| File | Who writes it | What it holds |
| --- | --- | --- |
| `plan.json` | You | Buildings, walls, ground, props, parking and marked places |
| `landmarks.json` | You | Which models stand where |
| `cameras.json` | You | Views for `npm run shot` |
| `buildings.json` | The builder | A plot for each building |
| `props.json` | The builder | Changes to the rules' props, as in [props.md](props.md) |
| `spots.json` | The builder | Marked places for other systems, as in [centre.md](centre.md#marked-places). Cars are parked in a sixth of its bays, or in the `share` that a row of `parking` asks for |
| `near.bin` | The builder | Ground, structures and steps at doors, for when one is there |
| `far.bin`, `landmarks.bin` | The builder | What is drawn from far away |

Two folders have a `props.json` written another way: `transporter` has its own script, `tools/districts/transporter.ts`. A folder with nothing but a `props.json` by hand works too.

### A small example

This is `tests/world/districts/example/`, a yard off Commercial Road in Pill. A test builds it and stands on it. To see it, copy the folder to `data/districts/example/`, build it, run the game and go to -30, 855. Do not commit the copy.

`plan.json`:

```json
{
  "area": { "minX": -110, "minZ": 780, "maxX": 10, "maxZ": 900 },
  "rows": [
    { "id": "road-west", "road": "commercial-road-2", "side": "right", "from": 20, "to": 60, "style": [["victorian-terrace", 1]], "wear": [0.6, 0.4], "seed": 5 }
  ],
  "terraces": [{ "id": "back-street", "from": [-100, 800], "to": [-86, 800], "style": [["victorian-terrace", 1]], "wear": 0.5, "seed": 7 }],
  "footpaths": [{ "id": "back-street", "points": [[-101, 802], [-85, 802]], "width": 1.4 }],
  "singles": [
    { "id": "corner-shop", "style": "high-street", "x": -46, "z": 822, "faces": 270, "width": 8, "depth": 10, "seed": 3, "storeys": 2 }
  ],
  "walls": [{ "from": [-90, 850], "to": [-90, 865], "height": 1.8, "finish": "red-brick-old" }],
  "reserved": [{ "id": "statue", "corners": [[-34, 836], [-26, 836], [-26, 844], [-34, 844]] }],
  "props": { "add": [{ "prop": "bench-timber", "x": -30, "z": 850, "turn": 0 }] },
  "parking": [{ "from": [-40, 862], "to": [-20, 862], "faces": 0 }],
  "spawns": [{ "id": "yard", "x": -30, "z": 855, "faces": 0 }],
  "blocks": [{ "id": "yard", "corners": [[-52, 815], [-10, 815], [-10, 875], [-52, 875]] }]
}
```

`landmarks.json`:

```json
[
  { "model": "centre/morgan", "at": [-30, -0.66, 840], "faces": 90, "surface": "paving", "lamp": { "colour": "#ffd6a0", "candela": 5, "range": 6 } }
]
```

### Streets that are not on the map

`rows` follow the roads of `data/map/roads.json`. A back street of the district's own is made of three things, and Pill has many:

- a `zone` for its surface, and wider `paving-slabs` below it for its pavements,
- `terraces`, which put buildings on a straight line,
- `footpaths`, one for each pavement. Without them nobody walks there or goes in at the doors.

Leave an opening in the `gaps` of the row that the street comes out of. The game's traffic does not use such streets.

### Woods and hedges

`planting` in `plan.json` places plants by the hundred. `Planting` in `src/world/districts/types.ts` explains the fields.

```json
"planting": {
  "woods": [{ "id": "west-bank", "corners": [[850, -800], [948, -800], [905, -522], [850, -560]], "spacing": 9, "plants": [["tree-lime", 4], ["tree-birch", 2], ["shrub", 3]] }],
  "hedges": [
    { "id": "catsash-right", "plant": "hedge-tall", "road": { "id": "catsash-1", "out": 4.9 }, "trees": { "prop": "tree-birch", "every": 28 } },
    { "id": "field-2", "plant": "hedge-tall", "line": [[1240, -455], [1236, -400]] }
  ],
  "open": [[[1050, -700], [1090, -700], [1090, -670], [1050, -670]]]
}
```

The builder leaves out what would stand on a road, in a building or in a reserved place, without a word. `open` keeps views and gates clear. All districts together have room for 40,000 props.

### Parking

A row of `parking` runs `from` one point `to` another through the middle of its bays, which are 2.5 m wide and 4.8 m long. Every bay must be a place where a van can stand level and leave:

- Keep the row 2.8 m or more from walls, hedges and kerbs, at both ends of the cars. Cars park either way round.
- Leave about 6 m in front of the row to turn in, and a way of at least 2.5 m wide to a road that traffic uses.
- Keep it on one kind of ground. The edge of an `asphalt` zone can be a step.

`npx vitest run tests/world/districts/parking.test.ts` looks at every bay of every district, those at the kerb and the vehicles in `data/vehicle-spawns.json`. It names each bad one and says what is wrong: something solid, a step, a slope over 9 degrees, a drop, or no way out. If you move a row, add it to `leaving.test.ts`, where a van drives out of it. The bays of the car park with a column in them are left out by the builder.

### Landmarks

A model's name is its folder and file in `assets/landmarks/`: `centre/morgan` is `assets/landmarks/centre/morgan.glb`. A district can use another's models, and one model can stand in many places. `LandmarkPlace` in `src/world/landmarks/places.ts` explains the fields.

1. Model it in `tools/blender/landmarks/`, with the parts and material names the others use. `src/world/landmarks/slots.ts` lists the names. New materials cost draw calls, and new landmarks hardly any.
2. Add it to `assets/landmarks/<folder>/manifest.json`, which has the same shape as `assets/manifest.json` ([how](../tools/assets/README.md#add-an-asset)). Create the file for a new folder. Ids must differ from those in every other manifest.
3. Run `npm run assets -- <id>`.
4. Put it in `landmarks.json`, and give it a place in `reserved` so that no building or prop goes there. Build the district.

Something that moves, or is drawn in a way of its own, needs a system: see `src/world/landmarks/transporter/`. It can load its models with `loadModel` from `src/world/landmarks/load.ts`.

### Stairs

People's feet stand on what is solid, so a flight of stairs has to be solid as it looks, step by step, and not a slope. In a Blender script, call `solid_steps` from `tools/blender/landmarks/stair_solid.py` in the part that makes the collider, and add the file to the `modules` of the asset. Steps higher than 35 cm have to be jumped, so give rows of seats a gangway with half steps, as `tier` in `riverfront/stadium.py` does. `tests/world/landmarks/stairs.test.ts` names every staircase whose collider is a slope.

### Cameras

`data/districts/<id>/cameras.json` holds the district's own views, in the shape of `cameras` in `data/cameras.json`:

```json
{ "cameras": { "pill-yard": { "position": [-14, 3, 868], "target": [-40, 0.5, 838], "fov": 65 } } }
```

A name may be used once. Routes stay in `data/cameras.json`.

## Borders

`area` is what a district looks after. Keep it inside the district's border on the map. Where two districts meet, agree on a street: one of them takes both its sides.

`tests/world/districts/districts.test.ts` fails if a building, a reserved place, a solid prop or the paving of one district reaches into another's. It names the two districts and the place, for example `a building of pill stands in a reserved place of docks at -52, 1180`. Move one of them in its plan and build that district again.

## Files that clash

Several districts are built at the same time, so two branches may change the same generated file. **Merge the sources, then build. Never pick one side of a generated file**: that quietly throws the other district's work away.

| Clash in | What to do |
| --- | --- |
| `data/terrain/heights.bin`, `profiles.json`, `quays.json`, `data/generated/nav/` | Keep both sides' changes to `data/map/` and `data/terrain/terrain.json`. Take either side of the generated files, only to end the merge. Run `npm run terrain:build`, then `npm run roads:build`, then `node tools/districts/build.ts` and `npm run crowd:build` |
| Built files of a district | Keep both sides of `plan.json` and `landmarks.json`, then `node tools/districts/build.ts <id>` and `npm run crowd:build` |
| `data/generated/crowd/` | Take either side, then `npm run crowd:build` |
| A `.glb` and its manifest entry | Keep both entries in the manifest, then `npm run assets` |

Without an id, `node tools/districts/build.ts` builds every district. It is needed after any change to the ground or the roads, because buildings and pavings lie on them. The tests fail if it was forgotten.

To clash less, change the terrain in a small pull request of its own and merge it first.

## Near and far

A district is in memory in two forms:

- **Far:** always there. The simplest level of each landmark, and the ground and structures in flat colours with few triangles. Glass and lights keep their materials, because at night they are what one sees.
- **Near:** loaded when the camera or the player comes within 320 m of its area, and let go beyond 420 m. Landmarks with all their levels, the ground with its textures, structures, lamps, and what is solid. The far form hides once this is on the graphics card.

Buildings are not part of this. [Streaming](streaming.md) already does the same for them.

### Why by distance

The other choice was to have every district in memory and draw them in groups. Measured with the centre:

| | Everything in memory | What a far district costs now |
| --- | --- | --- |
| Landmarks | 974,360 corners, 595,623 triangles | 42,260 corners, 25,147 triangles |
| Graphics memory | 56 MB | 2.5 MB |
| Main memory | 64 MB | 2.5 MB, and about 23 MB more while near |

`data/map/districts.json` has 12 districts. All of them in memory would take about 640 MB on the graphics card, of the 1.5 GB for the whole game. Their far forms take about 2.5 MB each.

The start of the game, before and after, on a computer without a graphics card (two runs of each):

| | Before | After |
| --- | --- | --- |
| Working out the centre and its landmarks | 2.1 s | 1.7 s |
| Until the first picture is ready | 27.5 s | 29.9 s |
| Buffers in main memory, at Old Green | 630 MB | 587 MB |
| The same, at Spytty | 630 MB | 566 MB |

The first picture takes longer because about a dozen materials that cannot be seen from the start are made then too. Before, the game stopped for each of them when it first came into view. Drawing without a graphics card makes this step far slower than it is on one, where it has not been measured.

What keeps play smooth while a district loads:

- Models are read and put together in a worker, which ends when it is done.
- At most 3 MB goes to the graphics card in a frame.
- Every material is made before play starts, so nothing is compiled on the way.
- Colliders are made for one chunk at a time, by streaming. The worst landmark takes 8.5 ms.

A jump to another place, `streaming.arrive`, waits for the near form. Driving there at 180 km/h leaves over two seconds between loading and the first solid chunk.
