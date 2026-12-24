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
- A vehicle that stands still falls asleep and costs next to nothing. The throttle or a push wakes it.

| For | Read or call |
| --- | --- |
| Models | `applyBody`, `applyWheel` and `lights`. `src/vehicles/visual/` draws every vehicle by itself |
| The player (#24) | `readControls` in `driver.ts` turns input into controls. Also set `occupants`, `locked` and `lights.head` |
| Sound ([audio.md](audio.md)) | Nothing: every vehicle sounds by itself, from `engine`, each wheel's `slip` and `surface`, and sudden changes of speed |
| Damage (#34) | `power`. A `slip` above about 2 m/s should squeal and leave marks |
| Traffic (#30) | `setKinematic` and `follow`, below |

### Distant traffic

`setKinematic(true)` turns the physics off. Call `follow(road, forward)` in every fixed step with the next point on the lane and the direction of travel. The body moves there, and the wheels turn and steer to match. `setKinematic(false)` returns to full physics at the same speed, in a fitting gear.

Both switches are smooth enough to do in view, but a kinematic vehicle is as immovable as a wall. Switch back before anything can hit it.

## How it works

Rapier's `DynamicRayCastVehicleController` casts a ray down from each wheel and works out the springs. Its friction is switched off. For each step, `vehicle.ts` then adds:

1. Bump stops and anti-roll bars.
2. The engine, clutch and gearbox (`drivetrain.ts`).
3. One force per tyre (`tyre.ts`). Grip rises to a best slip angle and then falls. Pulling and braking use up grip that cornering needs. A wheel asked for too much lets go, and spins or locks.
4. Drag, and a little control in the air.

No tyre may push harder than it takes to stop the vehicle within the step. That is what keeps it still on a hill.

Two things are there for the fun and not for the truth: the front wheels turn into a slide by themselves, and a slide that becomes too wide is held back unless the handbrake is on.

**Grip** depends on the `userData.surface` of what the wheel touches, times the `roadGrip` of `weatherChanged`. Grass and paving lose more in the wet than asphalt does.

## What it costs

40 vehicles in full physics, with the physics world's own step: 0.4 ms on a flat plane and 1.4 ms on the roads of Newport, on a cloud machine. The limit is 4 ms. The button on `/dev/track` measures it on yours.
