# Fire, smoke, sparks and debris

`src/render/effects/` draws all of it. Any folder can ask for it through `src/engine/effects.ts`:

```ts
import { effects } from '../../engine/effects.ts';

const plume = effects.plume(engine);
plume.smoke = 0.6;
plume.flames = 0.4;
plume.position.x = 12;
plume.stop();

effects.sparks(contact, { x: 0, y: 3, z: 0 }, 12);
effects.debris('glass', window, { x: 0, y: 1, z: 2 }, 20, 0.4);
effects.puff(wheel, { x: 0, y: 0.5, z: 0 }, 1.5, 0.2, 1.4);
```

Explosions need no call. Emit the event `explosion`, and the flash, fireball, smoke, sparks, light and sound follow. `radius` sets their size.

| File | What it does |
| --- | --- |
| `particles.ts` | Up to 3,584 particles in one draw call. The graphics card moves them, so one costs nothing on the main thread after it has been made. The oldest are reused first |
| `sources.ts` | What fires, explosions and the rest are made of. The numbers to tune are here |
| `noise.ts` | The picture that gives flames and smoke their shape, made at the start |
| `effects.system.ts` | Connects them to the game, with three lamps for the light of flashes and fires |

- Particles fade where they meet walls and the ground, take the light of the sun and sky, and leave the ground's data for screen-space effects as it is.
- Far plumes make fewer and larger particles, and those out of range none.
- <http://localhost:5173/dev/crash> shows every kind.
