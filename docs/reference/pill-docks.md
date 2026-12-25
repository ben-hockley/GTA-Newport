# Pill and Alexandra Docks: sizes and references

What the models of issue #45 are based on. [centre.md](centre.md) explains "measured", "estimated" and †. The photographs show real shops and people. Take shapes, materials and proportions from them, and invent the names.

Pill is a real community with a long memory: dock families from many countries, its own carnival, its own library. It is drawn with affection. Its shops, pubs and people are invented.

## Alexandra Docks

| What | Real | In the game |
| --- | --- | --- |
| South Lock | 305 by 30 m, opened on 14 July 1914 | 112 by 16 m |
| Water | Two docks, joined by the Junction Cut | One basin of 200 by 80 m with a north arm. [water.md](../water.md) has its levels |
| Bridge over the Junction Cut | A swing bridge, 152 ft (46 m) long | Shorter, and it crosses the lock |
| Pump house | Red brick with blind arches and a white-edged roof. Its chimney of 187 ft is gone | 36 m long, without the chimney |
| No. 3 and No. 5 Transit Sheds | Two brick sheds beside the quay | Shortened. The numbers on their gables are our own touch |
| Edges | Iron posts with two rows of chain | Same, with bollards between |

Around them: a scrap yard, timber yards, silos banded in red and white, and two wind turbines at the south end. The ships, their owners and the firms on the containers are invented.

References: [historic buildings survey of the docks, 2016](https://www.llyw.cymru/sites/default/files/publications/2024-03/m4-corridor-around-newport-environmental-statement-appendix-8.5-newport-docks-historic-built.pdf) · [OpenStreetMap](https://www.openstreetmap.org/#map=15/51.5600/-2.9900), for what stands where

## Waterloo Hotel

Opposite the dock gate, on the corner of Alexandra Road. Built in 1904.

- Three storeys of bright red brick and terracotta over a ground floor of glazed yellow brick with green bands. White cornice with teeth, slate roof, tall panelled chimneys.
- A clock tower with many sides grows out of the corner at the first floor. It carries clock faces, an open lantern of terracotta and a dome like an onion, with a lead finial.
- Canted bays with lead roofs on the first floor, an arched porch on Alexandra Road, a cream fascia, and a white end wall with painted letters.
- Sizes are estimated: 17 by 15 m, 23 m to the top of the tower.

References: [Cadw listing 18182](https://cadwpublic-api.azurewebsites.net/reports/listedbuilding/FullReport?id=18182) · [photographs](https://britishlistedbuildings.co.uk/300018182-waterloo-hotel-ph-pillgwenlly/photos)

## St Michael's Church

Clarence Street, 1887. In the game it stands on Courtybella Terrace.

- Brown Pennant rubble with cream dressings, a long slate nave with green ventilators, aisles, and a corner tower with pinnacles and a small spire. The real one is 120 ft (36.6 m) high, the game's 32 m.
- The real church is about 44 by 38 m with its hall (measured on the map). The game's is 30 by 19 m.

References: [Cadw listing 18175](https://cadwpublic-api.azurewebsites.net/reports/listedbuilding/FullReport?id=18175) · [photographs](https://britishlistedbuildings.co.uk/300018175-catholic-church-of-st-michael-pillgwenlly/photos)

## Smaller landmarks

| Building | What makes it itself | References | In the game |
| --- | --- | --- | --- |
| Old Pill Library, Temple Street | Red brick and Bath stone, three storeys, front of 10.4 m, a stone bay in the middle under a carved pediment, "Knowledge is Power" | [Wikipedia](https://en.wikipedia.org/wiki/Pillgwenlly_Library) | The community hub, on Capel Crescent |
| Masonic Hall, Lower Dock Street and Ruperra Street | Cream and sage stucco, a rounded corner with a tall arched window and a compass, roundels | [Cadw 3028](https://cadwpublic-api.azurewebsites.net/reports/listedbuilding/FullReport?id=3028) | On that corner |
| Baltic Oil Works, Usk Way | Three storeys of dark rubble, five windows by three, words painted on black bands | [Cadw 18173](https://cadwpublic-api.azurewebsites.net/reports/listedbuilding/FullReport?id=18173) | On Usk Way, further south |
| Conveniences at the foot of Commercial Road, now a tiny theatre | Red brick and cream render, a round window in the gable, arched side doors under "GENTLEMEN" | [Cadw 18177](https://cadwpublic-api.azurewebsites.net/reports/listedbuilding/FullReport?id=18177) | The top of Alexandra Road |
| Jamia Mosque, 183-186 Commercial Road | Orange brick, tall round-headed windows between cream strips, a green dome with a gold finial and crescent, one slim cream minaret, a brick wall with railings. About 20 by 21 m (measured on the map) | [two photographs of the street front](https://seearoundbritain.com/venues/jamia-mosque-opening-hours-vary-free-entry) · [dome and side, 2006](https://www.alamy.com/jamia-mosque-in-newport-south-wales-uk-image9980242.html) | On Commercial Road. The back, the door and the inside of the yard are not in the photographs, so they are plain |
| Murals | Pill has several, made with the people who live there | | One original picture, copied from none of them |

## How the two areas are laid out

- **Pill:** shops along Commercial Road, and terraces on every street off it. The map has only the main streets, so the back streets (Ruskin, Portland, Temple, Clarence, Alma and others) are `zones` and `terraces` in `data/districts/pill/plan.json`. Zones called `lane-…` are the back lanes, `cut-…` the ways through to a road and `street-…` the back streets. `tests/world/districts/pill.test.ts` checks that a van fits through all of them and that they join up.
- **Alexandra Docks:** the A48 runs along the north, with a gate in the middle. The palisade fence has four gaps as wide as a car besides the gate, and the dock road also comes in from the west. North quay: sheds, two cranes and the red coaster. South quay: scrap, timber and the blue ship. East: containers, a ramp and the silos.
- Three guards walk the docks' beats, by the gate and on both quays. They warn trespassers and then call the police: `data/districts/docks/premises.json` and [pedestrians.md](../pedestrians.md#guards).
