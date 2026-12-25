# Characters

`src/characters/appearance/` dresses people from three kits in `assets/characters/`: men, women and the player. The kits hold 12 builds, 15 faces and the clothes. Everyone shares one skeleton of 52 bones and one material, and is one draw call plus shadows.

With `npm run dev` running, <http://localhost:5173/dev/characters> shows them. Its views are `lineup`, `faces`, `roles`, `clothes`, `player`, `portrait`, `levels` and `far`. The address also takes `pose`, `frame`, `seed`, `kit`, `body`, `turn` `only`, which picks one outfit in `clothes`, and `level`, its level of detail.

## Making people

```ts
import { createAppearance, createCrowd, PLAYER } from '../appearance/outfits.ts';
import { PeopleFactory } from '../appearance/person.ts';

const factory = await PeopleFactory.load(renderer);
const player = factory.create(PLAYER);
const officer = factory.create(createAppearance(seed, 'police'));
const crowd = createCrowd(seed, 20).map((who) => factory.create(who, 1));

scene.add(officer.object); // Faces -z, with its feet at y = 0.
officer.updateLevel(camera); // Now and then, not for everyone in every frame.
officer.dispose();
```

- Roles are `civilian`, `police`, `armedPolice`, `paramedic`, `shopWorker`, `dockWorker`, `security`, `student`, `pensioner` and `motorcyclist`. Everyone is an adult.
- The same seed always gives the same person. `createCrowd` also keeps people who will be seen together from looking alike.
- Making a person takes a few milliseconds, and so does each new level of detail, so spread a crowd over many frames.
- An `Appearance` is plain data. To dress someone by hand, list clothes from `kit.json` with two colours each. Clothes hide whatever they cover, so any top goes with any trousers.

| Level | Triangles, at most | Used up to |
| --- | --- | --- |
| 0 | 12,000 (player 25,000) | 9 m |
| 1 | 4,000 | 26 m |
| 2 | 1,000 | 60 m |
| Far crowd | 2 | the horizon |

## People in the game

Folders that may not import this one, such as `src/ai/`, make people through `src/engine/people.ts`:

```ts
const person = people.create({ seed: 7, role: 'student' }); // No more than one in a frame.
person.place(kerb, heading);
person.move(feet, heading, velocity);                       // In every fixed step.
person.animator.play('phone-text', { over: 'upper' });
person.solid = true;                                        // A capsule that others bump into and shoot at.
person.dispose();
```

The owner decides everything: a person who is not moved stands still. Their level of detail follows the camera. They have an entity with a `transform`, and an actor, so they can sit in a vehicle: put `person.entity` into its `occupants`. While something else holds them, `held` is true and `move` does nothing; `onRelease` tells the owner that they are back on their feet. `people.adopt(person)` hands someone to the [pedestrians](pedestrians.md) for good.

## The far crowd

`FarCrowd` draws hundreds of distant people in one draw call, from pictures that the game takes of 16 of them while it runs.

```ts
const far = new FarCrowd(factory, looks, 400); // `looks` is up to 16 appearances.
scene.add(far.object);

// Once a frame until it is ready. Each call takes one step of one person's walk.
if (!far.ready) far.photograph(renderer);

far.count = walkers.length;
walkers.forEach((w, i) => far.set(i, w.position, w.turn, w.look, w.step, camera.position));
far.commit();
```

`step` runs from 0 to 1 through the walk; below zero the person stands still. When someone comes closer than `IMPOSTOR_DISTANCE`, create a `Person` with `looks[w.look]`.

## Moving them

`person.skeleton` has Mixamo's bones without the `mixamorig` prefix. At rest every bone is unturned, in game axes, with the arms at the angle MakeHuman calls an A-pose. `applyPose` and `poses.json` are for reviews and the far crowd only. [animation.md](animation.md) explains how to move people.

To bring a clip over from another skeleton, for each frame and bone:

1. Take the bone's world rotation in the clip, and its world rotation in the clip's own rest pose.
2. The turn from rest is `world × inverse(rest)`. If the clip rests in a T-pose, first apply the turn that takes our arm's direction to its arm's direction.
3. Our bone's world rotation is that turn. Its local rotation is `inverse(parent's turn) × turn`.
4. Scale the hips' movement by the ratio of the hips' heights.

`tools/blender/characters/poses.ts` does this for Quaternius' library, and can be copied.

- **Mixamo:** remove `mixamorig` and any colon from the bone's name. Ignore the ends of fingers and toes, and the top of the head.
- **Quaternius:** `QUATERNIUS` in `skeleton.ts` maps its names to ours.

The downloads themselves must stay out of the repository. `assets/characters/poses.json` holds only a few poses, from Quaternius' CC0 library.

## Rebuilding the kits

```sh
node tools/blender/characters/build.ts
npm run assets -- characters-male characters-female characters-player
```

The first command needs `npm run assets` to have installed Blender. It takes about ten minutes from nothing. Run both after any change in `tools/blender/characters/`; a test fails if you forget.

| File | What it decides |
| --- | --- |
| `people.py` | Builds, faces and the player's looks |
| `garments.py` | Clothes, hair, hats and shoes: where each comes from and how many triangles it gets |
| `paint.py`, `art.ts` | Fabrics, colour masks, badges and lettering. Everything written on clothes is invented |
| `skin.py` | Skin and eyes |
| `kit.py` | What hides what, and the files that the game loads |
| `src/characters/appearance/outfits.ts` | Who wears what, in which colours |

Bodies come from MakeHuman through MPFB2, and the clothes from MakeHuman's community. `assets/characters/CREDITS.md` names every author and licence.
