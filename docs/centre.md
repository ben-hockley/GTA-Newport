# The city centre

High Street, Westgate Square, Commercial Street, Upper Dock Street, Kingsway, Friars Walk and John Frost Square, with the streets around them. `data/districts/centre/plan.json` says what stands where, by hand. `node tools/districts/build.ts centre` turns it into buildings, ground and structures. [districts.md](districts.md) explains what all districts share.

## Change it

1. Edit `data/districts/centre/plan.json`. `src/world/districts/types.ts` explains every field.
2. Run `node tools/districts/build.ts centre`. It takes about 10 seconds, writes the files below and prints what does not fit: buildings that had no room, buildings in the way and props that stand in something.
3. Run `npx vitest run tests/world/districts`.

| Generated file | What it holds |
| --- | --- |
| `buildings.json` | A plot for each building. Fitting them takes too long to do at every start |
| `props.json` | Changes to the rules' props, as in [props.md](props.md). Everything in a doorway or a wall is cleared |
| `spots.json` | Marked places, for other systems |
| `near.bin`, `far.bin`, `landmarks.bin` | Ground, structures and steps at doors, and what is drawn from far away. [districts.md](districts.md#near-and-far) |

Distances along a street (`from`, `to`, `gaps`) are metres from the road's first node in `data/map/roads.json`. Turns are degrees clockwise from north.

- **Rows** fill one side of a street. Each gap becomes an alley paved with setts, and leads to the yards behind.
- **Singles** are placed first, and rows make room for them. Use a `civic-stone` building at the end of a row that faces a square: it has windows on its sides.
- **Blocks** pave everything between the streets with asphalt. **Zones** lie on top.
- `wear` runs from 0 to 1 along a row. It is 0.1 on Friars Walk and reaches 1 at the lower end of Commercial Street.

## What sets the areas apart

| Area | Paving | Furniture | To remember it by |
| --- | --- | --- | --- |
| Old Green and High Street | Slabs | Heritage lamps | Half-timbered Ye Olde Money Launderer (Murenger House) at the bend, and LePuke beside it |
| Upper Dock Street's market place | Red blocks | Stalls, strings of bulbs, crates | The bronze pig in front of the market's tower |
| Westgate Square | Slabs, with setts round the statue | Heritage lamps, iron bollards, phone boxes, timber benches | The Chartists and the hotel's blue porch |
| John Frost Square | Granite and setts | Steel lamps, stone benches, beds with birches | The Transporter Bridge clock |
| Friars Walk and Usk Plaza | Granite | Steel benches, planters | Steps under the glass roof, and the orange cinema |
| Kingsway's river side | Worn asphalt and yard walls | Iron railings | Alacrity House's round front |

## Marked places

`spots.json` has the shape of `Spots` in `spots.ts`. Import that type only; feature folders outside `src/world/` read the JSON and declare what they need. `y` is the height of the ground, and `heading` is in radians as for vehicles and characters: 0 looks north.

| List | For |
| --- | --- |
| `spawns` | Six places for the player to start or come back to life |
| `doors` | Shops that are open, with the id of their sign, and entrances |
| `parking` | Bays in the car park, by deck, and in yards |
| `cover` | Places beside something to hide behind, `low` or `high`. `heading` looks at it |
| `activities` | Places to sit, chat, smoke, busk, lean, shelter, use a phone or look in a window |

## Routes

- **The car park** stands between Kingsway and Upper Dock Street. Drive in from Kingsway or from the yard behind, and up the ramps in the middle to the open top.
- **The rooftops:** climb the steel stairs behind the offices north of the car park, cross their roof and the walkway to the top deck, then take the walkway on the other side to the shops on Upper Dock Street, and the stairs down at their south end.

A building's collider is one block up to the top of its parapet, so people on a roof walk level with that and not on the roof you see. The walkways therefore run at that height. Until buildings have real roofs to stand on, keep other routes off them.

## What it costs

Worst street views on Medium, all shadow maps included. The ground, roads, sky and street props that were there before the centre are about 100 draw calls and 1.0 to 1.2 million triangles of each figure.

| View | Draw calls | Million triangles |
| --- | --- | --- |
| Middle of High Street | 232 | 1.82 |
| High Street, in front of the market | 262 | 1.54 |
| Upper Dock Street, towards the market place | 237 | 1.66 |
| Skinner Street | 241 | 1.70 |
| Lower Commercial Street | 242 | 1.83 |

The figures for High Street and Upper Dock Street are from #116, and the others from before it.

So the centre itself adds at most 160 draw calls and 0.8 million triangles. For about a second after a jump there are up to 370 draw calls, while levels of detail fade. In heavy rain the map of what the rain reaches is drawn too, which adds about 80 draw calls and 0.8 million triangles to any place; at night in heavy rain the worst view had 2.9 million triangles.

## Landmarks

Newport Castle, Newport Bridge, the Steel Wave, the station, Newport Market with its High Street front, the Westgate Hotel, two underpasses at Old Green, Murenger House, the old post office, Newport Arcade, the Gothic row and Westgate Buildings on Commercial Street, the library, the Kingsway end of Friars Walk, Alacrity House, the Chartists, Sir Charles Morgan's statue, the clock in John Frost Square and the market stalls on Upper Dock Street stand on their own models in `assets/landmarks/centre/`. [reference/centre.md](reference/centre.md) has their real sizes and what differs in the game.

| To change | Edit | Then run |
| --- | --- | --- |
| A model | `tools/blender/landmarks/` | `npm run assets -- landmark-castle`, for example, then `node tools/districts/build.ts centre` |
| Where one stands | `data/districts/centre/landmarks.json`, and `reserved` in `plan.json` | `node tools/districts/build.ts centre` |
| How a statue's people stand | `tools/landmarks/figures.ts` | `node tools/landmarks/figures.ts`, then the models `landmark-chartists` and `landmark-morgan` |
| An underpass | `underpasses` in `data/terrain/terrain.json`, and the same floor in the params of its model in `assets/landmarks/centre/manifest.json` | `npm run terrain:build`, then the model |
| The mural | `tools/landmarks/mural.ts` | `node tools/landmarks/mural.ts` |

- **`reserved`** lists the sites in `plan.json`. No building or prop is put there.
- A part's material name says how it is drawn: see `src/world/landmarks/slots.ts`. The names are the game's shared materials with a colour, and a few for glass and lights.
- Each model has three levels, which change at 45 m and 170 m. All landmarks of a district are drawn together, with one call for each material and one for their shadows, so another landmark costs triangles but hardly any calls. Reuse the materials that others have.
- `tests/world/landmarks/` walks through the market and its passage, the arcade, the steps of Friars Walk, the castle and both underpasses with the player's own body. It fails if a place that can be reached has no way out on foot.

The trench of an underpass is dug into the terrain under the road as well, because the terrain cannot have holes. The road above has its own collider.
