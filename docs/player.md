# The player on foot

`src/characters/player/` moves the player, and `src/engine/camera/` follows. With `npm run dev` running, <http://localhost:5173/dev/gym> is a hall with stairs, slopes, gaps, walls, ladders and a pool to try it in.

| File | What it does |
| --- | --- |
| `motor.ts` | Turns controls into movement: ground, air, water, ladders. Knows nothing of keys, pictures or the camera |
| `body.ts` | The capsule: sliding along walls, finding the ground, pushing itself out of things |
| `ledge.ts`, `surroundings.ts` | Look for something to vault or climb, for water and for ladders |
| `script.ts` | The short paths of a vault, a climb, and getting on and off the top of a ladder |
| `pose.ts` | Tells the animation what the motor does, and where to draw the person so that hands and feet fit |
| `player.system.ts` | Puts these together in the game, with the prompt, fall damage and teleports |
| `src/engine/camera/shoulder.ts` | The camera over the shoulder. It can follow anyone |
| `src/engine/camera/shake.system.ts` | Shakes the camera for explosions near it and damage to the player |

## What the player can do

| | |
| --- | --- |
| Speeds | Walk 1.9 m/s, run 4.6, sprint 6.4, crouch 1.45, swim 1.2 or 2 |
| Steps | Up to 35 cm, without slowing |
| Slopes | Up to about 50 degrees. Steeper ones are slid down |
| Jump | 0.8 m high. Hold it to grab a ledge in the air |
| Vault | Anything up to 1.3 m high and 0.85 m thick |
| Climb | Anything flat on top up to 2.1 m high |
| Water | Swum in from 1.25 m deep. The river carries the swimmer |
| Falls | Landing faster than 8.5 m/s hurts, which is after about 3 m. With 200 health, more than about 14 m kills. Running into the landing makes it a roll and takes a third off |

Jump does whatever fits: it vaults, climbs, or jumps when there is neither. Moving vehicles and people are never vaulted.

## Making things work with it

- **Something to use:** attach an `interactable`. The closest one within its reach is offered on the screen, and E uses it.
- **A ladder:** a `static` body whose `userData.ladder` describes it, as in `src/world/water/`.
- **A place to stand:** any collider in the `static` layer. Nothing else is needed. Footsteps sound like `userData.surface` of its body, see `StepSurface` in `src/engine/sounds.ts`.
- **Moving the player:** `teleportPlayer` in `src/engine/teleport.ts`. They come down on the ground below that place.
- **Taking hold of the player:** `actors.of(world.player)` in `src/engine/actors.ts` can lead them somewhere, hold them, and put them down again. Vehicles do this: see [vehicles.md](vehicles.md).
- **Aiming and cover:** `actor.guard` makes the player face one way, crouch, or put their back to something, and `actor.view` moves the camera in to aim, to the other shoulder, or higher. Weapons do this: see [weapons.md](weapons.md).
- **Cars:** from `vehicleEntered` to `vehicleExited` the player has no body, and their `transform` is the vehicle's.
- **Health:** falls go to the player's `damageable` as damage of the type `fall`. See [health.md](health.md).
- **Who was hit:** the player's body has the entity in `userData.entity`, like everything else.

Vehicles do not push the player and are not pushed: `src/gameplay/health/strikes.ts` decides what happens when one hits a person.

## The camera

A ball rolls from the player's head to where the camera wants to be, and the camera stops where the ball does. So it cannot be in a wall, nor can the corners of the picture. Shake moves it less than the ball's radius. Lamp posts and railings do not push it in.

V changes the distance. C looks back. After a while without the mouse, the camera swings behind whoever walks, but not behind someone who aims. The field of view comes from `Settings`.

## Tests

- `random.test.ts` presses random keys for ten minutes, in the gym and along the real river. It fails if the player gets stuck, is ever inside something, or has to be rescued. `SEEDS=1,2,3 npx vitest run random` tries other keys.
- `shoulder.test.ts` keeps the camera out of walls for ten minutes of random movement.
- `response.test.ts` measures the time from a key to a picture that has moved, at 30 and 60 fps. The button in the gym measures it on a real computer, with the graphics card but without the screen's own delay.
- `stairs.test.ts` keeps the legs out of steps, at every pace. `climber.ts` measures it.
- `pose.test.ts` keeps the feet out of what is climbed.

The motor puts the player back at the last good place if they ever get inside something or under the world. It counts these in `rescues`, and the tests want that to be 0.

## Known limits

- On a ladder the hands go up and down with the clip and do not close on each rung.
- The clip of a jump from standing throws the arms out wide.
- There are no splashes to hear.
