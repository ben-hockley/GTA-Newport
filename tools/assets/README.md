# Asset pipeline

Turns downloads and Blender scripts into small game-ready files. The results are committed, so running the game needs none of this.

```bash
npm run assets                       # build what changed, then check everything
npm run assets -- street-cabinet     # only this asset
npm run assets -- --force red-brick  # build even if nothing changed
npm run assets -- --check            # only check the committed files; no downloads
```

`npm test` runs the same checks, and also fails if an asset needs rebuilding.

## Look at an asset

Run `npm run dev` and open <http://localhost:5173/dev/viewer>. The panel picks the asset, the light, the LOD and a wireframe or collider view. The striped pole is 1.8 m tall with a band every 20 cm; ground lines are 1 m and 10 cm apart.

The address holds everything on screen, so a link always shows the same picture:

| Part | Values |
| --- | --- |
| `asset` | An id from the manifest |
| `light` | `neutral`, `noon`, `night` |
| `view` | `lit`, `wireframe`, `collider` |
| `lod` | `0`, `1`, … or `all` for every level side by side |
| `yaw`, `pitch` | Camera direction in degrees. `yaw=0` looks at the front |
| `zoom` | `1` fits the asset in the picture |
| `panel` | `0` hides the panel |

To take a picture without a graphics card, pass the same address to the shot tool. It says that the page has a fixed camera, which is expected: the address sets the camera.

```bash
npm run shot -- --page "/dev/viewer?asset=street-cabinet&light=night"
```

## Add an asset

1. Add an entry to [`assets/manifest.json`](../../assets/manifest.json), or to `assets/landmarks/<folder>/manifest.json` for a landmark. Copy the closest of the three examples below. Every field is explained in [`schema.ts`](schema.ts).
2. Run `npm run assets -- <id>`. It downloads the source, converts it, checks it and fills in `built`.
3. Look at it in the viewer: from the front, at each LOD, and at night.
4. Commit the manifest and the output together. Never edit `built` or an output file by hand.

| Example | Shows |
| --- | --- |
| `red-brick` | A Poly Haven material |
| `street-cabinet` | A downloaded model with LODs made by the pipeline |
| `cast-iron-bollard` | A Blender script that bakes its own textures and makes its own LODs |

If two branches both add assets, keep both entries when you merge, then run `npm run assets`.

### Downloads

Each file has a fixed `url` and `sha256`, so everyone builds from the same bytes. The run fails if the file at that address changes. To get a hash:

```bash
curl -sL <url> | sha256sum
```

Poly Haven lists its files at `https://api.polyhaven.com/files/<name>`. Use the `nor_gl` normal map, not `nor_dx`. ambientCG serves zips: set `"unzip": true` and use the names inside the zip in `maps`.

Some sites need a login or do not allow automatic downloads, so the owner downloads from them by hand. [`wishlist.json`](wishlist.json) lists what is wanted. `npm run assets:register` makes a folder in `assets/raw/` for each item, prints a link for each one still missing, and records the `sha256` of every file it finds. To use such a file, give the asset a `source` of type `raw` and copy the file's `path` and `sha256` from the list. `assets/raw/` is not committed.

Sounds come from [BigSoundBank](https://bigsoundbank.com/licenses.html): CC0, no account. Its `robots.txt` keeps automatic tools away from the audio files, so never fetch them with a script. Each sound on the list has a `page`, which is recorded with the file as its source. If you download a different sound, change `page` first.

To ask for something new, add a line to the list.

Record the licence and author from the source's own page. Do not add anything whose licence forbids use in a game or requires sharing the game's code.

### Voices

The asset `voices` is everything that people say, spoken by a speech model. [docs/voices.md](../../docs/voices.md) explains it. It needs Python 3.11 or 3.12, and downloads several gigabytes the first time.

### Blender scripts

These need Python 3.13. The first run installs Blender (`bpy` 5.3.1, about 1 GB) into `.cache/`; nothing else on the computer changes. Set `PYTHON` if Python 3.13 is not found.

A script lives in `tools/blender/`, defines `build(params)`, and leaves only finished objects in the scene. Work in metres, with z up and the front facing +y; the export turns that into y up and -z. Name top-level objects `LOD0`, `LOD1` and so on to supply your own LODs, and `COL` to supply a collider. Otherwise the pipeline makes them.

Shared helpers are in `tools/blender/lib/`:

| File | For |
| --- | --- |
| `scene.py` | Selecting, removing helpers, export |
| `mesh.py` | Lathes, bevelled boxes, UVs, decimated LODs |
| `shade.py` | Procedural paint, rust and dirt |
| `bake.py` | Baking a detailed mesh onto a simple one |

Changing anything in `lib/` rebuilds every Blender asset.

## What comes out

**Models** are one `.glb`:

- Top-level nodes `LOD0`, `LOD1`, … and `COL`, the collider. `COL` has no material, and its `userData.shape` is `box`, `hull` or `mesh`. Never draw it.
- Positions are quantised, so each node has its own scale and offset. Apply the node's matrix; do not take the geometry alone.
- All LODs share the same materials.
- Needs `KTX2Loader` and `MeshoptDecoder` set on three's `GLTFLoader`. `src/dev/viewer/load.ts` shows how.

**Materials** are a folder with `color.ktx2` (sRGB), `normal.ktx2` (OpenGL style) and `orm.ktx2`, which holds occlusion, roughness and metalness in red, green and blue. The first row of each image is its top, as in glTF, so v has to run downwards; `src/dev/viewer/` shows how to set the UVs and `normalScale`. `tileMetres` in the manifest is the real size of one repeat.

A model that the game covers with library materials has no textures of its own. Set `keepUvs` for it, or its UVs are thrown away as unused.

If a Blender script imports files that lie beside it, name them in `modules` of its `source`, so that a change to them rebuilds the asset.

Colour uses ETC1S, unless the asset sets `fineColor`. Normals and ORM use UASTC, which is larger on disk but keeps the channels separate. Both take one byte per pixel on the graphics card, plus a third for mipmaps. A 2048 pixel UASTC map is about 5 MB on disk, so use 1024 for `orm` unless the difference shows.

An `animation` is a set of clips from many downloads, moved onto the game's skeleton by `tools/animation/`. [docs/animation.md](../../docs/animation.md#adding-or-changing-a-clip) explains how to add one.

A `sound` is an Ogg Opus file at 48 kHz, cut from a download as [`tools/audio/sounds.ts`](../audio/sounds.ts) says. Building one needs [FFmpeg](https://ffmpeg.org/download.html). `rumble` is made from noise instead, so its source is a `script`. [docs/audio.md](../../docs/audio.md#add-a-sound) explains how to add one, and <http://localhost:5173/dev/audio> plays them.

A material with an `atlas` list, such as `decals`, is put together from many pictures. Each cell names its place in pixels and either a picture in the repository or a part of a download. Run `node tools/materials/decal-art.ts` to redraw the decals that are drawn by script.

## What the checks reject

- A size more than 3% from the manifest, or a prop that does not stand on the ground
- A missing LOD, or one with more triangles than the manifest allows
- A missing collider
- A texture over its own limit, or over 2048 pixels without a `textureExemption` that says why
- A file over 25 MB, or more than 1 GB in `assets/`
- An output that was changed by hand or not rebuilt

After changing the pipeline in a way that changes its output, raise `PIPELINE_VERSION` in `build.ts` and rebuild.
