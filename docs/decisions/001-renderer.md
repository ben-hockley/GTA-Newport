# 001: Renderer settings and limits

**Status:** proposed on 23 December 2026. Waiting for the owner's approval in [#4](https://github.com/ben-hockley/GTA-Newport/issues/4).

The graphics plan fits the laptop. The test city ran at 103 fps on average at 1080p output, against a target of 40. The limit to watch is the processor's cost per draw call, not the graphics card.

## Decision

For the Medium preset:

| Setting | Choice |
| --- | --- |
| Internal resolution | 900p, upscaled to 1080p with `TAAUNode` |
| Sun and moon shadows | `CSMShadowNode`, 3 cascades of 2048 x 2048, out to 220 m |
| Shadow updates | Staggered: the first cascade every frame, the second every 2nd, the third every 4th |
| Ambient occlusion | On. `GTAONode` at half the internal resolution, 12 samples |
| Lamps | `ClusteredLighting`, tested with 200 lamps that cast no shadows |
| Bloom | On |
| Static world | `BatchedMesh`, or `InstancedMesh` for small repeated props. Never one mesh per building or prop |

900p with staggered shadows and bloom was not measured as one combination. Each was measured alone.

## Proposed budget changes

These replace the figures in `AGENTS.md` once approved.

| Budget | Now | Proposed |
| --- | --- | --- |
| Draw calls, including shadows | 1,500 | 400 |
| Draw calls per district view, before characters and vehicles | 700 | 250, including shadows |
| Main thread | 16 ms: physics 4, AI and traffic 5, animation 3, everything else 4 | 24 ms: physics 4, AI and traffic 5, animation 3, drawing 8, everything else 4 |

Keep the rest: 30 fps, 1% lows above 25, 28 ms of GPU time, 2.5 million triangles and the memory limits.

**Why fewer draw calls.** Drawing buildings as separate meshes added about 0.02 ms of main-thread time per draw call: 12.9 ms for 665 more calls with 600 buildings, and 32.7 ms for 1,592 more with 1,800. At that rate, 1,500 calls would take about 30 ms, almost the whole frame at 30 fps. 400 calls take about 8 ms.

**Why more main-thread time.** The old split had no line for drawing. 24 ms still fits in the 33 ms of a frame at 30 fps.

## If the game gets too slow

The target was met, so no cuts are needed now. Take them in this order:

1. Internal resolution from 900p to 720p.
2. 2 cascades instead of 3.
3. Ambient occlusion off.
4. Internal resolution to 540p.

If the main thread is the problem, resolution does not help. Reduce draw calls first.

The benchmark added its cuts up in a different order: staggered shadows, 2 cascades, no ambient occlusion, 540p. Staggered shadows cut the average draw calls by 40%, from 228 to 137. The times of the other three were too close together to tell apart.

## Results

The owner's reference laptop, whose graphics report as `intel xe-2lpg`, Edge 159, Windows, 23 December 2026. The output was 1920 x 1080 in every test. The baseline is night, 720p, 600 batched buildings, 3 cascades updated every frame, ambient occlusion, temporal upscaling and 200 lamps.

| Test | fps | 1% low | CPU ms | GPU ms | Average draw calls | Most draw calls | Most triangles |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Baseline | 103 | 49.5 | 7.88 | 9.4 | 228 | 280 | 3,022,912 |
| Day | 109.5 | 53.5 | 6.53 | 8.83 | 233 | 287 | 3,082,908 |
| 540p | 119.7 | 85.6 | 4.73 | 7.61 | 233 | 277 | 3,003,368 |
| 900p | 97.1 | 54.1 | 9.13 | 9.99 | 230 | 277 | 3,003,368 |
| 1080p | 85.2 | 47.4 | 8.48 | 11.45 | 231 | 277 | 3,003,368 |
| Separate meshes | 46.3 | 23.2 | 20.82 | 20.76 | 893 | 1,239 | 3,001,892 |
| Instanced meshes | 100.8 | 45.2 | 7.86 | 9.62 | 234 | 281 | 4,099,644 |
| 1,800 buildings | 88.5 | 39.9 | 9.91 | 10.82 | 231 | 277 | 3,957,744 |
| 1,800 buildings, separate meshes | 23 | 10.6 | 42.56 | 42.9 | 1,823 | 2,417 | 3,953,838 |
| No shadows | 119.6 | 84.8 | 5.02 | 7.31 | 50 | 74 | 754,676 |
| 2 cascades | 114.1 | 56.9 | 6.59 | 8.17 | 185 | 227 | 2,464,756 |
| 4 cascades | 91.5 | 42.2 | 8.88 | 10.56 | 274 | 333 | 3,610,974 |
| No ambient occlusion | 105.7 | 52 | 7.37 | 8.98 | 228 | 276 | 3,007,326 |
| No temporal upscaling | 106.5 | 58.1 | 8.21 | 8.27 | 229 | 277 | 3,009,811 |
| No night lights | 110.3 | 53.1 | 6.96 | 8.66 | 231 | 278 | 3,007,072 |
| With bloom | 106 | 54.9 | 5.03 | 9.1 | 242 | 289 | 3,001,904 |
| Cut 1: staggered shadows | 117.8 | 60 | 6.78 | 7.9 | 137 | 213 | 2,333,826 |
| Cut 2: and 2 cascades | 115.5 | 59 | 6.35 | 7.67 | 143 | 232 | 2,508,658 |
| Cut 3: and no ambient occlusion | 118.4 | 60.1 | 6.49 | 7.44 | 141 | 230 | 2,508,656 |
| Cut 4: and 540p | 110.2 | 52.8 | 7.86 | 7.84 | 140 | 230 | 2,510,266 |
| Baseline again | 80.6 | 39.1 | 11.6 | 11.99 | 229 | 277 | 3,003,368 |

### How far to trust them

- **The laptop was on battery** when the results page opened. The run was meant to be plugged in. The target was passed anyway.
- **The baseline was 22% slower at the end** (80.6 fps against 103), with both CPU and GPU times up. Heat or power saving would explain it. Differences of a few ms between tests are therefore not reliable. This covers the cost of ambient occlusion, bloom, lamps, upscaling and the step from 720p to 900p.
- **The conclusions do not depend on small differences.** Even the slower baseline has twice the target frame rate, and separate meshes cut the frame rate by more than half.
- The frame rate seems to be capped at 120 by the screen, so the fastest tests may have had more in hand.
- GPU time runs from the start of the first pass to the end of the last. It rose with CPU time when there were many draw calls, so it probably includes waiting there.

### What the test did not cover

- **Game logic.** There was no physics, AI, audio or UI.
- **Other effects.** Rain, wet reflections, water, height fog, automatic exposure and motion blur will use some of the spare GPU time.
- **Unique buildings.** The 600 buildings shared 24 shapes. `BatchedMesh` makes a draw call for each different shape, and the cost of those calls was not measured. #12 should measure it with real buildings.
- **How staggered shadows look.** Distant moving shadows update at a lower rate. #16 must check them in motion.
- **JavaScript memory.** The heap reached 675 MB of the 800 MB budget, with no game in it. The page keeps copies of its generated textures, which probably explains much of it. #13 should release such copies after upload.

To repeat the test, run `npm run dev`, open <http://localhost:5173/dev/spike> and press **Start the benchmark**.
