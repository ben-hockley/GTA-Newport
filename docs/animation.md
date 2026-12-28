# Animation

`src/characters/animation/` moves the people that `docs/characters.md` describes. You say how someone moves and what they are doing. It picks the clips, joins them, keeps the feet on the ground and puts the hands where they belong.

With the game running, <http://localhost:5173/dev/animation> hands you the controls of a person, and lists them. Its menu has rows that show one movement at successive moments, every clip by itself, and 80 people with the processor time that they take.

## Moving someone

```ts
import { CharacterAnimator } from './animator.ts';
import { loadClips } from './clips.ts';
import { animators } from './crowd.ts';

const animator = new CharacterAnimator(person, await loadClips(), seed);
animators.add(animator);          // The system updates it from now on.
animators.remove(animator);       // Before you dispose of the person.
```

In every frame, move and turn `person.object`, and tell the animator:

| Set | To |
| --- | --- |
| `velocity` | Metres a second in the world. It must be the speed that the object really moves at, or the feet slide. |
| `wantedSpeed` | The speed that the controls ask for, if you know it. Stops then begin with the last step instead of after it. |
| `mode` | `ground`, `air`, `swim`, `ladder`, `cover` or `seat` |
| `stance` | What they hold: `none`, `pistol`, `rifle`, `fists`, `carry` or `panic`. A pistol hangs at the side until `aim.active`. |
| `crouched` | |
| `aim` | `active`, and `yaw` (to the left) and `pitch` (up) in radians, from the way the character faces |
| `lookAt` | A place in the world, or undefined |
| `hands` | Where the left and right hand must be, such as on a door. `grip` closes the fingers. `fist` closes them round something, such as a steering wheel |
| `ankles` | Where the left and right ankle must be, such as at the pedals |
| `hips` | Where the hips must be, seen from the object, whatever the clip says. For seats |
| `support` | Where the left hand holds a rifle, in the space of its grip |
| `ground` | A function that finds the ground at a place, for slopes, kerbs and steps. Without it the ground is flat. |
| `override` | Changes the finished pose, such as for a ragdoll. Call `ease` when it starts and ends. |
| `limp` | `override` says where the body really is: the feet, hands and eyes are left alone |

Walking, running and sprinting are mixed by speed, and strafing and walking backwards follow from the way `velocity` points. Starts, stops, jumps and landings pick their own clips.

### Steps

With `ground`, `feet.ts` keeps shoes out of steps. It asks for the height below the corners of each shoe, so:

- A foot that is about to land half in a step, or over its edge, lands up to 16 cm away from there, on the tread.
- A foot in the air looks where it is going and is lifted over each edge before it gets there.
- The hips come down only as far as the lower leg needs, or knees would hit the next step.

It goes by what is solid. Stairs whose collider is a slope let the feet sink into the steps that one sees, so give them real steps: see [districts.md](districts.md#stairs).

`tests/characters/player/stairs.test.ts` moves the player up and down stairs and measures how deep the shoes and shins get, with the vertices that are drawn. More than 2 cm fails. On ordinary stairs, only the calf of someone who climbs backwards gets in further, by up to 4 cm. On steps of 34 cm, runners and sprinters do too.

### Clips for a moment

```ts
animator.play('punch-left');                          // The whole body.
animator.play('phone-talk', { over: 'upper' });       // Chest and arms; the legs go on walking.
animator.play('hit-shoulder', { over: 'added', strength: 0.5, rate: 1.5 }); // On top of whatever else happens.
animator.play('car-enter', { mirrored: true });       // From the other side.
animator.turn(Math.PI);                               // About face.
```

While `animator.moves` is true, the clip decides where the character goes. After its `update`, move and turn the character by `animator.motion`, which is in the character's own space.

`onMark` tells you when something happens in a clip, and `end` when it is over. `tools/animation/clips.ts` lists the marks: `hit` in blows, `magazineOut`, `magazineIn` and `ready` in reloads, `open`, `seat` and `close` for car doors, and so on. `onStep` tells you which foot landed, where, and how fast the person was going.

### Things in hands

Add a weapon to `animator.grip('pistol')` or `animator.grip('rifle')`. There, -z is the barrel, +y is up, and the origin is the middle of the fist. While aiming, the barrel is exactly on the line of `aim`, and a rifle comes up to the cheek. Set `grasps` for something that is no gun, or the fingers stay open. `grip('palm')` suits other things: -z goes along the fingers and +y comes out at the thumb. `socket(bone)` follows any other bone.

## Cost

80 people at full detail take about 1 ms a frame on the build machine, and a test fails above 3 ms. In the game most take less: people more than 10 m away are updated every second frame, then every third and fourth, and those off screen every tenth. Beyond 10 m the fingers and slopes are left out, and beyond 20 m the feet are not corrected. Pass `true` as the second argument of `animators.add` for someone who always needs everything, such as the player.

The bones are worked out in flat arrays and written straight to the skeleton, so `person.skeleton.bones` do not move and are not in the scene. Use `socket`, or `rig.at` and `rig.turn` for places and turns in the character's space.

## Adding or changing a clip

Clips come from the downloads in `assets/raw/mixamo/` and from Quaternius. The downloads are not committed, because Mixamo does not allow passing them on. The two files in `assets/animation/` hold what the game uses of them, moved onto our skeleton.

1. Add a line to `tools/animation/clips.ts`. Its comments explain the options.
2. Add the download to the sources of `animation-mixamo` in `assets/manifest.json`, if it is new.
3. Run `npm run assets -- animation-mixamo animation-quaternius`.
4. Add the name to `src/characters/animation/names.ts`. A test compares the two lists.
5. Look at it on `/dev/animation?view=clip&clip=<name>`.

A change to anything in `tools/animation/` needs step 3 too.

## Known limits

- There is no clip of someone cowering. Mixamo's file of that name turned out to be crawling backwards, which is here as `crawl-back`.
- `hands-up` is made from a wave with both arms, and `turn-back-left` and `turn-back-right` from a quarter turn done twice.
- Only a walk has a clip for starting and stopping. A run starts with it, or blends.
- `dodge` stays on the spot, and `climb-up` is a climb that repeats, without a pull over the edge.
- `stagger` ends with the person sitting on the ground. For a hit that they walk off, add one of the `hit-` clips.
- The standing jump swings its arms high and has no crouch before it.
- `applyPose` in `src/characters/appearance/` still poses people who have no animator.
