# Caerleon

The village across the river in the north, where a Roman legion had its fortress. It belongs to issue #49, with [Celtic Manor](celtic.md) on the hill opposite. Sizes and photographs are in [reference/north.md](reference/north.md).

## What is where

| Place | Where | Model |
| --- | --- | --- |
| Amphitheatre | 540, -652 | `north/amphitheatre` |
| Barracks | 468, -660 | `north/barracks` |
| Roman museum | 514, -583, looks north | `north/museum` |
| St Cadoc's church | 470, -580 | `north/church` |
| High Street, both sides, and the houses towards the church | 563, -615 and 478, -604 | `north/village-north`, `-south` and `-west`, all from `village.py` |
| The Coracle Inn on the quay, with the ruined tower | 587, -594 | `north/village-quay`, also from `village.py` |
| Old bridge | from 590, -630 to 722, -490 | `north/old-bridge`, from `old_bridge.py` |

The scripts are in `tools/blender/landmarks/north/`. Real place names are kept. The inns, the shops and their names are invented.

## Change a house

A row of houses is data: `houses` in the parameters of `landmark-caerleon-village-north`, for example, in `assets/landmarks/north/manifest.json`. Each has its two ends along the street (`x`), its style, colours, bays and doors, and `y`, the height of the pavement at its door, so that the row climbs with the street. After a change, run `npm run assets -- landmark-caerleon-village-north`, then `node tools/districts/build.ts caerleon`.

After a change to the roads or the ground here, three things need their numbers again:

- `y` of the houses, from the pavement beside them.
- `deck` of `landmark-caerleon-old-bridge`: the height of the road by the metres from the start of the bridge, from `caerleon-bridge` in `data/terrain/profiles.json`. `tests/world/landmarks/caerleon.test.ts` fails if they part.
- The walls of the barracks lie on the slope. Run `node tools/districts/slopes.ts`, then `npm run assets -- landmark-caerleon-barracks`.

## Views

`caerleon-arena`, `caerleon-high-street` and `caerleon-old-bridge` are the three hero views. `caerleon-museum`, `caerleon-church`, `caerleon-barracks` and `caerleon-quay` show the rest.

Everything in view, on Medium without a graphics card, before and after:

| View | Draw calls | Before | Triangles | Before |
| --- | --- | --- | --- | --- |
| `caerleon-arena` | 228 | 213 | 1,623,000 | 1,361,000 |
| `caerleon-high-street` | 148 | 131 | 1,241,000 | 975,000 |
| `caerleon-old-bridge` | 96 | 92 | 862,000 | 760,000 |

Shadows, people and traffic are included. The district adds about 14 MB to the memory of the graphics card.
