# Saved games and settings

`src/gameplay/save/` keeps saved games, and `src/ui/settings/` the settings. Saved games are in the browser's IndexedDB and settings in its local storage, so both belong to one browser on one computer.

## Save something new

Every folder hands over its own part, through `src/engine/saves.ts`:

```ts
const stop = saves.add('activities', {
  read: () => ({ dragons: [...found] }), // Plain data that JSON can hold.
  write: (data) => restore(data),        // Checks everything: `record` and `numberIn` help.
});
```

- Call it in a system's `init`, and `stop` in `dispose`. Nothing else is needed.
- `write` gets whatever `read` gave, perhaps years ago or changed by hand. Leave out what makes no sense, and never throw.
- `write` replaces everything. A new game is started with what `read` gave when the player first stood in the street.
- Parts are written in the order of the systems. `stats` comes last, so that loaded money does not count as earned.

| Part | Who has it |
| --- | --- |
| `player` | The save system itself: the last place where the player could stand |
| `clock`, `weather` | `src/render/sky/`, `src/render/weather/` |
| `health`, `weapons`, `money`, `cash`, `garage`, `clothes` | `src/gameplay/` |
| `stats` | `src/ui/pause/stats.ts` |

Not saved: stars, people, traffic, and vehicles outside the lock-up garage. Someone who saves in a vehicle loads on foot at that spot.

## For a screen

`saves.games` has the calls for the pause screen and the title screen. It is undefined until the game has started.

```ts
const [latest] = (await saves.games?.list()) ?? [];  // The latest first. Empty slots are left out.
if (latest) await saves.games?.load(latest.slot);    // Resolves when the picture is back.
await saves.games?.begin();                          // A new game.
saves.games?.objection;                              // Why one cannot save now, in words, or undefined.
```

`load` and `begin` need a running game: they take the place of whatever is being played, from `playing` or `paused`. `SavedGame` has where the player stood, and `areaAt` in `src/ui/map/city.ts` knows what that is called.

The title screen, `src/ui/title/title-screen.ts`, runs over the real game, which is in the state `dead` meanwhile. Nobody can save in that state, so the game behind the title never replaces the autosave. It comes up in the very frame in which there is a new game to go back to, and leaves through `paused`, in which no time passes until the chosen game has been read. The shot and bench tools, and addresses that try something out, have no title screen.

Exit game, on the Saves tab, leads back to it. `src/ui/title/exit.ts` is the link between the two, and `leaveGame` in `src/main.ts` does it: after the autosave a new game begins in the dark, as with New game, and the title screen comes up over that one. If the game cannot be saved, the button asks first. From an address that tries something out, it opens the page again without that setting.

## When it saves

- **By itself**, into `auto`: every two minutes, when the page is hidden or closed, when the player exits to the title screen, and after sleeping in a safehouse. Not at every pause, or whoever pauses to load the autosave would find it replaced.
- **By hand**, into slots 1 to 3, from the pause screen.
- **Never** while the police are after the player, while they are out cold or arrested, or while a game loads.
- **Not with an address that tries something out**, such as `?wanted=2`. That game starts afresh and has no autosave (`address.ts`). Only `graphics`, `with` and `without` do not count as trying out.

## Damage and old versions

Each slot keeps two saves with a checksum: the latest and the one before. If the latest cannot be read, the one before is used, and it is not thrown away until there is a good one again.

`VERSION` in `format.ts` goes up only when the meaning of saved data changes. Then:

1. Add a step to `MIGRATIONS` from the old version to the new one. Never change it afterwards.
2. Add a save of the new version to `tests/gameplay/save/` as `version-N.json`, exported from the game. The tests load every one of them.

New parts and new values need no new version. Parts that a save does not have are as in a new game.

## Loading

`journey.ts` does it in the dark: it takes the player out of whatever they are in, ends the police search, writes all parts and moves the player. The picture comes back when `saves.prepare`, set by `src/main.ts`, has loaded the streets and the player stands on them.

## Settings

`src/ui/settings/fields.ts` lists every setting with its range, and `screen.ts` draws the list. Systems read `world.settings` when they need a value, so every change counts at once. Only what the player has changed is kept.

The first time, `benchmark.ts` draws the start of the game at medium behind the loading screen and picks the preset by the time that the graphics card takes: over 34 ms is low, and under 8 ms is high. `?graphics=low` overrides the preset without keeping it, and automated browsers skip the test. To run it again, delete `gta-port-city.settings` from the page's local storage.
