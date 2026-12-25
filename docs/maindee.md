# Maindee and George Street Bridge

The everyday east side of the river: Chepstow Road, the terraces above it, Corporation Road and the bridge. [districts.md](districts.md) explains what all districts share, and [reference/maindee.md](reference/maindee.md) has the real buildings' sizes and sources.

## Where things are

| Place | Near (x, z) | To know it by |
| --- | --- | --- |
| George Street Bridge | 100, 510 to 345, 525 | Two pairs of plain concrete towers, and fans of white cables |
| Maindee Square and the Triangle | 600, 85 | Shops on every corner, and a café painted with green triangles |
| Chepstow Road | 330, 25 to 800, 20 | Shops all the way, below the railway and then up the hill |
| Maindee Pools | 721, 19 | Turquoise walls and blue doors, half way up Victoria Avenue |
| St John's | 783, -34 | A dark striped tower on the skyline |
| Carnegie library | 463, 296 | Red brick and a white lantern, on Corporation Road |
| Lysaght Institute | 599, 627 | A white veranda between two brick towers, behind a bowling green |
| St Patrick's | 698, 520 | A deep gable full of concrete bars, and a tower with a copper cross |
| Allotments and lock-up garages | 490, 160 to 280 | Behind Corporation Road. The lanes start on Wharf Road |

- **The bridge** joins the town and the east bank for cars and on foot, on both sides. The road, its pavements and parapets belong to `src/world/roads/`; the model adds towers, cables, girders and rails. `params.deck` in its manifest entry is the road's own height: a test fails if they part.
- **Victoria Avenue** climbs 18 m. Every house stands a step above the one below it.
- **Cars at the kerb:** the parking streets of [roads.md](roads.md) have bays on one side at a time, which change sides along the street, so that two cars can pass.
- **The railway** crosses three streets here. The bridges end at the ballast: rails, wires and trains belong to #51.

## Change it

- Buildings, paving, furniture: `data/districts/maindee/plan.json`, then `node tools/districts/build.ts maindee` and `npm run crowd:build`.
- Models: `tools/blender/landmarks/maindee/`, then `npm run assets -- maindee-<name>` and build the district.
- `npx vitest run tests/world/landmarks/maindee.test.ts` compares the bridges with the road and the railway, and walks over the bridge, below the railway and to every landmark.
- `npm run shot -- --cam maindee-hero-bridge,maindee-hero-hill,maindee-hero-square` shows the three main views. The others are in `data/districts/maindee/cameras.json`.
