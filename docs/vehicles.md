# Vehicles

`src/vehicles/physics/` makes vehicles drive. It has no models or sounds of its own: it says where the body and wheels are, and what the engine and tyres are doing.

## Try it

With the game running, <http://localhost:5173/dev/track> is a test track with a skid pad, cones, a hill, a jump, kerbs, humps and a wall. Its sliders change the handling at once. Choose Newport in the menu to drive on the real streets. [vehicle-spec.md](vehicle-spec.md) explains how vehicles are modelled and drawn.

The comment at the top of `src/dev/track/main.ts` lists what its address can hold.

## Add or change a vehicle

Each file in `data/handling/` is a vehicle, and its name is the model's name. `src/vehicles/physics/handling.ts` explains every field. To make one, copy the closest file, tune it on the track, press **Copy the handling** and paste the result into the file. Run `npm test` afterwards: the tests check every file's numbers.

| To get | Change |
| --- | --- |
| A softer, heavier feel | Lower `suspension.frequency`, `bump` and `rebound` |
| More lean in bends | Lower `suspension.rollCentre` and `antiRoll` |
| A looser tail | Lower `tyres.grip.rear`, or raise `antiRoll.rear` |
| Slides that catch themselves | Raise `steering.assist` |
| Longer slides | Lower `tyres.slide` |

A tall vehicle with much grip can tip over. Keep `grip` below half the `track` divided by the height of the centre of mass.

## Use vehicles from other folders

```ts
import { vehicles } from '../../engine/vehicles.ts';

const car = vehicles.spawn('saloon', { x: 0, y: 7, z: 0 }, Math.PI / 2);
car.setControls({ throttle: 0.5, brake: 0, steer: 0, handbrake: false });
vehicles.remove(car.entity);
```

- Spawn in or after the first `fixedUpdate`, or in the `init` of a system that runs after `vehicles/physics`. The point is on the road. Its height comes from the lane or from a ray.
- Set controls in a system that runs before `SystemOrder.vehicles + 50`. They stay until the next call.
- A negative `throttle` brakes first and then reverses.
- The origin is on the ground, midway between the axles.
- `vehicles.spawn('articulated-lorry', …)` makes its trailer too: `trailer` on the lorry, and `pulledBy` on the trailer. Removing, moving, repairing or driving the lorry takes the trailer along. `trailer` alone is no vehicle to spawn.
- A vehicle that stands still falls asleep and costs next to nothing. The throttle or a push wakes it.
- On something that moves, such as the gondola of the Transporter Bridge, tyres, `speed` and standing still are measured against that. `velocity` is always the one in the world. A parked vehicle wakes when what it stands on sets off, and does not sleep until that stops. A body moved by hand needs `setNextKinematicTranslation` before `SystemOrder.vehicles + 50`, or vehicles lag behind it a little.

| For | Read or call |
| --- | --- |
| Models | `applyBody`, `applyWheel` and `lights`. `src/vehicles/visual/` draws every vehicle by itself |
| Sound ([audio.md](audio.md)) | Nothing: every vehicle sounds by itself, from `engine`, each wheel's `slip` and `surface`, and sudden changes of speed |
| Damage ([damage.md](damage.md)) | `power`, `flat`, `bend` and `wrecked`, which damage sets, and `vehicles.repair`. A `slip` above about 2 m/s should squeal and leave marks |
| Traffic (#30) | `setKinematic` and `follow`, below |

### Distant traffic

`setKinematic(true)` turns the physics off. Call `follow(road, forward)` in every fixed step with the next point on the lane and the direction of travel. The body moves there, and the wheels turn and steer to match. `setKinematic(false)` returns to full physics at the same speed, in a fitting gear.

Both switches are smooth enough to do in view, but a kinematic vehicle is as immovable as a wall. Switch back before anything can hit it.

## Getting in and out

`src/vehicles/interaction/` does this, and `src/vehicles/camera/` follows. <http://localhost:5173/dev/doors> is the place to try it.

| File | What it does |
| --- | --- |
| `boarding.ts` | What the player is doing, stage by stage: walking to the door, breaking the window, pulling the driver out, getting in, driving, getting out |
| `route.ts` | The way round the vehicle to the door |
| `paths.ts` | Where the clips take a person, and how far the door is open at each frame |
| `cabins.ts` | Seats, door handles, steering wheel and pedals of each model |
| `posture.ts` | Someone in their seat, with their hands on the wheel |
| `exits.ts` | Finds a place to get out where a person fits and has ground to stand on |
| `pulled.ts` | A driver who is pulled out |
| `thrown.ts` | A rider who comes off a motorbike |
| `bays.ts`, `parked.system.ts` | The parked cars in the bays that districts mark, and those with a place of their own, such as the golf buggies at Celtic Manor. A bay where a car would not stand level stays empty |

F picks the nearest vehicle that the player can see and reach, and prefers one that they face. Someone at the wheel is always pulled out through their own door. Getting out tries the driver's door, then the passenger's, and then a window. `vehicles.breakWindow` breaks the glass of a front door for whoever wants to shoot out of it. If there is no room anywhere, the player stays in. Faster than 6 m/s they jump out.

The events are `vehicleEntered`, `vehicleExited` and `crime` with the type `vehicleTheft`. A vehicle is stolen once: `victim` is its driver, or null.

**Drivers and passengers (#30, #31).** Put an entity into `occupants`, and add an actor for it with `actors.add`. `PersonActor` in `src/characters/actor.ts` does most of that; `src/dev/doors/driver.ts` is an example. They then sit in their seat, hold the wheel and turn it, and can be pulled out. `hold` is called first, and `release` when they are up again: from then on they are yours. An occupant without an actor is not shown.

**A new model** needs an entry in `cabins.ts`. Look at it with `/dev/doors`. The hips belong 15 cm ahead of the crease of the seat in `cars.py` and 16 cm above it. `tests/vehicles/interaction/headroom.test.ts` checks that the head of every build, with any hair or hat, stays under the roof and in front of the headrest, and that all arms reach the wheel. If the head hits the door frame on the way in, raise `duck`.

`data/vehicle-spawns.json` says which models are parked where: `carParks` by district, `kerbside` beside the roads, and `placed` for single vehicles with a place of their own.

**Motorbikes.** `astride` in `cabins.ts` says that people swing a leg over it, from either side, and hold the `bars` in `LOOKS`. In a crash of about 16 km/h or more (`THROWS` in `src/vehicles/damage/impacts.ts`), `vehicles.unseat` throws the rider off as a ragdoll and leaves the bike on its side. An empty bike falls over from a softer knock (`KNOCKS`). F picks up a bike that lies there and mounts it.

The steering wheel turns about 100 degrees at full lock, and not the 500 of a real one. Full lock takes a third of a second, and hands could not follow more.

## How it works

Rapier's `DynamicRayCastVehicleController` casts a ray down from each wheel. Its springs and its friction are switched off. For each step, `vehicle.ts` then adds:

1. Springs, dampers, bump stops and anti-roll bars.
2. The engine, clutch and gearbox (`drivetrain.ts`).
3. One force per tyre (`tyre.ts`). Grip rises to a best slip angle and then falls. Pulling and braking use up grip that cornering needs. A wheel asked for too much lets go, and spins or locks.
4. Drag, and a little control in the air.

A trailer is a second vehicle on a ball joint, which `coupling.ts` looks after. `hitch` in the handling file says where the joint is and how much of the trailer's weight it carries. While the lorry only follows its line, the trailer is drawn along behind it.

A motorbike, which has `bike` in its handling file, is a narrow car for the physics: four wheels close together and a force that keeps it upright. Only what is drawn leans, as far as speed and bend ask for, and only two of the wheels are drawn (`balance.ts`). `lean` is the furthest it leans and `stand` how it rests on its stand, in degrees. `vehicle.topple(side)` lays it down, and `raise()` or a repair puts it up again.

No tyre may push harder than it takes to stop the vehicle within the step. That is what keeps it still on a hill.

Two things are there for the fun and not for the truth: the front wheels turn into a slide by themselves, and a slide that becomes too wide is held back unless the handbrake is on.

**Kerbs.** A ray can end on the steep face of a kerb. Taken as ground, that face would turn the whole forward speed into a blow from below, of up to 75 times a wheel's load at rest, and spin the vehicle. So ground that leans more than 40 degrees from the vehicle's own up pushes straight up, and dampers take 6 m/s at most. The boxes that bump into things start at least 18 cm up, whatever `clearance` says, or a kerb would catch the nose of a low car. `tests/vehicles/physics/kerbs.test.ts` drives over kerbs at many speeds and angles.

**Ledges.** At speed the nose reaches a step long before the springs have lifted it, so whatever the lower box meets stops the car. It therefore has two shapes. Against vehicles, people and loose things it starts at 18 cm or at `clearance`. Against what is fixed it starts 4 cm above the axles, but no higher than 36 cm, and the wheels climb whatever passes below. The nose may dip into a ledge for a moment. After a real fall, or with all wheels off the ground for half a second, the lower shape meets fixed things too, or the car would sink into the road when it lands (`LANDING`). Cars clear 25 cm at any speed, and a wall of 50 cm still stops them.

**Grip** depends on the `userData.surface` of what the wheel touches, times the `roadGrip` of `weatherChanged`. Grass and paving lose more in the wet than asphalt does.

## What it costs

40 vehicles in full physics, with the physics world's own step: 0.4 ms on a flat plane and 1.4 ms on the roads of Newport, on a cloud machine. The limit is 4 ms. The button on `/dev/track` measures it on yours.
