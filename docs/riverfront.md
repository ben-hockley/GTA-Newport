# The riverfront and Rodney Parade

Both banks of the Usk between Newport Bridge and George Street Bridge, Clarence Place and Rodney Parade. [districts.md](districts.md) explains what all districts share, and [reference/riverfront.md](reference/riverfront.md) has the real buildings' sizes and sources.

## Where things are

| Place | Near (x, z) | To know it by |
| --- | --- | --- |
| The Riverfront theatre | 90, 222 | Pale metal boxes that lean over the walk, and a sharp canopy |
| Newport City footbridge | 152, 352 to 292, 311 | Two pairs of leaning white masts, tied back to an anchor by the road |
| The university | 146, 419 | A timber roof on props, and a yellow box over the river |
| Clarence Place | 262, 19 | The war memorial between the old cinema and the green dome of the Technical Institute |
| Memorial gates | 312, 215 | Stone piers with names, and a yellow sign |
| Rodney Parade | 386, 290 | Rowdy Parade in the game: amber and black seats, its name on a dark board along the west stand, and the crest and badge of its two clubs, which `node tools/landmarks/badges.ts <folder>` draws |

- **West walk:** white curved rails, slabs and heritage lamps, all the way from one bridge to the other.
- **East walk:** older red rails and block paving along the wharf as far as z 190, then a path over the grass.
- Motorbikes fit between the bollards of the footbridge, and cars do not.
- The pitch is open. The gates lead to it from Rodney Road, and there is a second way in at its south-east corner. Steps at the south end of the east stand lead up to the seats. The ground is always empty, and its floodlights are never lit.

## Boats

Eight boats lie in the river. They follow the tide of [water.md](water.md), rest on the mud at low water, and are solid. `moorings.ts` says where. They have no engine.

## Change it

- Buildings, paving, furniture: `data/districts/riverfront/plan.json`, then `node tools/districts/build.ts riverfront`.
- Models: `tools/blender/landmarks/riverfront/`, then `npm run assets -- riverfront-<name>` and build the district.
- `npx vitest run tests/world/landmarks/riverfront.test.ts` walks along both banks, over the footbridge, on to the pitch and into the east stand.
- `npm run shot -- --cam riverfront-hero-parade --time 19:50` shows Rodney Parade in the evening. The other views are in `data/districts/riverfront/cameras.json`.
