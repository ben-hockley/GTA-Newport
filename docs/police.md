# Police

`src/ai/police/` sends Heddlu Gwent Police after the player. It is registered as `ai/police` and runs after the traffic and the crowd. [crime.md](crime.md) decides how many stars there are and when an arrest is made. This folder only brings the officers there.

| File | What it does |
| --- | --- |
| `rules.ts` | Every number that makes a chase harder or easier |
| `police.system.ts` | Sends cars, ranks who is closest, and takes away whoever is not needed |
| `intel.ts` | What the police know about the player, as opposed to where the player is |
| `sites.ts`, `sight.ts` | Where cars come into the world, and what the player can see |
| `roads.ts`, `span.ts` | Routes over the lanes of `network.ts`, and the full width of a road |
| `pilot.ts` | Drives one car: along a route, round obstacles, out of corners |
| `pursuit.ts` | Where that car wants to be: behind, beside, in front, or searching |
| `unit.ts` | A car with its crew, siren and blue lamp: drive, stop, get out, get back in, leave |
| `officer.ts`, `kit.ts` | One officer on foot, and what they hold |
| `blocks.ts`, `barriers.ts` | Road blocks, spikes and closed bridges |
| `helicopter.ts` | The helicopter and its searchlight |

## Try it

<http://localhost:5173/?wanted=2> begins with two stars. Any number from 1 to 6 works.

## What each star brings

| Stars | Cars | Armed crews | Also |
| --- | --- | --- | --- |
| 1 | 1 | 0 | |
| 2 | 2 | 0 | They box in |
| 3 | 3 | 1 | They ram, and block roads with spikes |
| 4 | 4 | 2 | A helicopter, with a searchlight at night |
| 5 | 5 | 3 | Barriers on the bridges over the Usk |
| 6 | 6 | 5 | |

At most 18 officers exist at once.

## How a chase goes

- **What they know:** where an officer last saw the player. For the first 14 seconds, before any officer has, callers tell them. After that they guess where the road leads, then look here and there in the circle.
- **By car:** the closest one follows, the next two draw level, and the fourth goes in front and slows down. Those further than 85 m away go where the player will be.
- **On foot:** they get out within 17 m of someone who stands or walks, or leave a queue and run. If the player was last seen on foot, they look round there for about half a minute.
- **Unarmed officers** use a stun gun within 6 m, one at a time, and a baton within 1.5 m. **Armed officers** shoot only when the player has hurt or shot at somebody in the last 18 seconds, or from four stars. They take cover behind cars, and every third goes round the side.
- **A stuck car:** an officer at the door arrests whoever has given up. Whoever keeps accelerating is pulled out after 4.5 seconds.
- **Road blocks** stand 150 to 290 m ahead, with a gap or spikes. Spikes flatten the tyres of everyone but the police.
- **Fair at first:** the police car is much faster than most others. Up to three stars, drivers use only a part of its power (`power` in `rules.ts`) and close in more slowly (`closing`).

## Nobody appears in view

A car, an officer or a road block comes into the world only where `Sight.visible` says no. It counts everything within 45 m as seen, and casts rays to the rest of the picture. They go the same way. The helicopter comes from 620 m away, behind the player's back.

A car that gets no further for 6 seconds, more than 60 m from the player and out of sight, is taken away and another comes from elsewhere.

## Measured

`tests/ai/police/town.ts` runs the real ground, roads, traffic, wanted level and police without a page, and `Fugitive` drives like a decent driver: at most 97 km/h, and with a little left to spare in bends.

- **Two stars**, 18 drives in a saloon that begin beside a patrol car: 10 got away, 3 were caught and 5 were still going after 4 minutes. The median escape took about 148 seconds, the quickest 113 and the slowest 221. Since cars clear small ledges (#217), 25 other drives from three places ended 19, 1 and 5, against 16, 6 and 3 just before.
- **Six stars:** the police take about 0.4 ms of a fixed step on average and 4 ms at the 99th percentile.

`npx vitest run tests/ai/police` runs a selection of this. When you change a number in `rules.ts`, measure more drives than the tests do.

## Known limits

- Drivers do not make way for a siren, so patrol cars can wait behind a queue at a red light (#155).
- The helicopter has no sound of its own yet (#154).
