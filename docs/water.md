# The river

`src/world/water/` draws the tidal Usk and makes things float in it. `npm run dev`, then <http://localhost:5173/dev/water>, shows it without the rest of the city. The panel there changes the hour and the tide, and throws in a car, a person or a crate.

## The tide

The water stands between y -2.5 at high tide and y -8.5 at low tide, and comes back every 12.42 game hours. High water on the first day is at 07:30, and moves about 50 minutes later each day. The stream runs to the sea while the tide falls and turns inland while it rises. It follows `timeChanged`, so nothing needs to be saved.

`/?tide=high`, `/?tide=low` or a number from 0 to 1 holds it still. This works on `/dev/water` too.

## From other folders

Folders outside `src/world/` find the river through physics. Its types are `WaterBody` in `buoyancy.ts` and `LadderBody` in `access.ts`; copy the shape, because the import rule does not allow importing them.

| What | How |
| --- | --- |
| Height of the water | Cast a ray down with `queryGroups('water')`, from above the water. Use `castRay` from `src/engine/physics.ts`, which also hits sensors. The bed is found with `queryGroups('static')`. |
| Speed of the water | The body that the ray hits has `userData.flowAt(x, z, out)`, which fills in m/s along x and z. |
| Ladders | Thin upright plates in the `static` group, one every 58 m along the quays. `userData.ladder` holds the middle, the lowest rung, the top and which way is out. |
| Slipways | Five concrete ramps with a slope of 1 in 4, in the `static` group. They need no special code: walk up them. |

**Swimming (#21).** Someone is deep enough to swim when the water is about 1.3 m above their feet. Kinematic bodies are not pushed by the river, so add `flowAt` to their velocity. They get a wake by themselves.

**Vehicles (#22, #24).** Any dynamic body with a collider in the `vehicles` group floats, drifts, fills up and sinks. The hull is the box around all of its colliders. It floats for a few seconds and is full after about 13 s with most of it under water. While it is less than half full, the water inside the box is not drawn. The engine should cut out by itself when it is under water.

**Ragdolls and loose things.** A body with a collider in `ragdolls` just floats. Everything else floats or sinks by its density, so give props a true mass.

## Docks and lakes

Alexandra Docks are not tidal. Their gates hold the water at y -2.1 while the river outside goes up and down, so moored ships can be plain landmarks. `basins` in `data/terrain/terrain.json` says what is dug (`outline`), where the water stops at the gates (`water`), where the quay wall stands (`wall`), and what is dredged between the gates and the river (`approach`). Then `npm run terrain:build`. The level must be above high tide, or the river's sheet would show.

A lake, such as the one at Tredegar House, is a basin without a `wall` or an `approach`. Its bank slopes under the water at 0.45 m a metre, so its `water` reaches 2 m beyond its `outline`, and the two meet on the bank.

`src/world/water/basins.ts` gives each dock and lake a sheet and a buoyancy of its own. Rays, ladders, splashes and floating cars work as in the river, without a stream. A box around the dock tells the two apart, so the rest of that box must be dry land.

A road may cross a lock: the ground is dug under it, as under the city centre's subways. A landmark has to hold the road up.

## Bridges and jetties

Code in `src/world/` calls `river.addPier({ x, z, width, length })` from `src/world/water/index.ts` for each thing that stands in the river. `width` is across the stream and `length` along it, at the waterline. It gets foam on the side the water comes from, whichever way the tide runs. The function that comes back removes it. Up to 48 can stand at once.

The bridges in the game are still plain decks without piers. The landmark bridges add theirs.

## How it is drawn

One flat sheet lies under the whole map, and dry land is higher everywhere. It is cut into 100 m squares: as two huge triangles it jumped up and down by half a metre close to the camera. Its material lights it as silt with a mirror on top. Ripples are carried by a flow map made from the river's course and bed when the game starts. Rays through the picture of the frame before (`last-picture.ts`) add the banks and bridges to the sky's reflection. Copying the picture that is being drawn would mean stopping halfway, which cost more than 1 ms. This happens within 230 m of the river, or 120 m of a dock, and not on the `low` setting. It fades out in the wet, because the picture's own wet reflections cover the river then.

Raindrops make rings on the water, with `rings` from `src/engine/rain.ts`.

Reflections can only show what is on the screen, so they fade near its edges.

The mud just above the water is darker and shinier than the rest. `src/world/terrain/ground-material.ts` reads the water's height for that.

## What it costs

`/dev/water?measure` draws every view with the river, without its reflections and without any of it in turns, in clear weather unless the address names another. `worstRiverMs` should stay under 1.5. `withoutReflectionsMs` tells how much of it is not the reflections.

The bed that the silt hides is not lit at all: `river-murk`, a sheet 0.9 m below the surface, is drawn first and leaves only depth. So anything deeper than that is never seen, and it drops lower while a car floats dry.
