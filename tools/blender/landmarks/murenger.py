"""Ye Olde Money Launderer on High Street, the Murenger House of the real city: a narrow inn with three storeys that lean out over the street.

y 0 is the pavement at the middle of the front, and z 0 the wall of the ground floor.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from fronts import chimney  # noqa: E402
from letters import BLACKLETTER, write  # noqa: E402
from parts import Model, build_levels, rect  # noqa: E402
from street import light  # noqa: E402

OAK = "timber-painted #1b1916"
PLASTER = "render #ded9cb"
SIDE = "render #cfcabc"
PUB = "painted-metal #14171a"
TILES = "clay-roof #6e4538"
INK = "render #0c0d10"
FLOWERS = ("painted-metal #c8324e", "painted-metal #e06a86", "painted-metal #3f6a2c", "painted-metal #4f7d34")
GOLD = "painted-metal #a98a45"
BRICK = "red-brick"
STONE = "bath-stone"

HALF = 4.3
BACK = -10.5
FLOORS = (3.25, 6.0, 8.75)
APEX = 13.4
OUT = (0.35, 0.7, 1.05)
"""How far each storey stands out past the ground floor."""


NAME = {"Ye Olde": (11.14, 1.25), "Money": (10.16, 1.6), "Launderer": (9.2, 2.2)}
"""The lines on the gable, with the height of their feet and half the width that each has."""


def pub(m: Model) -> None:
    """The black front of the bar, with its door on the left and a long window of small panes."""
    top = FLOORS[0]
    m.box(PUB, -HALF, HALF, top - 0.62, top, -0.3, 0.16, skip="k")
    m.box(PUB, -HALF, HALF, -0.6, 0.62, -0.3, 0.08, skip="kb")
    m.glass("home", -1.7, HALF - 0.35, 0.62, top - 0.62, -0.1, 0)
    for x in (-HALF, -3.35, -2.0, HALF - 0.35):
        m.box(PUB, x, x + 0.32, -0.6, top - 0.6, -0.3, 0.16, skip="kbt")
    # The door, in a shallow porch.
    m.box(PUB, -3.05, -2.0, 0.02, top - 0.6, -0.65, -0.55, skip="kb")
    m.glass("home", -2.85, -2.2, 1.2, 2.2, -0.54, 0)
    m.glass("home", -HALF + 0.32, -3.35, 0.9, top - 0.75, -0.08, 0)
    if m.far:
        return
    m.box("painted-metal #0d0f11", -HALF - 0.05, HALF + 0.05, top - 0.02, top + 0.1, -0.05, 0.34, skip="k")
    for i in range(1, 6):
        x = -1.7 + (HALF - 0.35 + 1.7) * i / 6
        m.box(PUB, x - 0.04, x + 0.04, 0.62, top - 0.62, -0.12, 0.04, skip="kbt")
    if m.near:
        m.box(PUB, -1.7, HALF - 0.35, 2.05, 2.12, -0.12, 0.03, skip="klr")
        m.box(GOLD, -2.72, -2.33, 0.92, 1.02, -0.55, -0.53, skip="k")
        for i in range(24):
            # Leaded lights.
            x = -1.7 + (HALF - 0.35 + 1.7) * (i + 0.5) / 24
            m.box("painted-metal #3b4144", x - 0.008, x + 0.008, 0.65, top - 0.65, -0.1, -0.085, skip="klrbt")
        m.text(GOLD, "CWRW  ·  WINES  ·  SPIRITS", 0.2, 1.1, top - 0.44, 0.16, 0.02)


def storey(m: Model, floor: float, out: float, before: float) -> None:
    """Upright studs below, square panels above, and a leaded oriel between them."""
    high = 2.75
    with m.at(0, floor, out):
        m.box(PLASTER, -HALF, HALF, 0, high, -0.4, 0, skip="ktb")
        m.box(OAK, -HALF, HALF, -0.02, 0.0, before - out - 0.1, 0, skip="tfkr")
        wide = 1.55
        if m.far:
            m.glass("home", -wide, wide, 1.15, 2.45, 0.05, 0)
            for y in (0.1, 0.95, 2.6):
                m.box(OAK, -HALF, HALF, y - 0.1, y + 0.1, 0, 0.03, skip="klrbt")
            for i in range(12):
                x = -HALF + 0.2 + i * (2 * HALF - 0.4) / 11
                m.box(OAK, x - 0.09, x + 0.09, 0.1, 0.95, 0, 0.03, skip="kbt")
            return
        beams = ((0.0, 0.2), (0.92, 1.06), (high - 0.2, high))
        for y0, y1 in beams:
            m.box(OAK, -HALF - 0.02, HALF + 0.02, y0, y1, -0.05, 0.07, skip="k")
        studs = 20
        for i in range(studs + 1):
            x = -HALF + 0.09 + i * (2 * HALF - 0.18) / studs
            m.box(OAK, x - 0.085, x + 0.085, 0.2, 0.92, -0.02, 0.05, skip="kbt")
        for side in (-1, 1):
            for x in (wide + 0.12, wide + 0.95, wide + 1.8, HALF - 0.1):
                m.box(OAK, side * x - 0.09, side * x + 0.09, 1.06, high - 0.2, -0.02, 0.05, skip="kbt")
            m.box(OAK, *sorted((side * wide, side * HALF)), 1.72, 1.86, -0.02, 0.045, skip="k")
        # The oriel: a flat front between two slanting cheeks.
        plan = [(-wide, 0), (-wide + 0.35, 0.42), (wide - 0.35, 0.42), (wide, 0)]
        m.prism(OAK, plan, 1.0, 1.18, bottom=True)
        m.prism(OAK, plan, 2.42, 2.6)
        for (ax, az), (bx, bz) in zip(plan, plan[1:]):
            m.add("glass-home", [(ax, 1.18, az), (bx, 1.18, bz), (bx, 2.42, bz), (ax, 2.42, az)], [(0, 1, 2, 3)], [[(0.4, 0.95), (0.4 + abs(bx - ax) + abs(bz - az), 0.95), (0.4 + abs(bx - ax) + abs(bz - az), 2.2), (0.4, 2.2)]])
        for x, z in (*plan, (-0.62, 0.42), (0, 0.42), (0.62, 0.42)):
            m.box(OAK, x - 0.05, x + 0.05, 1.18, 2.42, z - 0.05, z + 0.05, skip="bt")
        if m.near:
            for i in range(17):
                x = -1.2 + i * 0.15
                m.box("painted-metal #3b4144", x - 0.007, x + 0.007, 1.18, 2.42, 0.42, 0.432, skip="klrbt")
            for i in range(7):
                m.box("painted-metal #3b4144", -1.2, 1.2, 1.3 + i * 0.17, 1.314 + i * 0.17, 0.42, 0.432, skip="klrbt")
            # The ends of the joists that carry the storey.
            for i in range(17):
                x = -HALF + 0.2 + i * (2 * HALF - 0.4) / 16
                m.box(OAK, x - 0.07, x + 0.07, -0.16, 0, before - out, 0.03, skip="kt")


def house(m: Model) -> None:
    pub(m)
    out = 0.0
    for floor, reach in zip(FLOORS[:2], OUT):
        storey(m, floor, reach, out)
        out = reach
    foot, reach = FLOORS[2], OUT[2]
    eaves = foot + 1.15
    gable = [(-HALF, foot), (HALF, foot), (HALF, eaves), (0, APEX), (-HALF, eaves)]
    window = rect(-0.34, 0.34, 12.1, 12.72)
    with m.at(0, 0, reach):
        m.panel(PLASTER, gable, [] if m.far else [window], 0, -0.3, reveal=OAK, inside="", rim=False)
        m.box(OAK, -HALF, HALF, foot - 0.02, foot, -0.5, 0, skip="tfkr")
        if m.far:
            m.box("painted-metal #22262a", -0.34, 0.34, 12.1, 12.72, 0, 0.03, skip="k")
            # A dark smudge for each line of the name.
            for y, half in NAME.values():
                m.box("painted-metal #6d6a62", -half, half, y + 0.12, y + 0.42, 0, 0.03, skip="k")
        else:
            light(m, "home", window, OAK, 0.16, foot + 2.4, (0.5,), (0.5,))
            m.frame(OAK, window, 0.09, -0.02, 0.05)
            for words, (y, half) in NAME.items():
                write(m, INK, words, 0.74, 0, y, 0, 0.03, BLACKLETTER, room=2 * half)
            m.box(OAK, -HALF - 0.02, HALF + 0.02, foot, foot + 0.2, -0.05, 0.07, skip="k")
            if m.near:
                for i in range(17):
                    x = -HALF + 0.2 + i * (2 * HALF - 0.4) / 16
                    m.box(OAK, x - 0.07, x + 0.07, foot - 0.16, foot, OUT[1] - reach, 0.03, skip="kt")
        # Barge boards.
        for side in (-1, 1):
            m.bar(OAK, (side * (HALF + 0.32), eaves - 0.34, 0.22), (0, APEX + 0.12, 0.22), 0.1, 0.36)
    # The roof runs back from the gable.
    z0, z1 = reach + 0.3, BACK
    over = HALF + 0.35
    drop = (APEX - eaves) / HALF * 0.35
    ridge = APEX + 0.08
    m.add(TILES, [(-over, eaves - drop + 0.08, z0), (0, ridge, z0), (0, ridge, z1), (-over, eaves - drop + 0.08, z1)], [(0, 1, 2, 3)])
    m.add(TILES, [(over, eaves - drop + 0.08, z0), (over, eaves - drop + 0.08, z1), (0, ridge, z1), (0, ridge, z0)], [(0, 1, 2, 3)])
    if not m.far:
        m.box("clay-roof #553428", -0.12, 0.12, ridge - 0.05, ridge + 0.12, z1, z0, skip="b")
    # White side walls, which show where the neighbours are lower or stand back.
    for floor, top, front in ((-1.2, FLOORS[0], 0), (FLOORS[0], FLOORS[1], OUT[0]), (FLOORS[1], FLOORS[2], OUT[1]), (FLOORS[2], eaves, OUT[2])):
        m.box(SIDE, -HALF, HALF, floor, top, BACK, front - 0.02, skip="fbtk")
    with m.at(0, 0, BACK, 180):
        m.panel(SIDE, [(-HALF, -1.2), (HALF, -1.2), (HALF, eaves), (0, APEX), (-HALF, eaves)])
        for y in (1.2, 4.2, 7.0):
            for x in (-2, 2):
                m.glass("home", x - 0.55, x + 0.55, y, y + 1.4, 0.02, y - 0.9)
    chimney(m, BRICK, STONE, HALF - 0.7, -6.2, eaves, APEX + 1.3, 0.8, 1.6, 3)
    chimney(m, BRICK, STONE, -HALF + 0.7, -8.4, eaves, APEX + 0.7, 0.8, 1.2, 2)
    if not m.far:
        baskets(m)
    if m.near:
        # A hanging sign with a purse, for the man who collected the wall tax.
        m.rod(PUB, [(-HALF + 0.2, 5.2, 0.35), (-HALF + 0.2, 5.2, 1.55)], 0.025, 5, up=(0, 1, 0))
        m.box(PUB, -HALF + 0.16, -HALF + 0.24, 4.15, 5.1, 0.72, 1.48)
        for side in (-1, 1):
            with m.at(-HALF + 0.2 + side * 0.04, 4.6, 1.1, 90 * side):
                m.turned(GOLD, [(0, -0.28), (0.2, -0.24), (0.27, -0.06), (0.1, 0.12), (0.16, 0.24), (0, 0.24)], 10)


def baskets(m: Model) -> None:
    """Flowers on iron brackets, and a lantern under each."""
    for x in (-HALF + 0.55, HALF - 0.3):
        y, z = 4.35, OUT[0] + 0.75
        m.bar(PUB, (x, y + 0.75, OUT[0]), (x, y + 0.75, z + 0.1), 0.045)
        m.bar(PUB, (x, y + 0.3, OUT[0]), (x, y + 0.72, z - 0.15), 0.03)
        m.bar(PUB, (x, y + 0.1, z), (x, y + 0.75, z), 0.02)
        m.turned("painted-metal #35582a", [(0, y - 0.42), (0.3, y - 0.25), (0.4, y), (0.28, y + 0.2), (0, y + 0.28)], 8 if m.near else 5, x, z)
        for i in range(44 if m.near else 9):
            turn, up = m.random.uniform(0, math.tau), m.random.uniform(-0.3, 0.24)
            reach, size = 0.42 - abs(up) * 0.35, m.random.uniform(0.04, 0.07) if m.near else 0.12
            px, pz = x + math.cos(turn) * reach, z + math.sin(turn) * reach
            m.box(FLOWERS[0 if i % 5 < 2 else 1 if i % 5 < 4 else 3], px - size, px + size, y + up - size, y + up + size, pz - size, pz + size, skip="b")
        # The lantern hangs on the front of the bar.
        y, z = 2.2, 0.36
        m.box(PUB, x - 0.03, x + 0.03, y + 0.42, y + 0.48, 0.1, z + 0.03)
        m.turned("light-lantern", [(0.07, y - 0.02), (0.13, y + 0.3)], 6, x, z)
        m.turned(PUB, [(0.17, y + 0.29), (0.08, y + 0.42), (0, y + 0.46)], 6, x, z)


def solid(m: Model) -> None:
    eaves = FLOORS[2] + 1.15
    m.box("solid", -HALF, HALF, -1.2, FLOORS[0], BACK, 0.12, skip="b")
    m.box("solid", -HALF, HALF, FLOORS[0], eaves, BACK, OUT[2])
    m.add("solid", [(-HALF - 0.3, eaves - 0.2, 1.3), (HALF + 0.3, eaves - 0.2, 1.3), (0, APEX + 0.1, 1.3), (-HALF - 0.3, eaves - 0.2, BACK), (HALF + 0.3, eaves - 0.2, BACK), (0, APEX + 0.1, BACK)], [(0, 1, 2), (5, 4, 3), (1, 4, 5, 2), (3, 0, 2, 5), (0, 3, 4, 1)])


def build(_params: dict) -> None:
    build_levels(house, solid, seed=53)
