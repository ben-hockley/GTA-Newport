# Traffic

`src/ai/traffic/` drives everyone else's cars. It is registered as `ai/traffic` and runs before the vehicles.

| File | What it does |
| --- | --- |
| `network.ts` | The lanes of `data/generated/nav/lanes.json`, evenly spaced, with safe speeds in bends, and who gives way to whom |
| `simulation.ts` | Where every car goes and how fast: distances, signals, junctions, overtaking, things in the way, bays and jams |
| `following.ts` | The arithmetic of pulling away, following and stopping |
| `steering.ts` | Pedals and steering wheel of a car in full physics |
| `things.ts` | What stands or walks about and is not in the traffic: people, the player, parked cars |
| `demand.ts` | How many cars belong on each road, and which kinds, by district and hour |
| `population.ts` | Adds and removes cars where nobody sees it, and decides which have full physics |
| `parking.ts` | The bays at the kerb |
| `drivers.ts` | The people at the wheel |
| `reactions.ts` | What they do about horns, crashes, shots and explosions |
| `traffic.system.ts` | Connects all this to the game |

## How many, and where

`target` is the number that the roads within 280 m should have at that hour, up to the limit of the graphics preset: 18 on Low, 30 on Medium and 38 on High. Main roads have their rush at 8 and at 17:30, and streets are busiest in the afternoon. At 3 at night there are few. The mix of vehicles comes from `vehicles` in `data/map/districts.json`. `data/vehicle-spawns.json` says which models stand for each kind and for the cars at the kerb, and how often: numbers are shares of their list. A model that is in no list, like the police car, never appears by itself. there is, see `models.ts`.

The vehicle renderer draws 128 vehicles, and about 60 of them are parked in the city centre. So there the traffic has 62 places for everything it adds, also on High, and fills few bays of its own: it keeps two places for each car that may drive (`KEPT` in `population.ts`).

`BUSY` in `demand.ts` says how many cars belong on 100 m of a lane. To change how full the streets look, change that and the limits (`LIMITS` in `traffic.system.ts`) together: a lower limit alone only makes the circle smaller.

When there would be more cars than the limit, the circle gets smaller instead of the streets emptier. When many wait for long, fewer new ones come.

Cars appear outside the picture, behind something, or so far away that they are a few pixels. After a teleport and at the start, 22 seconds of traffic pass at once, so that the roundabouts are full in the first picture.

Within about 55 m of the player, more when they drive fast, cars have full physics. The others follow their line with `follow`. At most about 24 are in full physics.

## How they drive

- They keep the speed limit more or less, slow down for bends and wet roads, and keep more distance in rain and fog.
- At a junction a car asks for leave to go. It gets it when the paths it crosses are free for long enough and there is room behind the junction. Whoever has waited long gets more daring.
- They drive round what stands in their lane when the other side is free. If it never is, oncoming drivers wait for them.
- They stop for whoever is in front of the bonnet. When someone stands there and both wait for each other, the driver sounds the horn after some seconds and edges forward at walking pace, so that people step aside. It does the same after 18 seconds of people who keep crossing. For the player that takes at least 25 seconds.
- Some pull in to a bay and stay for a while.
- Buses and lorries, which are those over 6.5 m, start on roads with a limit of 30 mph or more: those that come up for a side street wait for the next main road. They avoid side streets and corners that are too sharp for them, never go into a junction side by side, wait until no other is on a roundabout, and do not use bays. See `isLong` in `models.ts`.
- Motorbikes ride like cars, in the middle of their lane. Their riders wear a helmet and can be seen from about 100 m, because nothing hides that a bike is empty (`IN_THE_OPEN` in `drivers.ts`). A paramedic drives the ambulance, which is out as an ordinary vehicle: it does not hurry or answer calls.
- A lorry with a trailer counts as one long vehicle that is longer behind its middle than in front (`back` in `models.ts`). A trailer that comes to stand across the road, such as after a jackknife, counts by itself as soon as its lorry is off its line.

A car that gets nowhere backs out and tries again. After 60 seconds, or 20 of trying to get round the same thing, it follows its line without physics for a few seconds, past whatever holds it up. It does so at walking pace, because people may stand there. This is the last resort: in a quarter of an hour of rush hour at Old Green it happens to about ten cars, and to more when the roundabout locks up.

## What others can use

| | |
| --- | --- |
| Stop a car | Stand in front of it where it has no way round, or put a vehicle there |
| Frighten drivers | Emit `shotFired` or `explosion`. They speed off, back away, or get out and run |
| Take a car | Taking seat 0 takes it out of the traffic. Whoever was in it is handed to `people.adopt` |
| Find the driver | `occupants[0]` is always an entity. Only those within 38 m of the camera have a person |
| Wreck a car | A `death` event for it. It stands there until nobody looks |

Police cars are not part of the traffic: `src/ai/police/` drives them, see [police.md](police.md). They go round queues where there is room. Drivers do not make way for a siren yet (#155).

## Tests

`npx vitest run tests/ai/traffic` runs two minutes of the rush hour at Old Green with real physics. `SOAK=1 npx vitest run tests/ai/traffic/soak` runs half an hour at each of four places, and fails when somebody waits longer than two minutes, when cars crash more than once in five minutes (one crash is allowed in the short run), or when most of them stand.

## Known limits

- Vans stand in for ambulances and tractors, and superminis for motorbikes, until the next parts of #37.
- Main roads outside the centre can be empty for a while, because the traffic gathers around junctions.
- Buses drive about like everyone else: they follow no route, do not stop at bus stops, carry no passengers, and the bus lanes stay empty.
- In the rush hour a few cars at Old Green get round the parked ones in Upper Dock Street only with the last resort above.
