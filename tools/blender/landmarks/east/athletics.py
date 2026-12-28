"""Newport Stadium at Spytty. y 0 is the ground, the long sides run along z and the west is at -x.

`part` is "ground", the red running track, the pitch and the lines; "grandstand", the seated west stand; "terrace", the
covered standing terrace that supporters called the Shed; "mast", a floodlight; or "fence", 24 m of the brown concrete fence.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from shared import *  # noqa: E402, F403
from stadium import AMBER, GREY, STEP, floodlight, hoardings, tier  # noqa: E402

RED = "concrete-ground #a04b38"
GRASS = ("concrete-ground #4d6c32", "concrete-ground #58793a")
LINE = "painted-metal #dfe3da"
BROWN = ("concrete-cast #8a5a42", "concrete-cast #7f523d", "concrete-cast #94634a")
HALF, R, WIDE = 42.2, 36.5, 9.8


def loop(r: float, count: int) -> list[Point]:
    points = []
    for side in (1, -1):
        for i in range(count + 1):
            a = math.pi * i / count
            points.append((side * r * math.cos(a), side * (HALF + r * math.sin(a))))
    return points


def band(m: Model, slot: str, r0: float, r1: float, y: float, count: int) -> None:
    a, b = loop(r0, count), loop(r1, count)
    n = len(a)
    for i in range(n):
        j = (i + 1) % n
        facing(m, slot, [(a[i][0], y, a[i][1]), (a[j][0], y, a[j][1]), (b[j][0], y, b[j][1]), (b[i][0], y, b[i][1])], (0, 1, 0))


def box_line(m: Model, x0: float, x1: float, z0: float, z1: float, y: float = 0.03, w: float = 0.06) -> None:
    for a, b, c, d in ((x0, x1, z0 - w, z0 + w), (x0, x1, z1 - w, z1 + w), (x0 - w, x0 + w, z0, z1), (x1 - w, x1 + w, z0, z1)):
        flat(m, LINE, [(a, c), (b, c), (b, d), (a, d)], y)


def ground(m: Model) -> None:
    count = 20 if m.near else 10 if not m.far else 5
    band(m, RED, R, R + WIDE, 0.02, count)
    flat(m, RED, [(R + WIDE, -HALF), (R + WIDE + 1.3, -HALF), (R + WIDE + 1.3, HALF), (R + WIDE, HALF)], 0.018)
    # The D at each end is part of the field.
    flat(m, GRASS[0], loop(R, count), 0.012)
    stripes = 14 if not m.far else 0
    for i in range(1, stripes, 2):
        z0, z1 = -52 + 104 * i / stripes, -52 + 104 * (i + 1) / stripes
        flat(m, GRASS[1], [(-34, z0), (34, z0), (34, z1), (-34, z1)], 0.018)
    if m.far:
        return
    for k in range(9 if m.near else 2):
        r = R + 0.02 + k * (1.22 if m.near else WIDE - 0.1)
        band(m, LINE, r, r + 0.06, 0.03, count)
    for x in (-R - WIDE, ):
        flat(m, LINE, [(x, 38), (x + WIDE, 38), (x + WIDE, 38.1), (x, 38.1)], 0.032)
    box_line(m, -33, 33, -50, 50)
    flat(m, LINE, [(-33, -0.06), (33, -0.06), (33, 0.06), (-33, 0.06)], 0.03)
    for s in (-1, 1):
        box_line(m, -20, 20, *sorted((s * 50, s * 33.5)))
        box_line(m, -9, 9, *sorted((s * 50, s * 44.5)))
        for x in (-3.66, 3.66):
            m.box(WHITE, x - 0.06, x + 0.06, 0, 2.44, s * 50 - 0.06, s * 50 + 0.06, skip="b")
            m.bar(WHITE, (x, 2.44, s * 50), (x, 0, s * 52.2), 0.05)
        m.box(WHITE, -3.72, 3.72, 2.38, 2.5, s * 50 - 0.06, s * 50 + 0.06)
        if m.near:
            for i in range(9):
                x = -3.66 + 7.32 * i / 8
                m.bar(WHITE, (x, 2.44, s * 50), (x, 0.02, s * 52.2), 0.012, caps=False)
            for i in range(1, 5):
                m.bar(WHITE, (-3.66, 2.44 - 0.5 * i, s * (50 + 0.45 * i)), (3.66, 2.44 - 0.5 * i, s * (50 + 0.45 * i)), 0.012, caps=False)
    ring = ellipse(9.15, 9.15, 32)
    for a, b in zip(ring, [*ring[1:], ring[0]]):
        flat(m, LINE, [a, b, (b[0] * 0.987, b[1] * 0.987), (a[0] * 0.987, a[1] * 0.987)], 0.03)
    # The long jump, with its sand, and the cage for the hammer.
    flat(m, RED, [(-35.2, -20), (-34, -20), (-34, 26), (-35.2, 26)], 0.024)
    flat(m, "concrete-ground #b59a68", [(-36, 26), (-33.2, 26), (-33.2, 34), (-36, 34)], 0.026)
    for i in range(7):
        a = math.radians(-20 + 220 * i / 6)
        x, z = 22 + 3.6 * math.cos(a), 60 + 3.6 * math.sin(a)
        m.box(STEEL, x - 0.06, x + 0.06, 0, 5.2, z - 0.06, z + 0.06, skip="b")
    # Hurdles left out on the back straight.
    for i in range(6):
        for x in (40.6, 41.8, 43.0):
            z = -30 + i * 9
            m.box(WHITE, x - 0.55, x + 0.55, 0.98, 1.05, z - 0.02, z + 0.02)
            for s in (-0.52, 0.52):
                m.box(DARK, x + s - 0.02, x + s + 0.02, 0, 0.98, z - 0.02, z + 0.02, skip="b")


def grandstand(m: Model) -> None:
    """Seats for 1,100 below a roof that leans out over them. The pitch is towards +x."""
    long = 86.0
    z0, z1 = -long / 2, long / 2
    m.box("concrete-block #a8a294", -13.5, -13.1, FOOT, 7.4, z0, z1, skip="b")
    m.box(CONCRETE, -0.2, 0.1, FOOT, 1.5, z0, z1, skip="b")
    gaps = ((-29.2, -28), (-10.2, -9), (9, 10.2), (28, 29.2))
    tier(m, 0, 1.4, 1, 0, long, 14, 0.8, 0.4, gaps)
    for z, s in ((z0, -1), (z1, 1)):
        facing(m, "concrete-block #a8a294", [(0, FOOT, z), (0, 1.5, z), (-11.2, 7.0, z), (-13.1, 7.0, z), (-13.1, FOOT, z)], (0, 0, s))
    # The roof.
    front, back = (3.0, 11.6), (-14.2, 8.6)
    for (xa, ya), (xb, yb), way in ((front, back, 1), (back, front, -1)):
        lift = 0.4 if way > 0 else 0.0
        facing(m, "steel-cladding #2f3f5c" if way > 0 else "steel-cladding #c9ccca", [(xa, ya + lift, z0 - 1), (xb, yb + lift, z0 - 1), (xb, yb + lift, z1 + 1), (xa, ya + lift, z1 + 1)], (0, way, 0))
    m.box(AMBER, 2.9, 3.05, 11.2, 12.2, z0 - 1, z1 + 1)
    count = 9 if not m.far else 3
    for i in range(count):
        z = z0 + 0.6 + (long - 1.2) * i / (count - 1)
        m.box(STEEL, -12.9, -12.5, 5, 8.9, z - 0.2, z + 0.2)
        m.bar(STEEL, (-12.7, 8.7, z), (2.8, 11.45, z), 0.2, 0.45)
        m.bar(STEEL, (-7.6, 5.4, z), (-4.4, 10.0, z), 0.18)
    if m.far:
        return
    with m.at(3.05, 0, 0, 90):
        m.text(WHITE, "STADIWM CASNEWYDD   NEWPORT STADIUM", 0.75, 0, 11.35, 0, 0.03)
    with m.at(-13.5, 0, 0, -90):
        # Doors and small windows towards the road.
        for i in range(12):
            x = z0 + 5 + (long - 10) * i / 11
            if i % 3 == 1:
                m.box("painted-metal #2f3f5c", x - 1.1, x + 1.1, -0.2, 2.4, 0, 0.06, skip="kb")
            else:
                m.glass("office", x - 1.3, x + 1.3, 1.3, 2.3, 0.02, 0.2)
        m.box("painted-metal #2f3f5c", z0, z1, 3.4, 4.0, 0, 0.05, skip="k")
        ribs(m, "concrete-block #a8a294", z0, z1, 4.2, 7.4, 0, 2.6, 0.1)
    for a, b in (((0.05, 1.5, z0), (0.05, 1.5, -1.5)), ((0.05, 1.5, 1.5), (0.05, 1.5, z1))):
        handrail(m, a, b, WHITE, 0.95)
    for z in (0,):
        # The steps down to the track.
        for k in range(7):
            m.box(STEP, 0.1 + k * 0.3, 0.4 + k * 0.3, FOOT, 1.4 - k * 0.2, z - 1.4, z + 1.4, skip="b")


def terrace(m: Model) -> None:
    """Standing below a low tin roof. The pitch is towards +x."""
    long = 70.0
    z0, z1 = -long / 2, long / 2
    tier(m, 0, 0.0, 1, 0, long, 9, 0.7, 0.24, (), seated=False)
    m.box("corrugated-steel #3e5f55", -6.6, -6.45, FOOT, 5.0, z0, z1, skip="b")
    for z, s in ((z0, -1), (z1, 1)):
        for side in (s, -s):
            facing(m, "corrugated-steel #3e5f55", [(-0.5, FOOT, z), (-0.5, 4.2, z), (-6.45, 5.0, z), (-6.45, FOOT, z)], (0, 0, side))
    for way in (1, -1):
        y = 0.12 if way > 0 else 0
        facing(m, "corrugated-steel #56736a" if way > 0 else "corrugated-steel #7f8785", [(1.2, 4.0 + y, z0 - 0.4), (-7, 5.1 + y, z0 - 0.4), (-7, 5.1 + y, z1 + 0.4), (1.2, 4.0 + y, z1 + 0.4)], (0, way, 0))
    m.box(AMBER, 1.15, 1.25, 3.75, 4.25, z0 - 0.4, z1 + 0.4)
    if m.far:
        return
    for i in range(11):
        z = z0 + 0.5 + (long - 1) * i / 10
        m.box(STEEL, -0.6, -0.45, 0, 4.2, z - 0.07, z + 0.07, skip="b")
    for i in range(12):
        z, k = z0 + 5 + i * 5.4, 2 + 3 * (i % 2)
        x, y = -0.7 * k - 0.35, 0.24 * (k + 1)
        m.bar(AMBER, (x, y + 1.05, z - 1.6), (x, y + 1.05, z + 1.6), 0.07)
        for dz in (-1.5, 1.5):
            m.box(AMBER, x - 0.03, x + 0.03, y, y + 1.05, z + dz - 0.03, z + dz + 0.03, skip="b")
    hoardings(m, (1.0, z1), (1.0, z0), 2)


def mast(m: Model) -> None:
    lattice(m, STEEL, 0.9, 0.35, -0.6, 24, 12, 0.12)
    floodlight(m, 0, 24, 0, 0.3, 1, 0)


def fence(m: Model) -> None:
    """Rust-brown concrete boards between posts, one of the first things one sees of the ground from Spytty Road."""
    bays, wide = 12, 2.0
    for i in range(bays):
        x = -12 + i * wide
        if m.far:
            if i == 0:
                m.box(BROWN[0], -12, 12, FOOT + 0.6, 1.95, -0.04, 0.04, skip="b")
            continue
        for k in range(6 if m.near else 1):
            y0, y1 = (k * 0.32, k * 0.32 + 0.31) if m.near else (0, 1.92)
            m.box(BROWN[(i * 5 + k * 3) % 3], x + 0.06, x + wide - 0.06, y0 - (0.6 if k == 0 else 0), y1, -0.03, 0.03, skip="blr")
    for i in range(bays + 1 if not m.far else 0):
        x = -12 + i * wide
        m.box(BROWN[1], x - 0.08, x + 0.08, -0.6, 2.05, -0.08, 0.08, skip="b")


def solid(m: Model, part: str) -> None:
    if part == "ground":
        flat(m, "solid", loop(R + WIDE, 12), 0.02)
        for s in (-1, 1):
            for x in (-3.66, 3.66):
                m.box("solid", x - 0.08, x + 0.08, 0, 2.5, s * 50 - 0.08, s * 50 + 0.08, skip="b")
    elif part == "grandstand":
        z0, z1 = -43, 43
        m.box("solid", -13.5, -13.1, FOOT, 8.6, z0, z1, skip="b")
        for z, s in ((z0, 1), (z1, 1)):
            for side in (s, -s):
                facing(m, "solid", [(0, FOOT, z), (0, 1.5, z), (-11.2, 7.0, z), (-13.1, 7.0, z), (-13.1, FOOT, z)], (0, 0, side))
        facing(m, "solid", [(0.1, 1.45, z0), (0.1, 1.45, z1), (-11.2, 7.1, z1), (-11.2, 7.1, z0)], (0, 1, 0))
        flat(m, "solid", [(-11.2, z0), (-13.1, z0), (-13.1, z1), (-11.2, z1)], 7.1)
        facing(m, "solid", [(0.1, FOOT, z0), (0.1, FOOT, z1), (0.1, 1.45, z1), (0.1, 1.45, z0)], (1, 0, 0))
        facing(m, "solid", [(0.1, 1.45, -1.4), (0.1, 1.45, 1.4), (2.4, -0.1, 1.4), (2.4, -0.1, -1.4)], (0, 1, 0))
        for way in (1, -1):
            y = 0.4 if way > 0 else 0
            facing(m, "solid", [(3.0, 11.6 + y, z0 - 1), (-14.2, 8.6 + y, z0 - 1), (-14.2, 8.6 + y, z1 + 1), (3.0, 11.6 + y, z1 + 1)], (0, way, 0))
    elif part == "terrace":
        z0, z1 = -35, 35
        facing(m, "solid", [(0.1, 0.05, z0), (0.1, 0.05, z1), (-6.45, 2.2, z1), (-6.45, 2.2, z0)], (0, 1, 0))
        m.box("solid", -6.6, -6.45, FOOT, 5.0, z0, z1, skip="b")
        for z in (z0, z1):
            for side in (1, -1):
                facing(m, "solid", [(-0.5, FOOT, z), (-0.5, 4.2, z), (-6.45, 5.0, z), (-6.45, FOOT, z)], (0, 0, side))
        for way in (1, -1):
            y = 0.12 if way > 0 else 0
            facing(m, "solid", [(1.2, 4.0 + y, z0 - 0.4), (-7, 5.1 + y, z0 - 0.4), (-7, 5.1 + y, z1 + 0.4), (1.2, 4.0 + y, z1 + 0.4)], (0, way, 0))
    elif part == "mast":
        m.box("solid", -0.9, 0.9, -0.6, 4, -0.9, 0.9, skip="b")
        m.box("solid", -0.5, 0.5, 4, 24, -0.5, 0.5, skip="b")
    else:
        m.box("solid", -12.05, 12.05, -0.6, 1.95, -0.07, 0.07, skip="b")


PARTS = {"ground": ground, "grandstand": grandstand, "terrace": terrace, "mast": mast, "fence": fence}


def build(params: dict) -> None:
    part = params["part"]
    build_levels(PARTS[part], lambda m: solid(m, part), 3, seed=91)
