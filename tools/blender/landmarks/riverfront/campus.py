"""The university's City Campus (BDP, 2011), from the river: glass halls under wide tilted roofs with bronze undersides, and a
yellow box with rounded corners pushed out between them.

The front looks over the river, towards +z. Newport Bridge is to the right. y 0 is the river walk.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from common import DARK, FELT, Model, build_levels, grid, math, slab  # noqa: E402

BASE = "brown-brick #57524f"
GREY = "steel-cladding #74797e"
YELLOW = "painted-metal #dba21c"
BRONZE = "painted-metal #7d5538"
EDGE = "painted-metal #4b4744"
WHITE = "painted-metal #d3d4d1"
STEEL = "painted-metal #b9bcbc"
SIGN = "light-sign"
FOOT = -2.2
BACK = -32.0
DECK = 4.2
"""The top of the brick storey, where the glass begins."""


def roof_at(x: float) -> float:
    """Height of the undersides: the south wing falls towards the middle, and the north wing away from it."""
    return 18.6 - (x + 43) * 0.055 if x < -2 else 17.4 - (x - 8) * 0.17


def glazing(m: Model, x0: float, x1: float, y0: float, y1, z: float) -> None:
    """A wall of glass whose top may slope. `y1` is its height at each end."""
    a, b = y1
    for i in range(4):
        low, high = y0 + (min(a, b) - y0) * i / 4, y0 + (min(a, b) - y0) * (i + 1) / 4
        m.glass("office", x0, x1, low, high, z, low - 0.1)
    if abs(a - b) > 0.05:
        m.add("glass-clear #46565c", [(x0, min(a, b), z), (x1, min(a, b), z), (x1, b, z) if b > a else (x0, a, z)], [(0, 1, 2)])
        m.add(GREY, [(x0, min(a, b), z - 0.2), (x1, min(a, b), z - 0.2), (x1, b, z - 0.2) if b > a else (x0, a, z - 0.2)], [(0, 1, 2)])
    grid(m, DARK, x0, x1, y0, min(a, b), 1.5, 1.85, z, 0.06, 0.1)


def bands(m: Model, x0: float, x1: float, y0: float, y1: float, z: float) -> None:
    """Offices: grey panels with long windows."""
    m.box(GREY, x0, x1, y0, y1, z - 0.5, z, skip="kb")
    floors = max(1, round((y1 - y0) / 3.6))
    for i in range(floors):
        y = y0 + (y1 - y0) * i / floors
        m.glass("office", x0 + 0.5, x1 - 0.5, y + 1.15, y + 2.75, z + 0.03, y)
        grid(m, DARK, x0 + 0.5, x1 - 0.5, y + 1.15, y + 2.75, 1.5, 1.6, z + 0.03, 0.06, 0.07)
        if m.near:
            m.box(STEEL, x0 + 0.3, x1 - 0.3, y + 2.85, y + 2.92, z, z + 0.5, skip="k")


def rounded(x0: float, x1: float, z0: float, z1: float, r: float, steps: int):
    """A plan whose two corners at the front, z1, are round. Runs from the back left along the front."""
    points = [(x0, z0)]
    points += [(x0 + r - r * math.cos(math.pi / 2 * i / steps), z1 - r + r * math.sin(math.pi / 2 * i / steps)) for i in range(steps + 1)]
    points += [(x1 - r + r * math.sin(math.pi / 2 * i / steps), z1 - r + r * math.cos(math.pi / 2 * i / steps)) for i in range(steps + 1)]
    return [*points, (x1, z0)]


def ribbon(m: Model, slot: str, plan, y0: float, y1: float, out: float = 0.0) -> None:
    """An upright band that follows a plan from its first point to its last."""
    points, faces, uvs, along = [], [], [], 0.0
    if out:
        cx = sum(x for x, _ in plan) / len(plan)
        plan = [(x + math.copysign(out, x - cx), z + out) for x, z in plan]
    for i, (x, z) in enumerate(plan):
        points += [(x, y0, z), (x, y1, z)]
        if i:
            step = math.dist(plan[i - 1], plan[i])
            faces.append((2 * i - 2, 2 * i, 2 * i + 1, 2 * i - 1))
            uvs.append([(along, y0), (along + step, y0), (along + step, y1), (along, y1)])
            along += step
    m.add(slot, points, faces, uvs)


def pod(m: Model) -> None:
    """The yellow box: two storeys of round-cornered bands, with windows in between that do not line up."""
    steps = 6 if m.near else 3 if not m.far else 1
    plan = rounded(-13.0, 15.0, -8.0, 4.2, 2.4, steps)
    ribbon(m, YELLOW, plan, 5.0, 12.4)
    m.prism(YELLOW, plan, 4.9, 5.0, top=False, bottom=True)
    m.prism(FELT, plan, 12.3, 12.38)
    for low in (5.0, 8.7):
        for y0, y1 in ((low, low + 0.95), (low + 2.95, low + 3.7)):
            ribbon(m, YELLOW, plan, y0, y1, 0.14)
        # Windows, two long ones on each floor with rounded ends.
        for a, b in ((-10.0, -2.6), (3.6, 12.2)) if low < 6 else ((-9.0, 0.6), (5.2, 11.0)):
            m.glass("office", a, b, low + 1.05, low + 2.85, 4.24, low)
            if m.near:
                for x in (a, b):
                    m.box(YELLOW, x - 0.16, x + 0.16, low + 0.95, low + 2.95, 4.2, 4.36, skip="k")
            grid(m, DARK, a, b, low + 1.05, low + 2.85, 1.6, 1.8, 4.24, 0.06, 0.06)
        for x, turn in ((-13.02, -90), (15.02, 90)):
            with m.at(x, 0, -3.4, turn):
                m.glass("office", -3.4, 2.4, low + 1.05, low + 2.85, 0.04, low)
    # A white lid with a round front, set back above it.
    lid = rounded(-14.4, 16.6, -10.0, 1.6, 4.0, steps)
    ribbon(m, "glass-office", rounded(-12.5, 14.5, -9, 0.4, 3.2, 1), 12.4, 15.2)
    m.prism(WHITE, lid, 15.2, 15.85, bottom=True)


def roofs(m: Model) -> None:
    for x0, x1, front, rear in ((-49.0, -3.0, 6.0, BACK - 3), (4.0, 46.5, 5.2, BACK - 3)):
        ys = [roof_at(x0) if x0 < 0 else roof_at(8), roof_at(-4) if x0 < 0 else roof_at(x1)]
        plan = [(x0, front - 1.6), (x1, front), (x1, rear), (x0, rear)]
        slab(m, BRONZE, plan, [ys[0], ys[1], ys[1], ys[0]], 0.16)
        slab(m, EDGE, [(x0 - 0.05, front - 1.5), (x1 + 0.05, front + 0.1), (x1 + 0.05, rear - 0.05), (x0 - 0.05, rear - 0.05)], [y + 0.17 for y in (ys[0], ys[1], ys[1], ys[0])], 0.5)
        if m.near:
            # Joints in the bronze lining.
            for k in range(1, 16):
                x = x0 + (x1 - x0) * k / 16
                y = ys[0] + (ys[1] - ys[0]) * k / 16
                m.box(EDGE, x - 0.03, x + 0.03, y - 0.02, y + 0.02, 0.2, front - 1.4, skip="t")
    # Leaning columns at both ends, from a block in the paving up to the overhang.
    for x, foot in ((-47.0, -43.4), (44.8, 42.4)):
        for z in (3.0, -16.0):
            m.rod(WHITE, [(foot, -0.3, z - 1.5), (x, roof_at(x), z)], 0.24, 10 if m.near else 5)
            m.box(EDGE, foot - 0.6, foot + 0.6, FOOT, 0.35, z - 2.1, z - 0.9, skip="b", chamfer=0.06)


def shape(m: Model) -> None:
    # The long brick foot, with a few windows on the walk.
    m.box(BASE, -42, 41, FOOT, DECK, BACK, 0, skip="b")
    m.box(GREY, -42.2, 41.2, DECK - 0.1, DECK + 0.22, BACK - 0.1, 0.35, skip="b")
    for i in range(17):
        x = -38.5 + i * 4.7
        if -14 < x < 16 and i % 2:
            continue
        m.glass("office", x - 1.3, x + 1.3, 1.1, 2.9, 0.03, 0)
        grid(m, DARK, x - 1.3, x + 1.3, 1.1, 2.9, 1.3, 1.8, 0.03, 0.07, 0.07)
    m.box(DARK, 17.6, 23.0, FOOT, 3.3, -0.2, 0.12, skip="kb")
    m.glass("shop", 17.8, 22.8, 0.05, 3.1, 0.14, 0)
    grid(m, DARK, 17.8, 22.8, 0.05, 3.1, 1.25, 2.3, 0.14, 0.08, 0.08)
    # Office blocks at the ends, glass halls between them and the box.
    bands(m, -41, -29, DECK + 0.2, roof_at(-35) - 0.1, 0.6)
    glazing(m, -29, -13, DECK + 0.2, (roof_at(-29), roof_at(-13)), -0.6)
    glazing(m, 15, 31, DECK + 0.2, (roof_at(15), roof_at(31)), -0.6)
    bands(m, 31, 40.5, DECK + 0.2, roof_at(40.5) - 0.1, 0.4)
    m.box(GREY, -13, 15, DECK, 15.2, -10, -6, skip="b")
    pod(m)
    # The other sides.
    for x0, x1, y in ((-41, -3, roof_at(-22)), (-3, 20, 16.0), (20, 40.5, roof_at(40.5))):
        m.box(GREY, x0, x1, DECK, y, BACK + 0.4, -0.7, skip="b")
    for x, turn, top in ((-41.02, -90, 17.5), (40.52, 90, 11.6)):
        with m.at(x, 0, BACK / 2, turn):
            for y in (DECK + 0.4, DECK + 4.0, *((DECK + 7.6,) if top > 13 else ())):
                m.glass("office", -14, 14, y + 1.0, y + 2.7, 0.04, y)
                grid(m, DARK, -14, 14, y + 1.0, y + 2.7, 1.6, 1.7, 0.04, 0.06, 0.07)
    with m.at(0, 0, BACK + 0.38, 180):
        # Towards Usk Way: the main doors under a tall sheet of glass.
        for y in (DECK + 0.6, DECK + 4.2, DECK + 7.8):
            for a, b in ((-39, -12), (13, 39)):
                if y > 10 and a < 0:
                    continue
                m.glass("office", a, b, y + 0.9, y + 2.5, 0.04, y)
                grid(m, DARK, a, b, y + 0.9, y + 2.5, 1.6, 1.6, 0.04, 0.06, 0.07)
        for i in range(4):
            m.glass("shop" if i == 0 else "office", -9, 10, 0.1 + i * 3.6, 3.5 + i * 3.6, 0.7, i * 3.6)
        grid(m, DARK, -9, 10, 0.1, 14.3, 1.6, 1.8, 0.7, 0.07, 0.1)
        m.box(YELLOW, -9.6, -9.0, FOOT, 14.6, 0, 1.1, skip="kb")
        m.box(YELLOW, 10.0, 10.6, FOOT, 14.6, 0, 1.1, skip="kb")
        m.box(YELLOW, -9.6, 10.6, 14.3, 14.9, 0, 1.1, skip="k")
        m.box(EDGE, -5, 6, 3.6, 3.85, 0.5, 3.4, skip="k")
        if not m.far:
            m.text(SIGN, "PRIFYSGOL  ·  UNIVERSITY", 0.62, 26, DECK - 1.6, 0.02, 0.06)
            m.text(SIGN, "CITY CAMPUS", 0.5, 26, DECK - 2.5, 0.02, 0.06)
    roofs(m)
    if not m.far:
        for x in (-36, -26, -17, 17.5, 26, 36):
            m.box("light-tube", x - 0.5, x + 0.5, DECK - 0.42, DECK - 0.34, 0.12, 0.3, skip="t")


def solid(m: Model) -> None:
    for foot in (-43.4, 42.4):
        for z in (1.5, -17.5):
            m.box("solid", foot - 0.6, foot + 0.6, FOOT, 2.6, z - 0.6, z + 0.6, skip="b")
    m.box("solid", -42, 41, FOOT, DECK + 0.2, BACK, 0.1, skip="b")
    m.box("solid", -41, -3, DECK, 15.6, BACK + 0.4, 0.3, skip="b")
    m.box("solid", -3, 20, DECK, 14.6, BACK + 0.4, -0.7, skip="b")
    m.box("solid", 20, 40.5, DECK, 11.5, BACK + 0.4, 0.2, skip="b")
    m.box("solid", -13, 15, 4.9, 12.4, -8, 4.2)
    for x0, x1, front, rear in ((-49.0, -3.0, 6.0, BACK - 3), (4.0, 46.5, 5.2, BACK - 3)):
        ys = [roof_at(x0) if x0 < 0 else roof_at(8), roof_at(-4) if x0 < 0 else roof_at(x1)]
        slab(m, "solid", [(x0, front - 1.6), (x1, front), (x1, rear), (x0, rear)], [ys[0], ys[1], ys[1], ys[0]], 0.7)


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=45)
