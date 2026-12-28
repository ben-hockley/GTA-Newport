# Tredegar House and the western suburbs

The south-west corner of the map: a mansion in its park, the estates on both sides of it, a business park beside the motorway, and the hill of the Gaer and Ridgeway. [districts.md](districts.md) explains what all districts share, and [reference/tredegar.md](reference/tredegar.md) has the real buildings' sizes and sources.

## Where things are

| Place | Near (x, z) | To know it by |
| --- | --- | --- |
| Tredegar House | -900, 1080 | Red brick and stone round a courtyard, with a lake to the north |
| Edney gates | -925, 1080 | Black and gold ironwork between the stable court and the house |
| Stables and orangery | -947, 1092 | Ten bays, a clock in the gable, and an arch to drive through |
| Orangery Garden | -942, 1134 | Patterns of coloured sand, brick dust and coal dust |
| Cedar Garden | -887, 1134 | The old cedar, and the obelisk of the horse Sir Briggs |
| Orchard and visitors' car park | -835, 1134 and -778, 1140 | Off Tredegar House Drive |
| Lake and stone circle | -856, 1018 and -806, 1078 | |
| Duffryn | -820, 1290 and -702, 1260 | One terrace that winds round courts full of trees |
| Ysgol Coed y Llyn | -862, 1452 | A primary school, shut for the holidays |
| Cleppa Park | -1018, 1215 | The factory whose roof hangs from blue masts, and offices with round glass fronts |
| Gaer shops | -772, 586 | Six shops below flats, and a stone tower with a clock |
| The Gaer | -920, 580 | Flat-roofed houses in soft colours, each a step back from the next |
| Ridgeway, Risca Road, Allt-yr-yn View | -850, 250 and -800, 70 | Pairs of houses with drives |

- **Through the gardens:** from the A48 at -977, 1080, across the stable court, through the arch, over the parterre, and through the gates of the Cedar Garden and the orchard to the car park. The leaves of the gates (`gate-iron`) and the garden hedges (`hedge-box`, `hedge-yew`) break; the walls and the piers do not.
- **The lake** is one of the `basins` in `data/terrain/terrain.json`. See [water.md](water.md).
- **Duffryn's terrace** is one model, `tredegar/duffryn`, whose lengths join end to end every 60 m. `LINE` in `estates.py` is its plan.
- **The Gaer's terraces** come in three models that differ in `params.fall`: how far each house stands below the one to its left. Their steps follow the slope of the street.
- **The school** has no pupils, on any day.
- The A48 and its roundabout, the motorway and its junctions belong to #47.

## Change it

- Buildings, paving, furniture: `data/districts/tredegar/plan.json`, then `node tools/districts/build.ts tredegar` and `npm run crowd:build`.
- Models: `tools/blender/landmarks/tredegar/`, then `npm run assets -- tredegar-<name>` and build the district.
- `npx vitest run tests/world/landmarks/tredegar.test.ts` walks through all the gardens, drives a van from the stable court to the car park, and sends a car through the hedges.
- `npm run shot -- --cam tredegar-hero-court,tredegar-hero-lake,tredegar-hero-duffryn,tredegar-hero-gaer` shows the four main views. The others are in `data/districts/tredegar/cameras.json`.

## Budgets

Everything in view, on Medium without a graphics card, before and after:

| View | Draw calls | Before | Triangles | Before |
| --- | --- | --- | --- | --- |
| `tredegar-hero-court` | 300 | 257 | 2,056,000 | 1,660,000 |
| `tredegar-hero-lake` | 155 | 111 | 1,211,000 | 813,000 |
| `tredegar-hero-duffryn` | 121 | 94 | 790,000 | 521,000 |
| `tredegar-hero-gaer` | 219 | 176 | 1,400,000 | 1,136,000 |
| `tredegar-masefield` | 236 | 162 | 1,821,000 | 1,089,000 |

Shadows, people and traffic are included.

`tredegar-hero-gaer` was measured before its camera moved 3 m on to the grass. From there the whole frame takes 258 to 265 draw calls and 1,915,000 triangles.
