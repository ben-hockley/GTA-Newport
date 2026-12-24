"""The boom of the Transporter Bridge: two lattice girders 236 m long, with a walkway of steel grating beside each."""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from frame import (  # noqa: E402
    BOOM_TOP, END, GIRDER, GRATE, RODS, SOFFIT, STEEL, STEEL_DARK, TOWER, WALK,
    Model, build_levels, card, net, rail_solid, railing, slab, strut,
)

BAY = 2.0
INNER, OUTER = 2.4, 3.72
"""The edges of each walkway, from the middle of the boom."""
CROSSINGS = [(-TOWER - 1.8, -TOWER + 1.8), (-2.0, 2.0), (TOWER - 1.8, TOWER + 1.8)]
"""Where one can walk from one side to the other, in x."""
LONG = 29.5
"""Long bars are made of pieces no longer than this, for light and shade along them."""


def doorway(x: float) -> bool:
    """Where the stairs of the towers come in."""
    return abs(abs(x) - TOWER) < 1.6


def pieces(x0: float, x1: float):
    n = max(1, math.ceil((x1 - x0) / LONG))
    return [(x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n) for i in range(n)]


def girder(m: Model, side: int) -> None:
    z = side * GIRDER
    bays = round(2 * END / BAY)
    for x0, x1 in pieces(-END, END):
        # The top is a hollow box, and the bottom a deep plate whose lower flange is the rail of the gondola's trolley.
        m.box(STEEL, x0, x1, BOOM_TOP - 0.36, BOOM_TOP, z - 0.2, z + 0.2, skip="lr")
        m.box(STEEL_DARK, x0, x1, SOFFIT, SOFFIT + 0.7, z - 0.05, z + 0.05, skip="lr")
        m.box(STEEL_DARK, x0, x1, SOFFIT, SOFFIT + 0.09, z - 0.3, z + 0.3, skip="lr")
        m.box(STEEL, x0, x1, SOFFIT + 0.64, SOFFIT + 0.72, z - 0.22, z + 0.22, skip="lr")
    low, high = SOFFIT + 0.7, BOOM_TOP - 0.36
    for i in range(bays + 1):
        x = -END + BAY * i
        if doorway(x):
            continue
        if m.near:
            # Two channels with lacing between them.
            for dx in (-0.13, 0.13):
                m.box(STEEL, x + dx - 0.035, x + dx + 0.035, low, high, z - 0.11, z + 0.11, skip="bt")
            for k in range(6):
                y0, y1 = low + 0.15 + k * 0.62, low + 0.15 + (k + 1) * 0.62
                a, b = (x - 0.12, x + 0.12) if k % 2 else (x + 0.12, x - 0.12)
                for dz in (-0.12, 0.12):
                    strut(m, STEEL, (a, y0, z + dz), (b, y1, z + dz), 0.05, 0.015)
            m.box(STEEL_DARK, x - 0.24, x + 0.24, low, low + 0.25, z - 0.24, z + 0.24, skip="b")
        else:
            strut(m, STEEL, (x, low, z), (x, high, z), 0.22, 0.3)
    for i in range(bays - 1):
        x0, x1 = -END + BAY * i, -END + BAY * (i + 2)
        if any(doorway(x0 + BAY * k * 0.5) for k in range(5)):
            continue
        if m.near:
            strut(m, RODS, (x0, low + 0.2, z - 0.06), (x1, high - 0.1, z - 0.06), 0.045)
            strut(m, RODS, (x0, high - 0.1, z + 0.06), (x1, low + 0.2, z + 0.06), 0.045)
        elif i % 2 == 0:
            strut(m, STEEL, (x0, low, z), (x1, high, z), 0.09, 0.06)
            strut(m, STEEL, (x0, high, z), (x1, low, z), 0.09, 0.06)
    for sx in (-1, 1):
        # A strong frame each side of the ways in.
        for dx in (-1.75, 1.75):
            x = sx * TOWER + dx
            m.box(STEEL, x - 0.15, x + 0.15, low, high, z - 0.18, z + 0.18, skip="bt")


def cross(m: Model) -> None:
    """What joins the girders."""
    bays = round(2 * END / BAY)
    for i in range(0, bays + 1, 1 if m.near else 2):
        x = -END + BAY * i
        m.box(STEEL_DARK, x - 0.08, x + 0.08, WALK - 0.42, WALK - 0.08, -GIRDER, GIRDER, skip="kf")
        if i % 2 == 0:
            m.box(STEEL, x - 0.07, x + 0.07, BOOM_TOP - 0.3, BOOM_TOP - 0.12, -GIRDER, GIRDER, skip="kf")
    for i in range(0, bays - 1, 2 if m.near else 4):
        step = BAY * (2 if m.near else 4)
        x0, x1 = -END + BAY * i, min(END, -END + BAY * i + step)
        for y in (BOOM_TOP - 0.2, WALK - 0.4):
            strut(m, STEEL, (x0, y, -GIRDER), (x1, y, GIRDER), 0.08, 0.05)
            strut(m, STEEL, (x0, y, GIRDER), (x1, y, -GIRDER), 0.08, 0.05)


def walkways(m: Model) -> None:
    for side in (-1, 1):
        z0, z1 = sorted((side * INNER, side * OUTER))
        for x0, x1 in pieces(-END + 0.3, END - 0.3):
            net(m, GRATE, [(x0, WALK, z1), (x1, WALK, z1), (x1, WALK, z0), (x0, WALK, z0)])
            for z in (z0, z1):
                strut(m, STEEL, (x0, WALK - 0.06, z), (x1, WALK - 0.06, z), 0.05, 0.14)
        for path in inner_rails(side):
            railing(m, STEEL, path, 1.1, BAY, 2)
        railing(m, STEEL, closed(side), 1.1, 1.2, 2)
    for x0, x1 in CROSSINGS:
        net(m, GRATE, [(x0, WALK, INNER), (x1, WALK, INNER), (x1, WALK, -INNER), (x0, WALK, -INNER)])
        for x in (x0, x1):
            strut(m, STEEL, (x, WALK - 0.1, -INNER), (x, WALK - 0.1, INNER), 0.08, 0.2)
            railing(m, STEEL, [(x, WALK, -INNER), (x, WALK, INNER)], 1.1, 1.6, 2)
    for side in (-1, 1):
        railing(m, STEEL, [(side * (END - 0.3), WALK, -GIRDER), (side * (END - 0.3), WALK, GIRDER)], 1.1, 1.6, 2)
    # The ropes that pull the trolley, and the wheels that carry them.
    for z in (-0.5, 0.5):
        for x0, x1 in pieces(-TOWER, TOWER + 12):
            strut(m, STEEL_DARK, (x0, WALK + 0.35, z), (x1, WALK + 0.35, z), 0.045)
    if m.near:
        for i in range(-24, 25):
            x = i * 4.0
            for z in (-0.5, 0.5):
                m.rod(STEEL_DARK, [(x, WALK + 0.2, z - 0.06), (x, WALK + 0.2, z + 0.06)], 0.16, 8)
            m.box(STEEL_DARK, x - 0.05, x + 0.05, WALK - 0.1, WALK + 0.1, -0.7, 0.7)
    # Small lamps under the top girders.
    for x in range(-108, 109, 24):
        for side in (-1, 1):
            z = side * 3.62
            m.box("light-lantern", x + 0.88, x + 1.12, BOOM_TOP - 0.62, BOOM_TOP - 0.46, z - 0.09, z + 0.09)


def closed(side: int):
    """Across the doorway of the tower whose stair is on the other side."""
    x, z = side * TOWER, side * GIRDER
    return [(x - 1.7, WALK, z), (x + 1.7, WALK, z)]


def inner_rails(side: int):
    z = side * INNER
    stops = [-END + 0.3, *(x for pair in CROSSINGS for x in pair), END - 0.3]
    return [[(a, WALK, z), (b, WALK, z)] for a, b in zip(stops[::2], stops[1::2])]


def far_boom(m: Model) -> None:
    for x0, x1 in pieces(-END, END):
        bays = ((x0 + END) / BAY / 2, (x1 + END) / BAY / 2)
        for side in (-1, 1):
            z = side * GIRDER
            card(m, 2, [(x0, SOFFIT, z), (x1, SOFFIT, z), (x1, BOOM_TOP, z), (x0, BOOM_TOP, z)], bays, True)
        for y, pattern in ((WALK - 0.2, 3), (BOOM_TOP - 0.2, 3)):
            card(m, pattern, [(x0, y, GIRDER), (x1, y, GIRDER), (x1, y, -GIRDER), (x0, y, -GIRDER)], bays, True)
    for x in range(-108, 109, 24):
        m.box("light-lantern", x + 0.8, x + 1.2, BOOM_TOP - 0.7, BOOM_TOP - 0.4, -3.8, 3.8, skip="t")


def boom(m: Model) -> None:
    if m.far:
        far_boom(m)
        return
    for side in (-1, 1):
        girder(m, side)
    cross(m)
    walkways(m)


def solid(m: Model) -> None:
    for side in (-1, 1):
        slab(m, "solid", -END + 0.3, END - 0.3, *sorted((side * (INNER - 0.05), side * GIRDER)), WALK, 0.3)
        z = side * GIRDER
        stops = [-END, -TOWER - 1.6, -TOWER + 1.6, TOWER - 1.6, TOWER + 1.6, END]
        for x0, x1 in zip(stops[::2], stops[1::2]):
            m.box("solid", x0, x1, SOFFIT, BOOM_TOP, z - 0.18, z + 0.18)
        for a, b in zip(stops[1::2], stops[2::2]):
            m.box("solid", a, b, WALK + 2.6, BOOM_TOP, z - 0.18, z + 0.18)
            m.box("solid", a, b, SOFFIT, WALK, z - 0.18, z + 0.18)
        for path in [*inner_rails(side), closed(side)]:
            rail_solid(m, path)
    for x0, x1 in CROSSINGS:
        slab(m, "solid", x0, x1, -INNER, INNER, WALK, 0.3)
        for x in (x0, x1):
            rail_solid(m, [(x, WALK, -INNER), (x, WALK, INNER)])
    for side in (-1, 1):
        x = side * (END - 0.3)
        rail_solid(m, [(x, WALK, -GIRDER), (x, WALK, GIRDER)])


def build(_params: dict) -> None:
    build_levels(boom, solid, levels=3, seed=1906)
