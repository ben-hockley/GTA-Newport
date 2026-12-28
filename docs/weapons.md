# Weapons and cover

`src/gameplay/weapons/` holds the weapons of the player and the bullets of everyone. `src/gameplay/cover/` finds things to hide behind and leads the player there. With `npm run dev` running, <http://localhost:5173/dev/range> is a shooting range to try it all on.

| File | What it does |
| --- | --- |
| `data/weapons.json` | Every weapon: damage, rate, spread, kick, magazine, sound. `catalogue.ts` explains each number |
| `arsenal.ts` | What the player carries, and what is in their hands |
| `fighter.ts` | The player with a weapon: aims, shoots, reloads, hits and throws, on foot, in cover and in a car |
| `ballistics.ts` | Where bullets go, what they hit, and the harm that they do |
| `guns.ts` | One pull of a trigger, whoever pulls it: bullets, flash, sound and events |
| `fires.ts` | Petrol bombs in the air and the fire that they leave |
| `models.ts` | The weapons as they are seen, built by code |
| `effects/` | Sparks, dust, flashes, flames, bullet marks and empty cases, in four draw calls |
| `screen/` | The crosshair and the weapon wheel |
| `cover/finder.ts` | Finds cover with a few rays, from the colliders alone |
| `cover/cover.ts` | Running to it, leaning on it, and coming out to aim |

## Use it from other folders

Through `src/engine/weapons.ts`:

```ts
import { armoury } from '../../engine/weapons.ts';

// An officer shoots. Bullets, damage, marks, flash, sound and events all follow.
armoury.shoot({ shooter: officer, weapon: 'pistol', origin: shoulder, direction, muzzle, body });

armoury.give('shotgun', 14); // The player gets a shotgun with 14 rounds, or only the rounds.
armoury.take(); // They lose everything but their fists.
```

Whoever shoots counts their own rounds and keeps to the pace of the gun. `body` is their own body, or the vehicle that they sit in, which their bullets do not hit.

**To be hurt**, a collider's rigid body needs `userData.entity` with a `damageable`. People's colliders are in the layer `characters`. A capsule is wider than a person, so a bullet may also go past an ear: `partHit` decides, from the top and the middle of the capsule. `applyDamage` gets the part of the body, and the damage before armour. [health.md](health.md) says what each part is worth.

**Events.** Each pull of a trigger emits `shotFired`, with the distance at which it can be heard. These crimes are emitted: `shooting`, once for shots that follow within 1.5 s of each other; `assault` and `murder`, for people only; and `explosion` for a petrol bomb. `weaponChanged` follows every shot and every change of weapon.

**Marks** depend on `userData.surface` of the body: `metal` sparks, `grass` and `ground` throw up earth, and other names are roads. Without a name, walls are masonry and what lies flat is earth. Anything with an entity is metal.

The player starts with fists only, and buys the rest: see [economy.md](economy.md). The `/dev/` pages hand out one of each, with `src/dev/weapons.ts`.

## Where bullets go

The crosshair is in the middle of the picture. A ray from the camera, which begins level with the player, finds what it is on. The bullet then flies from the shoulder, not from the barrel, towards that point. So shots land where the crosshair is at any distance, and never come out on the other side of a wall that the barrel pokes through. If something is in the way of the shoulder but not of the camera, the crosshair fades.

The gap of the crosshair is the spread. It grows with each shot and with walking, and shrinks when aiming, crouching and waiting.

**Soft lock.** Pressing aim turns the view to someone within 0.75 m of the middle, up to 60 m away, over 0.2 s. After that the player aims by themselves.

**From cars** only the pistol and the submachine gun shoot, and only sideways: out of the own window, or across the car. The glass breaks first. `vehicles.breakWindow` does that.

## Cover

Q runs to the nearest cover that the player pushes or looks towards. It needs a solid collider in the layer `static` or `vehicles`, at least 0.7 m high and 26 cm wide. From 1.55 m it is tall enough to stand behind. So props, walls and vehicles work without any marks on the map.

In cover, Q with a direction runs on to the next one. Aiming comes out over the top or round the nearer end, and shooting without aiming fires blindly. Pulling away for 0.3 s, Space or Q leaves it.

## Add a weapon

Add it to `data/weapons.json`, and a model to `PARTS` in `models.ts`. -z is the barrel, +y is up, and the origin is the middle of the fist. The wheel makes room for it and draws its icon from the model. A new sound goes in as [audio.md](audio.md#add-a-sound) says.

## Known limits

- The recordings of the rifle, the revolver and hits on metal are the closest that the site had: a hunting rifle, a .357 and paintballs on barrels.
- People who sit in vehicles are hit by bullets that pass close to their seat, and not limb by limb.
