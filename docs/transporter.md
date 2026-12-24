# The Transporter Bridge

`src/world/landmarks/transporter/` puts it into the game: two towers, the boom, a gondola that carries cars and people, both landings and the visitor centre. Sizes and sources are in [reference/transporter.md](reference/transporter.md).

## Using it

- **Cross.** Walk or drive on when the gates are open, and wait. The gondola leaves 35 seconds after it lands, or 9 seconds after the player gets on, and takes a little over a minute. The bell rings before the gates close and when it lands. Gates wait while anybody stands between them.
- **Call it.** Press E at the post with the bell on either landing. It runs by itself from 05:30 to 23:00, and at other times only when somebody rings or uses the desk.
- **Drive it.** The desk on the north footway sends it off, stops it on the way and lets it go on. Left alone, it goes on after 45 seconds.
- **Climb.** A stair goes up the south-west and the north-east leg, 51 m to the walkway. One can walk from bank to bank. Gusts shake the steel, more in bad weather. On the west bank a footbridge joins the second landing of the stair to the terrace of the visitor centre.

## How it is made

| File | What it does |
| --- | --- |
| `transporter.system.ts` | Puts everything together |
| `frame.ts` | Sizes and places. The models have the same numbers in `frame.py`, and a test compares them |
| `crossing.ts` | The timetable, movement and gates of the gondola, without graphics or physics |
| `gondola-body.ts` | What is solid on the gondola, and the gates |
| `piece.ts`, `load.ts` | One model with its levels of detail and shadow |
| `lattice.ts` | Netting, bars and grating close up, and whole lattices from far away |
| `cables.ts`, `lines.ts` | Where each cable and rope runs, and how they are drawn |
| `looks.ts` | Materials, and the floodlight on the steel at night |

The models come from `tools/blender/landmarks/transporter/`. After a change run `npm run assets -- transporter-tower`, or `-boom`, `-gondola`, `-gate`, `-west` or `-east`. All of them share one zero: the middle of the bridge at sea level, (158, 0, 1225) in the world. The east tower is the west one turned half round.

`node tools/districts/transporter.ts` writes the planting and fences around it.

## Thin steel without flicker

- A line is never drawn thinner than a pixel. It gets see-through instead. All cables and ropes are two draw calls.
- Nets, bars and gratings are flat sheets. The shader works out which share of each pixel the pattern covers, and draws the sheet as see-through as that.
- From about 170 m the towers and the boom are flat sheets too, with a picture of the lattice whose smaller copies are averages. Beyond 250 m it is drawn a little denser than it is, so that haze does not swallow it.

All of these are drawn after the river (`AFTER_WATER`), which would paint over them.

## For other systems

- The gondola is a kinematic rigid body with `userData.surface`. It gets no new position while it lies at a bank, so that things on it can come to rest.
- Traffic (#30) and pedestrians (#31) do not use it yet. `Crossing` tells `bank`, `docked`, `leaving` and `gate`. Both need a way to reach it that is not an import, such as an event or a component, which is a contract change.
- Vehicles hold themselves still against the world and not against what they stand on, so cars slide on the moving gondola, as far as the gates, until [issue #125](https://github.com/ben-hockley/GTA-Newport/issues/125) is done.
