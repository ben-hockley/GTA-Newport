"""Maindee Pools on Victoria Avenue (1938): a plain turquoise front of three floors with blue doors, a lower wing with a round
corner to its right, and the long hall of the baths behind. White walls and blue iron gates close the yard in front.

The front looks towards +z and y 0 is its doorstep. The street falls to the right by `params["fall"]` metres per metre.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from shared import Model, build_levels, light, math, pierced, rect, spread  # noqa: E402

WALL = "render #78b2b4"
LEDGE = "render #8cc3c3"
BACK = "render #a9b9b3"
BLUE = "painted-metal #2747a0"
WHITE = "painted-metal #e4e5e0"
SIGN = "painted-metal #d9cdb8"
LETTERS = "painted-metal #26262a"
YARD = "render #d8dad4"
IRON = "painted-metal #3f6b94"
FELT = "roofing-felt"
DARK = "painted-metal #1f2933"

FOOT = -4.0
LEFT, MID, RIGHT = -12.0, -2.4, 12.0
TALL, LOW = 9.9, 7.5
YARD_DEEP = 5.6
HALL = -27.0
"""Where the baths end. The real hall is twice as long."""


def pane(m: Model, x0, x1, y0, y1, z, across: int, up: int) -> None:
    """A white metal window."""
    with m.at(0, 0, z):
        light(m, "office", rect(x0, x1, y0, y1), WHITE, 0.16, bars=[i / across for i in range(1, across)], rails=[i / up for i in range(1, up)])
        if not m.far:
            m.box(LEDGE, x0 - 0.12, x1 + 0.12, y0 - 0.16, y0 - 0.03, -0.05, 0.14, skip="k")


def entrance(m: Model) -> None:
    xs = [LEFT + 2.1, LEFT + 4.75, LEFT + 7.4]
    high = [rect(x - 0.95, x + 0.95, 7.75, 8.55) for x in xs]
    pierced(m, WALL, LEDGE, rect(LEFT, MID, FOOT, TALL), high, 0.18)
    for x in xs:
        pane(m, x - 0.95, x + 0.95, 7.75, 8.55, 0, 2, 1)
        # Blue boards above, and doors below the canopy.
        m.box(BLUE, x - 1.12, x + 1.12, 3.1, 5.0, 0, 0.06, skip="k")
        m.box(BLUE, x - 1.05, x + 1.05, 0.05, 2.5, 0, 0.05, skip="k")
        if m.near:
            for dx in (-0.55, 0, 0.55):
                m.box(DARK, x + dx - 0.012, x + dx + 0.012, 0.05, 2.5, 0.05, 0.065, skip="k")
                m.box(DARK, x + dx - 0.012, x + dx + 0.012, 3.1, 5.0, 0.06, 0.07, skip="k")
            for dx in (-0.12, 0.12):
                m.box(WHITE, x + dx - 0.02, x + dx + 0.02, 0.95, 1.35, 0.05, 0.12)
    if not m.far:
        # Slim ribs run up between the bays.
        for x in ((xs[0] + xs[1]) / 2, (xs[1] + xs[2]) / 2):
            for dx in (-0.14, 0.14):
                m.box(LEDGE, x + dx - 0.07, x + dx + 0.07, 5.75, 9.0, 0, 0.12, skip="k")
        for x in (LEFT + 0.75, (xs[0] + xs[1]) / 2, (xs[1] + xs[2]) / 2, xs[2] + 1.35):
            m.box(LEDGE, x - 0.16, x + 0.16, FOOT, 5.1, 0, 0.16, skip="kb")
    m.box(WALL, LEFT + 0.4, MID - 0.5, 2.62, 2.84, 0, 1.0, skip="k")
    m.box("light-tube", LEFT + 2.5, LEFT + 7, 2.58, 2.62, 0.45, 0.6)
    m.box(SIGN, LEFT + 1.2, MID - 1.0, 5.1, 5.72, 0.05, 0.24, skip="k")
    if not m.far:
        m.text(LETTERS, "MAINDEE POOLS", 0.34, (LEFT + MID) / 2 + 0.2, 5.24, 0.24, 0.02)
    m.box(LEDGE, LEFT - 0.08, MID + 0.08, TALL, TALL + 0.2, -0.5, 0.1)
    # Sides and back.
    m.box(WALL, LEFT, MID, FOOT, TALL, -8.5, -0.02, skip="fb")
    m.box(YARD, LEFT, MID, FOOT, 0.0, 0, 1.6, skip="kb")
    m.box(YARD, LEFT, MID, FOOT, -0.17, 1.6, 2.0, skip="kb")
    m.box(YARD, LEFT, MID, FOOT, -0.34, 2.0, 2.4, skip="kb")


def wing(m: Model) -> None:
    """Two floors, whose left end curves forward out of the tall block."""
    r, out = 2.5, 1.5
    steps = 10 if m.near else 5 if not m.far else 3
    curve = [(MID + r - r * math.cos(math.pi / 2 * i / steps), out - r + r * math.sin(math.pi / 2 * i / steps)) for i in range(steps + 1)]
    plan = [(MID, -8.5), *curve, (RIGHT, out), (RIGHT, -8.5)]
    m.prism(WALL, plan, FOOT, LOW)
    m.prism(LEDGE, [(x + (-0.05 if x < 0 else 0.08), z + (0.08 if z > -8 else 0)) for x, z in plan], LOW, LOW + 0.18, bottom=True)
    for y in (0.75, 4.55):
        # The windows go round the corner.
        for (ax, az), (bx, bz) in list(zip(curve, curve[1:]))[steps // 3 :]:
            nx, nz = (az - bz), (bx - ax)
            size = math.hypot(nx, nz)
            nx, nz = nx / size * 0.04, nz / size * 0.04
            nx = -abs(nx)
            m.add("glass-office", [(ax + nx, y, az + nz), (bx + nx, y, bz + nz), (bx + nx, y + 1.75, bz + nz), (ax + nx, y + 1.75, az + nz)], [(0, 1, 2, 3)])
            if not m.far:
                for h in (y, y + 0.44, y + 0.88, y + 1.31, y + 1.75):
                    m.bar(WHITE, (ax + nx, h, az + nz), (bx + nx, h, bz + nz), 0.06, caps=False)
                m.box(WHITE, bx + nx - 0.03, bx + nx + 0.03, y, y + 1.75, bz + nz - 0.03, bz + nz + 0.03, skip="tb")
        with m.at(0, 0, out + 0.18):
            pane(m, MID + r, MID + r + 1.2, y, y + 1.75, 0, 2, 4)
            for x in (3.9, 7.1, 10.3):
                pane(m, x - 0.55, x + 0.55, y, y + 1.75, 0, 1, 4)
        if not m.far:
            m.box(WHITE, MID + r, MID + r + 1.2, y - 0.03, y + 1.78, out + 0.005, out + 0.02, skip="k")
    with m.at(RIGHT, 0, (out - 8.5) / 2, 90):
        for y in (0.75, 4.55):
            for x in (-3.1, 0, 3.1):
                pane(m, x - 0.55, x + 0.55, y, y + 1.75, 0.18, 1, 4)
    if m.near:
        for x in (1.9, 11.4):
            m.box(WHITE, x - 0.05, x + 0.05, FOOT, LOW - 0.2, out, out + 0.1, skip="kb")


def baths(m: Model) -> None:
    """Seven ribs carry a round roof over the water."""
    x0, x1, top, crown = LEFT + 1, RIGHT - 1, 6.6, 9.4
    m.box(BACK, x0, x1, FOOT, top, HALL, -8.4, skip="fbt")
    n = 14 if m.near else 8 if not m.far else 4
    arch = [(x0 + (x1 - x0) * i / n, top + (crown - top) * math.sin(math.pi * i / n) ** 0.75 if 0 < i < n else top) for i in range(n + 1)]
    m.loft(FELT, [arch[::-1]] * 2, [HALL, -8.4], caps=False)
    m.add(BACK, [(x, y, HALL) for x, y in arch], [tuple(range(n, -1, -1))])
    m.add(BACK, [(x, y, -8.4) for x, y in arch], [tuple(range(n + 1))])
    if m.far:
        return
    for z in [HALL - (i + 0.5) * HALL * 0.68 / 7 for i in range(7)]:
        m.sweep(LEDGE, [(x, y + 0.06, z) for x, y in arch], [(-0.2, -0.06), (0.2, -0.06), (0.2, 0.12), (-0.2, 0.12)], up=(0, 1, 0))
        for turn, x in ((90, x1), (-90, x0)):
            with m.at(x, 0, z + 1.2, turn):
                m.box(WHITE, -0.7, 0.7, 4.2, 5.8, 0, 0.05, skip="k")
                m.glass("office", -0.62, 0.62, 4.28, 5.72, 0.06)


def yard(m: Model, fall: float) -> None:
    """The wall steps down with the street."""
    z = YARD_DEEP
    pieces = [(LEFT, -9.9, False), (-9.9, -7.5, True), (-7.5, -6.6, False), (-6.6, -4.2, True), (-4.2, -3.3, False), (-3.3, -0.9, True), (-0.9, 3.4, False), (3.4, 7.7, False), (7.7, RIGHT, False)]
    for x0, x1, gate in pieces:
        ground = -fall * (x0 + x1) / 2 - 0.4
        if gate:
            leaves(m, x0, x1, ground, z)
            continue
        m.box(YARD, x0, x1, FOOT, ground + 0.95, z - 0.14, z + 0.14, skip="b")
        m.box(YARD, x0 - 0.03, x1 + 0.03, ground + 0.95, ground + 1.03, z - 0.19, z + 0.19)
        if x1 - x0 > 1.5 and not m.far:
            scrolls(m, x0, x1, ground + 1.03, z)
    for x in (LEFT, RIGHT):
        ground = -fall * x - 0.4
        m.box(YARD, x - 0.12, x + 0.12, FOOT, ground + 1.0, 1.6, z, skip="b")


def scrolls(m: Model, x0: float, x1: float, y: float, z: float) -> None:
    for h in (0.12, 0.6):
        m.box(IRON, x0, x1, y + h, y + h + 0.045, z - 0.02, z + 0.02)
    count = max(1, round((x1 - x0) / 1.45))
    for x in spread(count, x1 - x0):
        x += (x0 + x1) / 2
        if m.near:
            # A wave that ends in a curl.
            path = [(x - 0.6 + 1.2 * i / 10, y + 0.36 + 0.2 * math.sin(math.tau * i / 10), z) for i in range(11)]
            m.rod(IRON, path, 0.02, 4)
            for s in (-1, 1):
                m.rod(IRON, [(x + s * 0.6 + 0.12 * math.cos(math.tau * i / 8), y + 0.36 + 0.12 * math.sin(math.tau * i / 8), z) for i in range(8)], 0.018, 4, up=(0, 0, 1), closed=True)
        m.box(IRON, x - 0.72, x - 0.68, y, y + 0.68, z - 0.02, z + 0.02)


def leaves(m: Model, x0: float, x1: float, y: float, z: float) -> None:
    """A pair of gates that stand open, pushed back into the yard."""
    for x in (x0, x1):
        m.box(IRON, x - 0.05, x + 0.05, FOOT, y + 1.8, z - 0.05, z + 0.05, skip="b")
        inward = 1 if x == x0 else -1
        a, b = (x, z), (x + inward * 0.22, z - 1.15)
        for h in (0.12, 1.0, 1.55):
            m.bar(IRON, (a[0], y + h, a[1]), (b[0], y + h, b[1]), 0.045)
        if m.far:
            continue
        for i in range(1, 9 if m.near else 4):
            t = i / (8 if m.near else 3)
            px, pz = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
            m.box(IRON, px - 0.014, px + 0.014, y + 0.12, y + 1.55, pz - 0.014, pz + 0.014, skip="tb")


def shape(m: Model, fall: float) -> None:
    entrance(m)
    wing(m)
    baths(m)
    yard(m, fall)
    m.box(YARD, MID - 0.9, MID + 0.1, TALL, TALL + 1.2, -4, -3.2)


def solid(m: Model, fall: float) -> None:
    m.box("solid", LEFT, MID, FOOT, TALL + 0.2, -8.5, 0, skip="b")
    m.box("solid", MID, RIGHT, FOOT, LOW + 0.18, -8.5, 1.5, skip="b")
    m.box("solid", LEFT + 1, RIGHT - 1, FOOT, 8.6, HALL, -8.4, skip="b")
    m.box("solid", LEFT, MID, FOOT, 0, 0, 1.6, skip="b")
    m.box("solid", LEFT, MID, FOOT, -0.17, 1.6, 2.0, skip="b")
    m.box("solid", LEFT, MID, FOOT, -0.34, 2.0, 2.4, skip="b")
    z = YARD_DEEP
    for x0, x1 in ((LEFT, -9.9), (-7.5, -6.6), (-4.2, -3.3), (-0.9, 3.4), (3.4, 7.7), (7.7, RIGHT)):
        ground = -fall * (x0 + x1) / 2 - 0.4
        m.box("solid", x0, x1, FOOT, ground + (1.7 if x1 - x0 > 1.5 else 1.03), z - 0.14, z + 0.14, skip="b")
    for x in (LEFT, RIGHT):
        m.box("solid", x - 0.12, x + 0.12, FOOT, -fall * x + 0.6, 1.6, z, skip="b")


def build(params: dict) -> None:
    build_levels(lambda m: shape(m, params["fall"]), lambda m: solid(m, params["fall"]), seed=38)
