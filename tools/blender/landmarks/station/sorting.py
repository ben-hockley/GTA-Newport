"""The former sorting office on Mill Street (1969): four storeys of windows between concrete bands, on columns, and a dark brick
tower at its side. It stands empty behind an orange hoarding.

The front looks towards +z, to the street, and its wall stands at z = 0. y 0 is the street in front of the middle.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from line import CONCRETE, DARK, SIGN, STEEL, Model, build_levels, light, pierced, rect  # noqa: E402

BRICK = "red-brick-old #45362f"
BAND = "concrete-cast #8a857a"
PAINT = "painted-metal #c6cac8"
BLUE = "painted-metal #58747a"
HOARDING = "painted-metal #c9561c"
ROOF = "roofing-felt"

X0, X1 = -14.0, 14.0
DEEP = 13.0
FLOORS = [3.9, 7.4, 10.9, 14.4]
TOP = 17.4
TOWER = (14.0, 25.0, -12.0, 1.2)
"""x from and to, z from and to."""
HIGH = 21.6


def ribbons(m: Model, x0: float, x1: float) -> None:
    """One side of the main block, with its windows in long rows."""
    bays = max(1, round((x1 - x0) / 3.5))
    wide = (x1 - x0) / bays
    rows = [(y + 0.95, y + (2.95 if y < 14 else 2.3)) for y in FLOORS]
    edges = [3.4, *(v for row in rows for v in row), TOP]
    for low, high in zip(edges[::2], edges[1::2]):
        m.box(BAND, x0, x1, low, high, -0.3, 0, skip="klr")
        if m.near:
            for i in range(1, round((x1 - x0) / 1.75)):
                x = x0 + 1.75 * i
                m.box(DARK, x - 0.012, x + 0.012, low, high, -0.01, 0.006, skip="kbt")
    for low, high in rows:
        for i in range(bays):
            a, b = x0 + wide * i, x0 + wide * (i + 1)
            m.glass("office", a, b, low, high, -0.02 if m.far else -0.24, low - 0.95)
            if m.far:
                continue
            m.box(BAND, a - 0.12, a + 0.12, low, high, -0.3, -0.05, skip="kbt")
            m.box(PAINT, a, b, high - 0.72, high - 0.64, -0.26, -0.14, skip="klr")
            if m.near:
                for k in (1, 2, 3):
                    x = a + wide * k / 4
                    m.box(PAINT, x - 0.03, x + 0.03, low, high, -0.26, -0.15, skip="kbt")
                m.box(BLUE, a, b, low, low + 0.5, -0.25, -0.2, skip="klrb")
    m.box(DARK, x0, x1, TOP, TOP + 0.45, -0.3, 0.12, skip="k")


def tower(m: Model, foot: float) -> None:
    x0, x1, z0, z1 = TOWER
    for turn, half, x, z, columns in ((0, (x1 - x0) / 2, (x0 + x1) / 2, z1, 3), (90, (z1 - z0) / 2, x1, (z0 + z1) / 2, 3), (180, (x1 - x0) / 2, (x0 + x1) / 2, z0, 3), (-90, (z1 - z0) / 2, x0, (z0 + z1) / 2, 0)):
        with m.at(x, 0, z, turn):
            holes = [rect(-half + half * 2 * (i + 0.5) / columns - 0.85, -half + half * 2 * (i + 0.5) / columns + 0.85, y + 1.0, y + 2.05) for y in (0.6, 4.0, 7.1, 10.2, 13.3, 16.4) for i in range(columns)]
            pierced(m, BRICK, BRICK, rect(-half, half, foot, HIGH), holes, 0.18)
            for hole in holes:
                light(m, "office", hole, PAINT, 0.14, hole[0][1] - 1, (0.5,))
                if not m.far:
                    m.box(CONCRETE, hole[0][0] - 0.06, hole[1][0] + 0.06, hole[0][1] - 0.1, hole[0][1], -0.1, 0.05, skip="k")
            m.box(PAINT, -half - 0.05, half + 0.05, HIGH, HIGH + 0.3, -0.3, 0.08, skip="k")
    m.box(ROOF, x0 + 0.2, x1 - 0.2, HIGH - 0.1, HIGH, z0 + 0.2, z1 - 0.2, skip="blrfk")
    m.box(BAND, x0 + 2.5, x1 - 2.5, HIGH, HIGH + 2.4, z0 + 3, z1 - 3, skip="b")


def hoarding(m: Model, path, foot: float, solid: bool) -> None:
    """Orange sheets on posts along the street."""
    if solid:
        for a, b in zip(path, path[1:]):
            m.sweep("solid", [(a[0], 0, a[1]), (b[0], 0, b[1])], [(-0.06, foot), (0.06, foot), (0.06, 2.6), (-0.06, 2.6)])
        return
    m.sweep(HOARDING, [(x, 0, z) for x, z in path], [(-0.03, foot), (0.03, foot), (0.03, 2.55), (-0.03, 2.55)])
    m.sweep(STEEL, [(x, 2.55, z) for x, z in path], [(-0.05, 0), (0.05, 0), (0.05, 0.06), (-0.05, 0.06)])
    if not m.near:
        return
    for a, b in zip(path, path[1:]):
        long = ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) ** 0.5
        for i in range(round(long / 0.3)):
            x, z = (a[k] + (b[k] - a[k]) * (i + 0.5) / round(long / 0.3) for k in (0, 1))
            m.box(HOARDING, x - 0.05, x + 0.05, foot, 2.52, z - 0.05, z + 0.05, skip="bt")


def sorting(m: Model, params: dict, solid: bool = False) -> None:
    foot = params["foot"]
    x0, x1, z0, z1 = TOWER
    path = [(X0 - 0.4, -DEEP + 0.5), (X0 - 0.4, 1.0), (x0 - 0.1, 1.0)]
    if solid:
        m.box("solid", X0, X1, foot, TOP + 0.4, -DEEP, 0)
        m.box("solid", x0, x1, foot, HIGH + 0.3, z0, z1)
        hoarding(m, path, foot, True)
        return
    ribbons(m, X0, X1)
    with m.at(0, 0, -DEEP, 180):
        ribbons(m, X0, X1)
    with m.at(X0, 0, -DEEP / 2, -90):
        ribbons(m, -DEEP / 2, DEEP / 2)
    # Under it: columns, and a wall further back.
    m.box(BAND, X0, X1, 3.2, 3.45, -DEEP, 0, skip="t")
    m.box(BRICK, X0 + 2.6, X1, foot, 3.2, -DEEP + 0.3, -3.4, skip="tb")
    for i in range(8):
        for z in (-0.5, -DEEP + 0.5):
            x = X0 + 0.5 + (X1 - X0 - 1) * i / 8
            m.box(BAND, x - 0.24, x + 0.24, foot, 3.2, z - 0.24, z + 0.24, skip="tb")
    m.box(ROOF, X0 + 0.2, X1, TOP + 0.1, TOP + 0.2, -DEEP + 0.2, -0.2, skip="blrfk")
    m.box(PAINT, -6, 5, TOP, TOP + 2.6, -9.5, -4, skip="b")
    tower(m, foot)
    hoarding(m, path, foot, False)
    if m.far:
        return
    # Doors at the foot of the tower, boarded up.
    m.box(DARK, x0 + 3.2, x0 + 6.0, -0.3, 2.7, z1 - 0.1, z1 + 0.06, skip="k")
    m.box(BAND, x0 + 2.6, x0 + 6.6, 2.9, 3.15, z1 - 0.1, z1 + 1.3)
    with m.at(4, 0, 1.06):
        m.box(PAINT, -1.7, 1.7, 0.85, 2.15, 0, 0.05, skip="k")
        m.text("painted-metal #1f2f63", "AR WERTH", 0.27, 0, 1.7, 0.05, 0.01)
        m.text("painted-metal #1f2f63", "FOR SALE", 0.27, 0, 1.27, 0.05, 0.01)
        m.text("painted-metal #1f2f63", "Kestrel & Pugh", 0.15, 0, 1.0, 0.05, 0.01)
    m.text(SIGN, "SWYDDFA DDIDOLI", 0.4, (x0 + x1) / 2, HIGH - 1.0, z1, 0.05)


def build(params: dict) -> None:
    build_levels(lambda m: sorting(m, params), lambda m: sorting(m, params, True), seed=37)
