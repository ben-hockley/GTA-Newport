"""The golf clubhouse at Celtic Manor (2007): two tall white gables with slate roofs, oak posts and a stone chimney.

The front, where cars set down, is at z 0 and looks along +z. The course lies behind, below two decks of oak.
Sizes are in docs/reference/north.md.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from parts import Model, arch, build_levels, rect  # noqa: E402

WALL = "render #dedacd"
STONE = "rubble-stone #82796c"
OAK = "painted-metal #8b7657"
BOARDS = "painted-metal #8f7350"
SLATE = "slate-roof #50565e"
FRAME = "painted-metal #3b2f27"
RAIL = "painted-metal #6c6f70"
CAP = "bath-stone #bdb39c"
WHITE = "painted-metal #dedcd4"
BLACK = "painted-metal #1d1f21"
SOFFIT = "render #cfc7b2"
SIGN = "painted-metal #24282b"
TUBE = "light-tube"
PAVING = "paving-slabs"

FOOT = -2.5
BACK = -21.0
HALL = (-21.0, -5.0, 6.7, 14.6)
"""The tall gable: from, to, height of the eaves and of the ridge."""
WING = (5.0, 20.0, 4.6, 12.0)
OUT = 5.2
"""How far the roof of the hall reaches out over the drive."""
DECK = 3.45
VERANDA = 4.6


def window(m: Model, x0: float, x1: float, y0: float, y1: float, floor: float, across: int, bar: float = 0.62) -> None:
    m.glass("home", x0, x1, y0, y1, 0.03 if m.far else -0.2, floor)
    if m.far:
        return
    w = 0.07
    for i in range(across + 1):
        x = min(x1 - w / 2, max(x0 + w / 2, x0 + (x1 - x0) * i / across))
        m.box(FRAME, x - w / 2, x + w / 2, y0, y1, -0.2, -0.1, skip="kbt")
    for y in (y0 + w / 2, y0 + (y1 - y0) * bar, y1 - w / 2):
        m.box(FRAME, x0, x1, y - w / 2, y + w / 2, -0.2, -0.11, skip="klr")


def wall(m: Model, outline: list, holes: list[tuple], plinth: tuple[float, float] | None = None) -> None:
    """A white wall. `holes` are (x0, x1, y0, y1, floor, panes). `plinth` runs between two places."""
    m.panel(WALL, outline, () if m.far else [rect(*hole[:4]) for hole in holes], 0, -0.25, inside="", rim=False)
    for hole in holes:
        window(m, *hole)
    if plinth:
        m.box(STONE, plinth[0], plinth[1], FOOT, 1.0, -0.1, 0.14, skip="kb")
        m.box(CAP, plinth[0], plinth[1], 1.0, 1.1, -0.1, 0.2, skip="kb")


def gable(m: Model, x0: float, x1: float, eaves: float, ridge: float, z0: float, z1: float, over: float = 0.7) -> None:
    """Two slopes of slate from z0 to z1, with boards at their ends."""
    mid = (x0 + x1) / 2
    pitch = (ridge - eaves) / (mid - x0)
    thick = 0.32
    for s in (-1, 1):
        edge = mid + s * (mid - x0 + over)
        low = eaves - pitch * over
        a, b, c, d = (edge, low + thick, z1), (mid, ridge + thick, z1), (mid, ridge + thick, z0), (edge, low + thick, z0)
        order = (0, 1, 2, 3) if s < 0 else (3, 2, 1, 0)
        m.add(SLATE, [a, b, c, d], [order])
        e, f, g, h = ((x, y - thick, z) for x, y, z in (a, b, c, d))
        m.add(BOARDS, [e, f, g, h], [order[::-1]])
        face = (0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)
        m.add(OAK, [e, f, b, a], [(face[::-1])])
        m.add(OAK, [h, g, c, d], [face])
        m.add(OAK, [e, a, d, h], [(0, 1, 2, 3) if s < 0 else (3, 2, 1, 0)])
    if not m.far:
        m.box("painted-metal #4a4f55", mid - 0.13, mid + 0.13, ridge + thick - 0.04, ridge + thick + 0.1, z0, z1, skip="b")


def truss(m: Model, z: float) -> None:
    """The oak frame that carries the roof over the drive, on two tall posts."""
    x0, x1, eaves, ridge = HALL
    mid = (x0 + x1) / 2
    for x in (x0 + 0.1, x1 - 0.1):
        m.box(OAK, x - 0.24, x + 0.24, -0.3, eaves - 0.1, z - 0.24, z + 0.24, skip="b")
        if m.near:
            m.box(STONE, x - 0.34, x + 0.34, -0.3, 0.22, z - 0.34, z + 0.34, skip="b")
    m.bar(OAK, (x0 - 0.5, eaves + 0.08, z), (x1 + 0.5, eaves + 0.08, z), 0.36)
    if m.far:
        return
    m.bar(OAK, (mid, eaves, z), (mid, ridge - 0.1, z), 0.32)
    for s in (-1, 1):
        m.bar(OAK, (mid + s * 0.1, eaves + 1.6, z), (mid + s * 3.5, eaves + 4.1, z), 0.26)
        m.bar(OAK, (mid + s * (x1 - mid + 0.2), eaves - 0.42, z), (mid, ridge - 0.35, z), 0.3)


def hall(m: Model) -> None:
    x0, x1, eaves, ridge = HALL
    mid = (x0 + x1) / 2
    holes = []
    for a, b, panes in ((x0 + 1.4, x0 + 4.0, 2), (mid - 2.2, mid + 2.2, 3), (x1 - 4.0, x1 - 1.4, 2)):
        holes += [(a, b, 1.1, 3.0, 0, panes), (a, b, 4.1, 6.2, 3.3, panes)]
    gabled = [(x0, FOOT), (x1, FOOT), (x1, eaves), (mid, ridge), (x0, eaves)]
    wall(m, gabled, holes, (x0, x1))
    truss(m, OUT - 0.5)
    gable(m, *HALL, BACK - 0.6, OUT)
    # The side with the chimney, seen from the left.
    long = -BACK
    with m.at(x0, 0, BACK / 2, -90):
        side = [(-long / 2 + 1 + 3.2 * i, -long / 2 + 3.7 + 3.2 * i, 4.5, 5.9, 3.3, 2) for i in range(6) if i != 4]
        side += [(-8.6, -4.2, 0.9, 2.9, 0, 4), (-2.8, 1.6, 0.9, 2.9, 0, 4), (6.2, 9.4, 1.1, 2.9, 0, 3)]
        wall(m, rect(-long / 2, long / 2, FOOT, eaves), side, (-long / 2, long / 2))
        m.box(STONE, 2.9, 5.0, FOOT, 14.2, -0.6, 1.0, skip="b")
        m.box(CAP, 2.65, 5.25, 14.2, 14.5, -0.85, 1.25)
        for x in (3.4, 4.5):
            m.box(BLACK, x - 0.3, x + 0.3, 14.5, 14.9, -0.25, 0.6, skip="b")
    with m.at(x1, 0, BACK / 2, 90):
        wall(m, rect(-long / 2, long / 2, FOOT, eaves), [])
    with m.at(0, 0, BACK, 180):
        outline = [(-x, y) for x, y in reversed(gabled)]
        rear = [(-x1 + 1 + 3.6 * i, -x1 + 4.0 + 3.6 * i, y, y + 2.45, y - 0.1, 3) for i in range(4) for y in (0.1, DECK + 0.1)]
        wall(m, outline, rear)


def clock(m: Model, x: float, y: float) -> None:
    with m.at(x, y, 0):
        sides = 24 if m.near else 12

        def ring(radius: float) -> list:
            return [(radius * math.cos(math.tau * i / sides), radius * math.sin(math.tau * i / sides)) for i in range(sides)]

        m.panel(BLACK, ring(1.2), [], 0.12, 0)
        m.panel("light-sign", ring(1.05), [], 0.14)
        if m.far:
            return
        for i in range(12):
            a = math.tau * i / 12
            m.bar(BLACK, (0.8 * math.sin(a), 0.8 * math.cos(a), 0.15), (0.97 * math.sin(a), 0.97 * math.cos(a), 0.15), 0.07, 0.03)
        for length, turn, width in ((0.62, 305, 0.1), (0.84, 55, 0.07)):
            a = math.radians(turn)
            m.bar(BLACK, (0, 0, 0.17), (length * math.sin(a), length * math.cos(a), 0.17), width, 0.03)


def wing(m: Model) -> None:
    x0, x1, eaves, ridge = WING
    mid = (x0 + x1) / 2
    with m.at(0, 0, -1.2):
        gabled = [(x0, FOOT), (x1, FOOT), (x1, eaves), (mid, ridge), (x0, eaves)]
        fan = [arch(mid, 1.1, 5.4, 2.6, 1.0, 5 if m.near else 3)]
        slit = rect(mid - 0.45, mid + 0.45, 7.2, 9.4)
        small = [rect(x - 0.6, x + 0.6, 1.3, 2.7) for x in (x0 + 1.6, x1 - 1.6)]
        m.panel(WALL, gabled, () if m.far else [*fan, slit, *small], 0, -0.25, inside="", rim=False)
        m.glass("home", mid - 2.7, mid + 2.7, 1.1, 3.4 if m.far else 3.7, 0.03 if m.far else -0.2, 0)
        for hole in small:
            window(m, hole[0][0], hole[1][0], 1.3, 2.7, 0, 1, 0.5)
        m.box(FRAME, mid - 0.45, mid + 0.45, 7.2, 9.4, -0.3, 0.02 if m.far else -0.15, skip="k")
        if not m.far:
            for dx in (-0.92, 0.92):
                m.box(WALL, mid + dx - 0.16, mid + dx + 0.16, 1.1, 3.7, -0.24, 0, skip="kbt")
            for i in range(7):
                x = mid - 2.7 + 5.4 * i / 6
                m.box(FRAME, x - 0.035, x + 0.035, 1.1, 3.7, -0.2, -0.12, skip="kbt")
            m.box(FRAME, mid - 2.7, mid + 2.7, 2.55, 2.65, -0.2, -0.1, skip="klr")
        if m.near:
            for i in range(9):
                m.box("painted-metal #54473b", mid - 0.45, mid + 0.45, 7.25 + i * 0.24, 7.3 + i * 0.24, -0.15, -0.06, skip="klr")
        m.box(STONE, x0, x1, FOOT, 1.0, -0.1, 0.14, skip="kb")
        m.box(CAP, x0, x1, 1.0, 1.1, -0.1, 0.2, skip="kb")
    gable(m, *WING, BACK + 1.4, 0)
    long = -BACK - 3.2
    middle = -1.2 - long / 2
    with m.at(x1, 0, middle, 90):
        wall(m, rect(-long / 2, long / 2, FOOT, eaves), [(-long / 2 + 1.5 + 4 * i, -long / 2 + 3.3 + 4 * i, 1.5, 2.9, 0, 2) for i in range(4)], (-long / 2, long / 2))
    with m.at(x0, 0, middle, -90):
        wall(m, rect(-long / 2, long / 2, FOOT, eaves), [])
    with m.at(0, 0, BACK + 2, 180):
        rear = [(-x1 + 0.9 + 3.5 * i, -x1 + 3.8 + 3.5 * i, y, y + 2.45, y - 0.1, 3) for i in range(4) for y in (0.1, DECK + 0.1)]
        rear = [hole for hole in rear if hole[2] < 1 or -mid - 5 < hole[0] < -mid + 2.4]
        wall(m, [(-x, y) for x, y in reversed(gabled)], rear)
        # The smaller gable carries the clock and the name.
        clock(m, -mid, 9.75)
        m.text(SIGN, "CELTIC MANOR", 0.62, -mid, 7.55, 0.02, 0.08)


def link(m: Model) -> None:
    """The glass hall between the two, under a lower roof, and the flat canopy in front."""
    x0, x1 = HALL[1], WING[0]
    with m.at(0, 0, -3.0):
        m.glass("office", x0, x1, 0.05, 3.3, 0, 0)
        m.panel(WALL, rect(x0, x1, 3.3, 5.0))
        if not m.far:
            for i in range(9):
                x = x0 + (x1 - x0) * i / 8
                m.box(FRAME, x - 0.05, x + 0.05, 0, 3.3, 0, 0.1, skip="kbt")
            m.box(FRAME, x0, x1, 2.35, 2.47, 0, 0.1, skip="klr")
            window(m, -1.2, 1.2, 3.7, 4.6, 3.3, 3)
            m.box(FRAME, -1.3, 1.3, 3.6, 4.7, -0.05, 0.05, skip="k")
            m.glass("home", -1.2, 1.2, 3.7, 4.6, 0.06, 3.3)
    m.add(SLATE, [(x0, 4.9, -2.5), (x1, 4.9, -2.5), (x1, 9.6, -10.5), (x0, 9.6, -10.5)], [(0, 1, 2, 3)])
    m.add(SLATE, [(x1, 4.9, -18.5), (x0, 4.9, -18.5), (x0, 9.6, -10.5), (x1, 9.6, -10.5)], [(0, 1, 2, 3)])
    m.box(OAK, x0, x1, 4.7, 4.92, -2.75, -2.45, skip="k")
    with m.at(0, 0, BACK + 3, 180):
        wall(m, rect(x0, x1, FOOT, 5.0), [(-4.4 + 3 * i, -1.9 + 3 * i, 0.1, 2.5, 0, 3) for i in range(3)])
    # The canopy over the way in.
    a, b, z1 = -4.4, 4.4, 14.5
    m.box(SOFFIT, a, b, 3.55, 3.62, -3, z1, skip="tk")
    m.box(OAK, a, b, 3.62, 4.05, -3, z1, skip="k")
    m.box("painted-metal #5a5f63", a - 0.12, b + 0.12, 4.05, 4.17, -3, z1 + 0.12, skip="k")
    for x in (a + 1.0, b - 1.0):
        for z in (5.4, z1 - 1.0):
            m.box(STONE, x - 0.62, x + 0.62, -0.4, 3.55, z - 0.62, z + 0.62, skip="bt")
            m.box(CAP, x - 0.72, x + 0.72, -0.4, 0.3, z - 0.72, z + 0.72, skip="b")
            if not m.far:
                m.box("light-lantern", x - 0.1, x + 0.1, 3.0, 3.35, z + 0.63, z + 0.76)
    if not m.far:
        for z in (1.0, 4.0, 7.5, 10.5):
            for x in (-1.6, 1.6):
                m.box(TUBE, x - 0.16, x + 0.16, 3.52, 3.545, z - 0.16, z + 0.16, skip="t")
    m.box(PAVING, x0, x1, -0.4, 0.06, -3, 4.2, skip="bk")


def veranda(m: Model) -> None:
    """Two decks of oak on the side of the course, the upper one under a slate roof. Seen from the course."""
    x0, x1 = -WING[1], -HALL[0]
    deep = VERANDA
    with m.at(0, 0, BACK, 180):
        m.box(PAVING, x0, x1, FOOT, 0.02, -2, deep, skip="kb")
        m.box(BOARDS, x0, x1, DECK - 0.12, DECK, -2, deep, skip="k")
        m.box(OAK, x0, x1, DECK - 0.45, DECK - 0.1, deep - 0.2, deep + 0.05)
        high, low = 7.0, 6.1
        count = 11
        for i in range(count + 1):
            x = x0 + 0.2 + (x1 - x0 - 0.4) * i / count
            m.box(OAK, x - 0.17, x + 0.17, FOOT, low, deep - 0.3, deep + 0.08, skip="b")
            if m.near:
                for s in (-1, 1):
                    if 0 < i + s < count + 1:
                        m.bar(OAK, (x, low - 0.9, deep - 0.17), (x + s * 0.75, low - 0.05, deep - 0.17), 0.12)
        m.box(OAK, x0, x1, low - 0.05, low + 0.25, deep - 0.3, deep + 0.02)
        # The roof stops short of the two gables, so that they stand clear above it.
        m.add(SLATE, [(x0 - 0.4, low + 0.2, deep + 0.6), (x1 + 0.4, low + 0.2, deep + 0.6), (x1 + 0.4, high + 0.3, -0.1), (x0 - 0.4, high + 0.3, -0.1)], [(0, 1, 2, 3)])
        m.add(BOARDS, [(x0 - 0.4, low + 0.1, deep + 0.6), (x1 + 0.4, low + 0.1, deep + 0.6), (x1 + 0.4, high + 0.2, -0.1), (x0 - 0.4, high + 0.2, -0.1)], [(3, 2, 1, 0)])
        m.box(OAK, x0 - 0.4, x1 + 0.4, low - 0.02, low + 0.22, deep + 0.52, deep + 0.62, skip="k")
        for y in (DECK, 0.02):
            m.box(OAK, x0, x1, y + 1.0, y + 1.09, deep - 0.24, deep - 0.08)
            if m.far:
                m.box(RAIL, x0, x1, y + 0.45, y + 0.6, deep - 0.18, deep - 0.14, skip="klrb")
                continue
            for k in range(1, 7 if m.near else 4):
                rail = y + (0.145 * k if m.near else 0.25 * k)
                m.box(RAIL, x0, x1, rail - 0.012, rail + 0.012, deep - 0.17, deep - 0.146, skip="lr")
        if m.near:
            for x in (-16, -11.5, -7, 7.5, 12, 16.5):
                table(m, x, DECK, 2.4)
                table(m, x + 1.2, 0.02, 2.4)


def table(m: Model, x: float, y: float, z: float) -> None:
    m.turned(OAK, [(0, y + 0.7), (0.5, y + 0.7), (0.5, y + 0.75), (0, y + 0.75)], 8, x, z)
    m.turned(BLACK, [(0.25, y), (0.04, y + 0.06), (0.04, y + 0.7)], 5, x, z)
    for i in range(4):
        a = math.tau * (i + 0.5) / 4
        with m.at(x + 0.95 * math.cos(a), y, z - 0.95 * math.sin(a), math.degrees(a) - 90):
            m.box(OAK, -0.23, 0.23, 0.4, 0.45, -0.22, 0.22)
            m.box(OAK, -0.23, 0.23, 0.5, 0.88, -0.24, -0.2)
            for px in (-0.2, 0.2):
                for pz in (-0.19, 0.19):
                    m.box(BLACK, px - 0.018, px + 0.018, 0, 0.4, pz - 0.018, pz + 0.018, skip="bt")


def forecourt(m: Model) -> None:
    """Pale slabs along the front, and the low stone end of the terrace."""
    x0, x1, _, _ = HALL
    m.box(PAVING, x0 - 1, x1, -0.4, 0.04, 0, OUT + 0.6, skip="bk")
    m.box(PAVING, WING[0], WING[1], -0.4, 0.04, -1.2, 2.0, skip="bk")


def clubhouse(m: Model) -> None:
    hall(m)
    wing(m)
    link(m)
    veranda(m)
    forecourt(m)


def solid(m: Model) -> None:
    for (x0, x1, eaves, ridge), z0, z1 in ((HALL, BACK, 0), (WING, BACK + 2, -1.2)):
        mid = (x0 + x1) / 2
        m.box("solid", x0, x1, FOOT, eaves, z0, z1, skip="b")
        m.panel("solid", [(x0 - 0.6, eaves - 0.4), (x1 + 0.6, eaves - 0.4), (mid, ridge + 0.3)], [], OUT if x0 < 0 else 0, z0 - 0.6)
    m.box("solid", HALL[1], WING[0], FOOT, 5.0, BACK + 3, -3, skip="b")
    m.box("solid", -4.4, 4.4, 3.55, 4.15, -3, 14.5)
    m.box("solid", HALL[1], WING[0], -0.4, 0.06, -3, 4.2, skip="b")
    m.box("solid", HALL[0] - 1, HALL[1], -0.4, 0.04, 0, OUT + 0.6, skip="b")
    m.box("solid", WING[0], WING[1], -0.4, 0.04, -1.2, 2.0, skip="b")
    for x in (-3.4, 3.4):
        for z in (5.4, 13.5):
            m.box("solid", x - 0.7, x + 0.7, -0.4, 3.55, z - 0.7, z + 0.7, skip="b")
    for x in (HALL[0] + 0.1, HALL[1] - 0.1):
        m.box("solid", x - 0.3, x + 0.3, -0.3, 6.7, OUT - 0.8, OUT - 0.2, skip="b")
    m.box("solid", HALL[0] - 1.0, HALL[0], FOOT, 14.4, BACK / 2 + 2.9, BACK / 2 + 5.0, skip="b")
    with m.at(0, 0, BACK, 180):
        x0, x1, deep = -WING[1], -HALL[0], VERANDA
        m.box("solid", x0, x1, FOOT, 0.02, -2, deep, skip="b")
        m.box("solid", x0, x1, DECK - 0.4, DECK, -2, deep)
        m.box("solid", x0, x1, 0, 1.05, deep - 0.25, deep - 0.05)
        m.box("solid", x0, x1, DECK, DECK + 1.05, deep - 0.25, deep - 0.05)
        m.box("solid", x0, x1, 6.1, 6.6, -0.1, deep + 0.6)
        for i in range(12):
            x = x0 + 0.2 + (x1 - x0 - 0.4) * i / 11
            m.box("solid", x - 0.17, x + 0.17, FOOT, 6.2, deep - 0.34, deep, skip="b")


def build(_params: dict) -> None:
    build_levels(clubhouse, solid, seed=2010)
