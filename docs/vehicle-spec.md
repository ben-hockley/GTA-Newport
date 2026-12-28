# How vehicles are made

Every vehicle is an original design, built by a script and drawn by one renderer. This page explains how to add one that looks like the first three, which are drawn by hand: the Corwen Pip (small hatchback), the Severn Regent (older saloon) and the Brecon Haul (panel van). [vehicles.md](vehicles.md) explains how they drive.

With `npm run dev` running, <http://localhost:5173/dev/vehicles> shows them parked in a street. Its panel changes the view, colour, dirt, lights, time and weather, and opens the doors.

## Why they are scripted

Issue #23 compared two ways to make them.

| | Downloaded models | Built by a script |
| --- | --- | --- |
| Hatchback | 826 triangles, with doors that are part of the body | 39,500 triangles, with doors and lids that open |
| Saloon and van | Nothing with a usable licence | The same quality |
| Panel gaps | Painted on | Real, 4 to 11 mm wide |
| Reflections | Broken by flat faces | Smooth, because the normals come from the formula |
| Badges and shape | Those of real makers, to be removed by hand | Invented from the start |

The script won. The downloads are not in the game.

## What a vehicle has to have

- The origin is on the ground, midway between the axles. The front faces -z. Metres.
- Length, width, wheelbase, track and wheel radius equal to those in `data/handling/<model>.json`. The tests check this.
- An invented name and badge. No real maker's grille, lamp or badge may be recognisable.
- Right-hand drive, and UK plates: white in front and yellow behind.
- Doors, bonnet and boot as parts of their own, wheels, glass, lamps, bumpers, seats, a dashboard and a steering wheel.
- Four levels of detail:

| Level | From | Triangles | What it has |
| --- | --- | --- | --- |
| 0 | 0 m | 40,000 | Everything. Gaps have depth, and doors have an inside |
| 1 | 12 m | 12,000 | Everything, with flat gaps |
| 2 | 34 m | 3,000 | Body and wheels. The glass is dark and closed |
| 3 | 95 m | 500 | The same, simpler |

The distances are for a field of view of 60 degrees. Wheels count four times.

## Add a vehicle

1. **Handling first.** Add `data/handling/<model>.json`, and drive it on the test track.
2. **Describe the body.** A car is a table in `tools/blender/vehicles/road_cars.py`, which `passenger.py` draws: copy the closest, change its numbers and leave out steps 3 and 4. See [Cars from tables](#cars-from-tables). For anything that this cannot draw, copy the closest vehicle in `cars.py`, both its table and its function. The table holds curves: how wide the car is along its length, how its side bulges, and the outline of bonnet, windscreen, roof and tail from the side. The function draws panels on top of that shape.
3. **Draw the panels** as outlines: `side` takes (z, y), `end` takes (x, y) and `top` takes (x, z). Each `Panel` says what it is made of, how wide its gap is and how far it folds in. They are tried in order, and the last one takes what is left, so put small ones first. `doors` says which outlines become parts that move.
4. **Add the fittings** with the functions in `fittings.py`: lamps, grille, mirrors, handles, wipers, seats, dashboard, plates, wheels and badge.
5. **Look at it quickly:** `python tools/blender/vehicles/vehicle.py <model> /tmp/<model>.glb` with the Python in `.cache/blender-*/bin/`. It takes about a minute and prints the triangles of every part.
6. **Add it to `assets/manifest.json`** as a copy of `vehicle-hatchback`, with its own `size`. Then run `node tools/blender/vehicles/build.ts`, which notes the version of the scripts, and `npm run assets -- vehicle-<model>`.
7. **Tell the game** in `src/vehicles/visual/`: its file in `URLS` in `model.ts`, and its hinges, headlights, steering wheel, plates, colours and the outlines of its bumpers (see [damage.md](damage.md#a-new-model)) in `LOOKS` in `catalogue.ts`. Then its seats, handles and pedals in `src/vehicles/interaction/cabins.ts`, and get in and out on `/dev/doors`.
8. **Run `npm test`.** The tests check triangles, size, hinges and that the files are up to date.
9. **Look at it** on `/dev/vehicles` at noon, at night and in rain, from all its views, and follow the visual review loop in [AGENTS.md](../AGENTS.md):

```bash
npm run shot -- --page "/dev/vehicles?car=saloon&view=front&time=13:00&weather=clear&panel=0"
npm run shot -- --page "/dev/vehicles?car=saloon&view=rear&time=21:30&lights=head,brake&panel=0"
npm run shot -- --page "/dev/vehicles?car=saloon&view=door&time=17:00&weather=heavyRain&panel=0"
```

10. **Put it on the road** in `data/vehicle-spawns.json`: see [traffic.md](traffic.md) and [vehicles.md](vehicles.md).

Something that is not a car leaves out what it does not have. The Usk Caddie, a golf buggy, is drawn from soft shapes and tubes without `cut_body`, has no plates, and has no doors: its `joints` in `LOOKS` are empty. Getting in then skips the door and its sounds, and `door` in `CABINS` says what people hold instead.

After any change to a script in `tools/blender/vehicles/`, repeat step 6 for every vehicle, because they share the scripts.

## Cars from tables

The table is a `spec` for `Shape` in `body.py`, with a `style` that says what lies on that shape. These are its main keys, with what they mean:

| Key | Meaning |
| --- | --- |
| `half`, `section`, `lean` | Half the width along the car, its share of that by height, and how far the cabin leans in |
| `nose`, `tail`, `screen`, `back`, `top`, `roof` | The outline from the side, as (height, z) or (z, height) |
| `doors` | Where the front door starts, where it meets the next, and where that ends at the belt and at the top. With two numbers there is only one door on a side |
| `quarter`, `screen_glass`, `back_glass` | The other windows. Those in the doors follow from the pillars |
| `lid`, `bonnet`, `head`, `tail`, `grilles`, `fog` | Outlines on the ends and on top. `bowls` are the lamps behind the headlight's glass |
| `livery`, `lid_slots`, `rear_slots`, `bumper_slots` | Shapes on the panels that are made of something else, such as coloured strips |
| `seat`, `bench`, `wheel_at` | Seats and steering wheel. `cabins.ts` and `LOOKS` must say the same |
| `extras` | A function that adds what no other car has |

## Ambulance and motorbike

- The ambulance is the van with a `dress`: colours for its sides and back, and `ambulance_marks` in `road_cars.py`, which adds the raised roof, the lamps and the words. Those in front are back to front, to be read in mirrors.
- `motorbike.py` draws the Ebbw Kestrel. What turns with the handlebars is the part `steer`: `steering` in `LOOKS` gives the axis, along the fork. It has no doors, no windows and one number plate.

## Buses and lorries

`large.py` draws these. All are boxes with curved ends, cut into panels like the cars.

- `coachwork` draws both buses from `BUS` and `DOUBLE_DECKER`: windows between the `stops` along the side, an upper deck if there is an `upper`, and the green paint job of Newport's buses with its black band and gold waves. The livery is made of shapes in `livery`, so it follows the body. Passengers' doors stay shut, and only the driver's opens.
- `cab`, `chassis`, `side_guard` and `container` are the parts of a lorry. The box lorry and the flatbed share the cab from `LORRY`. The articulated lorry has a longer and higher one, from `TRACTOR`.
- The trailer is a model and a vehicle of its own. Its origin lies between its axles, not in its middle: `shift` in its handling file says how far off that is.
- Destinations and route numbers are signs that differ from bus to bus: four of each in `plates.ts`, in Welsh and English.
- The buses say "Port City / Dinas Borthladd" where a real one has its operator's name, because brands in the game are invented.
- Wide, flat sheets have vertices only at their edges. `occlusion` in `vehicle.py` therefore measures their shade 25 cm further in.

## Words and blue lamps

`lettering` in `fittings.py` puts words on a surface. `SIGNS` in `parts.py` names them, `SIGNS` in `src/vehicles/visual/plates.ts` draws them, and both have the same order. The slot of a sign gives the colour of the sheet and of its letters. Signs in Welsh and English come in pairs: Welsh first or in front.

Blue lamps are of the slot `beacon` with the lamps `beacon-a` and `beacon-b`, which flash in turn while `vehicle.lights.beacons` is on.

## What the file holds

Nodes `LOD0` to `LOD3`, each with a child per part. Besides position and normal, each vertex has `_DATA`:

| Number | Meaning |
| --- | --- |
| 1 | What it is made of: `SLOTS` in `parts.py`, which is also the order in `model.ts` |
| 2 | Which lamp it belongs to: `LAMPS` in `parts.py` |
| 3 | How much sky reaches it, 0 to 255 |
| 4 | Unused |

The texture coordinate is only used on tyres, where it is the place on the tread, and on number plates.

There are no textures in the file. `material.ts` gives each material its colour, roughness, dust and lacquer, and makes the paint, dirt, rain, tyres and lamps. Change `LOOK` there to change a material on every vehicle.

## How they are drawn

All vehicles share two batches: solid parts and glass. A third holds the shade on the road. Closed cars of one model at the same level of detail share a draw call, and so do their wheels. A car's parts are only drawn one by one while something on it is open. Up to 128 vehicles are drawn. Any beyond that are not.

The game draws whatever `vehicles.spawn` makes, picks a colour, a plate and an amount of dirt for it, and gives it headlights that light the road. Code in `src/vehicles/` can change them:

```ts
import { visuals } from '../visual/visuals.ts';

const look = visuals.of(vehicle);
if (look) {
  look.open['door-front-right'] = 0.6; // 0 is shut, 1 wide open
  look.paint.set('#0f2a1d');
  look.metallic = 1;
  look.dirt = 0.8;
}
```

Lamps follow `vehicle.lights`.

## Things to know

- **Reflections** are of the sky, with a made-up skyline that keeps the sides dark. Cars do not reflect the real street or each other.
- **The shade under a car** is a flat sheet on the road. On kerbs and crests it can float or sink. Up to 16 cm of that, a little more than a kerb, does not show. It only darkens: it writes no depth, and counts as standing still. Otherwise the upscaler drags the road along with the car, which shows as a faint box around it (#166).
- **Glass writes its depth**, unlike most see-through things here. Otherwise the picture's ambient occlusion would speckle the seats behind it.
- **Seats lean back**, so their tops are further to the rear than their cushions. People sit in them as `cabins.ts` says, so change both together.
- **Seats and dashboards** are for looking in from outside. They are not detailed enough for a camera at the driver's eyes.
- **Normals matter more than shape.** Too few triangles on a panel show as broken reflections long before the outline looks wrong. `OUTSIDE` in `vehicle.py` says which materials keep more.
