# Crime, the wanted level and arrest

`src/gameplay/crime/` decides who noticed a crime, how much the police want the player, where they look, and what happens when they catch them. Other folders reach it through `src/engine/police.ts`.

| File | What it does |
| --- | --- |
| `rules.ts` | Every number below |
| `incidents.ts` | What the player has done lately, so that each crime counts once |
| `wanted.ts` | Stars, the search area, escaping and cooling off. Knows nothing of the world |
| `surrender.ts` | Hands up, and whether an officer has got the player |
| `custody.ts` | From the arrest to standing outside again |
| `demo.system.ts` | `?police-demo` and `?wanted=3` |

## Try it

Fire a gun in Commercial Street and wait: someone who saw it calls the police within half a minute or so, and a star appears. Leave the blue circle on the minimap to get away.

- <http://localhost:5173/?police-demo> puts two constables beside the player, who run at them when they are wanted. They stand in for the police of #36 and do not find their way round walls.
- <http://localhost:5173/?wanted=3> begins with three stars. Any number up to 6 works, also together with `police-demo`.

## Who notices

A crime that nobody sees changes nothing. It counts when:

- **An officer sees the player** at that moment, or is the one who is hurt and lives. It counts at once.
- **A witness gets through on the phone.** That takes them 6 to 10 seconds, once they are safe. Someone who is stopped before that has told nobody, and someone who only heard it cannot say who did it.
- **A guard reports it** with `police.report`. The docks' guards tell trespassers to leave first: see [pedestrians.md](pedestrians.md#guards).

Two callers about the same crime tell of it once. A crime can be reported for 150 seconds.

## Stars

Each offence adds points, and the points make the stars. No offence goes above its own most.

| Offence | Points | Most stars | Done to an officer |
| --- | --- | --- | --- |
| Property damage | 4 | 1 | |
| Trespass | 10 | 1 | |
| Assault | 12 | 3 | at least 2 stars |
| Vehicle theft | 14 | 2 | |
| Hit and run | 16 | 3 | at least 2 stars |
| Shooting, every 8 seconds | 18 | 4 | |
| Robbery | 35 | 3 | |
| Murder | 40 | 6 | at least 3 stars |
| Explosion | 60 | 6 | |

| Stars | From points | Search radius | Seconds to escape | Fine |
| --- | --- | --- | --- | --- |
| 1 | 10 | 100 m | 8 | £50 |
| 2 | 30 | 140 m | 12 | £100 |
| 3 | 70 | 190 m | 16 | £200 |
| 4 | 140 | 250 m | 22 | £350 |
| 5 | 240 | 320 m | 28 | £500 |
| 6 | 380 | 400 m | 35 | £750 |

## Getting away

- **The circle** is where the police look. Its middle is where an officer last saw the player, or where the last reported crime was. It follows the player while an officer sees them.
- **Escape:** leave the circle and stay unseen for the time above. The stars flash meanwhile. Being seen moves the circle and starts it all over; going back in starts the time again.
- **Cooling off:** 60 seconds unseen inside the circle cost the police one star.
- **Changing car:** in a vehicle that the police do not look for, officers know the player only within 15 m, and escaping takes half as long. It has to happen unseen. A stolen car is looked for once its theft is reported.
- **Respraying** ends the search, unless an officer has seen the player in the last 5 seconds.
- **Death and arrest** end it too.

## Arrest

An officer on foot arrests the player who:

- **gives up:** stands still for 1.2 seconds within 10 m of an officer who sees them. Their hands go up, and an officer who comes within 2.6 m has them after another 1.2 seconds. Moving, aiming or shooting before that takes the hands down again.
- **lies on the ground** within 4 m of one, for 0.9 seconds.
- **sits in a vehicle** that has stopped within 3.4 m of one, for 2.5 seconds, without accelerating.

The game goes to `arrested`. The player loses all weapons, pays the fine or what they have, and is let go 4.5 seconds later. `RELEASE` in `custody.ts` is the place: Westgate Square, until Newport Central police station on Cardiff Road exists.

## From other folders

```ts
import { police } from '../../engine/police.ts';

const leave = police.join(officer);           // #36: they see crimes and make arrests from now on.
police.level; police.seen; police.area;       // What to send, and where to look.
police.surrendering;                          // Stop hitting and shooting, and walk up to them.
police.vehicle;                               // The one to look for.
police.report('trespass', position);          // The docks' guards do: see docs/pedestrians.md.
if (police.respray()) wallet.spend(200);      // #40
police.raise(2);                              // At least two stars, here and now.
```

`Officer.sees` casts a ray, and is asked about four times a second for each officer while the player is wanted, and at once when there is a crime. Use `perception.sees`. `wantedChanged` and `searchAreaChanged` tell the interface.

Emit `crime` for anything new that the player does wrong. The same offence against the same victim, or close by when there is none, counts once within the time in `rules.ts`.

## Known limits

- There are no police yet, so in the normal game only witnesses raise the level and nobody makes arrests.
- The player begins with every weapon and shops do not exist yet (#40), so after an arrest the only way to get weapons back is to reload the page.
