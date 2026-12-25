"""The Riverfront theatre and arts centre (2004): two leaning blocks of pale panels with a glass foyer between them, under a
white canopy that rises towards the river.

The front looks towards +z, up the river to Newport Bridge. The water is to the left. y 0 is the floor of the foyer.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from common import DARK, FELT, Model, build_levels, grid, math, rect, slab  # noqa: E402

PANEL = "steel-cladding #d6e2e8"
JOINT = "painted-metal #8f9a9f"
PLINTH = "blue-brick #45474c"
CANOPY = "painted-metal #dfe1df"
SOFFIT = "render #cfd1cd"
MAROON = "painted-metal #7a2338"
LOUVRE = "painted-metal #6f787c"
PAVE = "paving-granite"
SIGN = "painted-metal #2a2d30"
FOOT = -2.0

# Outlines as (x, z), at the foot and at the top. Walls lean, and no two run quite alike.
RIVER = [(-17.5, -4.0), (-5.0, 1.5), (-5.0, -46.0), (-17.5, -46.0)]
RIVER_TOP = [(-20.0, -1.5), (-5.0, 4.5), (-5.0, -46.0), (-19.0, -46.0)]
RIVER_LOW, RIVER_HIGH = 4.6, [15.0, 17.2, 13.6, 12.6]
TOWN = [(6.5, -9.0), (17.0, -3.5), (17.0, -58.0), (6.5, -58.0)]
TOWN_TOP = [(6.5, -8.2), (18.4, -2.0), (17.6, -58.0), (6.5, -58.0)]
TOWN_HIGH = [10.6, 12.6, 11.4, 11.0]


def face(m: Model, slot: str, low, high, y0: float, tops, i: int, wide: float = 2.4, tall: float = 1.35) -> None:
    """One wall of a block that leans, with the joints of its panels."""
    j = (i + 1) % len(low)
    a, b, c, d = (*low[i],), (*low[j],), (*high[j],), (*high[i],)
    corners = [(a[0], y0, a[1]), (b[0], y0, b[1]), (c[0], tops[j], c[1]), (d[0], tops[i], d[1])]
    m.add(slot, corners, [(0, 1, 2, 3)])
    if m.far:
        return

    def at(s: float, t: float, out: float):
        p = [corners[0][k] + (corners[1][k] - corners[0][k]) * s for k in range(3)]
        q = [corners[3][k] + (corners[2][k] - corners[3][k]) * s for k in range(3)]
        n = (-(b[1] - a[1]), b[0] - a[0])
        size = math.hypot(*n)
        return (p[0] + (q[0] - p[0]) * t + n[0] / size * out, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t + n[1] / size * out)

    length = math.hypot(b[0] - a[0], b[1] - a[1])
    columns, rows = max(1, round(length / wide)), max(1, round((max(tops[i], tops[j]) - y0) / tall))
    w = 0.028
    for k in range(columns + 1):
        s, e = k / columns, w / length
        m.add(JOINT, [at(s - e, 0, 0.012), at(s + e, 0, 0.012), at(s + e, 1, 0.012), at(s - e, 1, 0.012)], [(0, 1, 2, 3)])
    for k in range(rows + 1):
        t, e = k / rows, w / (tops[i] - y0)
        m.add(JOINT, [at(0, t - e, 0.014), at(1, t - e, 0.014), at(1, t + e, 0.014), at(0, t + e, 0.014)], [(0, 1, 2, 3)])


def block(m: Model, low, high, y0: float, tops) -> None:
    for i in range(4):
        face(m, PANEL, low, high, y0, tops, i)
    m.add(FELT, [(x, y, z) for (x, z), y in zip(high, tops)], [(0, 1, 2, 3)])


def river(m: Model) -> None:
    block(m, RIVER, RIVER_TOP, RIVER_LOW, RIVER_HIGH)
    # The underside of the block hangs over a dark foot with the bar's windows.
    m.add(SOFFIT, [(x, RIVER_LOW, z) for x, z in RIVER], [(3, 2, 1, 0)])
    m.prism(PLINTH, [(-13.8, -8.0), (-5.0, -4.0), (-5.0, -46.0), (-13.8, -46.0)], FOOT, RIVER_LOW, top=False)
    with m.at(-13.82, 0, -27.0, -90):
        for i in range(6):
            x = -14.5 + i * 5.8
            m.glass("shop", x - 2.4, x + 2.4, 0.3, 3.4, 0.03, 0)
            grid(m, DARK, x - 2.4, x + 2.4, 0.3, 3.4, 1.6, 3.1, 0.03)
    # A great window round the corner of the block, over the river.
    for a, b, wide in (((-18.55, -8.6), (-18.55, -3.75), 1.2), ((-18.5, -3.55), (-13.2, -1.2), 1.3)):
        dx, dz = b[0] - a[0], b[1] - a[1]
        with m.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, math.degrees(math.atan2(-dz, dx))):
            half = math.hypot(dx, dz) / 2
            m.box(DARK, -half - 0.1, half + 0.1, 7.0, 10.8, -0.6, 0.12, skip="k")
            m.glass("office", -half, half, 7.15, 10.65, 0.14, 6.4)
            grid(m, DARK, -half, half, 7.15, 10.65, wide, 3.5, 0.14, 0.09, 0.08)
    with m.at(-19.2, 0, -32, -90):
        m.box(LOUVRE, -4.5, -0.5, 9.4, 10.7, -0.5, 0.42, skip="k")
        if m.near:
            for k in range(7):
                m.box(DARK, -4.4, -0.6, 9.48 + k * 0.18, 9.54 + k * 0.18, 0.4, 0.45, skip="k")


def town(m: Model) -> None:
    block(m, TOWN, TOWN_TOP, 0.35, TOWN_HIGH)
    m.prism(PLINTH, [(x + (0.05 if x > 10 else 0), z) for x, z in TOWN], FOOT, 0.36, top=False)
    # The name, in Welsh and English, on the wall beside the doors.
    a, b = TOWN[0], TOWN[1]
    with m.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, math.degrees(math.atan2(a[1] - b[1], b[0] - a[0]))):
        if not m.far:
            for words, size, x, y in (("riverfront", 1.0, 0.4, 5.6), ("glan yr afon", 0.86, 0.9, 4.2)):
                m.text(SIGN, words, size, x, y, 0.75, 0.08)
            m.box(SIGN, -4.0, 4.6, 7.0, 7.06, 0.8, 0.86)
    # A maroon box pushed out of the side, and slots of windows towards Kingsway.
    with m.at(17.35, 0, -30.5, 90):
        m.box(MAROON, 14.5, 21.0, 5.0, 8.4, -0.5, 1.5, skip="k")
        m.glass("office", 15.0, 20.5, 5.5, 7.9, 1.53, 5.0)
        for x, y, w, h in ((8, 8.8, 5, 0.9), (0, 8.8, 5, 0.9), (-9, 6.0, 4, 1.2), (-17, 6.0, 4, 1.2), (4, 2.2, 1.4, 1.4), (-2, 2.2, 1.4, 1.4)):
            m.box(DARK, x - w / 2 - 0.08, x + w / 2 + 0.08, y - 0.08, y + h + 0.08, -0.2, 0.62, skip="k")
            m.glass("office", x - w / 2, x + w / 2, y, y + h, 0.64, y - 1)
        # The dock for scenery.
        m.box(LOUVRE, -26, -21, 0.1, 4.8, -0.2, 0.3, skip="kb")


def foyer(m: Model) -> None:
    """Glass between the blocks, and the stage behind it."""
    a, b = (-5.0, -3.0), (6.5, -8.6)
    dx, dz = b[0] - a[0], b[1] - a[1]
    with m.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, math.degrees(math.atan2(-dz, dx))):
        half = math.hypot(dx, dz) / 2
        m.glass("shop", -half, half, 0.05, 4.9, 0, 0)
        m.glass("office", -half, half, 5.0, 10.4, 0, 5.2)
        grid(m, DARK, -half, half, 0.05, 10.4, 1.6, 2.6, 0.01, 0.07, 0.12)
        for x in (-2.4, 0.8):
            m.box(DARK, x - 1.0, x + 1.0, 0.0, 2.5, 0, 0.35, skip="kb")
            m.glass("shop", x - 0.9, x + 0.9, 0.1, 2.35, 0.37, 0)
        m.box(PLINTH, -half, half, FOOT, 0.05, -0.4, 0.2, skip="k")
    # The fly tower and the auditorium.
    m.box(PANEL, -5.0, 6.5, 8.0, 15.4, -46, -26, skip="b")
    m.box(FELT, -5.0, 6.5, 9.8, 10.4, -58, -3, skip="b")
    m.box(PLINTH, -17.5, 17.0, FOOT, 6.8, -61, -45.9, skip="b")
    m.box(PANEL, -17.5, 6.5, 6.8, 9.6, -60.8, -45.9, skip="b")
    if not m.far:
        with m.at(0, 0, -61, 180):
            for x in (-12, -4, 6):
                m.box(LOUVRE, x - 1.6, x + 1.6, -0.3, 3.0, 0, 0.08, skip="kb")
    # The canopy: a thin wing on three slim columns.
    slab(m, CANOPY, [(-8.5, -5.0), (-7.0, 7.5), (15.5, 3.6), (8.5, -9.5)], [10.9, 11.9, 8.2, 8.6], 0.42)
    slab(m, SOFFIT, [(-6.2, 6.7), (14.4, 3.1), (8.0, -8.6), (-7.6, -4.4)], [11.77, 8.12, 8.55, 10.82], 0.04)
    # Violet lamps under it, which the foyer is known for at night. `landmarks.json` gives their light its colour.
    for x in (-4.5, 0.5, 5.5):
        for z in (-3.4, 2.4):
            y = 10.95 - 0.15 * (x + 7)
            m.box("light-tube #9a78ff", x - 0.5, x + 0.5, y - 0.08, y, z - 0.08, z + 0.08)
    for x, z, y in ((-2.2, 4.0, 10.9), (4.6, 2.4, 9.8), (10.6, 1.0, 8.7)):
        m.turned(LOUVRE, [(0.17, -0.6), (0.17, y)], 12 if m.near else 6, x, z)
    if not m.far:
        for x, z, y in ((-3.5, 0.5, 11.1), (1.5, -1.0, 10.3), (6.5, -2.4, 9.4)):
            m.box("light-tube", x - 0.35, x + 0.35, y - 0.12, y - 0.06, z - 0.35, z + 0.35, skip="t")


def shape(m: Model) -> None:
    river(m)
    town(m)
    foyer(m)
    # The terrace in front, with two steps down.
    for k, out in enumerate((8.0, 8.5, 9.0)):
        m.prism(PAVE, [(-16.5, -8), (-14.5, out - 1), (14.5, out - 3), (17.0, -3.5)], -0.9, 0.02 - k * 0.15)
    for x in (-10, -6, -2, 2, 6, 10):
        if not m.far:
            m.turned(LOUVRE, [(0.06, -0.8), (0.06, 0.75), (0, 0.78)], 8 if m.near else 5, x, 9.6 - x * 0.07)


def solid(m: Model) -> None:
    for low, high, y0, tops in ((RIVER, RIVER_TOP, RIVER_LOW, RIVER_HIGH), (TOWN, TOWN_TOP, FOOT, TOWN_HIGH)):
        points = [(x, y0, z) for x, z in low] + [(x, y, z) for (x, z), y in zip(high, tops)]
        m.add("solid", points, [(3, 2, 1, 0), (4, 5, 6, 7), *((i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4) for i in range(4))])
    m.prism("solid", [(-13.8, -8.0), (-5.0, -4.0), (-5.0, -46.0), (-13.8, -46.0)], FOOT, RIVER_LOW)
    m.prism("solid", [(-5.0, -3.0), (6.5, -8.6), (6.5, -46.0), (-5.0, -46.0)], FOOT, 10.4)
    m.box("solid", -17.5, 17.0, FOOT, 9.6, -61, -45.9, skip="b")
    m.box("solid", -5.0, 6.5, 8.0, 15.4, -46, -26, skip="b")
    slab(m, "solid", [(-8.5, -5.0), (-7.0, 7.5), (15.5, 3.6), (8.5, -9.5)], [10.9, 11.9, 8.2, 8.6], 0.42)
    for x, z, y in ((-2.2, 4.0, 10.9), (4.6, 2.4, 9.8), (10.6, 1.0, 8.7)):
        m.box("solid", x - 0.17, x + 0.17, -0.6, y, z - 0.17, z + 0.17, skip="bt")
    for k, out in enumerate((8.0, 8.5, 9.0)):
        m.prism("solid", [(-16.5, -8), (-14.5, out - 1), (14.5, out - 3), (17.0, -3.5)], -0.9, 0.02 - k * 0.15)


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=44)
