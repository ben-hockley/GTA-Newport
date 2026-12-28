# Street furniture and planting

`src/world/props/` holds about 100 props: lamps, bins, benches, shelters, road signs, works, trees, hedges, garden gates and weeds. They are built by code from `catalogue.ts`, placed by rule along the roads in `data/map/roads.json`, and drawn together in at most six draw calls, plus two for each shadow map: 12 with the three cascades of [decision 001](decisions/001-renderer.md). On the worst street of the map, at High, they take about 204,000 triangles including shadows. A district may have 250 draw calls and 1.2 million triangles.

With `npm run dev` running, <http://localhost:5173/dev/props> shows them on test streets. Its `sheet` view shows every prop, `thousand` counts draw calls with 1,100 in view and `crash` drives a box through some.

## Changing a district by hand

For a district with a `plan.json`, put these under `props` in the plan, because the builder writes `props.json` ([districts.md](districts.md)). Otherwise create `data/districts/<id>/props.json`. Everything in it is optional:

```json
{
  "clear": [{ "x": 0, "z": 40, "radius": 12, "props": ["bin-bag"] }],
  "add": [{ "prop": "bench-timber", "x": 3.5, "z": 41, "turn": 90 }]
}
```

- `clear` empties circles that the rules filled. Leave out `props` to clear every kind.
- `add` places props exactly, without checking for doors or lanes. `turn` is in degrees, clockwise from north: 0 faces north and 90 faces east. A prop's front is what people use, or what drivers read. `y`, `scale` and `tint` are optional; without `y` the prop stands on the road or the terrain, whichever is higher.
- A bus shelter is two props in the same place: `bus-shelter` and `bus-shelter-glass`.

Names are the keys of `PROPS` in `src/world/props/catalogue.ts`. A wrong name stops the game with a message that names the file.

## Dressing buildings' own ground

The game dresses pavements and verges by itself. Front gardens and yards need to know where the doors are, so whoever places buildings asks for them:

```ts
import { dress, props } from '../props/index.ts';

await props.ready;
const group = props.add(dress([
  { id: 'george-street-left', look: 'garden', line, side: 1, offset: 5.3, width: 2.2, doors: [{ at: 4, width: 1 }], wear: 0.6 },
]));
// Later, when the chunk goes:
props.remove(group);
```

The comments on `Strip` in `scatter.ts` explain each field. `look` is `pedestrian`, `shops`, `homes`, `main`, `verge`, `garden` or `yard`. Doors stay clear by 35 cm on each side, and `gaps` keep crossings empty.

## What the rules guarantee

- Nothing solid stands in a lane, within 45 cm of a kerb, or closer to a junction than its corners and crossings.
- Every pavement keeps 1.2 m clear for walking past anything solid.
- The same map always gives the same props.

`tests/world/props/` checks these over the whole map. Bridges and tunnels have no props yet.

## Breaking things

Props within 70 m of the player are solid. A vehicle faster than the prop's `breaks.speed` knocks it loose just before they touch; a slower one is stopped. This works for any entity with a `drivable` and a `transform` whose collider is in the `vehicles` layer. Shelter glass flies apart. Broken things go back to their places once the player is 200 m away.

For bullets, a breakable prop's rigid body has `userData.entity`, which has a `damageable`. Breaking something that belongs to the council also emits `crime: propertyDamage`, if someone is to blame.

## Traffic lights

`dressStreets` puts signals at every junction marked `signals` and at pelican crossings, and beacons at zebra crossings. Where they stand comes from the [road layout](roads.md). `signalState(signal, seconds)` in `src/engine/signals.ts` says what each shows, so traffic can use the same answer: 0 red, 1 red and amber, 2 green, 3 amber.

## Adding a prop

1. Build it in `models/` with `Builder`. The front faces -z and the origin is on the ground. Put small parts in `fine` or `medium`, so that they disappear with distance.
2. Add it to `PROPS` in `catalogue.ts` with its solid shapes and what breaks it.
3. Add its name to a rule in `scatter.ts`, or use it from a district's file.

The signs are drawn by `tools/props/signs.ts` and the leaves cut out by `tools/props/plants.ts`. After changing either:

```bash
node tools/props/art.ts
```

```bash
npm run assets -- prop-plants
```

## Why it does not use `materials.get`

Each of those materials would be a draw call of its own, and needs meshes with ordinary attributes. `BatchedMesh` makes a draw call for each different shape, and there are hundreds of shapes. Here all props share buffers and one instanced mesh per kind of surface: a draw call lists clusters of 64 triangles, and the vertex shader fetches the right one. The materials read the same texture files and follow the same weather and time of day.
