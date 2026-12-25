"""St John the Evangelist, on the hill above Maindee (Prichard and Seddon, 1859 to 1866): purple-brown Old Red Sandstone with
bands of pale Bath stone, three steep roofs side by side and a tall tower at the south-west corner.

The south side looks towards +z, so west is to the left. y 0 is the floor.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from shared import SLATE, STONE, Model, build_levels, finial, light, math, pierced, pointed, rect  # noqa: E402

RUBBLE = "rubble-stone #6b5a53"
DOOR = "painted-metal #4a3226"
LEAD = "painted-metal #4a4f52"
GRILLE = "painted-metal #3a3c3e"
FOOT = -3.5

WEST, EAST = -11.6, 19.0
AISLE, NAVE, NORTH = (0.0, -8.0), (-8.0, -16.4), (-16.4, -24.0)
EAVES, RIDGE = 6.6, 14.2
TOWER = 3.7
"""Half its width."""
TX, TZ = WEST - TOWER + 0.6, -TOWER + 0.8


def bands(m: Model, x0: float, x1: float, heights, out: float = 0.05) -> None:
    if m.far:
        return
    for y in heights:
        m.box(STONE, x0, x1, y, y + 0.22, -0.05, out, skip="k")


def tracery(m: Model, x: float, y: float, width: float, height: float) -> None:
    """Two lights with a round window above them."""
    if m.far:
        return
    spring = y + height - width * 0.82
    m.box(STONE, x - 0.07, x + 0.07, y, spring + width * 0.1, -0.22, -0.06, skip="kb")
    if m.near:
        r = width * 0.2
        m.rod(STONE, [(x + r * math.cos(math.tau * i / 12), spring + width * 0.34 + r * math.sin(math.tau * i / 12), -0.13) for i in range(12)], 0.06, 5, up=(0, 0, 1), closed=True)
        for s in (-1, 1):
            m.bar(STONE, (x, spring + width * 0.1, -0.13), (x + s * width * 0.24, spring + 0.02, -0.13), 0.08, caps=False)
            m.bar(STONE, (x + s * width * 0.24, spring + 0.02, -0.13), (x + s * width * 0.48, spring - width * 0.2, -0.13), 0.08, caps=False)


def window(m: Model, x: float, y: float, width: float, height: float) -> None:
    hole = pointed(m, x, y, width, height)
    light(m, "office", hole, LEAD, 0.24)
    tracery(m, x, y, width, height)
    if m.far:
        return
    m.frame(STONE, hole, 0.3, -0.02, 0.07, sill=False)
    m.box(STONE, x - width / 2 - 0.35, x + width / 2 + 0.35, y - 0.22, y, -0.05, 0.16, skip="k")


def buttress(m: Model, x: float, top: float, deep: float = 1.1, wide: float = 0.36) -> None:
    m.box(RUBBLE, x - wide, x + wide, FOOT, top * 0.55, -0.1, deep, skip="kb")
    m.box(RUBBLE, x - wide, x + wide, top * 0.55, top, -0.1, deep * 0.6, skip="kb")
    if not m.far:
        for y, out, inner in ((top * 0.55, deep, deep * 0.6), (top, deep * 0.6, 0)):
            m.add(STONE, [(x - wide - 0.03, y, out + 0.05), (x + wide + 0.03, y, out + 0.05), (x + wide + 0.03, y + 0.55, inner), (x - wide - 0.03, y + 0.55, inner)], [(0, 1, 2, 3)])
            for s in (-1, 1):
                px = x + s * (wide + 0.03)
                m.add(STONE, [(px, y, out + 0.05), (px, y, inner), (px, y + 0.55, inner)], [(0, 1, 2) if s > 0 else (2, 1, 0)])


def roof(m: Model, z0: float, z1: float, x0: float, x1: float) -> None:
    mid = (z0 + z1) / 2
    lap = 0.35
    m.add(SLATE, [(x0, EAVES - 0.3, z0 + lap), (x1, EAVES - 0.3, z0 + lap), (x1, RIDGE, mid), (x0, RIDGE, mid)], [(0, 1, 2, 3), (3, 2, 1, 0)])
    m.add(SLATE, [(x1, EAVES - 0.3, z1 - lap), (x0, EAVES - 0.3, z1 - lap), (x0, RIDGE, mid), (x1, RIDGE, mid)], [(0, 1, 2, 3), (3, 2, 1, 0)])
    if not m.far:
        m.bar(LEAD, (x0, RIDGE + 0.05, mid), (x1, RIDGE + 0.05, mid), 0.22)


def end(m: Model, x: float, z0: float, z1: float, turn: float, lights: int) -> None:
    """The gable at one end of a roof, with a coping and a cross."""
    half = (z0 - z1) / 2
    with m.at(x, 0, (z0 + z1) / 2, turn):
        wide = 3.6 if lights > 2 else 2.0
        high = 6.4 if lights > 2 else 4.6
        hole = pointed(m, 0, 3.0, wide, high)
        pierced(m, RUBBLE, STONE, [(-half, FOOT), (half, FOOT), (half, EAVES), (0, RIDGE + 0.5), (-half, EAVES)], [hole], 0.3)
        window(m, 0, 3.0, wide, high)
        if lights > 2 and not m.far:
            for s in (-1, 1):
                m.box(STONE, s * 0.9 - 0.06, s * 0.9 + 0.06, 3.0, 6.6, -0.22, -0.06, skip="kb")
        bands(m, -half, half, (0.9, 2.7))
        for s in (-1, 1):
            m.sweep(STONE, [(s * (half + 0.15), EAVES - 0.1, -0.15), (0, RIDGE + 0.55, -0.15)], [(-0.32, -0.12), (0.32, -0.12), (0.32, 0.12), (-0.32, 0.12)])
            if turn:
                buttress(m, s * (half - 0.4), EAVES - 0.4)
        if not m.far:
            m.box(STONE, -0.07, 0.07, RIDGE + 0.5, RIDGE + 1.9, -0.22, -0.08, skip="b")
            m.box(STONE, -0.42, 0.42, RIDGE + 1.2, RIDGE + 1.36, -0.22, -0.08)


def south(m: Model) -> None:
    x0, x1 = WEST, EAST - 5.5
    xs = [x0 + 5.4, x0 + 10.6, x0 + 15.8, x0 + 21.4]
    pierced(m, RUBBLE, STONE, rect(x0, x1, FOOT, EAVES), [pointed(m, x, 1.9, 1.7, 4.0) for x in xs], 0.3)
    for x in xs:
        window(m, x, 1.9, 1.7, 4.0)
    bands(m, x0, x1, (0.9, 5.95))
    for x in (x0 + 8, x0 + 13.2, x0 + 18.4, x1 - 0.4):
        buttress(m, x, EAVES - 0.6)
    if m.near:
        count = round((x1 - x0) / 0.8)
        for i in range(count):
            x = x0 + (i + 0.5) * (x1 - x0) / count
            m.box(STONE, x - 0.09, x + 0.09, EAVES - 0.34, EAVES - 0.12, 0, 0.26, skip="kt")
    # The chancel goes on behind.
    with m.at(0, 0, NAVE[0]):
        m.panel(RUBBLE, rect(x1, EAST, FOOT, EAVES))
        window_x = (x1 + EAST) / 2
        if not m.far:
            m.frame(STONE, pointed(m, window_x, 2.4, 1.5, 3.6), 0.28, 0, 0.07, sill=False)
        m.add("glass-stained", [(px, py, 0.02) for px, py in pointed(m, window_x, 2.4, 1.5, 3.6)], [tuple(range(len(pointed(m, window_x, 2.4, 1.5, 3.6))))])
    with m.at(0, 0, NORTH[1], 180):
        m.panel(RUBBLE, rect(-x1, -WEST, FOOT, EAVES))


def porch(m: Model) -> None:
    """In front of the tower, with a very steep roof over a moulded arch."""
    w, deep, eaves, top = 2.0, 2.6, 2.5, 5.9
    with m.at(TX, 0, TZ + TOWER + deep):
        hole = pointed(m, 0, 0.0, 1.9, 3.3)
        pierced(m, RUBBLE, STONE, [(-w, FOOT), (w, FOOT), (w, eaves), (0, top), (-w, eaves)], [hole], 0.4)
        if m.far:
            m.box(DOOR, -0.8, 0.8, 0, 2.8, 0, 0.04, skip="k")
        else:
            m.frame(STONE, hole, 0.4, -0.02, 0.1, sill=False)
            m.panel(DOOR, hole, front=-0.4)
        for s in (-1, 1):
            m.sweep(STONE, [(s * (w + 0.12), eaves - 0.15, -0.1), (0, top + 0.1, -0.1)], [(-0.24, -0.1), (0.24, -0.1), (0.24, 0.1), (-0.24, 0.1)])
            m.add(RUBBLE, [(s * w, FOOT, 0), (s * w, FOOT, -deep), (s * w, eaves, -deep), (s * w, eaves, 0)], [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)])
            quad = [(s * (w + 0.25), eaves - 0.35, 0.05), (s * (w + 0.25), eaves - 0.35, -deep), (0, top, -deep), (0, top, 0.05)]
            m.add(SLATE, quad, [(0, 1, 2, 3), (3, 2, 1, 0)])
        for i in range(4):
            m.box(STONE, -1.6 - i * 0.1, 1.6 + i * 0.1, FOOT, -0.17 * i, 0, 0.35 * (i + 1), skip="kb")


def tower(m: Model) -> None:
    t = TOWER
    top = 25.4
    levels = ((FOOT, 9.4, 0.0), (9.4, 16.0, 0.16), (16.0, top, 0.34))
    for turn in (0, 90, 180, 270):
        with m.at(TX, 0, TZ, turn):
            for k, (y0, y1, back) in enumerate(levels):
                w = t - back
                with m.at(0, 0, w):
                    if k == 2:
                        holes = [pointed(m, s * 0.85, 17.6, 1.15, 4.7) for s in (-1, 1)]
                    elif k == 1:
                        holes = [pointed(m, s * 0.72, 11.0, 0.62, 3.6) for s in (-1, 1)]
                    else:
                        holes = [pointed(m, 0, 6.25, 1.1, 2.5) if turn == 0 else pointed(m, 0, 2.6, 1.3, 3.6)] if turn != 90 else []
                    pierced(m, RUBBLE, STONE, rect(-w, w, y0, y1), holes, 0.35)
                    for hole in holes:
                        if m.far:
                            m.add("glass-office", [(x, y, 0.03) for x, y in hole], [tuple(range(len(hole)))], [[(x, y) for x, y in hole]])
                            continue
                        m.frame(STONE, hole, 0.24, -0.02, 0.06, sill=False)
                        if k == 2:
                            # Pierced stone in place of glass.
                            m.panel(GRILLE, hole, front=-0.3)
                            x0, x1 = min(p[0] for p in hole), max(p[0] for p in hole)
                            for i in range(9 if m.near else 4):
                                y = 17.8 + i * (0.42 if m.near else 0.95)
                                m.box(STONE, x0, x1, y, y + 0.13, -0.26, -0.14, skip="klr")
                        else:
                            light(m, "office", hole, LEAD, 0.3)
                    if k and not m.far:
                        m.box(STONE, -w - 0.12, w + 0.12, y0 - 0.12, y0 + 0.2, -0.1, 0.28, skip="k")
                    heights = {0: (0.9, 2.4, 6.0, 8.0), 1: (10.3, 12.6, 15.0), 2: (17.0, 19.0, 21.2, 23.0)}[k]
                    bands(m, -w, w, heights if m.near else heights[1:3])
                    # Clasping buttresses at the corners, thinner at each floor.
                    deep = (0.75, 0.55, 0.36)[k]
                    for s in (-1, 1):
                        x = s * (w - 0.5)
                        m.box(RUBBLE, x - 0.5, x + 0.5, y0, y1 - 0.7, -0.05, deep, skip="kb")
                        if not m.far:
                            m.add(STONE, [(x - 0.54, y1 - 0.7, deep + 0.05), (x + 0.54, y1 - 0.7, deep + 0.05), (x + 0.54, y1 - 0.05, 0), (x - 0.54, y1 - 0.05, 0), (x - 0.54, y1 - 0.7, 0), (x + 0.54, y1 - 0.7, 0)], [(0, 1, 2, 3), (1, 5, 2), (4, 0, 3), (4, 5, 1, 0)])
                        if m.near:
                            for i in range(int((y1 - y0 - 1) / 0.75)):
                                m.box(STONE, x - (0.53 if i % 2 else 0.3), x + (0.53 if i % 2 else 0.3), y0 + 0.3 + i * 0.75, y0 + 0.62 + i * 0.75, deep - 0.03, deep + 0.03, skip="k")
            w = t - 0.34
            with m.at(0, 0, w):
                m.box(STONE, -w - 0.3, w + 0.3, top - 0.15, top + 0.25, -0.4, 0.3, skip="k")
                m.box(STONE, -w, w, top + 0.25, top + 1.25, -0.3, 0.1, skip="b")
                m.box(STONE, -w - 0.08, w + 0.08, top + 1.25, top + 1.42, -0.36, 0.18)
                if m.near:
                    for i in range(9):
                        x = -w + 0.75 + i * (2 * w - 1.5) / 8
                        m.panel(GRILLE, pointed(m, x, top + 0.38, 0.4, 0.75), front=0.108)
    w = t - 0.34
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = TX + sx * (w - 0.05), TZ + sz * (w - 0.05)
            m.box(STONE, x - 0.42, x + 0.42, top + 0.2, top + 2.1, z - 0.42, z + 0.42, skip="b")
            m.turned(STONE, [(0.56, top + 2.1), (0.4, top + 2.5), (0.0, top + 4.6)], 4, x, z, 45)
            finial(m, STONE, x, top + 4.4, z, 0.8)
            if m.near:
                for i in range(4):
                    for a in (0, 90, 180, 270):
                        r = 0.36 - i * 0.075
                        m.box(STONE, x + r * math.cos(math.radians(a)) - 0.07, x + r * math.cos(math.radians(a)) + 0.07, top + 2.6 + i * 0.42, top + 2.76 + i * 0.42, z + r * math.sin(math.radians(a)) - 0.07, z + r * math.sin(math.radians(a)) + 0.07)
    m.box(SLATE, TX - w, TX + w, top, top + 0.3, TZ - w, TZ + w, skip="b")
    # The stair turret at its corner.
    m.turned(RUBBLE, [(1.5, FOOT), (1.35, 9.8), (1.25, 16.2)], 8, TX - t + 0.2, TZ - t + 0.4, 22.5)
    m.turned(STONE, [(1.45, 16.2), (0.0, 18.2)], 8, TX - t + 0.2, TZ - t + 0.4, 22.5)


def shape(m: Model) -> None:
    south(m)
    for (z0, z1), x1 in ((AISLE, EAST - 5.5), (NAVE, EAST), (NORTH, EAST - 5.5)):
        roof(m, z0, z1, WEST, x1)
        end(m, x1, z0, z1, 90, 5 if x1 == EAST else 2)
        end(m, WEST, z0, z1, -90, 5 if z0 == NAVE[0] else 2)
    porch(m)
    tower(m)


def solid(m: Model) -> None:
    for (z0, z1), x1 in ((AISLE, EAST - 5.5), (NAVE, EAST), (NORTH, EAST - 5.5)):
        with m.at(0, 0, 0, 90):
            m.loft("solid", [[(-z0, FOOT), (-z1, FOOT), (-z1, EAVES), (-(z0 + z1) / 2, RIDGE), (-z0, EAVES)]] * 2, [WEST, x1])
    m.box("solid", TX - TOWER - 0.6, TX + TOWER + 0.6, FOOT, 26.8, TZ - TOWER - 0.6, TZ + TOWER + 0.6, skip="b")
    z = TZ + TOWER
    m.box("solid", TX - 2, TX + 2, FOOT, 4.6, z, z + 2.2, skip="b")
    for i in range(4):
        m.box("solid", TX - 1.6 - i * 0.1, TX + 1.6 + i * 0.1, FOOT, -0.17 * i, z + 2.2, z + 2.6 + 0.35 * (i + 1), skip="kb")


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=59)
