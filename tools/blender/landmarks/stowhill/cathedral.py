"""St Woolos Cathedral: a battlemented tower of brown stone at the west end, the low chapel of St Mary, the nave with its
aisles, the tall chancel of 1962 and the hall with a red roof to the north.

x runs west to east and +z looks south. y 0 is the floor of the nave.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from hill import Model, battlements, build_levels, buttress, gable_roof, light, math, pierced, pointed, rect, side, spread  # noqa: E402

WALL = "rubble-stone #94826b"
ASHLAR = "bath-stone-weathered #a69a80"
SLATE = "slate-roof #4b4a4c"
STONE_TILE = "slate-roof #5f5449"
RED = "clay-roof #7d4636"
LEAD = "painted-metal #6f7478"
OAK = "painted-metal #3b2a1e"
FOOT = -2.6

TOWER = (-31.0, -22.0)
HALF = 4.5
"""Half the tower's depth. It stands on the axis, z = 0."""
TOP = 25.0


def tracery(m: Model, x: float, y: float, width: float, height: float, lights: int, glass: str = "glass-stained") -> None:
    """The stone bars of a pointed window whose pane stands behind the wall."""
    hole = pointed(m, x, y, width, height)
    if m.far:
        m.add(glass, [(px, py, 0.04) for px, py in hole], [tuple(range(len(hole)))])
        return
    m.add(glass, [(px, py, -0.4) for px, py in hole], [tuple(range(len(hole)))])
    if not m.near:
        return
    spring = y + height - width * 0.82
    for i in range(1, lights):
        px = x - width / 2 + width * i / lights
        m.box(ASHLAR, px - 0.07, px + 0.07, y, spring + width * 0.25, -0.38, -0.2, skip="kb")
    part = width / lights
    for i in range(lights):
        px = x - width / 2 + part * (i + 0.5)
        head = [(px - part / 2, spring), (px, spring + part * 0.8), (px + part / 2, spring)]
        for a, b in zip(head, head[1:]):
            m.bar(ASHLAR, (a[0], a[1], -0.29), (b[0], b[1], -0.29), 0.1, 0.16, caps=False)
    m.rod(ASHLAR, [(x + width * 0.17 * math.cos(math.tau * i / 10), spring + width * 0.42 + width * 0.17 * math.sin(math.tau * i / 10), -0.29) for i in range(10)], 0.06, 4, up=(0, 0, 1), closed=True)
    m.frame(ASHLAR, hole, 0.2, -0.05, 0.05, sill=False)
    m.box(ASHLAR, x - width / 2 - 0.2, x + width / 2 + 0.2, y - 0.2, y, -0.1, 0.1, skip="k")


def square_window(m: Model, x: float, y: float, width: float, height: float, louvres: bool = False) -> None:
    hole = rect(x - width / 2, x + width / 2, y, y + height)
    slot = "painted-metal #17150f" if louvres else "glass-stained"
    m.add(slot, [(px, py, 0.04 if m.far else -0.4) for px, py in hole], [(0, 1, 2, 3)])
    if not m.near:
        return
    m.box(ASHLAR, x - 0.08, x + 0.08, y, y + height, -0.38, -0.12, skip="kbt")
    m.frame(ASHLAR, hole, 0.2, -0.05, 0.05)
    m.box(ASHLAR, x - width / 2 - 0.3, x + width / 2 + 0.3, y + height + 0.2, y + height + 0.34, -0.05, 0.16, skip="k")
    if louvres:
        for i in range(round(height / 0.3)):
            m.box("painted-metal #5d5a50", x - width / 2, x + width / 2, y + 0.1 + 0.3 * i, y + 0.15 + 0.3 * i, -0.4, -0.2, skip="k")


def tower(m: Model) -> None:
    x0, x1 = TOWER
    middle = (x0 + x1) / 2
    faces = {"west": ((x0, -HALF), (x0, HALF)), "south": ((x0, HALF), (x1, HALF)), "east": ((x1, HALF), (x1, -HALF)), "north": ((x1, -HALF), (x0, -HALF))}
    for name, (a, b) in faces.items():
        with side(m, a, b) as wide:
            h = wide / 2
            bell = rect(-0.85, 0.85, 18.4, 21.0)
            holes = [bell]
            if name == "west":
                holes += [pointed(m, 0, 0, 1.9, 3.1), pointed(m, 0, 5.0, 2.7, 4.3), rect(-0.7, 0.7, 11.3, 12.9), rect(-0.3, 0.3, 14.3, 15.4)]
            elif name in ("south", "north"):
                holes += [rect(-0.35, 0.35, 12.2, 13.6)]
            pierced(m, WALL, ASHLAR, rect(-h, h, FOOT, TOP), holes, 0.45)
            square_window(m, 0, 18.4, 1.7, 2.6, louvres=True)
            if name == "west":
                door(m, 1.9, 3.1)
                tracery(m, 0, 5.0, 2.7, 4.3, 3)
                square_window(m, 0, 11.3, 1.4, 1.6)
                m.add("glass-stained", [(px, py, 0.04 if m.far else -0.4) for px, py in rect(-0.3, 0.3, 14.3, 15.4)], [(0, 1, 2, 3)])
                if m.near:
                    # The headless knight who may be Jasper Tudor, in his niche.
                    m.box(ASHLAR, -0.55, 0.55, 15.9, 16.1, 0, 0.5, skip="k")
                    m.turned(ASHLAR, [(0.3, 16.1), (0.26, 16.8), (0.32, 17.3), (0.2, 17.6), (0.08, 17.65), (0, 17.66)], 8, 0, 0.22)
                    m.panel(ASHLAR, [(-0.6, 17.85), (0.6, 17.85), (0, 18.3)], [], 0.4, 0)
            elif name != "east":
                m.add("painted-metal #17150f", [(px, py, 0.04 if m.far else -0.4) for px, py in rect(-0.35, 0.35, 12.2, 13.6)], [(0, 1, 2, 3)])
            for y in (4.4, 10.5, 17.4):
                m.box(ASHLAR, -h - 0.05, h + 0.05, y, y + 0.16, -0.1, 0.12, skip="klr")
            m.box(ASHLAR, -h - 0.15, h + 0.15, TOP - 0.2, TOP, -0.2, 0.22, skip="k")
            battlements(m, WALL, ASHLAR, wide, TOP + (0 if m.far else 0.5), 0.9, 5)
            m.box(WALL, -h, h, TOP, TOP + 0.5, -0.45, 0, skip="b")
    # Stepped buttresses across the corners.
    for x, z, turn in ((x0, HALF, -45), (x1, HALF, 45), (x0, -HALF, -135), (x1, -HALF, 135)):
        with m.at(x, 0, z, turn):
            buttress(m, WALL, ASHLAR, FOOT, [(4.4, 1.7), (10.5, 1.25), (17.0, 0.8), (21.5, 0.4)], 1.05)
            if m.near:
                for y0, y1, out in ((FOOT, 4.4, 1.7), (4.4, 10.5, 1.25), (10.5, 17.0, 0.8)):
                    for i in range(int((y1 - y0) / 0.9)):
                        m.box(ASHLAR, -0.55, 0.55, y0 + 0.9 * i, y0 + 0.9 * i + 0.42, out - 0.35, out + 0.025, skip="k")
    m.box(LEAD, x0 + 0.3, x1 - 0.3, TOP - 0.3, TOP + 0.15, -HALF + 0.3, HALF - 0.3, skip="b")
    # The pale stair turret at the south-east corner rises above the rest.
    m.turned(ASHLAR, [(1.55, FOOT), (1.5, TOP + 1.6)], 8, x1 + 0.1, HALF + 0.1, 22.5)
    m.turned(ASHLAR, [(1.5, TOP + 0.9), (1.68, TOP + 1.0), (1.68, TOP + 1.2), (1.5, TOP + 1.3)], 8, x1 + 0.1, HALF + 0.1, 22.5)
    for i in range(8 if not m.far else 0):
        with m.at(x1 + 0.1, 0, HALF + 0.1, 45 * i):
            m.box(ASHLAR, -0.35, 0.35, TOP + 1.6, TOP + 2.3, 1.05, 1.4, skip="b")
    m.turned(LEAD, [(1.4, TOP + 1.5), (0, TOP + 1.7)], 8, x1 + 0.1, HALF + 0.1, 22.5)
    n = 6 if m.near else 4
    m.turned("painted-metal #d4d4cf", [(0.06, TOP), (0.04, TOP + 6.5), (0, TOP + 6.51)], n, middle, 0)


def door(m: Model, width: float, height: float) -> None:
    hole = pointed(m, 0, 0, width, height)
    m.add(OAK, [(x, y, 0.04 if m.far else -0.42) for x, y in hole], [tuple(range(len(hole)))])
    if m.near:
        for r in (0.18, 0.42):
            m.frame(ASHLAR, hole, r, -0.05, 0.2 - r * 0.35, sill=False)
        for x in spread(5, width):
            m.box("painted-metal #2b1e15", x + width / 10 - 0.02, x + width / 10 + 0.02, 0, height * 0.72, -0.42, -0.39, skip="kb")
        m.box("painted-metal #17181a", 0.12, 0.2, 1.05, 1.3, -0.42, -0.34, skip="k")


def long_wall(m: Model, a, b, top: float, windows, buttresses=(), high: float = 0.0) -> None:
    """`windows` are (x, sill, width, height, lights) from the wall's middle."""
    with side(m, a, b) as wide:
        h = wide / 2
        pierced(m, WALL, ASHLAR, rect(-h, h, FOOT, top), [pointed(m, x, y, w, t) for x, y, w, t, _ in windows], 0.45)
        for x, y, w, t, lights in windows:
            tracery(m, x, y, w, t, lights)
        for x in buttresses:
            with m.at(x):
                buttress(m, WALL, ASHLAR, FOOT, [(top * 0.45, 0.85), (top * 0.82, 0.5)], 0.75)
        m.box(ASHLAR, -h, h, 0.5, 0.66, -0.1, 0.1, skip="klr")
        if high:
            m.box(WALL, -h, h, top, top + high, -0.5, 0, skip="b")
            m.box(ASHLAR, -h - 0.05, h + 0.05, top + high, top + high + 0.16, -0.55, 0.08, skip="b")
            m.box(ASHLAR, -h, h, top - 0.1, top + 0.08, -0.1, 0.14, skip="klr")
            if m.near:
                for x in spread(round(wide / 0.9), wide):
                    m.box(ASHLAR, x - 0.16, x + 0.16, top - 0.36, top - 0.1, -0.05, 0.14, skip="k")


def shape(m: Model) -> None:
    tower(m)
    x1 = TOWER[1]
    # St Mary's chapel, low and long.
    long_wall(m, (x1, 3.7), (-8.5, 3.7), 5.4, [(x, 1.9, 1.0, 2.6, 1) for x in (-3.8, 0.4, 4.6)])
    long_wall(m, (-8.5, -3.7), (x1, -3.7), 5.4, [(x, 1.9, 1.0, 2.6, 1) for x in (-4, 0, 4)])
    gable_roof(m, STONE_TILE, x1 - 0.2, -8.3, -3.7, 3.7, 5.4, 8.7, 0.25)
    # Nave, under one roof, between aisles with broad windows.
    long_wall(m, (-8.5, 8.4), (12.5, 8.4), 5.9, [(x, 1.7, 2.2, 3.7, 3) for x in (-8, -3.9, 0.2, 4.3, 8.4)], (-10, -5.95, -1.85, 2.25, 6.35, 10.2))
    long_wall(m, (12.5, -8.4), (-8.5, -8.4), 5.9, [(x, 1.7, 2.2, 3.7, 3) for x in (-7, -2.5, 2)], (-9.8, -4.75, -0.25, 4.5, 9.8))
    for s in (-1, 1):
        low = [(-8.5, 5.9, s * 8.7), (12.5, 5.9, s * 8.7), (12.5, 7.3, s * 4.3), (-8.5, 7.3, s * 4.3)]
        m.add(LEAD, low if s > 0 else low[::-1], [(0, 1, 2, 3)])
        with side(m, *(((-8.5, 4.3), (12.5, 4.3)) if s > 0 else ((12.5, -4.3), (-8.5, -4.3)))) as wide:
            m.panel(WALL, rect(-wide / 2, wide / 2, 7.0, 8.7))
    gable_roof(m, SLATE, -8.5, 12.5, -4.3, 4.3, 8.7, 12.6, 0.3, WALL)
    for x, s in ((-8.5, -1), (12.5, 1)):
        for t in (-1, 1):
            face = [(x, FOOT, t * 8.4), (x, FOOT, t * 3.5), (x, 8.7, t * 4.3), (x, 7.3, t * 4.3), (x, 5.9, t * 8.4)]
            m.add(WALL, face if s * t > 0 else face[::-1], [tuple(range(5))])
        middle = [(x, FOOT, 4.3), (x, FOOT, -4.3), (x, 8.7, -4.3), (x, 8.7, 4.3)]
        m.add(WALL, middle if s > 0 else middle[::-1], [(0, 1, 2, 3)])
        if not m.far:
            m.box(ASHLAR, x - 0.12, x + 0.12, 12.75, 13.7, -0.08, 0.08)
            m.box(ASHLAR, x - 0.1, x + 0.1, 13.25, 13.4, -0.36, 0.36)
    # South porch.
    with m.at(-4.2, 0, 8.4):
        gable_roof(m, STONE_TILE, -2.1, 2.1, 0, 3.4, 3.2, 5.0, 0.2, None, "z")
        for x in (-2.1, 2.1):
            m.box(WALL, x - 0.25, x + 0.25, FOOT, 3.3, 0, 3.4, skip="kb")
        with m.at(0, 0, 3.4):
            pierced(m, WALL, ASHLAR, [(-2.35, 0), (2.35, 0), (2.35, 3.2), (0, 5.2), (-2.35, 3.2)], [pointed(m, 0, 0, 1.8, 2.9)], 0.4)
            door(m, 1.8, 2.9)
        m.box(ASHLAR, -2.4, 2.4, FOOT, 0, 0, 4.0, skip="kb")
    # The chancel of 1962: taller, square and plain, with a parapet.
    long_wall(m, (12.5, 5.2), (30.0, 5.2), 10.4, [(x, 3.6, 1.3, 5.2, 2) for x in (-5.6, -1.9, 1.8, 5.5)], (-7.5, -3.75, -0.05, 3.65, 7.6), 1.2)
    long_wall(m, (30.0, -5.2), (12.5, -5.2), 10.4, [(x, 3.6, 1.3, 5.2, 2) for x in (-5.6, -1.9)], (-7.6, -3.75, 0), 1.2)
    with side(m, (30.0, 5.2), (30.0, -5.2)) as wide:
        h = wide / 2
        circle = [(1.75 * math.cos(math.tau * i / 16), 7.4 + 1.75 * math.sin(math.tau * i / 16)) for i in range(16)]
        pierced(m, WALL, ASHLAR, [(-h, FOOT), (h, FOOT), (h, 11.6), (0, 13.2), (-h, 11.6)], [circle], 0.45)
        # John Piper's round window.
        m.add("glass-stained #b8602a", [(x, y, 0.04 if m.far else -0.4) for x, y in circle], [tuple(range(16))])
        if m.near:
            m.frame(ASHLAR, circle, 0.35, -0.05, 0.08)
            for a, b in (((-1.75, 7.4), (1.75, 7.4)), ((0, 5.65), (0, 9.15)), ((-0.8, 5.9), (-0.8, 8.9)), ((0.8, 5.9), (0.8, 8.9)), ((-1.5, 8.3), (1.5, 8.3)), ((-1.5, 6.5), (1.5, 6.5))):
                m.bar(ASHLAR, (*a, -0.32), (*b, -0.32), 0.09, 0.14, caps=False)
        for x in (-h + 0.4, h - 0.4):
            with m.at(x):
                buttress(m, WALL, ASHLAR, FOOT, [(5, 1.0), (9.6, 0.6)], 0.9)
    m.box(LEAD, 12.5, 29.8, 10.6, 11.0, -5.0, 5.0, skip="b")
    with side(m, (12.6, -5.2), (12.6, 5.2)) as wide:
        m.panel(WALL, rect(-wide / 2, wide / 2, 5, 11.7))
    m.box(WALL, 13.4, 15.6, 10, 14.2, -4.9, -2.9, skip="b")
    m.box(ASHLAR, 13.25, 15.75, 14.2, 14.45, -5.05, -2.75)
    # Vestry and hall run north from the chancel.
    long_wall(m, (27.0, -5.2), (27.0, -12.0), 6.4, [], (), 0.8)
    long_wall(m, (18.0, -12.0), (18.0, -5.2), 6.4, [], (), 0.8)
    m.box(LEAD, 18, 27, 6.3, 6.7, -12, -5.2, skip="b")
    for x, turn in ((27.0, 90), (18.0, -90)):
        with m.at(x, 0, -8.6, turn):
            for dx in (-1.7, 1.7):
                hole = rect(dx - 0.8, dx + 0.8, 1.4, 2.9)
                m.add("glass-office", [(px, py, 0.03) for px, py in hole], [(0, 1, 2, 3)])
                if m.near:
                    m.frame(ASHLAR, hole, 0.16, 0, 0.08)
                    for bar in (-0.27, 0.27):
                        m.box(ASHLAR, dx + bar - 0.05, dx + bar + 0.05, 1.4, 2.9, 0.02, 0.08, skip="k")
    long_wall(m, (26.4, -12.0), (26.4, -21.5), 3.4, [(x, 1.2, 0.5, 1.7, 1) for x in (-3.4, -1.7, 0, 1.7, 3.4)])
    long_wall(m, (18.6, -21.5), (18.6, -12.0), 3.4, [(x, 1.2, 0.5, 1.7, 1) for x in (-3.4, -1.7, 0, 1.7, 3.4)])
    gable_roof(m, RED, 18.6, 26.4, -21.5, -12.0, 3.4, 7.6, 0.3, WALL, "z")
    with side(m, (26.4, -21.5), (18.6, -21.5)) as wide:
        m.panel(WALL, rect(-wide / 2, wide / 2, FOOT, 3.4))
        for x, y, t in ((-1.1, 1.6, 1.8), (0, 1.6, 3.6), (1.1, 1.6, 1.8)):
            hole = pointed(m, x, y, 0.42, t)
            m.add("glass-stained", [(px, py, 0.05) for px, py in hole], [tuple(range(len(hole)))])
            if m.near:
                m.frame(ASHLAR, hole, 0.1, 0, 0.1)
    if not m.far:
        # The step at the west door, with a lamp on each side.
        m.box(ASHLAR, TOWER[0] - 1.6, TOWER[0], FOOT, 0, -1.8, 1.8, skip="b")
        for z in (-1.6, 1.6):
            m.box("light-lantern", TOWER[0] - 0.42, TOWER[0] - 0.12, 2.6, 3.05, z - 0.12, z + 0.12)


def solid(m: Model) -> None:
    x0, x1 = TOWER
    m.box("solid", x0, x1, FOOT, TOP + 1.2, -HALF, HALF)
    m.box("solid", x0 - 1.6, x0, FOOT, 0, -1.8, 1.8)
    for x, z in ((x0, HALF), (x1, HALF), (x0, -HALF), (x1, -HALF)):
        m.box("solid", x - 0.9, x + 0.9, FOOT, 14, z - 0.9, z + 0.9)
    m.box("solid", x1, -8.5, FOOT, 5.4, -3.7, 3.7)
    gable = lambda a, b, half, low, high: m.loft("solid", [[(-half, low), (half, low), (0, high)]] * 2, [a, b])  # noqa: E731
    with m.at(turn=90):
        gable(x1, -8.5, 3.9, 5.4, 8.8)
        gable(-8.5, 12.5, 4.5, 8.7, 12.7)
    m.box("solid", -8.5, 12.5, FOOT, 6.2, -8.6, 8.6)
    m.box("solid", -8.5, 12.5, 6.1, 8.7, -4.3, 4.3)
    m.box("solid", -6.6, -1.8, FOOT, 4.2, 8.6, 11.9)
    m.box("solid", -6.6, -1.8, FOOT, 0, 11.9, 12.4)
    m.box("solid", 12.5, 30, FOOT, 11.8, -5.5, 5.5)
    m.box("solid", 18, 27, FOOT, 7.2, -12, -5.5)
    m.box("solid", 18.6, 26.4, FOOT, 3.5, -21.5, -12)
    with m.at(22.5):
        gable(-21.7, -12, 4.1, 3.4, 7.7)


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=442)
