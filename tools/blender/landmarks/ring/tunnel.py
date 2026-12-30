"""What is inside and in front of the Gridlock Tunnels: pale panels on the walls, two rows of lights over each carriageway, fans,
ways out, and the two portals. `src/world/roads/tunnel.ts` makes the concrete behind it, and these numbers follow that file."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from boards import signal  # noqa: E402
from portal import portal  # noqa: E402
from shared import DARK, INK, STEEL, Model, Road, build_levels, math, ribbon, steps, write  # noqa: E402

PANEL = "painted-metal #cfcdbf"
BAND = "painted-metal #2c5f86"
SEAM = "painted-metal #8e8d84"
TUBE = "light-tube #fff0d8"
GLOW = "light-sign #fff0d8"
GREEN = "light-sign #1f9a5b"
ORANGE = "painted-metal #d9641e"

SET_BACK, HEIGHT = 6.0, 5.6
WALL, PIER = 14.0, 2.6
"""From the middle of the road to its outer walls, and to the faces of the wall in the middle."""


def lining(m: Model, road: Road, a: float, b: float, solid: bool = False) -> None:
    if solid:
        return
    along = steps(a, b, 6 if m.near else 12 if not m.far else 40)
    for side in (-1, 1):
        for at, inwards in ((WALL, -1), (PIER, 1)):
            face = side * (at + inwards * 0.05)
            flip = (side * inwards) < 0
            for slot, low, high in ((DARK, 0.16, 0.5), (PANEL, 0.5, 2.75), (BAND, 2.75, 3.05), (PANEL, 3.05, 3.85)):
                line = [[road.beside(s, face, y) for y in (low, high)] for s in along]
                ribbon(m, slot, [row if flip else row[::-1] for row in line], closed=False)
            if m.near:
                for s in steps(a, b, 2.4):
                    edge = side * (at + inwards * 0.06)
                    line = [[road.beside(s + k, edge, y) for y in (0.5, 3.85)] for k in (-0.02, 0.02)]
                    ribbon(m, SEAM, [row if flip else row[::-1] for row in line], closed=False)


def fixture(m: Model, road: Road, s: float, right: float, long: float, lit: bool) -> None:
    (x, y, z), (tx, tz) = road.at(s)
    x, y, z = road.beside(s, right)
    with m.at(x, y, z, math.degrees(math.atan2(-tz, tx))):
        m.box(STEEL, -long / 2 - 0.05, long / 2 + 0.05, HEIGHT - 0.2, HEIGHT - 0.02, -0.17, 0.17, skip="t")
        m.box(TUBE if lit else GLOW, -long / 2, long / 2, HEIGHT - 0.23, HEIGHT - 0.19, -0.12, 0.12, skip="t")


def lights(m: Model, road: Road, a: float, b: float) -> None:
    for side in (-1, 1):
        s, i = a + 1, 0
        while s < b:
            edge = min(s - a, b - s)
            for right in (6.0, 10.2):
                if m.far:
                    if i % 3 == 0:
                        fixture(m, road, s, side * right, 3.0, False)
                else:
                    # Only the outer row carries lamps that light the road, and only some of them.
                    fixture(m, road, s, side * right, 0.7 if (lamp := right == 6.0 and i % 3 == 0) else 1.5, lamp)
            # Closer together near the ends, where eyes come in from the sun.
            s += 2.6 if edge < 28 else 4.2
            i += 1


def fans(m: Model, road: Road, a: float, b: float) -> None:
    if m.far:
        return
    for side in (-1, 1):
        for s in steps(a + 32, b - 32, 45):
            for off in (7.5, 8.7):
                x, y, z = road.beside(s, side * off)
                (_, (tx, tz)) = road.at(s)
                n = 12 if m.near else 6
                for r, long, slot in ((0.42, 1.5, "painted-metal #9da2a3"), (0.34, 1.53, DARK)):
                    m.rod(slot, [(x - tx * long, y + HEIGHT - 0.52, z - tz * long), (x + tx * long, y + HEIGHT - 0.52, z + tz * long)], r, n)


def ways_out(m: Model, road: Road, a: float, b: float) -> None:
    """Doors in the wall between the two tunnels, and telephones opposite."""
    if m.far:
        return
    for side in (-1, 1):
        for s in steps(a + 25, b - 25, 40):
            (_, (tx, tz)) = road.at(s)
            x, y, z = road.beside(s, side * (PIER + 0.06))
            # Looks away from the middle.
            turn = math.degrees(math.atan2(-tz * side, tx * side)) + (0 if side > 0 else 0)
            with m.at(x, y, z, turn):
                m.box(GREEN, -0.85, 0.85, 0.12, 2.75, 0, 0.03, skip="k")
                m.box("painted-metal #e6e7e2", -0.62, 0.62, 0.15, 2.45, 0.03, 0.06, skip="k")
                m.box(DARK, 0.4, 0.5, 1.1, 1.3, 0.06, 0.1, skip="k")
                m.box(GREEN, -0.75, 0.75, 2.9, 3.7, 0, 0.25)
                if m.near:
                    write(m, INK, "ALLANFA", 0.24, 0, 3.36, 0.28, 0.0, room=1.35, smooth=0)
                    write(m, INK, "EXIT", 0.24, 0, 3.02, 0.28, 0.0, room=1.35, smooth=0)
            x, y, z = road.beside(s + 12, side * (WALL - 0.06))
            with m.at(x, y, z, turn + 180):
                m.box(ORANGE, -0.45, 0.45, 0.9, 2.1, 0, 0.22, skip="k")
                if m.near:
                    write(m, INK, "SOS", 0.24, 0, 1.6, 0.25, 0.0, smooth=0)


def portals(m: Model, road: Road, solid: bool = False) -> None:
    for s, back in ((SET_BACK - 0.55, False), (road.length - SET_BACK + 0.55, True)):
        (x, y, z), (tx, tz) = road.at(s)
        # The front looks at the traffic on its way in.
        ax, az = (tx, tz) if back else (-tx, -tz)
        with m.at(x, y, z, math.degrees(math.atan2(ax, az))):
            portal(m, WALL - 0.02, PIER, HEIGHT - 0.12, 8.4, 24, ("TWNELAU TAGFA", "GRIDLOCK TUNNELS"), deep=0.35, solid=solid)
            if not solid:
                for lane in (-10.6, -6.3):
                    signal(m, lane, 5.72, 0.6, "50")
                for lane in (6.3, 10.6):
                    signal(m, lane, 5.72, 0.6, "x")


def shape(m: Model, road: Road) -> None:
    a, b = SET_BACK, road.length - SET_BACK
    lining(m, road, a, b)
    lights(m, road, a, b)
    fans(m, road, a, b)
    ways_out(m, road, a, b)
    portals(m, road)


def build(params: dict) -> None:
    road = Road("m4-tunnel", tuple(params["origin"]))
    build_levels(lambda m: shape(m, road), lambda m: portals(m, road, solid=True))
