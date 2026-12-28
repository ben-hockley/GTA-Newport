# Health, falls and death

`src/gameplay/health/` gives everyone health, hurts whom vehicles hit, and brings the player back after death. `src/characters/ragdoll/` throws bodies about and gets them up again. With `npm run dev` running, <http://localhost:5173/dev/falls> has a button for every way to fall.

| File | What it does |
| --- | --- |
| `health/vitals.ts` | The `damageable` of a person: health, armour, body parts |
| `health/reactions.ts` | Whether a hit makes someone flinch, fall or die |
| `health/strikes.ts` | Vehicles that hit people or drive over them |
| `health/respawn.ts`, `screen.ts` | From death to standing outside the station |
| `ragdoll/anatomy.ts` | The eleven parts of a body, their weights and how far joints bend |
| `ragdoll/ragdoll.ts` | One limp body in the physics engine, and how it is drawn |
| `ragdoll/faller.ts` | Limp, then up again: on the back or the front, wherever there is room |
| `ragdoll/stumble.ts` | A few steps to the side |
| `ragdoll/falls.ts` | Everyone who is off their feet. At most 12 have physics |

## From other folders

```ts
world.get(entity, 'damageable')?.applyDamage(hit);   // Hurts them. Falling over follows from the push.
health.heal(world.player, 60);                       // src/engine/health.ts
health.protect(officer, 100);
ragdolls.drop(entity, { velocity });                 // src/engine/ragdolls.ts: falls without harm, and gets up
wallet.spend(350);                                   // src/engine/wallet.ts
```

Everyone whom `people.create` makes has health at once. Listen to `damage` and `death` to react to it. While someone falls, their actor is held, so `person.held` is true and `move` does nothing. `onRelease` tells you when they stand again. The dead stay held until you call `dispose`: do that when nobody looks.

## Numbers

- **Health:** the player has 200, and everyone else 100. After 7 seconds without harm the player recovers 4 points a second, up to full health, on foot or in a vehicle. The screen shows those 200 points out of 100. Nobody else recovers, and armour does not come back by itself.
- **Body parts:** bullets and blows count 4 times in the head (2 for the player), 0.6 in the arms and 0.7 in the legs.
- **Armour:** it takes bullets, blows and blasts before health does, except in the head. Police wear 50 and armed police 100. It does not help against falls, fire, water or vehicles.
- **Pushes:** 150 kg m/s within a tenth of a second knock someone over, or 70 from bullets, which is a shotgun from close by. The player stands 1.5 times as firm.
- **Falls of limp people:** harmless up to about 5 m, and deadly from about 12 to 15 m.
- **Water:** the player swims after a moment. Others drown after 5 seconds in the river.

| Vehicle | What happens | Health |
| --- | --- | --- |
| Under 8 km/h | Nothing | 0 |
| 15 km/h | Staggers out of the way | about 3 |
| 30 km/h | Legs swept away, lies for a moment, gets up | about 25 |
| 60 km/h | Over the bonnet and thrown | over 100 |

Those are speeds at the moment of the hit. The physics engine lets vehicles drive through standing people, so `strikes.ts` looks two steps ahead and makes them limp just before the bumper arrives. After that the body meets the vehicle by itself. A strike with a driver emits the crime `hitAndRun`.

## Death

The game goes to `dead`. After 0.7 seconds the words appear, after 2.3 the picture goes dark, after 3 the player is moved, and after 3.8, or when the street has loaded, they can play on. They keep their weapons and pay £50, or what they have. `DROP` in `respawn.ts` is the place: the forecourt of the [Royal Gwent Hospital](stowhill.md).

## Ragdolls

- `tests/gameplay/health/impacts.test.ts` hits 500 people with cars, bullets and blasts and throws them off roofs, among walls, steps and slopes. Run it after any change to `src/characters/ragdoll/`.
- A joint may open for a step or two when a bumper hits it at 100 km/h. Bones are drawn at their own length, so it does not show.
- The physics engine makes a spring of a body that lands fast on straight legs. `#thud` in `ragdoll.ts` takes that away.
- Joints at their ends can hold someone up like a tripod. `#tip` pushes them onto their side.
- The dead fall asleep and then cost nothing. When a thirteenth falls, the oldest dead one becomes a still picture.

## Known limits

- No ambulance comes: paramedics need traffic first. The follow-up issue is linked from #33.
- People who sit in vehicles do not fall out of them.
- Someone who gets up from an awkward pose sometimes swings a leg round quickly.
