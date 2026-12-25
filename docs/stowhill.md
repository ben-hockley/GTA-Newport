# Stow Hill, the Civic Centre and Belle Vue Park

The hill west of the centre. It belongs to issue #44. Sizes and sources are in [reference/stowhill.md](reference/stowhill.md).

## What is where

| Place | Where | Model |
| --- | --- | --- |
| Civic Centre | -482, -84, looks south | `stowhill/civic` |
| St Woolos Cathedral, its lychgate, graves and Chartists' stone | -330, 330 | `stowhill/cathedral`, and `lychgate`, `graves`, `graves-2` and `mound` from `yard.py` |
| Old houses of Stow Hill | -185, 257 to -212, 268 | `stowhill/cottages`, `blue-house` and `tall-house` from `houses.py` |
| Stucco terrace opposite the cathedral | -324, 282 | `stowhill/victoria-place`, also from `houses.py` |
| Lookout over the river | -246, 392, off Friars Road | `stowhill/lookout` |
| Royal Gwent Hospital | -230, 555 | `stowhill/hospital`. `DROP` in `src/gameplay/health/respawn.ts` is its forecourt |
| Belle Vue Park: pavilion and terraces | -359, 693, looks at the Transporter Bridge | `stowhill/pavilion` and `stowhill/terrace`, which share a zero, and `stowhill/bandstand` |
| Water garden | from -372, 750 down to the pond at -375, 825 | `stowhill/cascade` |
| Park lodges, gates, tea house and stone circle | Cardiff Road, Waterloo Road and Friars Road | `lodge`, `gates`, `teahouse` and `circle` from `park.py` |

The scripts are in `tools/blender/landmarks/stowhill/`.

## Short cuts

- **The mews** runs from Stow Hill at -238, 278 straight down to Bridge Street.
- **The hill trail** leaves Stow Hill at -408, 327 and runs down the ridge to the park, with two jumps.
- **The jump west of the pavilion**, at -404, 716, drops into the valley by Waterloo Road.
- **The jump off the park drive**, at -306, 496, lands by Friars Road.
- **The hospital steps** go from Friars Road at -281, 602 down to the hospital.
- **The long stair** goes from the bandstand down towards Friars Road and the Cardiff Road gates.

## After a change to the ground

Pads in `data/terrain/terrain.json` make level ground for the Civic Centre, the cathedral, the hospital, the pavilion (`belle-vue-pavilion`) and its terraces (`belle-vue-terrace`). These lie on the slope and need their numbers again if it moves:

- `ground` of `stowhill-cascade` in `assets/landmarks/stowhill/manifest.json`: metres down the hill, and the height there above the model's zero. `pond` is the middle, height and half sizes of the pond.
- `fall` of `stowhill-cottages` and `stowhill-victoria-place`: how much each house stands below the last.
- `flights` of `stowhill-steps`: steps and their depth.

A long path in `plan.json` is made of many `zones`. Pieces that touch lie one above the other, so list every other piece first, and then the rest. In order, a long path would climb off the ground.

## Views

`stowhill-civic`, `stowhill-street`, `stowhill-cathedral`, `stowhill-lookout`, `stowhill-hospital` and `stowhill-bandstand` are the hero views. `stowhill-tower-from-station`, `-from-m4` and `-from-old-green` show the clock tower from afar, and `tests/world/landmarks/stowhill.test.ts` checks that nothing hides it there.

Everything in view, on Medium without a graphics card, before and after:

| View | Draw calls | Before | Triangles | Before |
| --- | --- | --- | --- | --- |
| `stowhill-civic` | 113 | 124 | 899,000 | 1,076,000 |
| `stowhill-street` | 236 | 225 | 1,674,000 | 1,782,000 |
| `stowhill-cathedral` | 328 | 288 | 2,281,000 | 1,943,000 |
| `stowhill-lookout` | 270 | 211 | 2,121,000 | 1,793,000 |
| `stowhill-bandstand` | 240 | 177 | 1,998,000 | 1,400,000 |
| `stowhill-cascade` | 346 | 270 | 2,558,000 | 1,995,000 |

Shadows, people and traffic are included, and they change from one run to the next. `stowhill-cascade` is 2 to 4% over the 2.5 million triangles of a frame. Of those, 705,000 are the nearest ground and at least 290,000 are Pill's, whose edge is close enough to be loaded in full. The district adds about 45 MB of textures and 95 MB in all to the memory of the graphics card, most of it for buildings that stand beside it now.
