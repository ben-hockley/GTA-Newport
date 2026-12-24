# The city centre

High Street, Westgate Square, Commercial Street, Upper Dock Street, Kingsway, Friars Walk and John Frost Square, with the streets around them. `data/districts/centre/plan.json` says what stands where, by hand. `src/world/districts/centre/` turns it into buildings, ground and structures when the game starts.

## Change it

1. Edit `data/districts/centre/plan.json`. `types.ts` explains every field.
2. Run `node tools/districts/centre.ts`. It takes 5 seconds, writes the four files below and prints what does not fit: buildings that had no room, buildings in the way and props that stand in something.
3. Run `npx vitest run tests/world/districts`.

| Generated file | What it holds |
| --- | --- |
| `buildings.json` | A plot for each building. Fitting them takes too long to do at every start |
| `doorsteps.json` | Steps for doors above a sloping pavement |
| `props.json` | Changes to the rules' props, as in [props.md](props.md). Everything in a doorway or a wall is cleared |
| `spots.json` | Marked places, for other systems |

Distances along a street (`from`, `to`, `gaps`) are metres from the road's first node in `data/map/roads.json`. Turns are degrees clockwise from north.

- **Rows** fill one side of a street. Each gap becomes an alley paved with setts, and leads to the yards behind.
- **Singles** are placed first, and rows make room for them. Use a `civic-stone` building at the end of a row that faces a square: it has windows on its sides.
- **Blocks** pave everything between the streets with asphalt. **Zones** lie on top.
- `wear` runs from 0 to 1 along a row. It is 0.1 on Friars Walk and reaches 1 at the lower end of Commercial Street.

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
| Middle of High Street | 251 | 1.83 |
| South end of High Street | 260 | 1.78 |
| Skinner Street | 241 | 1.70 |
| Lower Commercial Street | 242 | 1.83 |

So the centre itself adds at most 160 draw calls and 0.8 million triangles. For about a second after a jump there are up to 370 draw calls, while levels of detail fade. In heavy rain the map of what the rain reaches is drawn too, which adds about 80 draw calls and 0.8 million triangles to any place; at night in heavy rain the worst view had 2.9 million triangles.

## Still to come

`TODO-ART`: the market hall and the Westgate Hotel are ordinary buildings that hold the place of the models from issue #26. They are the singles with `until` in `plan.json`.
