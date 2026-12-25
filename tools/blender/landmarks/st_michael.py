"""St Michael's Roman Catholic church in Pill, of 1887 (Cadw 18175).

Brown Pennant rubble with cream dressings. The west front looks towards +z, with the tower to its right. The real tower is
36 m high with its spirelet. The game's church is about four fifths of the length. y 0 is the pavement.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from parts import Model, arch, build_levels, rect  # noqa: E402

RUBBLE = "rubble-stone #7d6a58"
CREAM = "bath-stone"
SLATE = "slate-roof"
GREEN = "painted-metal #5f8a78"
DOOR = "painted-metal #5a2a22"
LEAD = "painted-metal #6d7376"

HALF, AISLE = 4.6, 8.4
"""Half the width of the nave, and with its aisles."""
WALL, RIDGE, SIDE = 9.6, 15.4, 4.6
LONG = 30.0
TOWER = 3.0
HIGH = 21.5


def pointed(m: Model, x: float, y: float, width: float, height: float):
    return arch(x, y, width, height, width * 0.85, 6 if m.near else 3, pointed=True)


def tall(m: Model, x: float, y: float, width: float, height: float, lights: int = 1, z: float = 0.0) -> None:
    """A pointed window with stone round it, set on the face of a wall."""
    outline = pointed(m, x, y, width, height)
    if m.far:
        m.panel("glass-stained", outline, [], z + 0.04)
        return
    m.panel("glass-stained", outline, [], z + 0.02)
    m.frame(CREAM, outline, 0.2, z - 0.05, z + 0.13)
    for i in range(1, lights):
        px = x - width / 2 + width * i / lights
        m.box(CREAM, px - 0.06, px + 0.06, y, y + height - width * 0.5, z, z + 0.1, skip="kbt")
    if m.near and lights > 1:
        # Tracery: a ring above the lights.
        r = width * 0.2
        m.rod(CREAM, [(x + r * math.cos(math.tau * i / 14), y + height - width * 0.55 + r * math.sin(math.tau * i / 14), z + 0.05) for i in range(14)], 0.06, 5, up=(0, 0, 1), closed=True)


def buttress(m: Model, x: float, high: float, z: float = 0.0, deep: float = 0.8) -> None:
    m.box(RUBBLE, x - 0.35, x + 0.35, -0.8, high * 0.6, z, z + deep, skip="kb")
    m.box(RUBBLE, x - 0.35, x + 0.35, high * 0.6, high, z, z + deep * 0.55, skip="kb")
    if not m.far:
        m.box(CREAM, x - 0.4, x + 0.4, high * 0.6, high * 0.6 + 0.14, z, z + deep + 0.04, skip="k")
        m.box(CREAM, x - 0.4, x + 0.4, high, high + 0.14, z, z + deep * 0.55 + 0.04, skip="k")


def church(m: Model) -> None:
    # The west gable.
    m.panel(RUBBLE, [(-HALF, -0.8), (HALF, -0.8), (HALF, WALL), (0, RIDGE), (-HALF, WALL)], [], 0, -0.5)
    tall(m, 0, 5.2, 3.4, 6.4, 4)
    for side in (-1, 1):
        m.bar(CREAM, (side * (HALF + 0.15), WALL + 0.1, -0.1), (0, RIDGE + 0.25, -0.1), 0.6, 0.24)
        buttress(m, side * (HALF - 0.4), 8.6)
    m.box(CREAM, -0.09, 0.09, RIDGE, RIDGE + 1.5, -0.2, -0.02)
    m.box(CREAM, -0.45, 0.45, RIDGE + 0.85, RIDGE + 1.03, -0.2, -0.02)
    # The door stands forward under a gable of its own.
    m.panel(RUBBLE, [(-2.2, -0.8), (2.2, -0.8), (2.2, 3.0), (0, 5.2), (-2.2, 3.0)], [] if m.far else [pointed(m, 0, 0, 2.0, 3.4)], 1.3, 0, reveal=CREAM, inside="")
    m.panel(DOOR, pointed(m, 0, 0, 2.0, 3.4), [], 1.32 if m.far else 0.75)
    for side in (-1, 1):
        m.bar(CREAM, (side * 2.35, 2.9, 1.25), (0, 5.35, 1.25), 0.4, 0.2)
    if m.near:
        m.box("painted-metal #2a1512", -0.02, 0.02, 0, 3.1, 0.75, 0.78, skip="k")
        for y in (0.7, 2.0):
            m.box("painted-metal #1c1c1c", -0.85, 0.85, y, y + 0.07, 0.75, 0.79, skip="k")
    for i in range(3):
        m.box(CREAM, -1.9 - i * 0.3, 1.9 + i * 0.3, -0.8, -0.15 * i, 0, 1.5 + i * 0.35, skip="kb")
    # Nave and aisles.
    bays = 6
    step = (LONG - 1) / bays
    for side in (-1, 1):
        with m.at(0, 0, -LONG / 2, 90 * side):
            half = LONG / 2
            m.add(RUBBLE, [(-half, SIDE, HALF), (half, SIDE, HALF), (half, WALL, HALF), (-half, WALL, HALF)], [(0, 1, 2, 3)])
            m.add(RUBBLE, [(-half, -0.8, AISLE), (half, -0.8, AISLE), (half, SIDE, AISLE), (-half, SIDE, AISLE)], [(0, 1, 2, 3)])
            m.add(SLATE, [(-half, SIDE - 0.05, AISLE + 0.25), (half, SIDE - 0.05, AISLE + 0.25), (half, SIDE + 2.2, HALF), (-half, SIDE + 2.2, HALF)], [(0, 1, 2, 3)])
            m.add(SLATE, [(-half, WALL - 0.12, HALF + 0.3), (half, WALL - 0.12, HALF + 0.3), (half, RIDGE + 0.1, 0), (-half, RIDGE + 0.1, 0)], [(0, 1, 2, 3)])
            for i in range(bays):
                x = -half + 0.5 + step * (i + 0.5)
                if m.far and i % 2:
                    continue
                tall(m, x, 1.3, 1.5, 2.5, 2, AISLE)
                for d in (-0.75, 0.75):
                    tall(m, x + d, 7.3, 0.75, 1.7, 1, HALF)
                if not m.far:
                    buttress(m, x - step / 2, SIDE - 0.5, AISLE)
        # The aisle's own end wall, towards the street.
        x0, x1 = sorted((side * HALF, side * AISLE))
        if side < 0:
            m.panel(RUBBLE, [(x0, -0.8), (x1, -0.8), (x1, SIDE + 2.2), (x0, SIDE)], [], -0.02, -0.5)
            tall(m, side * 6.5, 1.5, 1.4, 2.6, 2, -0.02)
    # The east end is flat, with a sanctuary a little lower.
    with m.at(0, 0, -LONG, 180):
        m.panel(RUBBLE, [(-AISLE, -0.8), (AISLE, -0.8), (AISLE, SIDE), (HALF, SIDE + 2.2), (HALF, WALL), (0, RIDGE), (-HALF, WALL), (-HALF, SIDE + 2.2), (-AISLE, SIDE)])
        tall(m, 0, 4.0, 3.0, 6.0, 3)
    # A row of green ventilators along the ridge.
    for i in range(3):
        z = -6 - i * 8.5
        m.box(GREEN, -0.5, 0.5, RIDGE - 0.2, RIDGE + 0.7, z - 0.5, z + 0.5, skip="b")
        m.prism(GREEN, [(-0.62, z - 0.62), (0.62, z - 0.62), (0.62, z + 0.62), (-0.62, z + 0.62)], RIDGE + 0.7, RIDGE + 3.4, taper=[(-0.03, z - 0.03), (0.03, z - 0.03), (0.03, z + 0.03), (-0.03, z + 0.03)])
    tower(m)


def tower(m: Model) -> None:
    x, z = AISLE - TOWER + 1.2, -TOWER + 0.4
    with m.at(x, 0, z):
        t = TOWER
        m.box(RUBBLE, -t, t, -0.8, HIGH, -t, t, skip="bt")
        for turn in (0, 90, 180, -90):
            with m.at(0, 0, 0, turn):
                if turn in (0, 90):
                    tall(m, 0, 1.6, 1.3, 3.0, 2, t)
                    tall(m, 0, 7.6, 1.0, 2.4, 1, t)
                for d in (-1.0, 1.0):
                    # The belfry's louvres.
                    outline = pointed(m, d, 14.2, 1.25, 4.4)
                    m.panel("painted-metal #23272a", outline, [], t + 0.02)
                    if not m.far:
                        m.frame(CREAM, outline, 0.2, t - 0.05, t + 0.14)
                        for k in range(8 if m.near else 0):
                            m.box(LEAD, d - 0.6, d + 0.6, 14.4 + k * 0.42, 14.5 + k * 0.42, t, t + 0.12, skip="klr")
                if not m.far:
                    for y in (6.4, 13.2, 19.4):
                        m.box(CREAM, -t - 0.12, t + 0.12, y, y + 0.28, t - 0.1, t + 0.14, skip="k")
                    for side in (-1, 1):
                        buttress(m, side * (t - 0.35), 16, t, 0.75)
                # Battlements.
                m.box(CREAM, -t - 0.15, t + 0.15, HIGH - 0.5, HIGH, t - 0.2, t + 0.2, skip="")
                for k in range(4):
                    a = -t + 0.55 + k * (2 * t - 1.1) / 3
                    m.box(CREAM, a - 0.42, a + 0.42, HIGH, HIGH + 0.85, t - 0.2, t + 0.15, skip="b")
        for sx in (-1, 1):
            for sz in (-1, 1):
                a, b = sx * t, sz * t
                m.box(CREAM, a - 0.42, a + 0.42, HIGH - 0.6, HIGH + 1.6, b - 0.42, b + 0.42, skip="b")
                m.prism(CREAM, [(a - 0.5, b - 0.5), (a + 0.5, b - 0.5), (a + 0.5, b + 0.5), (a - 0.5, b + 0.5)], HIGH + 1.6, HIGH + 4.4, taper=[(a - 0.03, b - 0.03), (a + 0.03, b - 0.03), (a + 0.03, b + 0.03), (a - 0.03, b + 0.03)])
        m.box(LEAD, -t, t, HIGH - 0.2, HIGH, -t, t, skip="blrfk")
        # A small spire of lead at one corner of the roof, over the stair.
        m.turned(CREAM, [(1.05, HIGH), (1.05, HIGH + 3.2), (1.25, HIGH + 3.4)], 8, -t + 1.3, -t + 1.3)
        m.turned(LEAD, [(1.25, HIGH + 3.4), (0.06, HIGH + 9.0), (0, HIGH + 9.0)], 8, -t + 1.3, -t + 1.3)
        m.box(LEAD, -t + 1.25, -t + 1.35, HIGH + 9.0, HIGH + 10.4, -t + 1.25, -t + 1.35, skip="b")


def solid(m: Model) -> None:
    m.box("solid", -AISLE, AISLE, -0.8, SIDE + 1, -LONG, 0, skip="b")
    m.prism("solid", [(-HALF, 0), (HALF, 0), (HALF, -LONG), (-HALF, -LONG)], SIDE + 1, WALL, top=False)
    m.prism("solid", [(-HALF, 0), (HALF, 0), (HALF, -LONG), (-HALF, -LONG)], WALL, RIDGE, taper=[(-0.05, 0), (0.05, 0), (0.05, -LONG), (-0.05, -LONG)])
    m.box("solid", -2.2, 2.2, -0.8, 4, 0, 1.3, skip="b")
    x, z = AISLE - TOWER + 1.2, -TOWER + 0.4
    m.box("solid", x - TOWER, x + TOWER, -0.8, HIGH + 0.8, z - TOWER, z + TOWER, skip="b")


def build(_params: dict) -> None:
    build_levels(church, solid, seed=1887)
