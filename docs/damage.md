# Damage to vehicles

Every vehicle can be dented, shot, burnt and blown up, whoever spawned it. `src/vehicles/damage/` does this. With `npm run dev` running, <http://localhost:5173/dev/crash> is the place to try it: crashes, shots, fires, explosions and a chain of eight.

| File | What it does |
| --- | --- |
| `rules.ts` | All numbers: what a crash costs, how deep a dent is, when an engine smokes, fails and burns |
| `impacts.ts` | Finds crashes, from sudden changes of speed and what touches the car |
| `car.ts` | One vehicle's health, dents, glass, lamps, tyres, fire and explosion |
| `fittings.ts` | Doors, lids and bumpers that come loose, swing and fall off |
| `blast.ts` | What the event `explosion` does to people, vehicles and loose things |
| `damage.system.ts` | Gives each vehicle all of that |

## Use it from other folders

```ts
import { vehicles } from '../../engine/vehicles.ts';

world.get(car.entity, 'damageable')?.applyDamage({ amount: 34, type: 'bullet', source, point, impulse });
vehicles.repair(car);
world.events.emit('explosion', { position, radius: 8, damage: 320, source });
```

- A vehicle is `damageable` from the fixed step after it is spawned. It has 1000 points of health. `amount` is what the hit would do to a person, and each kind of harm is scaled in `rules.ts`.
- `vehicles.repair` puts everything back exactly as it was built. That includes parts on the road, the shape for physics and the handling. The respray garages call it. `vehicles.describe` reads the damage as plain data, and `vehicles.recreate` makes a car with it: see [economy.md](economy.md).
- `wrecked` is true once it has exploded. Nobody can get in. The event `death` is emitted for its entity.
- Emit `explosion` for any blast. It hurts and throws people, moves things, sets off vehicles, and is drawn, heard and felt. A wall in between takes most of it away. Crimes are reported if the player did it.
- Whoever sits in a vehicle is hurt by hard crashes, and by bullets that pass close to their seat.

## What happens as health falls

| Health | What it does |
| --- | --- |
| Below 450 | Light smoke, and less power. A bent front starts to pull to its side, and deep dents burst tyres |
| Below 250 | Dark smoke, and the engine cuts out now and then. A bent front pulls at its full strength |
| Below 100 | Fire under the bonnet. It takes 14 points a second, so there are about 7 seconds to get away |
| 0 | It explodes. If another explosion did this, a moment passes first, so that a chain goes from car to car |

A crash alone never blows a car up at once: the worst leaves it on fire. Burst tyres drag, slide and pull to their side. Above 450 a car drives straight however bent it is, unless a bullet has burst a tyre.

## How dents work

Each damaged vehicle has a grid of 8 × 6 × 16 points around it (`src/vehicles/visual/crush.ts`). A hit pushes points near it inwards, and neighbours pull each other along up to a limit. The vertex shader moves every vertex with the points around it, so all levels of detail bend in the same way, without a new mesh. The same grid moves the ends of the shape for physics, and says which parts have lost their hold. Repairing sets it to zero, which is why nothing remains.

Creases, scrapes and soot are added by the paint's shader. Whole and damaged cars share their draw calls, but a car with open or lost parts is drawn in pieces, as one with an open door is.

## A new model

It needs `bumpers` in `LOOKS`, in `src/vehicles/visual/catalogue.ts`: two outlines from the side, as z and y, around the triangles that come off as a bumper. A vehicle whose bumpers stay on has `{}` there, and one without some of the windows lists its own in `panes`. Doors and lids are the ones in `joints`. Everything else follows from its size and `cabin`. Try each demo on `/dev/crash?car=<model>`.

## Known limits

- Parts keep the shape for physics that they were built with, however bent they are.
- At most 28 lost parts lie about. The oldest disappears first.
- Wheels stay on.
