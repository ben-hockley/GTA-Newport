"""What the parts of the Transporter Bridge share: where things are, colours, and shapes made of bars.

The models' zero is the middle of the bridge at sea level: x runs east along the boom, z south and y up. The sizes come from
docs/reference/transporter.md. `src/world/landmarks/transporter/frame.ts` holds the ones that the game needs too, and a test
compares them.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from parts import Model, Point3, build_levels  # noqa: E402, F401

STEEL = "painted-metal #74858f"
STEEL_DARK = "painted-metal #4e5a62"
RODS = "painted-metal #b9c2c6"
BLUE = "painted-metal #2b6aa0"
SKY_BLUE = "painted-metal #6ba3c4"
WHITE = "painted-metal #e6e8e4"
BLACK = "painted-metal #22272b"
TIMBER = "timber-weathered"
STONE = "rubble-stone #6b5a48"
PIER_STONE = "bath-stone-weathered #857a64"
MOSS = "bath-stone-weathered #6d7348"
CONCRETE = "concrete-cast"
GRATE = "lattice-grate"

TOWER = 98.28
"""From the middle of the river to the middle of each tower."""
DECK = 0.6
"""The road on the landings, and the deck of the gondola."""
WALK = 51.0
"""The high walkway."""
SOFFIT, BOOM_TOP, TOP = 50.4, 55.4, 74.4
GIRDER = 4.0
"""From the middle of the boom to each of its girders."""
END = 118.0
"""From the middle of the river to each end of the boom."""
GONDOLA = (5.05, 6.1)
"""Half the length and half the width of the gondola."""
FLIGHTS = 11
RISE = (WALK - DECK) / FLIGHTS


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def along(table, y: float) -> float:
    """Reads a table of (height, value) pairs."""
    for (y0, v0), (y1, v1) in zip(table, table[1:]):
        if y <= y1:
            return lerp(v0, v1, max(0.0, (y - y0) / (y1 - y0)))
    return table[-1][1]


def mix(a: Point3, b: Point3, t: float) -> Point3:
    return tuple(lerp(p, q, t) for p, q in zip(a, b))


def strut(m: Model, slot: str, a: Point3, b: Point3, width: float, depth: float | None = None) -> None:
    """A bar whose ends nobody sees."""
    m.bar(slot, a, b, width, depth, caps=False)


def lattice(m: Model, slot: str, a: Point3, b: Point3, up: Point3, height: float, width: float, bays: int, bar: float = 0.07) -> None:
    """A light lattice girder from a to b, with its top `height` above along `up`."""
    raise_ = lambda p: tuple(c + u * height for c, u in zip(p, up))  # noqa: E731
    for p, q in ((a, b), (raise_(a), raise_(b))):
        strut(m, slot, p, q, width, width * 0.7)
    for i in range(bays):
        p, q = mix(a, b, i / bays), mix(a, b, (i + 1) / bays)
        strut(m, slot, p, raise_(q), bar, bar * 0.4)
        if m.near:
            strut(m, slot, raise_(p), q, bar, bar * 0.4)


def railing(m: Model, slot: str, path: list[Point3], height: float = 1.1, every: float = 1.6, middle: int = 1, mesh: bool = False) -> None:
    """Posts and rails along a path of points on the floor."""
    lift = lambda p, h: (p[0], p[1] + h, p[2])  # noqa: E731
    for a, b in zip(path, path[1:]):
        length = math.dist(a, b)
        n = max(1, round(length / every))
        strut(m, slot, lift(a, height), lift(b, height), 0.06)
        if m.near:
            for k in range(middle):
                h = height * (k + 1) / (middle + 1)
                strut(m, slot, lift(a, h), lift(b, h), 0.035)
        for i in range(n + 1):
            if i == n and b is not path[-1]:
                continue
            p = mix(a, b, i / n)
            if m.near or i % 2 == 0 or i == n:
                strut(m, slot, p, lift(p, height), 0.05)
        if mesh:
            flat = [lift(a, 0.08), lift(b, 0.08), lift(b, height - 0.04), lift(a, height - 0.04)]
            net(m, "lattice-mesh", flat)


def net(m: Model, slot: str, corners: list[Point3]) -> None:
    """A flat sheet of `lattice-` material, seen from both sides."""
    m.add(slot, corners, [(0, 1, 2, 3)])


def card(m: Model, pattern: int, corners: list[Point3], along: tuple[float, float], turned: bool = False) -> None:
    """A flat sheet that stands for a whole lattice from far away.

    Its picture is one of the four columns of the one that `lattice.ts` draws. It repeats upwards, `along` being where the sheet
    begins and ends, in bays. `corners` go round from the lower left; with `turned`, bays run from left to right instead.
    """
    a, b = (pattern + 0.04) / 4, (pattern + 0.96) / 4
    v0, v1 = along
    uv = [(a, v0), (a, v1), (b, v1), (b, v0)] if turned else [(a, v0), (b, v0), (b, v1), (a, v1)]
    m.add("lattice-far", corners, [(0, 1, 2, 3)], [uv])


def rail_solid(m: Model, path: list[Point3], height: float = 1.1) -> None:
    """The collider of a railing."""
    for (x0, y0, z0), (x1, y1, z1) in zip(path, path[1:]):
        length = math.hypot(x1 - x0, z1 - z0)
        nx, nz = -(z1 - z0) / length * 0.05, (x1 - x0) / length * 0.05
        points = [(x + s * nx, y + h, z + s * nz) for h in (-0.1, height) for s in (-1, 1) for x, y, z in ((x0, y0, z0), (x1, y1, z1))]
        # 0 1: left foot, 2 3: right foot, 4 5: left top, 6 7: right top.
        m.add("solid", points, [(0, 1, 5, 4), (3, 2, 6, 7), (4, 5, 7, 6), (1, 3, 7, 5), (2, 0, 4, 6)])


def slab(m: Model, slot: str, x0, x1, z0, z1, top, thick: float = 0.12, skip: str = "") -> None:
    m.box(slot, x0, x1, top - thick, top, z0, z1, skip=skip)
