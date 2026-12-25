"""What is left of an old timber wharf on the mud of the Usk: rows of worn piles, a few beams still across them and a leaning ladder.

It runs along x with the river towards +z. y 0 is the top of the tallest piles, and their feet go deep into the bank.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from common import Model, build_levels, math  # noqa: E402

WOOD = "timber-weathered #4b443a"
WET = "timber-weathered #2e3128"
IRON = "painted-metal #4a3a30"
FOOT = -7.5
WEED = -2.6
"""Weed and mud darken the wood below this."""


def piles() -> list[tuple[float, float, float, float, float]]:
    """x, z, the height of the top and two leans."""
    import random

    pick = random.Random(7)
    result = []
    for row, z in enumerate((0.0, 3.2, 6.4)):
        for i in range(9):
            if pick.random() < 0.12 * row:
                continue
            result.append((-12 + 3 * i + pick.uniform(-0.2, 0.2), z + pick.uniform(-0.2, 0.2), -pick.random() ** 2 * (1.6 + row * 0.7), pick.uniform(-0.05, 0.05), pick.uniform(-0.05, 0.05)))
    return result


def shape(m: Model) -> None:
    sides = 8 if m.near else 5 if not m.far else 4
    for x, z, top, a, b in piles():
        def ring(y: float, r: float) -> list[tuple[float, float, float]]:
            return [(x + a * (y - top) + r * math.cos(math.tau * i / sides), y, z + b * (y - top) - r * math.sin(math.tau * i / sides)) for i in range(sides)]

        for slot, y0, y1, r0, r1 in ((WET, FOOT, WEED, 0.21, 0.2), (WOOD, WEED, top - 0.12, 0.19, 0.17)):
            points = [*ring(y0, r0), *ring(y1, r1)]
            faces = [(i, (i + 1) % sides, (i + 1) % sides + sides, i + sides) for i in range(sides)]
            m.add(slot, points, faces)
        # The end grain has rotted to a rough point.
        points = [*ring(top - 0.12, 0.17), (x + 0.04, top + 0.05, z)]
        m.add(WOOD, points, [(i, (i + 1) % sides, sides) for i in range(sides)])
    if m.far:
        m.box(WOOD, -12.2, 5, -1.5, -1.2, -0.15, 0.15)
        return
    for x0, x1, y, z in ((-12.3, -2.8, -1.25, 0.24), (-3.2, 6.3, -1.3, 0.24), (-12.2, -5.7, -1.4, 3.45), (2.8, 12.2, -1.7, 3.45)):
        m.box(WOOD, x0, x1, y, y + 0.28, z, z + 0.16)
    for x in (-12, -9, -3, 3):
        m.box(WOOD, x - 0.12, x + 0.12, -1.02, -0.8, -0.4, 3.9)
    for x0, x1 in ((-9, -6), (3, 6)):
        m.bar(WOOD, (x0, -1.3, -0.24), (x1, -4.4, -0.24), 0.2, 0.1)
    if m.near:
        for z in (0.35, 0.75, 1.15, 1.6):
            m.box(WOOD, -12.3, -8.6 + z * 0.4, -0.8, -0.74, z, z + 0.28)
        for x, z in ((-9, 0.3), (0, 0.3), (6, 3.5)):
            m.turned(IRON, [(0.23, -1.0), (0.23, -0.86)], 8, x, z)


def solid(m: Model) -> None:
    for x, z, top, _a, _b in piles():
        m.box("solid", x - 0.18, x + 0.18, FOOT, top, z - 0.18, z + 0.18, skip="b")


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=55)
