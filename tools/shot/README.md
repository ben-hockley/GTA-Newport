# Shots and benchmarks

## Shots

`npm run shot` draws the game on the processor and saves PNGs in `.shots/`. It needs no graphics card. Use it to judge looks, never speed.

Once per computer, install the browser it uses:

```bash
npx playwright-core install chromium
```

```bash
npm run shot -- --cam old-green --time 17:30 --weather rain
npm run shot -- --cam old-green,castle --compare main
npm run shot -- --pos 0,1.7,40 --target 0,6,-60
npm run shot -- --page "/dev/viewer?asset=bus"
npm run shot -- --help
```

- `--compare main` puts this version next to GitHub's `main`, as last fetched. Run `git fetch` first. Uncommitted changes are included on this version's side.
- The clock and `Math.random` are fixed, so two runs give the same picture. `--steps` sets how many frames are drawn first. Raise it for effects that build up over several frames.
- Only the canvas is in the picture. HTML on top of it, such as menus, is not.
- The command fails if the picture is blank, and prints errors from the page.
- `npm run shot -- --check` tests the tool on its own scene, `tools/shot/scene/`.
- SwiftShader, which does the drawing, drops lines that pass behind the camera.

CI runs the check and takes shots for every pull request that can change the picture. They are in the `shots` artifact at the bottom of the run's page.

## Cameras and routes

`data/cameras.json` holds the named cameras for `--cam` and the routes for `npm run bench`. A district keeps its own cameras in `data/districts/<id>/cameras.json`. Heights are absolute, in metres. Street-level cameras stand 1.7 m above the terrain, so correct them if the ground there moves.

The benchmark follows the route `streets`: over Newport Bridge, down High Street and Commercial Street, and back up Friars Walk and Upper Dock Street. `centre` is older than the buildings and runs through some of them. Only `/dev/spike` and `/dev/terrain` use it.

## Benchmarks

`npm run bench` opens Chrome or Edge, flies the camera along a fixed route for a minute, prints the results and saves them in `.shots/`. Plug the laptop in, close other programs and leave the window in front.

- `fps.low1Percent` is the frame rate over the slowest 1% of frames.
- The frame rate cannot pass the screen's refresh rate. `cpuMs` and `gpuMs` show how much room is left.
- `cpuMs` covers the work done in animation frames, not in timers or events.
- `gpuMs` is `null` if the browser cannot measure it.
- `--browser software` runs without a graphics card. It tests the tool only.

`npm run bench -- --play` plays the game instead of flying past it: it stands and drives at Old Green, in Upper Dock Street and in Commercial Street, by day and at 21:00 in heavy rain, with sound, people, traffic and a car of its own. It takes about ten minutes, and the results go to `.shots/play-….json`.

- `above20Fps` is the share of frames that took no more than 50 ms, in percent.
- `systems` and `passes` say what each system on the main thread and each pass on the graphics card costs per frame, in milliseconds. `gpuProcessMs` is the processor time of Chrome's own graphics process, which can be the limit when neither of the others is.
- `uploads` says which buffers send the most to the graphics card, in megabytes per frame.
- `slowest` says what the slowest frames did: shaders that were compiled, parts of the city that arrived, and garbage that was collected.
- `processorMs` is the time of a fixed piece of work before, between and after the scenes. If it changes, the laptop slowed down, not the game.
- `--scene old-green-stand,old-green-drive --seconds 20` measures less. `--profile` adds the functions that take the most time.
- `--costs all --scene old-green-stand` stands still and switches parts of the picture off and on again, one by one, to say what each costs. It takes about eight minutes per scene and time of day.

## Making a page work with both

Call `exposeGame` from `tools/shot/expose.ts` once, after creating the renderer. It sets `window.__game`:

| Member | What it does |
| --- | --- |
| `ready` | Promise that resolves when the page has loaded and can be drawn |
| `setTime(hours)`, `setWeather(weather)` | Resolve to `false` if the page has none |
| `teleport({ position, target, fov })` | Holds the camera there until the next call |
| `look({ position, target, fov })` | Moves the camera a little, for a flight of one call per frame. Nothing loads or starts afresh around it |
| `step(n)` | Draws `n` frames |
| `stats()` | Draw calls, triangles and memory of the latest frame |

Draw only from `requestAnimationFrame` or `renderer.setAnimationLoop`, and take the time from the callback or `performance.now()`. The tools replace these before the page's code runs.
