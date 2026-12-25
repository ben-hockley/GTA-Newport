"""St Patrick's on Cromwell Road (Cyril Bates, 1963): orange brick, a wide gable with one tall window of concrete bars set deep in
it, a porch with three pointed openings and a square tower with an open lantern and a copper cross.

The front looks towards +z. y 0 is the ground.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from shared import Model, Opening, build_levels, front, math, pierced, rect, spread  # noqa: E402

BRICK = "red-brick #90624c"
PALE = "render #dcd7c8"
BARS = "render #cfc9b8"
TILE = "clay-roof #7d4433"
COPPER = "painted-metal #78a893"
FRAME = "painted-metal #dfe0dc"
DARK = "painted-metal #30332f"
IRON = "painted-metal #2b2d2e"
FELT = "roofing-felt"
FOOT = -1.4
HALF, EAVES, RIDGE = 7.2, 7.2, 13.4
LONG = -30.0
TX, TZ, T = 10.0, -2.6, 2.35
TOWER = 18.4


def big_window(m: Model) -> list:
    return [(-3.1, 4.0), (3.1, 4.0), (3.1, 7.4), (0, 10.9), (-3.1, 7.4)]


def west(m: Model) -> None:
    """The gable. Its window stands back in a tall recess."""
    deep = 1.0
    recess = [(-3.7, 0.0), (3.7, 0.0), (3.7, 7.7), (0, 11.9), (-3.7, 7.7)]
    pierced(m, BRICK, BRICK, [(-HALF, FOOT), (HALF, FOOT), (HALF, EAVES), (0, RIDGE), (-HALF, EAVES)], [recess], deep)
    z = -deep if not m.far else 0.02
    hole = big_window(m)
    if m.far:
        m.add("glass-office", [(x, y, 0.05) for x, y in hole], [tuple(range(5))], [[(x, y) for x, y in hole]])
    else:
        m.panel(BRICK, recess, [hole], z)
        m.add("glass-office", [(x, y, z - 0.12) for x, y in hole], [tuple(range(5))], [[(x, y - 3) for x, y in hole]])
        # Upright bars, and short ones between them at staggered heights.
        count = 9 if m.near else 5
        for i in range(count):
            x = -3.1 + 6.2 * i / (count - 1)
            top = 7.4 + 3.5 * (1 - abs(x) / 3.1)
            m.box(BARS, x - 0.07, x + 0.07, 4.0, top, z - 0.12, z + 0.1, skip="kb")
            if m.near and i < count - 1:
                x1 = x + 6.2 / (count - 1)
                limit = 7.4 + 3.5 * (1 - max(abs(x), abs(x1)) / 3.1)
                y = 4.55 + (i % 3) * 0.32
                while y < limit:
                    m.box(BARS, x + 0.07, x1 - 0.07, y - 0.05, y + 0.05, z - 0.12, z + 0.06, skip="klr")
                    y += 0.95
        m.frame(PALE, hole, 0.16, z - 0.05, z + 0.14)
    # Pale boards under the roof's edge.
    for s in (-1, 1):
        m.sweep(PALE, [(s * (HALF + 0.55), EAVES - 0.55, 0.35), (0, RIDGE + 0.02, 0.35)], [(-0.5, -0.17), (0.5, -0.17), (0.5, 0.17), (-0.5, 0.17)])


def porch(m: Model) -> None:
    w, deep, top = 4.3, 1.9, 3.35
    m.box(PALE, -w, w, top, top + 0.32, -1.0, deep + 0.3)
    m.box(PALE, -w, w, FOOT, 0.12, -1.0, deep, skip="kb")
    m.box(PALE, -w, w, FOOT, -0.05, deep, deep + 0.4, skip="kb")
    m.box(DARK, -3.7, 3.7, 0.12, top, -1.02, -0.92, skip="kb")
    if m.far:
        return
    m.glass("office", -3.4, 3.4, 0.5, 2.7, -0.9, 0.1)
    # Three openings with pointed heads.
    for i in range(3):
        x = (i - 1) * 2.6
        for s in (-1, 1):
            m.box(PALE, x + s * 1.12 - 0.09, x + s * 1.12 + 0.09, 0.12, 2.2, deep - 0.2, deep, skip="b")
            m.bar(PALE, (x + s * 1.12, 2.15, deep - 0.1), (x + s * 0.35, top + 0.05, deep - 0.1), 0.18, 0.18)
        if m.near:
            for k in range(7):
                gx = x - 0.9 + k * 0.3
                m.box(IRON, gx - 0.012, gx + 0.012, 0.15, 2.1, deep - 0.12, deep - 0.1, skip="tb")
            for h in (0.3, 1.15, 2.05):
                m.box(IRON, x - 1.02, x + 1.02, h - 0.02, h + 0.02, deep - 0.13, deep - 0.09)


def nave(m: Model) -> None:
    for s in (-1, 1):
        roof = [(s * (HALF + 0.6), EAVES - 0.62, 0.6), (s * (HALF + 0.6), EAVES - 0.62, LONG - 0.4), (0, RIDGE + 0.14, LONG - 0.4), (0, RIDGE + 0.14, 0.6)]
        m.add(TILE, roof, [(0, 1, 2, 3), (3, 2, 1, 0)])
        with m.at(s * HALF, 0, LONG / 2, 90 * s):
            half = -LONG / 2
            holes = [Opening(x, 4.6, 3.6, 1.9, "office", 2, lights=5, bar=0.5, head="none") for x in spread(5, 2 * half - 4)]
            front(m, BRICK, BARS, FRAME, rect(-half, half, FOOT, EAVES), holes, 0.2, 0.0)
        # A lower aisle with a flat roof.
        if s > 0:
            m.box(BRICK, HALF, HALF + 3.4, FOOT, 3.6, -19, TZ - T, skip="bl")
            m.box(FELT, HALF, HALF + 3.5, 3.6, 3.75, -19, TZ - T, skip="b")
            # The transept.
            m.box(BRICK, HALF, HALF + 5.2, FOOT, 7.0, -27, -19, skip="blt")
            points = [(HALF + 5.2, 7.0, -19), (HALF + 5.2, 7.0, -27), (HALF + 5.2, 10.4, -23)]
            m.add(BRICK, points, [(0, 1, 2)])
            for z, order in ((-19 + 0.4, (0, 1, 2, 3)), (-27 - 0.4, (3, 2, 1, 0))):
                m.add(TILE, [(HALF + 5.5, 6.7, z), (0, 6.7, z), (0, 10.5, -23), (HALF + 5.5, 10.5, -23)], [order, order[::-1]])
            with m.at(HALF + 5.2, 0, -23, 90):
                tall = [(-1.6, 1.2), (1.6, 1.2), (1.6, 6.2), (0, 8.4), (-1.6, 6.2)]
                m.add("glass-office", [(x, y, 0.03) for x, y in tall], [tuple(range(5))], [[(x, y) for x, y in tall]])
                if not m.far:
                    m.frame(PALE, tall, 0.14, 0, 0.12)
                    for x in (-0.8, 0, 0.8):
                        m.box(BARS, x - 0.06, x + 0.06, 1.2, 8.3 - abs(x) * 1.35, 0.03, 0.12, skip="kb")
                    for y in (2.6, 4.0, 5.4):
                        m.box(BARS, -1.6, 1.6, y - 0.06, y + 0.06, 0.03, 0.11, skip="klr")
    with m.at(0, 0, LONG, 180):
        m.panel(BRICK, [(-HALF, FOOT), (HALF, FOOT), (HALF, EAVES), (0, RIDGE), (-HALF, EAVES)])


def tower(m: Model) -> None:
    m.box(BRICK, TX - T, TX + T, FOOT, TOWER, TZ - T, TZ + T, skip="b")
    m.box(PALE, TX - T - 0.12, TX + T + 0.12, TOWER, TOWER + 0.25, TZ - T - 0.12, TZ + T + 0.12)
    for turn in (0, 90, 180, 270):
        with m.at(TX, 0, TZ, turn):
            with m.at(0, 0, T):
                for y0, y1, w in ((9.6, 13.2, 0.3), (14.4, 17.4, 0.42)):
                    m.box(PALE, -w - 0.12, w + 0.12, y0 - 0.12, y1 + 0.12, 0, 0.05, skip="k")
                    m.box(DARK, -w, w, y0, y1, 0.05, 0.07, skip="k")
                    if m.near and y0 > 14:
                        for i in range(9):
                            m.box(PALE, -w, w, y0 + 0.15 + i * 0.32, y0 + 0.21 + i * 0.32, 0.07, 0.12, skip="klr")
                if turn == 0:
                    for y in (1.6, 4.4):
                        m.box(DARK, -0.25, 0.25, y, y + 1.4, 0, 0.03, skip="k")
            # The open lantern, with a small gable on each side.
            a = T - 0.75
            y = TOWER + 0.25
            for x in (-a, -a / 3, a / 3, a):
                m.box(PALE, x - 0.09, x + 0.09, y, y + 1.9, a - 0.09, a + 0.09, skip="b")
            m.box(PALE, -a - 0.15, a + 0.15, y + 1.9, y + 2.1, a - 0.15, a + 0.2)
            m.panel(PALE, [(-0.8, y + 2.1), (0.8, y + 2.1), (0, y + 3.0)], [], a + 0.15, a - 0.2)
    y = TOWER + 2.35
    m.box(COPPER, TX - T + 0.6, TX + T - 0.6, y, y + 0.12, TZ - T + 0.6, TZ + T - 0.6)
    m.box(COPPER, TX - 0.08, TX + 0.08, y, y + 3.6, TZ - 0.08, TZ + 0.08, skip="b")
    m.box(COPPER, TX - 0.8, TX + 0.8, y + 2.3, y + 2.46, TZ - 0.08, TZ + 0.08)


def presbytery(m: Model) -> None:
    """The priest's house, to the left."""
    x0, x1 = -HALF - 7.0, -HALF
    with m.at(0, 0, -1.6):
        holes = [Opening(x, y, 0.8, 1.35, "home", y - 0.9, lights=1, bar=None, head="none") for y in (1.1, 4.2) for x in (x0 + 2.6, x0 + 3.7, x0 + 5.2, x0 + 6.3) if y > 2 or x > x0 + 3]
        front(m, BRICK, PALE, FRAME, rect(x0, x1, FOOT, 6.3), holes, 0.16, 0.1)
        m.box(DARK, x0 + 0.6, x0 + 1.6, 0.1, 2.3, 0, 0.05, skip="k")
        m.box(PALE, x0 + 0.3, x0 + 1.9, 2.4, 2.55, 0, 0.9, skip="k")
        m.box(BRICK, x0, x1, FOOT, 6.3, -9.5, -0.05, skip="frb")
        m.box(PALE, x0 - 0.15, x1, 6.3, 6.5, -9.6, 0.3)


def fence(m: Model) -> None:
    """A low brick wall with a pattern of iron on top, open in front of the porch."""
    for x0, x1 in ((-14.2, -2.4), (2.4, 13.4)):
        m.box(BRICK, x0, x1, FOOT, 0.55, 5.0, 5.25, skip="b")
        m.box(PALE, x0, x1, 0.55, 0.63, 4.97, 5.28)
        if m.far:
            continue
        m.box(IRON, x0, x1, 1.22, 1.26, 5.1, 5.14)
        count = round((x1 - x0) / 0.75)
        for i in range(count):
            a, b = x0 + (x1 - x0) * i / count, x0 + (x1 - x0) * (i + 1) / count
            m.bar(IRON, (a, 0.63, 5.12), (b, 1.24, 5.12), 0.03, caps=False)
            if m.near:
                m.bar(IRON, (a, 1.24, 5.12), (b, 0.63, 5.12), 0.03, caps=False)


def shape(m: Model) -> None:
    west(m)
    porch(m)
    nave(m)
    tower(m)
    presbytery(m)
    fence(m)


def solid(m: Model) -> None:
    m.loft("solid", [[(-HALF, FOOT), (HALF, FOOT), (HALF, EAVES), (0, RIDGE), (-HALF, EAVES)]] * 2, [LONG, 0])
    m.box("solid", TX - T, TX + T, FOOT, TOWER + 2.5, TZ - T, TZ + T, skip="b")
    m.box("solid", HALF, HALF + 3.4, FOOT, 3.75, -19, TZ - T, skip="b")
    m.box("solid", HALF, HALF + 5.2, FOOT, 7.0, -27, -19, skip="b")
    m.box("solid", -HALF - 7, -HALF, FOOT, 6.5, -11.1, -1.6, skip="b")
    m.box("solid", -4.3, 4.3, 3.35, 3.67, 0, 2.2)
    m.box("solid", -4.3, 4.3, FOOT, 0.12, 0, 1.9, skip="b")
    m.box("solid", -4.3, 4.3, FOOT, -0.05, 1.9, 2.3, skip="b")
    for x in (-3.72, -1.3, 1.3, 3.72):
        m.box("solid", x - 0.2, x + 0.2, 0.1, 3.4, 1.7, 1.9, skip="tb")
    for x0, x1 in ((-14.2, -2.4), (2.4, 13.4)):
        m.box("solid", x0, x1, FOOT, 1.26, 5.0, 5.25, skip="b")


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=63)
