# Free-roam activities

Reasons to explore: stunt jumps, hidden dragons, street races, time trials, and two jobs: taxi driver and vigilante. `src/gameplay/activities/` has the code and `data/activities/` the places. The Stats tab of the pause screen lists what has been done.

To try them, open <http://localhost:5173/?jump=m4>, which starts beside a fast car in front of that ramp, or <http://localhost:5173/?dragon=castle>, a few steps from that dragon, or <http://localhost:5173/?race=bridges>, beside a fast car at the start of that race. <http://localhost:5173/?job=taxi> and <http://localhost:5173/?job=vigilante> start beside the car for each job. The ids are in `jumps.json`, `dragons.json` and `races.json`.

| File | What it does |
| --- | --- |
| `jumps.ts` | The shape of a ramp, and `Flight`, which decides what is a jump |
| `jumps.system.ts` | Ramps to drive on, slow motion, pay, records and map markers |
| `medals.ts` | Which medal a result is worth |
| `jump-view.ts` | The camera beside a jump |
| `ramps.ts` | How the ramps look |
| `dragons.ts`, `dragons.system.ts` | Where the dragons are, and finding them |
| `statues.ts` | How they look |
| `races.system.ts` | Races and time trials: starting lights, the grid, prizes, records, and how each of them ends |
| `courses.ts`, `race.ts` | The line of a course and its gates, and who is where on it |
| `gates.ts` | The lights on the road |
| `screen/tally.ts` | Position, lap, gate and time at the right edge |
| `taxi.system.ts`, `fare.ts` | The taxi, and one passenger of it |
| `vigilante.system.ts`, `hunt.ts` | The vigilante, and those who flee in one level |
| `shift.ts` | What both jobs share: holding Z, and when a shift is over |
| `stands.ts` | Where the cars for both jobs stand, on the map |
| `running.ts` | Lets only one activity go on at a time |
| `book.ts` | What is saved |
| `notices.ts` | Short news in large letters: `notices.say({ about, title, text })` |
| `demo.system.ts` | `?jump=`, `?dragon=`, `?race=` and `?job=` |

The rivals and the suspects drive in `src/ai/racing/`. An activity reaches them, and the minimap, through `src/engine/racing.ts`, `src/engine/suspects.ts` and `src/engine/guidance.ts`.

## Stunt jumps

There are fifteen. Fourteen have a timber ramp, 10 m long and 2.45 m high, and the old conveyor at the steelworks needs none.

A jump begins when all wheels leave the edge at more than 8 m/s, and ends when two wheels are down again. It counts if the vehicle is upright 1.2 seconds later. The distance is measured along the ground from the edge. The first jump at a place pays £500, every longer one £100, and all fifteen £15,000.

A long jump is worth a medal: `medals` in `jumps.json` holds the metres for gold, silver and bronze. Medals pay nothing more.

Meanwhile the world runs at two fifths of its speed (`src/engine/pace.ts`), and the camera stands beside the flight. It looks for a place with a free view past walls and trees. If there is none, the usual camera stays. Getting out, dying, being arrested or loading a game ends all of it at once.

In the air the throttle tips the nose down and the brake lifts it, as everywhere in the game.

**Add or move a jump** in `jumps.json`. `x`, `z` is the middle of the edge that one jumps from, `heading` is in degrees clockwise from north, `run` the metres of run-up before the ramp, `foot` and `lip` the heights of the ground under both ends of it, and `medals` the metres for gold, silver and bronze. The present ones ask for about 85% of what the hatchback flies there for bronze, 90% of the sports car for gold, and the middle of the two for silver. Use the highest ground across the ramp. The tests drive a hatchback and a sports car over every jump, through the whole solid city, and fail if one of them does not land on its wheels, the hatchback misses bronze or the sports car misses gold:

```bash
npx vitest run tests/gameplay/activities
```

Slow vehicles do not make every jump. A van falls short at some.

## Hidden dragons

Thirty red dragons stand on pieces of slate, one near each notable place, in corners that can be walked to. Each pays £250 and the last one £25,000 more. They are not on the map. The Stats tab says near which places one is still waiting.

**Move a dragon** in `dragons.json`. `y` is the height of its feet. The tests walk from the nearest pavement to each of them and back, with the player's own body and without jumping.

The shape is the dragon of the flag of Wales, in the public domain. `node tools/activities/dragon.ts` traces it into `dragon.json`. The drawing itself is recorded in `assets/landmarks/north/manifest.json`, because the hotel at Gaelic Manor flies it too.

## Races and time trials

There are four races against three or four rivals, and three time trials for medals. Stop a car in the amber light at the start and press E. The countdown is three seconds long. Drive through the lights, in order: the minimap shows the way to the next one. A race pays the first three places every time. A trial pays each medal once, and £100 for a new best time without a better medal.

Holding Z gives up. So do ten seconds out of the car, a wreck, dying, being arrested and loading a game. Whatever ends it, the rivals drive off and are gone within 20 seconds, the traffic comes back, and the lights and the way on the minimap go out. Nobody can enter while wanted or with a trailer.

Rivals use the driving of the police and the traffic: they steer along the line, brake for bends, go round others and come back to the road when they are knocked off it. Close to the player their cars have real physics. Far away they glide along the line. Whoever is far ahead eases off a little, and whoever is far behind hurries. During a race only 30% of the usual traffic is on the roads, because narrow ones would be blocked for good.

**Change a course** in `race-plans.json`: its name, rivals, laps, medals, prizes, and the places it goes through. Then find the way again:

```bash
node tools/activities/races.ts
```

It writes `races.json`, with a line along the lanes. The tests check that every line stays on the road and has gates in reach of each other, and drive whole races with traffic.

## On the map

Stunt jumps are ramps, races chequered flags and time trials stopwatches. Each is grey until the player has a medal there, and then bronze, silver or gold by the best result so far. First place in a race is gold, second silver and third bronze. The medal follows from the saved results, so older saved games show theirs too.

A yellow taxi marks the taxi rank, and a police badge, a star with a crown, the police car for the vigilante. The blue shield is something else: officers who are after the player. Both places come from `placed` in `data/vehicle-spawns.json`, so they move with the cars. The cards say how to start.

The shapes and colours are in `src/ui/map/markers.ts`.

## Taxi

Hold Z in any taxi to begin a shift, and again to end it. Three stand at the station. Somebody waits at one of 28 stops nearby. Stop in the light and they walk over and get in. Then drive them where they want to go: 300 to 1300 m away, within a time that depends on the distance. The fare is £8 and £1 for every 14 m, and up to 60% more as a tip for the time that is left. Every fifth ride in a row without a failure brings £150 more, then £300, and so on. A passenger who is late gets out without paying, which ends the row but not the shift.

`node tools/activities/stops.ts` finds the stops, on the pavement next to a road, and writes `stops.json`.

## Vigilante

Hold Z in a police car. One stands by Wastegate Square. Each level sends one suspect, two from level 4 and three from level 8, in faster cars every time. They come on to a road 190 m away and flee over the roads. Stop them all in time: keep them boxed in for 2.5 seconds, wreck their car or get them out of it. The time is 100 seconds and 40 for each suspect. A level pays £150 and £100 times its number. If the time runs out, the shift is over.

The police leave the player alone for the whole shift: `police.deputise()` in `src/engine/police.ts` ends any search as it begins, and nothing gives stars until it is over. Taking the police car while somebody watches is still a crime, but its stars go when the shift begins. What is done to suspects and their cars never counts: `police.outlaw(entity)` says who they are.

Both jobs end when the player leaves the car (20 seconds in the taxi, 45 as a vigilante, who may have to get out), and with a wreck, dying, being arrested or loading a game. The passenger goes their own way, and suspects are gone within 20 seconds. Only one race or job goes on at a time.

## What is saved

`taxi` and `vigilante` hold the counts and best shifts of the jobs, `races` the best time and the best place or medal of each course, `jumps` holds the longest jump at each place in metres, and `dragons` the ids of those that were found. [saves.md](saves.md) explains how.
