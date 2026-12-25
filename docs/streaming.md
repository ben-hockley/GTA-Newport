# Streaming

`src/world/streaming/` loads the city around the camera while the game runs, and makes it solid around the player. There are no loading screens after the start.

With `npm run dev` running, <http://localhost:5173/dev/streaming> puts a made-up city on the real map and drives round the ring road at 180 km/h.

## Put something on the map

Do it in the `init` of a system whose order is below `STREAMING_ORDER` (190), such as `SystemOrder.world + 50`:

```ts
import { streaming } from '../../streaming/index.ts';

streaming.addBuildings(buildingRow({ /* see docs/buildings.md */ }));

streaming.addSource({
  load(chunk) {
    // Called before the chunk is announced. May return a promise.
    const group = props.add(gardensIn(chunk));
    return () => props.remove(group); // Called when the chunk goes.
  },
});
```

Both throw an error once loading has begun. `streaming.addArrival((x, z) => …)` makes a jump wait for something else that has to be there first. There is no need to divide plots into chunks or to call `addBuildings` from `collision.ts`: streaming divides them and makes them solid.

`streaming.loaded(x, z)` says whether a place is solid and its buildings are on screen. Before a jump to another place, `await streaming.arrive(x, z)`.

## Chunks and events

A chunk is a square of 128 m, on a grid that starts at Old Green. `StreamedChunk.id` is its column and row, such as `-2,5`.

| Event | When | What you may do |
| --- | --- | --- |
| `chunkLoaded` | Its colliders are in the physics world and have been through one step, and every source has finished | Cast rays, place vehicles and people, add navigation data |
| `chunkUnloaded` | Just before its colliders go | Remove what stands on it |

Chunks load within 200 m of the player, or of where the player will be in 3 seconds at the present speed. They go beyond 290 m. The chunk that the player stands in is always finished at once. Every chunk of the map sends these events, with or without buildings. The ground is one piece and is always there.

The first events come after all systems have started, so subscribe in `init`. At most one `chunkLoaded` comes in each step, the most urgent first, so after a jump they are spread over about 20 steps.

## What is drawn

| Ring | From the camera | Mesh |
| --- | --- | --- |
| Full detail | 0 to 26 m, then to 75 m | Buildings at levels 0 and 1, for each ninth of a chunk |
| Reduced detail | to 340 m | Level 2, one mesh for each chunk |
| Far | to the horizon | Level 3, one mesh for 4 by 4 chunks, always in memory |

Above 50 km/h the reach of level 0 shrinks from 26 m, to 9 m at 120 km/h.

A level takes over from another in a third of a second, by swapping pixels in a fixed pattern. A mesh stays until its replacement is on the graphics card, so there is never a hole. Only things that are fading use the materials that can leave out pixels.

The two outer rings are meshes with *patches*. A patch is a part or a chunk that the shader can hide or fade, so hiding one costs no draw call. The chunk's mesh throws the shadows for all but level 0, which has a simpler shape for its own.

### Far buildings

In the far ring a building is a few boxes and a roof, 30 to 70 triangles, and the shader draws its windows by day and night. Pieces that are less than 1 m thick, such as garden walls and gutters, are left out. This takes the place of flat pictures of whole blocks. Pictures would be wrong as soon as the player climbs a hill or drives along the ring road, and a block of real shapes is already a single draw call.

At night, streaming uses its own window light for the far ring (`farWindows` in `looks.ts`). The one in the buildings folder spreads some light over the whole wall, which from a hill turned terraces into solid glowing bars. It also dims windows seen from the side, in both outer rings: close by they sit 0.15 m deep in the wall and are hidden from there, but their simpler versions are flush with it.

### Occlusion culling

There is none. Close to a street, what is hidden behind the first row costs little: a chunk's mesh is one draw call. WebGPU can only tell what was hidden some frames ago, which would show as holes when the player turns a corner.

## What it costs

The made-up city of `/dev/streaming` has 13,941 buildings. These are the worst frames on Medium, with all shadow maps, the ground, props and sky:

| Camera | Draw calls | Million triangles | The same without buildings |
| --- | --- | --- | --- |
| Along a terrace in Pill | 181 | 2.24 | 50 and 0.96 |
| Westgate Square | 175 | 1.83 | 54 and 0.85 |

The whole frame may have 400 draw calls and 2.5 million triangles. A district may have 250 and 1.2 million before characters and vehicles, so these views have too many triangles for that. Most of the excess is the ground: 0.35 million in the picture, and 0.29 million more in each shadow map.

Ten laps of the ring road at 180 km/h on the reference laptop (2ef6af5, Medium, 1920 x 1080, clear weather):

| | With buildings | Without (`without=dev/city`) |
| --- | --- | --- |
| Frames with something missing under the car or 100 m ahead | 0 of 73,651 | |
| Frames a second | about 57 | about 70 |
| Meshes at the end of each lap | 149.53 MB | |
| Graphics memory | 682 MB | 431 MB |
| Lowest JavaScript heap in a lap, from the second to the last | 445 to 452 MB | 280 to 281 MB |
| Main thread for streaming, average and worst | 0.4 and 14 ms | |
| Frames over 50 ms | 35 | 20 |

Results vary: five more laps with buildings had 6 frames over 50 ms. A trace of those laps shows none in which streaming's own code was running. Two belong to the freeze of about 240 ms on the first lap, which happens without buildings too and comes from the glass of the props ([#14](https://github.com/ben-hockley/GTA-Newport/issues/14#issuecomment-8019732422)). In the other four the browser was collecting garbage in the background. Buildings make the heap larger, so they may make that take longer.

To measure it yourself, open `/dev/streaming?laps=10&weather=clear`. The results appear when the last lap ends.

## How frames stay short

- **Workers** turn plots into meshes, one to three of them depending on the processor. The most urgent mesh comes first, and what lies ahead counts as nearer than what lies behind.
- **Uploads** are spread out: at most 3 MB and 6 meshes a frame. three.js uploads a mesh when it first draws it, so each is drawn once with no triangles.
- **Materials** are all loaded and drawn once before play starts (`samples.ts`), with a triangle that has no size. The first use of a material compiles its shader and uploads its textures, which took 180 to 220 ms on the laptop. A new kind of building material has to be in `BASE_COLOURS`, or be added to `NAMES` there.
- **Colliders:** workers find out what the buildings are solid like. Up to 25 buildings share one collider, made of the same boxes and roofs as in `collision.ts`, so a ray may hit one collider for several buildings. Rapier's JavaScript side goes through every collider in every step and leaves garbage each time. With a collider for every wall and roof, the game made about three times as much garbage a frame. Colliders are added for at most 1.2 ms a step.
- **Memory on the graphics card:** meshes that nobody needs stay until there are 150 MB of them (100 on Low and 220 on High). Then the ones that were not needed for longest go first.
- **Meshes are used again** for other buildings with the same material. three.js works out a lot for every view of a new mesh, and keeps it, and the mesh with it, until `mesh.dispose()` is called: `geometry.dispose()` is not enough. That once cost about 100 MB of heap a lap. Geometry is disposed of a second time 1,200 frames later, in case three.js was still compiling shaders for its mesh.
- **Main memory** goes back as soon as the graphics card has a mesh (`StreamMesh.release`). A lap brings in more than a gigabyte of building shapes. If the browser has to find out what is free, it stops the game to look.
