# The railway

The main line crosses the whole map from the south-west to the east, by way of Port City station. All of it is in `src/world/rail/`, built from code: there are no models to export and no pictures to download.

## Try it

- **Get on.** Passenger trains stop at Tipside Halt, Port City station and Mayday Parkway for a quarter of a minute. Westbound trains use platform 1 and eastbound ones platform 4. Walk in through the open doors. Tipside Halt is up a path from Cardiff Road at -625, 985. Mayday Parkway is up a path from Somerton Road at 862, 475.
- **Ride.** You can walk through the whole train while it moves, or stand on its roof: drop on to it from a footbridge. The guard says what comes next.
- **The edge of the map.** A train that carries you stops there, and goes back the way it came. Any other goes on for a kilometre and is taken away out of sight.
- **Do not leave a car on the track.** The driver sounds the horn and brakes, but needs up to 200 m to stop. For people the train stops and waits if it can. Cars it pushes out of the way.

One can also start at a certain hour: with `npm start`, open <http://localhost:5173/?time=07:40>, and a train to the east is on its way.

## Timetable

`TIMETABLE` in `timetable.ts`. An hour of the game takes two minutes, and each way has a train every three hours. These are the hours at which they come onto the line, a kilometre outside the map.

| Way | Passenger | Freight |
| --- | --- | --- |
| East | 4:30, 7:30, 10:30, 16:30, 19:30, 22:30 | 1:30, 13:30 |
| West | 0:00, 6:00, 9:00, 12:00, 18:00, 21:00 | 3:00, 15:00 |

When the time jumps, because someone slept or loaded a game, trains are put where they would be by then, or a little further on if that would be within sight of the player.

## How it fits together

| File | What it does |
| --- | --- |
| `line.ts`, `load.ts` | The middle of the railway and its four tracks, smooth in plan and in height, from `data/map/rail.json` and the terrain's profile. Everything else is placed by metres along it |
| `track.ts`, `sidings.ts` | Ballast, sleepers and rails. Two sidings with parked wagons lie in the east, beyond Mayday Parkway |
| `wires.ts`, `signals.ts` | Masts, gantries and wires. Signals show red behind a train |
| `bridges.ts` | The bridges over the A48, Cardiff Road, Queensway and the river |
| `tunnel.ts`, `portals.ts` | The tunnel under Stow Drive. `portals.ts` tells the terrain which squares of the ground to leave open, and how low the solid ground lies below the hill |
| `halts.ts` | Tipside Halt and Mayday Parkway |
| `cars.ts`, `kit.ts`, `builder.ts`, `signs.ts` | The shapes and paint of everything |
| `train.ts` | The driver: speeds, stops, doors, horn, and what to do about what is ahead. It knows nothing about pictures or physics, so tests can run a whole day in a second |
| `pose.ts`, `car-body.ts`, `fleet.ts` | Where each car is, its solid side, and how all of them are drawn in a few draw calls |
| `trains.system.ts` | Puts trains on the line and takes them off, hits people, lamps and sounds |

Things to know before a change:

- Distances along the middle start 950 m outside the map: `railway.map.from + metres` is a place on the map.
- Trains are solid only within 240 m of the player. They are drawn for as long as they are on the line.
- The player is carried by whatever moves below them: see `#ride` in `src/characters/player/motor.ts`. A step on a train happens as if it stood still, and the train's own movement comes on top. So a train's body must be given its next place before the player moves: the trains run at `SystemOrder.world`.
- A train's nose is a wedge, a little to one side, so that cars slide off it.
- New roads or buildings must stay off the ballast, and at least 5.6 m above it.

## Checks

`npx vitest run tests/world/rail` rides every kind of car across the whole map, walks to and through both halts, puts six kinds of vehicle on the track and looks for anything in the way of a train on all four tracks.
