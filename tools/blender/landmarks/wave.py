"""The Steel Wave by the river (Peter Fink, 1990). Sizes are in docs/reference/centre.md.

x runs along the river, from the ring to the feet of the two legs, and y 0 is the quayside.
"""

import math
import sys
from pathlib import Path

from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).parent))

from parts import Model, build_levels  # noqa: E402

RED = "painted-metal #b8301f"
YELLOW = "painted-metal #c7a52c"
BLUE = "painted-metal #3a6ea5"
GLASS = "painted-metal #b9c6cc"
STEEL = "painted-metal #6a6f70"
BRICK = "brown-brick"

LENGTH = 35.0
RING = 5.75
"""Radius of the ring, to the middle of its steel."""
RING_X = -LENGTH / 2 + RING + 0.25
RING_Y = 0.95 + RING
TOP = 13.3
FOOT_X = LENGTH / 2 - 1.6
SPREAD = 6.3


def leg_path(side: int, steps: int) -> list[tuple[float, float, float]]:
    x0, y1 = RING_X - 0.4, 1.35
    points = []
    for i in range(steps + 1):
        t = i / steps
        # Level where it leaves the ring, then almost straight down to the hinge.
        y = TOP - (TOP - y1) * (0.52 * t**2 + 0.48 * t**1.15)
        points.append((x0 + (FOOT_X - x0) * t, y - 0.5 * (1 - t) ** 6, side * (0.42 + (SPREAD - 0.42) * t**1.05)))
    return points


def wave(m: Model, solid: bool = False) -> None:
    around = 48 if m.near else 28 if not m.far else 14
    # The ring stands in the plane of the legs.
    ring = [(RING_X + RING * math.cos(math.tau * i / around), RING_Y + RING * math.sin(math.tau * i / around), 0) for i in range(around)]
    m.sweep(RED, ring, [(-0.24, -0.52), (0.24, -0.52), (0.24, 0.52), (-0.24, 0.52)], up=(0, 0, 1), closed=True)
    for side in (-1, 1):
        path = leg_path(side, 26 if m.near else 14 if not m.far else 7)
        thin = lambda t: 1.0 - 0.18 * t  # noqa: E731
        m.sweep(RED, path, [(-0.62, -0.3), (0.62, -0.3), (0.62, 0.3), (-0.62, 0.3)], scale=thin)
        foot = Vector(path[-1])
        with m.at(FOOT_X, 0, side * SPREAD, -math.degrees(math.atan2(side * SPREAD, FOOT_X - RING_X))):
            m.turned(BRICK, [(2.0, -1.6), (2.0, 0.42)], 12 if m.far else 28)
            m.turned(RED, [(2.12, 0.42), (2.12, 0.54), (0, 0.55)], 12 if m.far else 28)
            if m.far or solid:
                m.box(RED, -0.8, 0.8, 0.5, foot.y + 0.35, -0.75, 0.75, skip="b")
                continue
            # The hinge: a drum across the leg between two pairs of gussets.
            with m.tilted(Matrix.Translation((0, foot.y, 0)) @ Matrix.Rotation(math.radians(90), 4, "X")):
                m.turned(RED, [(0, -0.95), (0.42, -0.95), (0.42, 0.95), (0, 0.95)], 20 if m.near else 10)
                if m.near:
                    for end in (-0.95, 0.95):
                        for i in range(8):
                            a = math.tau * i / 8
                            m.turned(RED, [(0, end - 0.04), (0.045, end - 0.04), (0.045, end + 0.04), (0, end + 0.04)], 6, 0.31 * math.cos(a), 0.31 * math.sin(a))
            for z in (-0.78, 0.78):
                m.panel(RED, [(-1.15, 0.54), (1.15, 0.54), (0.42, foot.y), (0, foot.y + 0.45), (-0.42, foot.y)], [], z + 0.05, z - 0.05)
                if m.near:
                    for x in (-0.55, 0.55):
                        m.box(RED, x - 0.04, x + 0.04, 0.54, 1.0, z - 0.35, z + 0.35, skip="b")
    # The ring's own foot.
    m.turned(BRICK, [(1.5, -1.6), (1.5, 0.12)], 12 if m.far else 24, RING_X)
    m.turned(RED, [(1.3, 0.12), (1.3, 0.24), (0.55, 0.3), (0.42, 0.75), (0.42, 1.05)], 10 if m.far else 20, RING_X)
    if solid:
        return
    # A bracket where the legs meet the ring, and what hangs from it.
    m.box(RED, RING_X - 1.1, RING_X + 0.9, RING_Y + RING - 0.1, TOP - 0.55, -0.5, 0.5, chamfer=0.05)
    size, middle = 1.95, RING_Y - 0.4
    high = size * math.sqrt(3) / 2
    if not m.far:
        m.rod(STEEL, [(RING_X, RING_Y + RING - 0.2, 0), (RING_X, middle + high + 0.35, 0)], 0.025, 5, up=(0, 0, 1))
        m.rod(STEEL, [(RING_X, middle - high - 0.3, 0), (RING_X, RING_Y - RING + 0.2, 0)], 0.025, 5, up=(0, 0, 1))
        m.turned(RED, [(0, middle + high + 0.05), (0.09, middle + high + 0.12), (0.06, middle + high + 0.45), (0, middle + high + 0.5)], 8, RING_X)
    with m.at(RING_X, middle, 0, 14):
        for slot, x, y in ((RED, 0, 0), (YELLOW, -size / 2, -high), (BLUE, size / 2, -high)):
            triangle = [(x - size / 2, y), (x + size / 2, y), (x, y + high)]
            m.panel(slot, triangle, [], 0.02, -0.02)
            if m.near:
                m.frame(RED, triangle, -0.06, -0.035, 0.035)


def build(_params: dict) -> None:
    build_levels(wave, lambda m: wave(m, solid=True), seed=28)
