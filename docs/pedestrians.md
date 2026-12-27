# Pedestrians

`src/ai/crowd/` fills the pavements around the player, and `src/ai/perception/` tells people and the police what there is to see, hear and be afraid of.

## Try it

Stand in Commercial Street or John Frost Square at midday. Run into someone, drive at them, or change the hour and the weather. From the console of a page opened with `npm run dev`:

```js
const { crowd } = await import('/src/ai/crowd/index.ts');
crowd.stats; // How many people there are, how many are near, and milliseconds in the last step.
```

## How people move

| Where | How |
| --- | --- |
| Within 58 m of the player | Detour's crowd on a navigation mesh. They walk round each other, props, walls and vehicles, and are solid. Within 40 m a ray finds the ground under their feet. |
| Further away | In a straight line along their pavement. |
| Beyond 105 m of a point ahead of the camera | Nobody. People come and go where the camera does not look, or through doors. |

`streets.json` is a graph of pavements, crossings and 464 places: doors, benches, bus stops, shop windows, corners to chat, smoke or shelter on. Someone picks a place by the hour, the weather and how close it is to the player, walks there with A* (`router.ts`), does something, and picks the next. They cross roads at crossings only, when the lights or the traffic allow. At the kerb each keeps 0.8 m from the others who wait, and a car that has stopped is only in the way where its body is. They walk round the player, and never push them.

`demand.ts` holds how many people each district has at each hour and in each weather. The graphics setting caps them at 50 on Low, 130 on Medium and 150 on High. In the centre at midday the cap decides, so change both together.

`pedestrian.ts` is one person: a state with one method for each thing they can be doing.

| What happens | What people do |
| --- | --- |
| A shot or an explosion within earshot | Run away from it, or into a shop near by. Some go down on their knees first. Nobody new comes for 40 seconds. |
| A fight, a crime or a body in view | Some film it, some run, some call the police |
| A gun pointed at them | Hands up, or run |
| A punch | One in three hits back, and the rest run |
| A vehicle that comes for them | Step aside or dive. Those it hits stagger or fall. Afterwards they run, or tell the driver what they think. |
| The player runs into them | Stumble, and may complain |
| Nothing | They greet the player, and talk about the weather, gulls, rugby and where they are. [voices.md](voices.md) says how. |
| Rain | Umbrellas, shelters, a quicker pace, and nobody on benches |

`src/gameplay/health/` keeps their health and makes them flinch, stagger and fall: see [health.md](health.md). The crowd listens to `damage` and `death`, and `hurt` and `die` in `pedestrian.ts` say what they do about it. While they are off their feet their `mode` is `held`.

## Guards

`guards.ts` keeps a security guard on each beat of a `premises.json`, such as [Alexandra Docks'](../data/districts/docks/premises.json): an outline, and the two ends of each beat, which must be nodes of footpaths that join. Add another file to `PREMISES` for another place.

A guard who sees the player inside the outline, within 32 m, tells them to leave and walks up to them. They say it again after 12 seconds. After 20, whichever guard sees the player calls the police with `police.report('trespass', …)`, which gives one star. Hiding does not stop the clock, but nobody reports a player whom no guard sees. After 25 seconds outside they forget it. `trespass.ts` has the rules and the times.

Anyone else in the uniform (`security` in a district's `crowd`) does the same while they are there. A guard who was hurt or ran away is replaced after 150 seconds.

## What other folders can use

| From `src/engine/` | For |
| --- | --- |
| `people.adopt(person)` | Hands someone to the crowd for good, such as a driver who was pulled out. They run off. |
| `crossings.busy(id)` | Whether someone is on a crossing, by its id in `walk.json` |
| `witnesses.see(position)` | How many people see a place now |
| `witnesses.onCall(handler)` | Someone who saw a crime has reached the police. Those stopped before that tell nobody, and those who only heard it do not call. [crime.md](crime.md) says what follows. |

Emit `shotFired`, `explosion` and `crime` as `src/engine/events.ts` describes, and people react by themselves. Vehicles need a `drivable` and an entry in `src/engine/vehicles.ts` to be seen.

Everything under `src/ai/` can use `perception` directly: `notice` for what happens, `sees` and `hears` for one person, and `dangers` for what is still frightening. `sees` casts a ray, so ask now and then.

## Navigation data

`npm run crowd:build` writes `data/generated/crowd/` in under a minute. **Run it after changing roads, terrain, buildings, props or a district's `spots.json`**, and commit the result. Tests fail if the roads or places have changed since. Nothing notices a new wall or bench, so people walk through it until then. [tools/crowd/README.md](../tools/crowd/README.md) explains how it works.

## Cost

Processor time for each frame in Commercial Street at midday on Medium, over 1,200 frames. This was measured before the crowd was halved (#162), so there are now about half as many people and it should cost less:

| | Milliseconds |
| --- | --- |
| Thinking and moving, 241 people, 196 of them near | 1.29 |
| Animating, 81 of them in view | 0.59 |
| Drawing them | 0.32 |

Everyone but the nearest few is in one mesh (`src/characters/people/crowd-mesh.ts`): one draw call, and one for each shadow map. It keeps room for 340 people.
