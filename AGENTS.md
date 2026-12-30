# Instructions for agents

GTA Newport is a free-roam game that runs in the browser. Many agents build it at the same time, one GitHub issue each. Read this whole file before you start.

The first part is a copy of [the shared rules](https://github.com/ben-hockley/GTA-Port-City/issues/58): budgets, coordinates, the visual review loop, `main`, merging, asking the owner and the definition of done. The rest explains how the code fits together.

## Shared rules for every issue

**Target.** Newport free-roam sandbox, single player, desktop Chrome or Edge with WebGPU. Reference laptop: Intel Core Ultra 7 256V, Arc 140V, 16 GB RAM.

**Frame budget (Medium, 1080p output, upscaled from 900p).** At least 30 fps; 1% lows above 25. GPU 28 ms. Main thread 24 ms: physics 4, AI and traffic 5, animation 3, drawing 8, everything else 4. At most 400 draw calls including shadows, 2.5 million triangles, 1.5 GB of GPU memory and 800 MB of JavaScript heap. Measured in [decision 001](https://github.com/ben-hockley/GTA-Port-City/blob/main/docs/decisions/001-renderer.md): draw static objects with `BatchedMesh` or `InstancedMesh`, never one mesh each.

**District budget.** At most 250 draw calls including shadows, and 1.2 million triangles, from any street-level view, before characters and vehicles, and 250 MB of unique textures and meshes.

**World space.** Metres. Origin at Old Green. +x east, +z south, y up. Bounds: x -1150 to 1350, z -800 to 1550.

**Visual review loop.** Any PR that changes what is on screen must: take shots from the named cameras; look at them; write down the three weakest things; fix them; and repeat at least three times. Attach the first and last shots.

**Working rules.**
- One issue at a time, on a short-lived branch from the latest `main`. Large issues land as several small PRs, each leaving the game working.
- Edit only files the issue owns. Put needs from other modules in a comment on their issue.
- Read the installed library source or current docs before using a three.js WebGPU or TSL API. Do not rely on memory; it changes between releases.
- Random generation uses a seed. No per-frame allocation in hot loops.
- Placeholder art is allowed only when labelled `TODO-ART` with a follow-up issue.
- Record every third-party asset in the manifest with its source and licence.
- The game is set in Port City. Nothing the player sees or hears uses the real names of Newport: `data/map/names.json` is the one list of what places are called instead, and a test fails on an old name. Ids, file names, folders and code keep the real names. Wales, Cardiff, the Transporter Bridge and streets keep theirs, unless a street contains a name on the list. Shops, brands, badges and people are invented.
- If a visual result falls short, say so in the PR. Never describe unseen work as looking good.

**`main` is the live version.** The owner pulls `main` to test the latest game, so finished work must reach it quickly and it must always run.
- Every PR targets `main`. No `develop` branch, no long-lived branches, and no PRs stacked on other unmerged branches.
- Commit and push often. Merge into `main` as soon as a working piece passes the checks below; never leave finished work on a branch or end a session with it unmerged.
- Work through PRs so the checks run. Do not push straight to `main`, force-push it or bypass its checks.
- After every merge, `npm ci && npm run dev` on `main` must start a working game. Keep unfinished features switched off or on a `/dev/` page.
- Keep the `Run the latest version` section of `README.md` correct at all times. Any PR that changes setup, commands, required versions, asset downloads, the address, controls or known problems updates it in the same PR. Every issue may edit `README.md` for this, whatever files it owns.
- Before merging such a PR, follow the README from a fresh clone and confirm that it works as written.
- The checks run on the pull request, not again after merging. GitHub only merges a branch that is up to date with `main`, so they have already tested what `main` becomes. If `main` breaks, fixing or reverting it comes before all other work.
- End each merged PR with a short `How to test` note: what changed, where to go and which keys to press.

**Merging.**
- Before merging, update the branch from `main` and rerun the checks. Agents merge their own PRs, except as listed here.
- Use `Closes #N` only in the PR that completes the issue, when every Done when item has evidence. Use `Refs #N` in earlier PRs.
- Visual work: a separate agent that did not build it reviews the shots and records its verdict in the PR. Merge only after it passes.
- Issues labelled `needs-owner` or `gate`: merge the working version so the owner can test it on `main`, using `Refs #N`. Keep the issue open until the owner approves. Issues that depend on it stay blocked until it closes.
- PRs labelled `contract-change`: leave for the owner, or for an agent the owner has named for this.
- The PR that first adds CI must pass its own checks before merging.

**Asking the owner.** Use this when an owner step is ready, when approval is needed, or when a decision, login or purchase blocks you. Finish everything that does not need the owner first.
- Comment on the issue under the heading `Owner needed`: what is needed and why, exact steps or commands, links to the merged PR and shots, confirmation that it is on `main`, how long it should take, and how to reply (for example "approved", or paste the JSON).
- Assign `ben-hockley`, then add the `waiting-on-owner` label. The label triggers the alert.
- Stop work on that part. Never guess the answer, approve on the owner's behalf or take silence as a yes. Take another unblocked issue if you can.
- When the owner replies, remove the label, act on the reply and continue. If you need the owner again, add the label again.

**Definition of done.** Acceptance boxes ticked with evidence, typecheck, lint, tests and build passing, shots attached for visual work, budgets respected, `README.md` still correct, and `docs/` updated where behaviour changed.

**Out of scope for 1.0.** Story missions, multiplayer, mobile, flyable aircraft, drivable boats and walk-in shop interiors.

**Landmark coordinates (x, z), by their names in the game.** Old Roundabout 0, 0; Port City Castle 5, -60; Port City station -190, -90; Civic Centre -480, -70; Port City Market -70, 110; Wastegate Square -90, 200; Buyers Walk 20, 290; Steel Wave 85, 170; Riverside Theatre 105, 245; Port City Cathedral -330, 330; Port City Hospital -230, 560; Port City Park -340, 740; Pill (Commercial Road) -60, 900; Port City Docks -250, 1330; Treadagain House -880, 1080; Gridlock Tunnels -60, -380; Caerlegion amphitheatre 540, -640; Rowdy Parade 380, 240; Mayday 620, 110; Velodrome and Spitty 800, 850; Llanburn steelworks 1180, 560; Gaelic Manor 1080, -560.

**River crossings (z).** Rail bridge -130; Port City Bridge 0; Footbridge 330; George Street Bridge 520; City Bridge 800; Transporter Bridge 1230; M4 -380.

**River centreline (x, z, width).** 760, -800, 110; 700, -600, 110; 480, -400, 115; 300, -300, 120; 150, -180, 125; 105, 0, 130; 170, 180, 130; 220, 330, 130; 230, 520, 130; 400, 760, 140; 400, 900, 150; 310, 1060, 160; 158, 1230, 180; 90, 1550, 240.

## Code conventions

**Checks.** `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` must all pass. CI runs them on Linux and Windows.

**Units and axes.** Metres, kilograms, seconds and radians. +x east, +z south, y up. Vehicles and characters face -z (north) at zero rotation.

**TypeScript.** Strict, and only syntax that Node can strip: no `enum`, `namespace` or constructor parameter properties. Write the `.ts` extension in relative imports. Unit tests go in `tests/`, in the same subfolder as the code under `src/`.

### Shared contracts

| File | What it holds |
| --- | --- |
| `src/engine/contracts.ts` | The interfaces folders share, such as `System`, `World`, `Damageable` and `Drivable`. Types only. |
| `src/engine/events.ts` | The event bus and every event's payload |
| `src/engine/registry.ts` | Registration and running order of systems |
| `src/engine/layers.ts` | Physics collision groups |

Read the comments in these files before you use them. They say who emits each event and what each value means.

**Imports.** `npm run lint` enforces these rules between the folders directly under `src/`:

- A feature folder (`render`, `world`, `vehicles`, `characters`, `ai`, `gameplay`, `audio`, `ui`, or any new one) may import from itself and from `src/engine/`, never from another feature folder. Reach other features through `World`, its components and events.
- `src/engine/` may import only from itself.
- `src/main.ts` and `src/dev/` put the game together, so they may import anything. Nothing in a feature folder or `src/engine/` may import from `src/dev/`.

Never switch this rule off with a lint comment.

**Adding a system.** Create a file ending in `.system.ts` in your folder and register the system there. The game finds it by itself, so there is no shared list to edit.

```ts
import type { System, World } from '../../engine/contracts.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';

class Traffic implements System {
  #unsubscribe: (() => void) | undefined;

  init(world: World): void {
    this.#unsubscribe = world.events.on('explosion', ({ position, radius }) => {
      // Make nearby drivers flee.
    });
  }

  fixedUpdate(dt: number): void {
    // Simulation, 60 times a second.
  }

  dispose(): void {
    this.#unsubscribe?.();
  }
}

systems.register({ id: 'ai/traffic', order: SystemOrder.ai, create: () => new Traffic() });
```

**Events.** Handlers run at once, inside `emit`. Do not change a payload or keep it after the handler returns: copy what you need, because emitters may reuse the object.

### Changing a contract

Once on `main`, the four contract files change only through a pull request labelled `contract-change`. CI fails without the label.

1. Comment on the issue that needs the change: what is missing, who needs it and the smallest change that would do.
2. Open a pull request that changes only the contract, its tests, and whatever is needed to keep the project building.
3. Add the `contract-change` label. CI runs again by itself.
4. Leave it for the owner, or for an agent the owner has named for this. Do not merge it yourself, and take other work meanwhile.

Prefer additions. Renaming or removing something breaks agents who are working on it now.

## Folder ownership

Edit only what your issue owns. A row for a subfolder takes priority over a row for its parent. Tests for your code in `tests/` are yours too. If this table and an issue disagree, the issue is right.

| Issue | Owns |
| --- | --- |
| #1 | root config files, `.github/`, `README.md` |
| #2 | `AGENTS.md`, `src/engine/{contracts,events,registry,layers}.ts` |
| #3 | `tools/shot/`, `tools/bench/`, `data/cameras.json` |
| #4 | `src/dev/spike/`, `docs/decisions/` |
| #5 | `src/engine/` except the contract files, `src/dev/overlay.ts` |
| #6 | `tools/assets/`, `tools/blender/`, `assets/manifest.json`, `src/dev/viewer/` |
| #7 | `docs/art-direction.md`, `assets/materials/`, `src/render/materials/` |
| #8 | `assets/raw/` (not committed) |
| #9 | `data/map/`, `tools/map/` |
| #10 | `src/world/terrain/`, `tools/terrain/`, `data/terrain/` |
| #11 | `src/world/roads/`, `tools/roads/`, `data/generated/nav/` |
| #12 | `src/world/buildings/`, `tools/blender/buildings/` |
| #13 | `src/world/streaming/` |
| #14 | `src/world/props/`, `assets/props/` |
| #15 | `src/render/sky/` |
| #16 | `src/render/pipeline/`, `src/render/lighting/` |
| #17 | `src/render/weather/` |
| #18 | `src/world/water/` |
| #19 | `tools/blender/characters/`, `assets/characters/`, `src/characters/appearance/` |
| #20 | `src/characters/animation/` |
| #21 | `src/characters/player/`, `src/engine/camera/` |
| #22 | `src/vehicles/physics/`, `data/handling/` |
| #23 | `assets/vehicles/`, `src/vehicles/visual/`, `docs/vehicle-spec.md` |
| #24 | `src/vehicles/interaction/`, `src/vehicles/camera/` |
| #25 | `data/districts/centre/` |
| #26 | `assets/landmarks/centre/`, `docs/reference/centre.md` |
| #27 | `src/audio/`, `assets/audio/` |
| #28 | `src/ui/` |
| #30 | `src/ai/traffic/` |
| #31 | `src/ai/crowd/`, `src/ai/perception/` |
| #32 | `src/gameplay/weapons/`, `src/gameplay/cover/`, `data/weapons.json` |
| #33 | `src/gameplay/health/`, `src/characters/ragdoll/` |
| #34 | `src/vehicles/damage/`, `src/render/effects/` |
| #35 | `src/gameplay/crime/` |
| #36 | `src/ai/police/` |
| #37 | `assets/vehicles/`, `data/handling/`, `data/vehicle-spawns.json` |
| #38 | `data/barks/`, `assets/audio/voices/`, `src/ai/barks/` |
| #39 | `src/audio/radio/`, `data/radio/` |
| #40 | `src/gameplay/economy/`, `src/gameplay/places/` |
| #41 | `src/gameplay/save/`, `src/ui/settings/` |
| #42 | `assets/landmarks/transporter/`, `src/world/landmarks/transporter/` |
| #43 | `data/districts/riverfront/`, `assets/landmarks/riverfront/` |
| #44 | `data/districts/stowhill/`, `assets/landmarks/stowhill/` |
| #45 | `data/districts/pill/`, `data/districts/docks/`, `assets/landmarks/docks/` |
| #46 | `data/districts/maindee/`, `assets/landmarks/maindee/` |
| #47 | `data/districts/ring/`, `assets/landmarks/ring/`, `tools/landmarks/ring.ts`, `tools/blender/landmarks/ring/`, `docs/ring.md` |
| #48 | `data/districts/spytty/`, `data/districts/steelworks/`, `assets/landmarks/east/` |
| #49 | `data/districts/caerleon/`, `data/districts/celtic/`, `assets/landmarks/north/` |
| #50 | `data/districts/tredegar/`, `assets/landmarks/tredegar/` |
| #51 | `src/world/rail/`, `assets/rail/` |
| #52 | `data/lighting/` |
| #53 | `src/gameplay/activities/`, `src/ai/racing/`, `data/activities/`, `tools/activities/`, `docs/activities.md` |
| #54 | cross-cutting, coordinated through this issue |
| #55 | `tools/bot/` |
| #56 | `src/ui/title/`, `README.md` |
| #57 | cross-cutting, coordinated through this issue |
| #128 | `src/world/districts/`, `src/world/landmarks/`, `tools/districts/`, `docs/districts.md` |

A district's issue adds data only. [docs/districts.md](docs/districts.md) explains how, and what to do when two branches change the same generated file.
