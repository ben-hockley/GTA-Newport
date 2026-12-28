"""The pitch at Rodney Parade with its lines, posts and boards, the open north terrace, and the changing rooms at the south end."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from badges import flag  # noqa: E402
from stadium import *  # noqa: E402, F403

GRASS = ("concrete-ground #4c6b30", "concrete-ground #5c7d3a")
WORN = "concrete-ground #7a6a3c"
LINE = "painted-metal #dfe3da"
POST = "painted-metal #e2e3df"
CABIN = "painted-metal #b9bab4"
SCREEN = "light-board"
NORTH = -62.0
"""The front of the north terrace."""


def line(m: Model, x0: float, x1: float, z0: float, z1: float) -> None:
    m.add(LINE, [(x0, 0.035, z0), (x0, 0.035, z1), (x1, 0.035, z1), (x1, 0.035, z0)], [(0, 1, 2, 3)])


def turf(m: Model) -> None:
    # Mown in stripes from side to side.
    stripes = 20
    for i in range(stripes):
        a, b = -EDGE_Z + 2 * EDGE_Z * i / stripes, -EDGE_Z + 2 * EDGE_Z * (i + 1) / stripes
        m.add(GRASS[i % 2], [(-EDGE_X, 0, a), (-EDGE_X, 0, b), (EDGE_X, 0, b), (EDGE_X, 0, a)], [(0, 1, 2, 3)])
    # The path round it, and its edge.
    for x0, x1, z0, z1 in ((-37.3, -EDGE_X, -61.8, 61), (EDGE_X, 37.3, -61.8, 61), (-EDGE_X, EDGE_X, -61.8, -EDGE_Z), (-EDGE_X, EDGE_X, EDGE_Z, 61)):
        m.box(CONCRETE, x0, x1, FOOT, -0.01, z0, z1, skip="b")
    w = 0.06
    for x in (-HALF_X, HALF_X):
        line(m, x - w, x + w, -HALF_Z - GOAL, HALF_Z + GOAL)
    for z in (-HALF_Z - GOAL, -HALF_Z, HALF_Z, HALF_Z + GOAL, 0):
        line(m, -HALF_X, HALF_X, z - w, z + w)
    for s in (-1, 1):
        line(m, -HALF_X, HALF_X, s * (HALF_Z - 21) - w, s * (HALF_Z - 21) + w)
        if m.far:
            continue
        for z in (s * 9.6, s * (HALF_Z - 5)):
            for i in range(11):
                x = -HALF_X + 4 + i * (2 * HALF_X - 8) / 10
                line(m, x - 1.1, x + 1.1, z - w, z + w)
        for x in (-HALF_X + 5, -HALF_X + 15, HALF_X - 15, HALF_X - 5):
            for i in range(5):
                z = s * (HALF_Z - 5 - i * 9.4)
                line(m, x - w, x + w, z - 1.1, z + 1.1)
    if m.near:
        # Worn in front of the posts.
        for s in (-1, 1):
            m.add(WORN, [(1.7 * math.cos(math.tau * i / 12), 0.02, s * (HALF_Z - 1.6) - 1.0 * math.sin(math.tau * i / 12)) for i in range(12)], [tuple(range(12))])


def posts(m: Model) -> None:
    for s in (-1, 1):
        z = s * HALF_Z
        for x in (-2.8, 2.8):
            m.turned(POST, [(0.075, 0), (0.06, 6), (0.035, 13.5)], 8 if m.near else 4, x, z)
            # Pads in the bands of the club.
            for y0, y1, colour in ((0, 0.65, BLACK), (0.65, 1.25, AMBER), (1.25, 1.9, BLACK)):
                m.box(colour, x - 0.24, x + 0.24, y0, y1, z - 0.24, z + 0.24, skip="b" if y1 > 1.5 else "bt", chamfer=0.06)
        m.box(POST, -2.8, 2.8, 2.95, 3.05, z - 0.05, z + 0.05)
        if m.far:
            continue
        for x in (-HALF_X, HALF_X):
            for zz in (z, z + s * GOAL):
                m.box(POST, x - 0.02, x + 0.02, 0, 1.2, zz - 0.02, zz + 0.02, skip="b")
                m.box(AMBER, x, x + 0.42, 0.88, 1.2, zz - 0.01, zz + 0.01)


def north(m: Model) -> None:
    """Bare steps with barriers, a red and white awning at one side and a wall behind."""
    x0, x1, rows = -35.0, 34.0, 9
    with m.at(0, 0, NORTH, 0):
        for i in range(rows if not m.far else 1):
            if m.far:
                m.add(STEP, [(x0, 0.3, 0), (x1, 0.3, 0), (x1, 2.4, -7.2), (x0, 2.4, -7.2)], [(0, 1, 2, 3)])
            else:
                m.box(STEP, x0, x1, 0.24 * i, 0.3 + 0.24 * i, -0.8 * (i + 1), -0.8 * i, skip="bk")
        m.box(BRICK, x0, x1, FOOT, 3.6, -7.6, -7.2, skip="b")
        m.box(CONCRETE, x0 - 0.1, x1 + 0.1, 3.6, 3.72, -7.7, -7.1)
        if not m.far:
            for i in range(10):
                x = x0 + 4 + i * (x1 - x0 - 8) / 9
                k = 2 if i % 2 else 5
                y = 0.3 + 0.24 * k
                m.bar(AMBER, (x - 1.7, y + 1.05, -0.8 * k - 0.4), (x + 1.7, y + 1.05, -0.8 * k - 0.4), 0.07)
                for dx in (-1.5, 0, 1.5):
                    m.box(AMBER, x + dx - 0.03, x + dx + 0.03, y, y + 1.05, -0.8 * k - 0.43, -0.8 * k - 0.37, skip="b")
        # The awning.
        for i in range(8):
            a, b = 4 + i * 3.4, 4 + (i + 1) * 3.4
            m.add(RED if i % 2 else POST, [(a, 4.4, -3.0), (b, 4.4, -3.0), (b, 5.2, -7.4), (a, 5.2, -7.4)], [(0, 1, 2, 3), (3, 2, 1, 0)])
        if not m.far:
            for i in range(5):
                x = 4 + i * 6.8
                m.box(RAIL, x - 0.05, x + 0.05, 1.2, 4.4, -3.1, -3.0, skip="b")


def flags(m: Model) -> None:
    for x, z in ((-34.0, -59.8), (34.0, -59.8), (-34.0, 59.6), (34.0, 59.6)):
        flag(m, x, z, 0, 7.5)


def south(m: Model) -> None:
    """Changing rooms and boxes in a white steel frame, a big screen, and a small open stand for visitors."""
    with m.at(-14, 0, 66, 180):
        m.box(CABIN, -11, 11, FOOT, 8.6, -7, 0, skip="b")
        m.box("roofing-felt", -11.3, 11.3, 8.6, 8.8, -7.3, 1.9)
        for i in range(3):
            y = 0.4 + i * 2.8
            count = 8 if not m.far else 2
            for x in spread(count, 21):
                m.glass("office", x - 10.5 / count + 0.12, x + 10.5 / count - 0.12, y + 0.5, y + 2.1, 0.02, y)
            if i:
                m.box(RAIL, -11, 11, y - 0.22, y, 0, 1.7, skip="k")
                if not m.far:
                    rail(m, (-11, y, 1.65), (11, y, 1.65), 1.0, 3, 2.0)
        if not m.far:
            for x in (-11, -3.7, 3.7, 11):
                m.box(RAIL, x - 0.07, x + 0.07, FOOT, 8.6, 1.6, 1.74, skip="b")
            m.box(AMBER, -6, 6, 5.4, 6.0, 1.7, 1.76)
            m.text(BLACK, "CROESO I ROWDY PARADE", 0.36, 0, 5.53, 1.76, 0.02)
    # The way out for the players.
    m.box(RED, -4.2, -1.4, 2.5, 2.62, 61, 66)
    for x in (-4.2, -1.45):
        m.box(RAIL, x, x + 0.05, 0, 2.5, 61, 61.05)
    # The screen.
    m.box("painted-metal #1d1e20", 3, 12, 3.4, 9.0, 66, 66.7)
    m.add(SCREEN, [(3.25, 3.65, 65.97), (11.75, 3.65, 65.97), (11.75, 8.75, 65.97), (3.25, 8.75, 65.97)], [(3, 2, 1, 0)])
    for x in (4.2, 10.8):
        m.box(STEEL, x - 0.15, x + 0.15, FOOT, 3.4, 66.2, 66.5, skip="b")
    if not m.far:
        with m.at(7.5, 0, 65.95, 180):
            m.text(BLACK, "WYVERNS  0", 0.8, 0, 6.9, 0, 0.03)
            m.text(BLACK, "YMWELWYR  0", 0.8, 0, 5.5, 0, 0.03)
            m.text(RED, "NOS WENER 19:30", 0.5, 0, 4.3, 0, 0.03)
    # Seats for visitors.
    with m.at(25, 0, 62.5, 90):
        m.box(CONCRETE, -0.05, 0.1, FOOT, 0.5, -10.5, 10.5, skip="b")
        tier(m, 0, 0.3, 1, 0, 21, 7, 0.78, 0.3, [(-0.6, 0.6)], first=2) if not m.far else m.add(BLACK, [(0, 0.4, -10.5), (0, 0.4, 10.5), (-5.4, 2.6, 10.5), (-5.4, 2.6, -10.5)], [(3, 2, 1, 0)])
        m.box("painted-metal #1d1e20", -5.7, -5.5, FOOT, 3.6, -10.5, 10.5, skip="b")





CORNERS = ((-41.4, -36.0, -61.8, -57.0, -1), (37.3, 51.5, 53.6, 61.0, 1))
"""Level ground at two corners, where people, mowers and motorbikes come in. The last number is the way out along z."""


def ways_in(m: Model, slot: str, foot: str) -> None:
    for x0, x1, z0, z1, out in CORNERS:
        m.box(foot, x0, x1, FOOT, -0.012, z0, z1, skip="b")
        x1 = min(x1, x0 + 9)
        a, b = (z0, z0 - 11) if out < 0 else (z1, z1 + 11)
        top = [(x0, -0.012, a), (x1, -0.012, a), (x1, -0.75, b), (x0, -0.75, b)]
        m.add(slot, top, [(0, 1, 2, 3) if out < 0 else (3, 2, 1, 0)])
        for x, way in ((x0, 1), (x1, -1)):
            side = [(x, -0.012, a), (x, -0.75, b), (x, FOOT, b), (x, FOOT, a)]
            m.add(foot, side, [(0, 1, 2, 3)[:: way * out]])


def shape(m: Model) -> None:
    turf(m)
    ways_in(m, "concrete-ground #6d6b66", CONCRETE)
    posts(m)
    north(m)
    south(m)
    flags(m)
    # Boards face the pitch on all sides.
    y = 0.0
    hoardings(m, (-36.9, 57), (-36.9, -57), 0, y)
    hoardings(m, (36.9, -57), (36.9, 57), 3, y)
    hoardings(m, (-34, -60.6), (34, -60.6), 1, y)
    hoardings(m, (34, 60.4), (-0.6, 60.4), 5, y)
    hoardings(m, (-5.2, 60.4), (-34, 60.4), 2, y)


def solid(m: Model) -> None:
    ways_in(m, "solid", "solid")
    m.box("solid", -37.3, 37.3, FOOT, 0, -61.8, 61, skip="b")
    for s in (-1, 1):
        for x in (-2.8, 2.8):
            m.box("solid", x - 0.2, x + 0.2, 0, 13, s * HALF_Z - 0.2, s * HALF_Z + 0.2, skip="b")
        m.box("solid", -2.8, 2.8, 2.95, 3.05, s * HALF_Z - 0.05, s * HALF_Z + 0.05)
    m.add("solid", [(-35, 0.05, NORTH), (34, 0.05, NORTH), (34, 2.4, NORTH - 7.2), (-35, 2.4, NORTH - 7.2)], [(0, 1, 2, 3)])
    m.box("solid", -35, 34, FOOT, 3.7, NORTH - 7.6, NORTH - 7.2, skip="b")
    m.box("solid", -25, -3, FOOT, 8.8, 66, 73, skip="b")
    m.box("solid", 3, 12, FOOT, 9.0, 66, 66.7, skip="b")
    m.add("solid", [(14.5, 0.5, 62.5), (35.5, 0.5, 62.5), (35.5, 2.7, 68), (14.5, 2.7, 68)], [(3, 2, 1, 0)])
    m.box("solid", 14.5, 35.5, FOOT, 3.6, 68, 68.2, skip="b")
    m.box("solid", 14.5, 35.5, FOOT, 0.5, 62.4, 62.6, skip="b")
    for x in (-36.9, 36.9):
        m.box("solid", x - 0.06, x + 0.06, 0, 0.94, -57, 57, skip="b")
    m.box("solid", -34, 34, 0, 0.94, -60.66, -60.56, skip="b")
    m.box("solid", -0.6, 34, 0, 0.94, 60.36, 60.46, skip="b")
    m.box("solid", -34, -5.2, 0, 0.94, 60.36, 60.46, skip="b")


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=50)
