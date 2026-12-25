"""The sea lock of the docks: its gates, and the swing bridge that takes the dock road over it.

After the South Lock of 1914 and the Junction Cut's bridge. The lock in the game is 16 m wide, about half the real one.
`part` is "gates" or "bridge". For the gates y 0 is the quayside and z 0 the line between their hinges, with the river
towards +z. For the bridge y 0 is the road, which runs along z.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from parts import Model, build_levels  # noqa: E402

HALF = 8.0
"""Half the width of the lock."""
APEX = -2.5
"""How far the gates lean on each other into the dock, whose water presses them shut."""
FOOT = -10.6

STEEL = "painted-metal #5f7068"
WET = "painted-metal #57503b"
RAIL = "painted-metal #d0a62c"
CHAIN = "painted-metal #6d4a34"
WHITE = "painted-metal #d4d0c2"
CONCRETE = "concrete-cast"
STONE = "dressed-stone"
GIRDER = "painted-metal #9a4a38"
DECK = "painted-metal #3b3d3c"
YELLOW = "painted-metal #c79a1e"
BLACK = "painted-metal #1a1a1a"
BRICK = "red-brick"


def rails(m: Model, x0: float, x1: float, y: float, z: float, slot: str = RAIL) -> None:
    """A handrail of two bars."""
    if m.far:
        m.box(slot, x0, x1, y + 0.98, y + 1.06, z - 0.04, z + 0.04)
        return
    count = max(1, round((x1 - x0) / 1.7))
    for i in range(count + 1):
        x = x0 + (x1 - x0) * i / count
        m.box(slot, x - 0.03, x + 0.03, y, y + 1.05, z - 0.03, z + 0.03, skip="bt")
    for high in (0.55, 1.05):
        m.rod(slot, [(x0, y + high, z), (x1, y + high, z)], 0.035, 5 if m.near else 3)


def leaf(m: Model) -> None:
    """One gate, from its hinge at x 0 to where it meets the other. The dock is behind it."""
    length = math.hypot(HALF, APEX)
    m.box(STEEL, 0, length, -3.0, 0.1, 0, 0.55, skip="b")
    m.box(WET, 0, length, FOOT, -3.0, 0, 0.55, skip="bt")
    if not m.far:
        for i in range(9):
            y = -9.6 + i * 1.08
            m.box(WET if y < -3 else STEEL, 0, length, y, y + 0.14, 0.55, 0.82, skip="k")
        for i in range(7):
            x = 0.2 + (length - 0.6) * i / 6
            m.box(WET, x, x + 0.2, FOOT, -3.0, 0.55, 0.74, skip="kbt")
            m.box(STEEL, x, x + 0.2, -3.0, 0.1, 0.55, 0.74, skip="kbt")
        # Timber that the leaves meet with.
        m.box("timber-weathered", length - 0.24, length, FOOT, 0.1, -0.12, 0.72, skip="b")
    m.box(DECK, 0, length, 0.1, 0.18, -0.25, 1.05)
    rails(m, 0.3, length - 0.15, 0.18, -0.2)
    rails(m, 0.3, length - 0.15, 0.18, 1.0)
    if m.near:
        # A sluice's rack and wheel.
        m.box(STEEL, 3.0, 3.4, 0.18, 1.15, 0.3, 0.6, skip="b")
        with m.at(3.2, 0.95, 0.62):
            m.rod(YELLOW, [(0.3 * math.cos(a * math.tau / 12), 0.3 * math.sin(a * math.tau / 12), 0.06) for a in range(12)], 0.025, 5, up=(0, 0, 1), closed=True)
            m.bar(YELLOW, (-0.3, 0, 0.05), (0.3, 0, 0.05), 0.03)


def gates(m: Model) -> None:
    turn = math.degrees(math.atan2(-APEX, HALF))
    for side in (False, True):
        with m.at(0, 0, 0, 0, mirror=side):
            with m.at(-HALF, 0, 0, turn):
                leaf(m)
            # The ram that swings it, in its housing on the quay.
            m.box(CONCRETE, -11.6, -8.1, 0, 0.42, -3.6, 0.6, skip="b", chamfer=0.06)
            m.box(STEEL, -11.2, -9.6, 0.42, 1.25, -3.2, -1.6, skip="b", chamfer=0.05)
            if not m.far:
                m.rod(WHITE, [(-9.7, 0.85, -2.4), (-5.6, 0.55, -1.0)], 0.12, 8 if m.near else 5)
            # Bollards, and a lamp that shows ships the way in.
            for z in (2.0, -7.0):
                m.turned(BLACK, [(0.26, 0), (0.2, 0.12), (0.19, 0.42), (0.32, 0.52), (0.3, 0.64), (0, 0.7)], 10 if m.near else 6, -9.4, z)
            m.box(WHITE, -10.58, -10.42, 0, 4.6, 1.92, 2.08, skip="b")
            m.box(BLACK, -10.75, -10.25, 4.2, 5.5, 1.8, 2.14)
            for k, lamp in enumerate(("light-lantern #d8392c", "painted-metal #16351f")):
                with m.at(-10.5, 5.15 - k * 0.6, 2.15):
                    m.box(lamp, -0.14, 0.14, -0.14, 0.14, 0, 0.05, skip="k")
            # A timber fender runs out from the wall, to guide ships in.
            for i in range(6):
                z = 5.5 + i * 3.4
                m.box("timber-weathered", -8.35 - i * 0.55, -7.95 - i * 0.55, FOOT, 0.9, z - 0.2, z + 0.2, skip="b")
                if i:
                    for y in (-5.4, -2.6, -0.2):
                        m.bar("timber-weathered", (-7.9 - (i - 1) * 0.55, y, z - 3.4), (-7.9 - i * 0.55, y, z), 0.3, 0.34)
            m.bar("timber-weathered", (-8.2, 0.95, 3.6), (-11.0, 0.95, 22.6), 0.8, 0.14)


def chains(m: Model, x: float, z0: float, z1: float) -> None:
    """Rusty posts with white tops and a chain between them, as along the South Lock."""
    count = max(1, round((z1 - z0) / 2.4))
    spots = [z0 + (z1 - z0) * i / count for i in range(count + 1)]
    for i, z in enumerate(spots):
        m.turned(CHAIN, [(0.07, 0), (0.05, 0.1), (0.05, 0.72)], 6 if m.near else 4, x, z)
        m.turned(WHITE, [(0.05, 0.72), (0.075, 0.8), (0.07, 0.95), (0, 1.0)], 6 if m.near else 4, x, z)
        if i and not m.far:
            a = spots[i - 1]
            m.rod(CHAIN, [(x, 0.8 - 0.28 * math.sin(math.pi * k / 5), a + (z - a) * k / 5) for k in range(6)], 0.022, 4)


def bridge(m: Model) -> None:
    span = 10.6
    for side in (-1, 1):
        x = side * 4.55
        # A riveted plate girder, lower towards its ends.
        steps = 4 if m.far else 12
        top = [(z, 0.55 + 1.15 * math.sqrt(max(0, 1 - (abs(z) / span) ** 3))) for z in (span * (2 * i / steps - 1) for i in range(steps + 1))]
        with m.at(x, 0, 0, 90):
            outline = [(-span, -0.45), (span, -0.45), *[(-z, y) for z, y in top]]
            m.panel(GIRDER, outline, [], 0.1, -0.1)
        for (z0, y0), (z1, y1) in zip(top, top[1:]):
            m.bar(GIRDER, (x, y0 + 0.03, z0), (x, y1 + 0.03, z1), 0.5, 0.07)
        m.box(GIRDER, x - 0.25, x + 0.25, -0.5, -0.43, -span, span)
        if not m.far:
            for i in range(1, 15):
                z = -span + 2 * span * i / 15
                high = 0.55 + 1.15 * math.sqrt(1 - (abs(z) / span) ** 3)
                for face in (-1, 1):
                    m.box(GIRDER, *sorted((x + face * 0.1, x + face * 0.2)), -0.43, high, z - 0.04, z + 0.04, skip="bt")
        # Hazard boards at the ends.
        for end in (-1, 1):
            z = end * (span + 0.05)
            for i in range(5):
                m.box(YELLOW if i % 2 else BLACK, x - 0.3, x + 0.3, -0.4 + i * 0.28, -0.12 + i * 0.28, *sorted((z, z + end * 0.06)), skip="" if m.near else "bt")
            chains(m, x + side * 0.4, *sorted((end * (span + 0.7), end * (span + 10))))
    # The deck hangs between the girders, below the road.
    m.box(DECK, -4.4, 4.4, -0.95, -0.12, -8.4, 8.4)
    if not m.far:
        for i in range(8):
            z = -7.7 + i * 2.2
            m.box(GIRDER, -4.4, 4.4, -1.2, -0.95, z - 0.12, z + 0.12, skip="t")
    # The bridgeman's cabin by the lock.
    with m.at(8.4, -0.16, -12.6):
        m.box(BRICK, -1.6, 1.6, 0, 1.0, -1.6, 1.6, skip="bt")
        m.box(WHITE, -1.6, 1.6, 2.3, 2.5, -1.6, 1.6, skip="bt")
        for i in range(4):
            with m.at(0, 0, 0, 90 * i):
                m.glass("office", -1.5, 1.5, 1.0, 2.3, 1.52, 0)
                for x in (-1.6, -0.55, 0.45, 1.48):
                    m.box(WHITE, x, x + 0.12, 1.0, 2.3, 1.45, 1.6, skip="bt")
        m.box("roofing-felt", -1.9, 1.9, 2.5, 2.66, -1.9, 1.9)
        m.box("painted-metal #274b63", -0.5, 0.45, 0, 2.1, -1.68, -1.55, skip="b")
    # Barriers, up while the bridge is shut to ships.
    for end in (-1, 1):
        x, z = end * 5.6, end * 14.2
        m.box(YELLOW, x - 0.25, x + 0.25, -0.2, 1.05, z - 0.25, z + 0.25, skip="b", chamfer=0.04)
        for i in range(6):
            m.box(WHITE if i % 2 else "painted-metal #b3261e", x - 0.06, x + 0.06, 1.0 + i, 2.0 + i, z - 0.05, z + 0.05, skip="" if i == 5 else "t")
        m.box("light-lantern #ff5a3c", x - 0.09, x + 0.09, 7.0, 7.16, z - 0.08, z + 0.08)


def solid_gates(m: Model) -> None:
    turn = math.degrees(math.atan2(-APEX, HALF))
    for side in (False, True):
        with m.at(0, 0, 0, 0, mirror=side):
            with m.at(-HALF, 0, 0, turn):
                length = math.hypot(HALF, APEX)
                m.box("solid", 0, length, FOOT, 0.18, -0.2, 1.0, skip="b")
                m.box("solid", 0.3, length, 0.18, 1.2, 0.97, 1.03, skip="b")
                m.box("solid", 0.3, length, 0.18, 1.2, -0.23, -0.17, skip="b")
            m.box("solid", -11.6, -8.1, 0, 0.42, -3.6, 0.6, skip="b")
            m.box("solid", -11.2, -9.6, 0.42, 1.25, -3.2, -1.6, skip="b")
            m.box("solid", -10.6, -10.4, 0, 4.6, 1.9, 2.1, skip="b")
            m.prism("solid", [(-7.8, 3.6), (-10.6, 22.6), (-11.4, 22.6), (-8.6, 3.6)], FOOT, 1.0)


def solid_bridge(m: Model) -> None:
    for side in (-1, 1):
        m.box("solid", *sorted((side * 4.3, side * 4.8)), -0.5, 1.3, -10.6, 10.6, skip="b")
    m.box("solid", -4.4, 4.4, -1.2, -0.12, -8.4, 8.4)
    m.box("solid", 6.8, 10.0, -0.16, 2.6, -14.2, -11.0, skip="b")
    for end in (-1, 1):
        m.box("solid", *sorted((end * 5.35, end * 5.85)), -0.2, 4, *sorted((end * 13.95, end * 14.45)), skip="b")


def build(params: dict) -> None:
    if params["part"] == "gates":
        build_levels(gates, solid_gates, seed=1914)
    else:
        build_levels(bridge, solid_bridge, seed=60)
