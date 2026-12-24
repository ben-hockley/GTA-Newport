# Art direction

Newport as a late-2000s GTA would have drawn it: a real, worn city under a low sky. Muted, hazy, with slightly warm highlights. Dirt and clutter carry the detail, not colour.

![Every material at noon](../assets/materials/sheets/sheet-noon.jpg)

## The look

- **Overcast is the default.** Soft light from the whole sky, weak shadows, pale grey-blue sky. Clear sun is the exception.
- **Haze flattens distance.** Buildings a few hundred metres away lose contrast before they lose shape, and end as blue-grey silhouettes.
- **Warm light, cool shade.** Highlights lean slightly yellow and shadows slightly blue. Dusk turns the whole picture brown and orange. Night walls are almost black, and colour comes from lamps, signs and tail lights.
- **Wet is normal.** Rain darkens brick, stone and asphalt and leaves water standing in dips. Slate and roads shine.
- **Nothing is clean, pure or saturated.** No pure white, black or primary colour on anything large. Strong colour belongs to signs, vehicles and people.
- **Dirt has a reason.** Splashes at the foot of walls, streaks below sills and gutters, stains under vents, moss where water sits.

## Palette

| Surface | Character | Materials |
| --- | --- | --- |
| Slate | Blue-grey, darker and shinier in rain | `slate-roof` |
| Red and yellow brick | Brownish red and dull ochre, never orange. Red walls take yellow trim | `red-brick`, `red-brick-old`, `yellow-brick` |
| Bath stone | Pale honey, greyer where soot stays | `bath-stone`, `bath-stone-weathered` |
| Pebbledash and render | Off-white to grey-beige, streaked | `pebbledash`, `render-rough`, `render-worn` |
| 1960s concrete | Mid grey, slightly warm, stained | `concrete-board`, `concrete-ribbed` |
| Steel | Blue-grey paint, brown rust | `painted-metal`, `rusted-paint`, `rust` |
| River mud | Grey-brown, smooth, wet sheen | `river-mud` |

## Use a material

```ts
import { materials } from '../../engine/materials.ts';

const brick = await materials.get('red-brick');
const shutter = await materials.get('roller-shutter', { color: '#2f4a3c' });
```

Call it in `init` or later. It works from any folder. The same name and options always return the same object, so never change or dispose it. For many colours on one mesh, tint instances with `setColorAt` instead of asking for more materials: each new set of options is another draw call.

**UVs are in metres.** u runs right, v runs up, and v is 0 at the ground on walls, which is where grime gathers. Texture size and repeat are handled for you.

| Option | Meaning |
| --- | --- |
| `color` | Average colour. Keep it inside the albedo range below |
| `mapping: 'world'` | No UVs needed. Only for flat things that never move |
| `groundY` | World mapping only: height of the ground, for grime at the foot |
| `wallTop` | Height of the wall in metres. Adds streaks from its top |
| `grime` | 0 clean, 1 normal, 2 neglected |
| `grimeAttribute` | The mesh has a float attribute `grime`, 0 to 1, for dirt under sills, in corners and along edges |

Rain is one shared value, `surfaceState.wetness` in `src/render/materials/surface.ts`, from 0 to 1. The weather system sets it. Other folders leave it alone. Drops, streaks and rings come from `src/engine/rain.ts`: see [weather.md](weather.md).

### Decals

```ts
const material = await materials.decals();
const { width, height, u0, v0, u1, v1 } = materials.decal('manhole-round');
```

Put a flat quad of that size about 5 mm above the surface. All decals share one material, so merge or batch them into one draw call.

![Every decal](../assets/materials/sheets/decals.jpg)

Use them where they would happen: gullies at the kerb, patches in the road, leaks below pipes. Vary the mix. The same poster or tag twice in one view looks copied.

## Rules for materials

**Texel density.** 512 pixels per metre, or 256 for roofs, which are never seen close up. Sizes are powers of two, so up to 1.5 times either way is allowed.

**Albedo.** Average reflectance in linear light, from 0 to 1. `npm test` rejects a material outside its range. The ranges are working limits chosen for this game, not published measurements. Lighting relies on them, so fix a scene that is too dark with light, not with a brighter wall.

| Family | Average albedo |
| --- | --- |
| brick | 0.06 to 0.40 |
| stone | 0.10 to 0.50 |
| render | 0.25 to 0.65 |
| concrete | 0.15 to 0.40 |
| roof | 0.03 to 0.20 |
| metal | 0.03 to 0.60 |
| asphalt | 0.04 to 0.15 |
| paving | 0.08 to 0.35 |
| ground | 0.04 to 0.20 |
| timber | 0.08 to 0.60 |

## The library

"Source range" is the measured albedo of the photograph's darkest and lightest parts. The shader then moves its average to the target colour, so the source being orange or too dark does not matter.

| Material | Use for | Target colour | Family | Tile (m) | Source range |
| --- | --- | --- | --- | --- | --- |
| `red-brick` | Older terraces and backs of shops | `#86604c` | brick | 2.5 | 0.02 to 0.15 |
| `red-brick-modern` | Houses and offices since the 1960s | `#885f4e` | brick | 1.35 | 0.12 to 0.24 |
| `red-brick-old` | Victorian warehouses, railway walls | `#6e5145` | brick | 2 | 0.08 to 0.27 |
| `yellow-brick` | Trim, bands and some whole terraces | `#a08a66` | brick | 1.9 | 0.08 to 0.60 |
| `brown-brick` | 1970s and 1980s flats and car parks | `#786456` | brick | 3.8 | 0.04 to 0.17 |
| `painted-brick` | Side walls and shopfronts; set `color` | `#b9b4a8` | render | 2 | 0.18 to 0.44 |
| `blue-brick` | Plinths, bridges, copings | `#4c4a50` | brick | 1.5 | 0.02 to 0.13 |
| `bath-stone` | Banks, civic fronts, lintels and sills | `#b3a382` | stone | 2 | 0.27 to 0.34 |
| `bath-stone-rough` | Rock-faced lower storeys | `#a4977d` | stone | 2 | 0.12 to 0.59 |
| `bath-stone-weathered` | Church and older civic stone | `#8d856f` | stone | 2 | 0.11 to 0.43 |
| `rubble-stone` | Castle, retaining walls, churchyards | `#77736a` | stone | 2 | 0.09 to 0.54 |
| `dressed-stone` | Bridge piers, quay walls | `#756b60` | stone | 2.5 | 0.02 to 0.11 |
| `pebbledash` | Inter-war and council houses | `#a39d90` | render | 1.56 | 0.08 to 0.65 |
| `render` | Smooth painted fronts; set `color` | `#c4beb0` | render | 2 | 0.29 to 0.44 |
| `render-rough` | Roughcast houses; set `color` | `#b7b3a8` | render | 1.8 | 0.34 to 0.48 |
| `render-worn` | Neglected side walls | `#9a978c` | render | 1.8 | 0.06 to 0.36 |
| `concrete-board` | 1960s frames, stair towers | `#8b8982` | concrete | 2 | 0.15 to 0.25 |
| `concrete-cast` | Panels, underpasses, modern bridges | `#96938a` | concrete | 2.7 | 0.19 to 0.27 |
| `concrete-ribbed` | 1960s and 1970s cladding | `#837f76` | concrete | 2 | 0.05 to 0.13 |
| `concrete-block` | Yards, garages, service walls | `#85837d` | concrete | 1.8 | 0.03 to 0.10 |
| `slate-roof` | Default roof for terraces | `#53575d` | roof | 2.7 | 0.02 to 0.09 |
| `clay-roof` | Some houses and ridge tiles | `#7c5042` | roof | 2.6 | 0.05 to 0.20 |
| `concrete-tile-roof` | Houses since the 1950s | `#6a5c53` | roof | 2.8 | 0.07 to 0.36 |
| `roofing-felt` | Flat roofs | `#43444a` | roof | 2.2 | 0.03 to 0.07 |
| `corrugated-steel` | Sheds, fences | `#8b9093` | metal | 2.7 | 0.07 to 0.12 |
| `corrugated-rusty` | Docks and steelworks | `#7a6052` | metal | 1.8 | 0.11 to 0.29 |
| `steel-cladding` | Retail and industrial units; set `color` | `#8d949a` | metal | 2 | 0.04 to 0.05 |
| `painted-metal` | Doors, posts, railings, bridges; set `color` | `#5f6b72` | metal | 2.5 | 0.03 to 0.06 |
| `rusted-paint` | Dock plant, old gates | `#77645a` | metal | 2 | 0.02 to 0.23 |
| `rust` | Bare steel by the river | `#6a4431` | metal | 2.2 | 0.03 to 0.11 |
| `roller-shutter` | Shops after hours; set `color` | `#8a8d8e` | metal | 2 | 0.13 to 0.30 |
| `asphalt` | Main roads | `#4c4a47` | asphalt | 2 | 0.02 to 0.11 |
| `asphalt-worn` | Side roads, yards, car parks | `#625f5b` | asphalt | 4 | 0.14 to 0.37 |
| `asphalt-footway` | Residential footways | `#565250` | asphalt | 2.08 | 0.06 to 0.11 |
| `paving-slabs` | Default footway in the centre | `#7f7a70` | paving | 1.8 | 0.11 to 0.25 |
| `paving-granite` | Friars Walk and newer squares | `#807e7b` | paving | 2 | 0.07 to 0.22 |
| `block-paving` | Drives, pedestrian streets | `#726258` | paving | 2.4 | 0.02 to 0.08 |
| `granite-setts` | Lanes, dock roads, gutters | `#74726f` | paving | 2 | 0.04 to 0.30 |
| `tactile-paving` | Crossings | `#998668` | paving | 0.8 | 0.40 to 0.65 |
| `concrete-ground` | Aprons, quays, kerbs | `#85827a` | concrete | 2 | 0.12 to 0.19 |
| `gravel` | Rail ballast, yards | `#6b6864` | ground | 2 | 0.05 to 0.14 |
| `grass` | Mown parks and verges | `#4c5730` | ground | 1.4 | 0.04 to 0.26 |
| `grass-rough` | Banks, waste ground | `#625f3d` | ground | 2 | 0.13 to 0.43 |
| `river-mud` | Banks of the Usk at low tide | `#6b6052` | ground | 1.87 | 0.05 to 0.13 |
| `earth` | Bare soil, worn paths | `#61503f` | ground | 2 | 0.07 to 0.13 |
| `rock` | Cuttings, embankments | `#67615a` | ground | 2 | 0.03 to 0.15 |
| `timber-weathered` | Fences, jetties | `#786c5e` | timber | 2 | 0.06 to 0.13 |
| `timber-painted` | Shopfronts, doors, sashes; set `color` | `#bdb8ab` | timber | 1.8 | 0.31 to 0.45 |

Sources and licences are in [`assets/manifest.json`](../assets/manifest.json).

### Look at them

Run `npm run dev` and open <http://localhost:5173/dev/materials>. The address sets the picture:

| Part | Values |
| --- | --- |
| `view` | `sheet`, `wall` (100 m wall from 50 m), `along` (beside that wall), `street`, `decals` |
| `light` | `noon`, `overcast`, `dusk` |
| `wet` | 0 to 1 |
| `name` | The material on the wall |

Committed pictures: [noon](../assets/materials/sheets/sheet-noon.jpg), [dusk](../assets/materials/sheets/sheet-dusk.jpg), [wet](../assets/materials/sheets/sheet-wet.jpg), [100 m wall](../assets/materials/sheets/wall-red-brick.jpg). Take them again after changing the shader.

### Add a material

1. Add it to the manifest and build it, as [`tools/assets/README.md`](../tools/assets/README.md) explains.
2. Add its name to `src/engine/materials.ts` and its settings to `src/render/materials/library.ts`.
3. If it is laid in even rows or ribs, such as roof tiles, set `grid` so that the rows still meet far away.
4. Run `node tools/materials/measure.ts`, then `npm test`.
5. Look at it in the `sheet`, `wall` and `along` views, dry and wet.

## Known limits

- Wet roads reflect only what is on screen, besides the sky.
- The shader reads 11 textures per pixel, or 13 for loose surfaces such as asphalt. Its cost has not been measured on the reference laptop.
- Between about 10 and 20 m, patches of a wall start to show other parts of the texture, which hides the repeat. Closer than that, bold materials repeat side by side: `bath-stone-weathered`, `rusted-paint`, `rust`, `rock` and `rubble-stone`. Break up large areas of them with decals, props or a change of material.
- `rock` keeps the most contrast at 50 m, and one pale mark can be found again if you look for it.
- `bath-stone-weathered` and `rubble-stone` lose their joints with distance and look like stained render at 50 m. `bath-stone-rough` keeps its courses.
- `red-brick` in clear noon sun leans towards orange. Check it again once the final sky and lighting are in (#15, #16).
- The example `street-cabinet` prop carries an American-looking warning sign. Replace it with a British one before using the prop on a street.

## Reference board

### GTA IV

Look at these for light, density and mood. Do not copy anything from them.

| Picture | Light | Density | Colour | Clutter |
| --- | --- | --- | --- | --- |
| [Broker, looking south](https://www.grandtheftwiki.com/File:BOABO-GTAIV-southwards.jpg) | Day, thick haze; far towers and the bridge are flat silhouettes | Packed low roofs, few cars | Teal-blue air over olive-grey concrete and brick | Roof vents, tanks, a curving ramp |
| [Mohawk Avenue, Hove Beach](https://www.grandtheftwiki.com/File:HoveBeach-GTAIV-MohawkAve.jpg) | Sun in stripes through an elevated railway | Street closed in on both sides and above | Dark steel, grey road, muted browns | Post boxes, signals, columns |
| [Amethyst Street](https://www.grandtheftwiki.com/File:AmethystStreet-GTAIV.jpg) | Dusk, lit windows, a pool of tail light | Terraces, trees, people on foot | Everything brown and sepia; cream and red accents | Lamps, trees, an umbrella |
| [Cavity Lane, Chinatown](https://www.grandtheftwiki.com/File:Chinatown-GTAIV-CavityLane.jpg) | Night, light only from signs and cars | Narrow and tall | Nearly black walls, coloured signs | Signs, shutters, bollards, sheen on the road |
| [Broker Bridge from the street](https://www.grandtheftwiki.com/File:BrokerBridge-GTAIV-streetlevel.jpg) | Day, yellowish highlights, teal shade | Busy road below a stone bridge tower | Warm stone against a cool sky | Wires, poles, shopfronts, traffic |

### Newport

Street photographs on Geograph. They were chosen from their titles in search results and have not been opened, because the site refuses automated visits. Whoever builds a district should look through its row first, and swap any that do not help. Google Street View links are not included, because they could not be checked.

The photographs show real shops and people. Take materials, proportions and clutter from them, and invent the names.

| District | Photographs |
| --- | --- |
| City centre | [The Outlet, Commercial Street](https://www.geograph.org.uk/photo/5822710)<br>[Former Westgate Hotel](https://www.geograph.org.uk/photo/3387663)<br>[Popadoms and Dixie's, High Street](https://www.geograph.org.uk/photo/4739964)<br>[Primark](https://www.geograph.org.uk/photo/3714529)<br>[Crazy Diamond, 11C High Street](https://www.geograph.org.uk/photo/6317754) |
| Riverfront | [Newport Riverfront](https://www.geograph.org.uk/photo/2726506)<br>[East bank of the Usk](https://www.geograph.org.uk/photo/5277656)<br>[Low tide on the Usk](https://www.geograph.org.uk/photo/5401306)<br>[Riverside Park](https://www.geograph.org.uk/photo/5712687)<br>[East Usk Road](https://www.geograph.org.uk/photo/4772265) |
| Stowhill | [Stow Park Court, Stow Hill](https://www.geograph.org.uk/photo/5820142)<br>[CHMT, 6 Gold Tops](https://www.geograph.org.uk/photo/1614179)<br>[Glenmore, Stow Hill](https://www.geograph.org.uk/photo/5403051)<br>[Rogue Fox, Clytha Park Road](https://www.geograph.org.uk/photo/5867652)<br>[York House, York Place](https://www.geograph.org.uk/photo/4746446) |
| Pill | [South Wales Locksmiths, Commercial Road](https://www.geograph.org.uk/photo/5594196)<br>[Clare Food Store](https://www.geograph.org.uk/photo/1791995)<br>[The Old Bakery](https://www.geograph.org.uk/photo/5860786)<br>[Polski Sklep](https://www.geograph.org.uk/photo/1597184)<br>[Nanu & Gugu, 118 Commercial Road](https://www.geograph.org.uk/photo/5842729) |
| Docks | [Mon Timber](https://www.geograph.org.uk/photo/4087063)<br>[Towards Alexandra Dock Junction](https://www.geograph.org.uk/photo/3736296)<br>[Ex-Alexandra Dock Railway](https://www.geograph.org.uk/photo/4566484)<br>[South-west from the Transporter Bridge](https://www.geograph.org.uk/photo/5214083)<br>[City Bridge from the Transporter Bridge](https://www.geograph.org.uk/photo/2985251) |
| Maindee | [Maindee Post Office, Chepstow Road](https://www.geograph.org.uk/photo/6167825)<br>[Pepino's](https://www.geograph.org.uk/photo/5782907)<br>[Maindee Fish Bar](https://www.geograph.org.uk/photo/5497655)<br>[Benny's and Ozzy's](https://www.geograph.org.uk/photo/1693112)<br>[Former Maindee Baths](https://www.geograph.org.uk/photo/1565497) |
| Ring road and M4 | [M4 flyover, junction 26](https://www.geograph.org.uk/photo/6735265)<br>[Malpas Road towards the M4](https://www.geograph.org.uk/photo/6358313)<br>[Malpas Road approaches junction 26](https://www.geograph.org.uk/photo/3312863)<br>[Tunnel warning sign](https://www.geograph.org.uk/photo/5505114)<br>[Brynglas Stores](https://www.geograph.org.uk/photo/8171669) |
| Spytty | [Sports Direct and Iceland](https://www.geograph.org.uk/photo/3602763)<br>[Spytty Road](https://www.geograph.org.uk/photo/2107629)<br>[Cineworld, Newport Retail Park](https://www.geograph.org.uk/photo/2794348)<br>[Seven Stiles Avenue](https://www.geograph.org.uk/photo/4800022)<br>[Lysaghts Park](https://www.geograph.org.uk/photo/1620988) |
| Steelworks | [Llanwern steelworks](https://www.geograph.org.uk/photo/3737035)<br>[Queensway Meadows, A4810](https://www.geograph.org.uk/photo/5259666)<br>[Queensway Meadows, A4810](https://www.geograph.org.uk/photo/5262104)<br>[Station Road, Llanwern](https://www.geograph.org.uk/photo/1797380)<br>[Photos tagged A4810](https://www.geograph.org.uk/tagged/road:A4810) |
| Caerleon | [Cross Street](https://www.geograph.org.uk/photo/8409337)<br>[High Street](https://www.geograph.org.uk/photo/8447850)<br>[Red Fort, 2 Cross Street](https://www.geograph.org.uk/photo/6221055)<br>[Salmon Cottage, 35 High Street](https://www.geograph.org.uk/photo/6184008)<br>[Olde Bull Inn](https://www.geograph.org.uk/photo/4862985) |
| Celtic Manor | [Celtic Manor Resort](https://www.geograph.org.uk/photo/1910593)<br>[The Resort Hotel](https://www.geograph.org.uk/photo/1910624)<br>[The Lodge](https://www.geograph.org.uk/photo/1910811)<br>[Coldra Roundabout](https://www.geograph.org.uk/photo/1592389)<br>[Celtic Manor Hotel](https://www.geograph.org.uk/photo/2026762) |
| Tredegar House and Duffryn | [Front of Tredegar House](https://schools.geograph.org.uk/photo/6627648)<br>[Spar, Bassaleg Road](https://www.geograph.org.uk/photo/1710750)<br>[Aneurin Bevan Court, Duffryn](https://www.geograph.org.uk/photo/5070038)<br>[Jamaica Grove](https://www.geograph.org.uk/photo/5068838)<br>[Up Gaer Park Drive](https://www.geograph.org.uk/photo/4940002) |
