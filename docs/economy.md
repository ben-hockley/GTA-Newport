# Money, shops, garages and safehouses

`src/gameplay/economy/` has the money, and `src/gameplay/places/` the places to spend it. They are registered as `gameplay/economy` and `gameplay/places`.

To try them, open <http://localhost:5173/?money=5000>.

## Money

The balance is in `src/engine/wallet.ts`, in whole pounds. The player starts with £250.

```ts
wallet.earn(20);
if (wallet.spend(350)) armoury.give('shotgun', 14); // Pay first, then hand it over.
wallet.charge(50); // Takes what there is, up to £50.
```

**It cannot go below nothing or be made twice.** `spend` takes the whole price or nothing, and refuses anything that is not a number. Whatever gives money empties its source in the same call: `CashOnGround.take` and `Tills.empty` return an amount once, and 0 after that.

| Comes from | How much | Again |
| --- | --- | --- |
| People who die, by what they do (`loot.ts`) | £5 to £60. Some have none | Never. It lies there for 150 seconds |
| Hidden places: the `spawns` of every district's `spots.json` | £40 to £120 | After a day of the game's clock |
| The till of a clothes shop, with a weapon | £90 to £240. It is a `robbery`, and the police hear of it at once | After a day. Until then the shop is shut |

## Places

`places.ts` lists all of them, with the door of each. The doors come from the `spots.json` of their district. If a district moves a door, `tests/gameplay/places/places.test.ts` fails: copy the new position.

| Place | Where |
| --- | --- |
| Bang to Rights, for weapons, rounds and vests | Commercial Street, Chepstow Road, Cardiff Road |
| Northwharf and Velvet Attic, for clothes | Bridge Street, Chepstow Road, Commercial Road |
| Dragon Resprays | The yard east of Commercial Street, and Wharf Road |
| Lock-up garage | Behind Wharf Road |
| Safehouses | Old Green, Cardiff Road by Belle Vue Park, Celtic Manor |

**Add a shop:** add a line to `PLACES` with the `x`, `y`, `z`, `heading` and `sign` of a door. For new goods, add a shelf to `goods.ts`. Prices are there too. A shop's marker on the maps has the name of its shelf, so a new shelf needs a `MapMarkerKind` and a shape in `src/ui/map/markers.ts`.

**Shops** (`counter.ts`) sell nothing that the player has no use for: no rounds beyond what they can carry, no second bat. The last box of rounds costs only what fits. Nobody serves a wanted player. A menu closes when the player is hurt, or when the police start to look for them.

**The gun shops** are one chain, Bang to Rights, and have no till to rob. Their list shows the `type` of each weapon from `data/weapons.json`, and a drawing of its model from `screen/pictures.ts`.

- The buildings are `singles` in the `plan.json` of their districts. Their seeds were chosen so that all three have an old black front with one wide window and the name in the middle. The rows of those streets would put another building there, which the builder leaves out as "no room".
- `fronts.ts` hangs the goods in the window, and the pistol over the pavement. `window` in `places.ts` says where the glass is, in metres from the door. A test compares it with the building.

**Clothes** (`closet.ts`) are paid for once. They hang in the wardrobe of every safehouse. Looking at one tries it on, and leaving takes it off again.

**A respray** (`bay.ts`) asks `police.respray()` first. If an officer has seen the player in the last 5 seconds, nothing happens and nothing is paid. Otherwise the search ends, the car is repaired and has its new colour.

**The lock-up** keeps four cars as plain data: model, colour, dirt, number plate, and every dent, pane, lamp, tyre and lost part. A car goes in with `vehicles.describe` and comes out with `vehicles.recreate`, and is removed from one side before it is on the other. If the player leaves a car from the garage behind and its streets unload, it goes back in, if there is room. A burnt-out one is gone.

Buses, lorries, police cars and ambulances are refused by both.

**Safehouses** (`home.ts`): sleeping moves the clock with `time.skip`, heals, and calls `saves.save()`.

## For saving (#41)

`src/engine/saves.ts` holds what there is to save. Four parts are there already: `money`, `cash` (hidden places and tills), `garage` and `clothes`. `write` accepts anything and keeps what makes sense.

```ts
saves.provide(() => {
  const game = Object.fromEntries([...saves.parts].map(([id, part]) => [id, part.read()]));
  // Keep it, and return whether that worked. The safehouse then says "Your game is saved".
});
```

Not there yet: the clock, health, weapons, and where the player is.

## Showing a menu

`src/engine/menus.ts` lets any folder open one on top of the running game. It frees the mouse and hides the controls from the game, and gives them back at the end. Only one can be open.

```ts
const menu = menus.open(() => close()); // Called for Start and Esc.
menu?.input.pressed('sprint'); // A on a gamepad.
menu?.close();
```

`visit.ts` does this for the places. A `Screen` is a function that returns a `Page` with its choices, and it is called again after every choice, so prices and stock are always right. `screen/panel.ts` draws it.

## Look

Each place has a light on the ground, all in one draw call, up to 70 m away. The lights go out while the player tries on clothes. The garages also have painted signs, one mesh each, and the gun shops two meshes each, up to 130 m away. Money is one draw call. Each sign colour in `places.ts` is also the head of its menu.
