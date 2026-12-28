"""The railway's old offices beside platform 1 (1928): five storeys of brick with pale stone bands, pilasters and a clock.

The front looks towards +z, to the street, and its wall stands at z = 0. y 0 is the ground floor.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from line import DARK, SIGN, STEEL, Model, build_levels, cornice, light, math, pierced, rect  # noqa: E402
from parts import arch  # noqa: E402

BRICK = "red-brick #6e4336"
WARM = "red-brick #8f4d33"
STONE = "bath-stone #b4ac9a"
PAINT = "painted-metal #d6d6cf"
ROOF = "roofing-felt"

BAY = 2.8
BAYS = 16
HALF = BAY * BAYS / 2
DEEP = 12.0
CENTRE = (8, 11)
"""The bays under the clock."""
FIRST, SECOND, THIRD, ATTIC, TOP = 3.9, 8.0, 11.3, 14.5, 17.7


def place(i: float) -> float:
    return -HALF + BAY * i


def front(m: Model, bays: int, wall, proud: bool = True) -> None:
    """One side, `bays` wide about x = 0. `wall` is the height of the ground floor's foot."""
    half = BAY * bays / 2
    xs = [-half + BAY * (i + 0.5) for i in range(bays)]
    doors = {8, 9, 10} if proud else {2} if bays > 5 else set()
    # Shop openings between stone piers.
    holes, upper = [], []
    for i, x in enumerate(xs):
        holes.append(rect(x - 0.95, x + 0.95, 0.05 if i in doors else 0.75, 3.0))
    pierced(m, BRICK, STONE, rect(-half, half, wall, FIRST - 0.55), holes, 0.3)
    for i, (x, hole) in enumerate(zip(xs, holes)):
        light(m, "shop" if proud else "office", hole, DARK, 0.26, 0, (0.5,), (0.72,))
        if m.far:
            continue
        if i in doors and m.near:
            m.box(STEEL, x - 0.1, x - 0.06, 0.95, 1.35, -0.2, -0.12, skip="k")
            m.box(STEEL, x + 0.06, x + 0.1, 0.95, 1.35, -0.2, -0.12, skip="k")
        if i not in doors:
            m.box(STONE, x - 1.0, x + 1.0, 0.63, 0.77, -0.1, 0.08, skip="k")
    m.box(STONE, -half, half, FIRST - 0.55, FIRST, -0.2, 0.12, skip="k" if proud else "klr")
    # Tall windows on the first floor, square ones above.
    for x in xs:
        upper.append((arch(x, FIRST + 0.8, 1.5, 2.55, 0.28, 3) if not m.far else rect(x - 0.75, x + 0.75, FIRST + 0.8, FIRST + 3.35), FIRST, (0.5,), (0.36, 0.68)))
        for y in (SECOND, THIRD):
            upper.append((rect(x - 0.66, x + 0.66, y + 0.85, y + 2.55), y, (0.5,), (0.5,)))
        upper.append((rect(x - 0.62, x + 0.62, ATTIC + 0.95, ATTIC + 2.35), ATTIC, (0.5,), (0.5,)))
    pierced(m, BRICK, WARM, rect(-half, half, FIRST, TOP), [h for h, *_ in upper], 0.22)
    for hole, floor, bars, rails in upper:
        light(m, "office", hole, PAINT, 0.18, floor, bars, rails)
    if not m.far:
        for x in xs:
            # Orange brick below and over the windows, with a key stone.
            m.box(STONE, x - 0.85, x + 0.85, FIRST + 0.68, FIRST + 0.8, -0.1, 0.09, skip="k")
            m.frame(WARM, arch(x, FIRST + 0.8, 1.5, 2.55, 0.28, 3), 0.2, -0.02, 0.025, sill=False)
            m.panel(STONE, [(x - 0.12, FIRST + 3.3), (x + 0.12, FIRST + 3.3), (x + 0.19, FIRST + 3.72), (x - 0.19, FIRST + 3.72)], [], 0.08, 0)
            for y, w, h in ((SECOND, 0.66, 1.7), (THIRD, 0.66, 1.7), (ATTIC, 0.62, 1.4)):
                sill = y + (0.95 if y == ATTIC else 0.85)
                m.box(STONE, x - w - 0.12, x + w + 0.12, sill - 0.1, sill, -0.1, 0.08, skip="k")
                m.box(WARM, x - w - 0.1, x + w + 0.1, sill + h, sill + h + 0.26, -0.02, 0.025, skip="k")
                if y != ATTIC and m.near:
                    m.box(WARM, x - w, x + w, sill - 0.62, sill - 0.16, -0.02, 0.03, skip="k")
    cornice(m, STONE, -half, half, ATTIC - 0.2, 0.55, 0.62, teeth=False)
    m.box(STONE, -half, half, TOP, TOP + 0.28, -0.3, 0.1, skip="k")


def decoration(m: Model) -> None:
    """What only the street sees."""
    for i, wide in ((3, 1.0), (15.85, 0.8)):
        x = place(i)
        rows = 1 if m.far else 22
        for k in range(rows):
            y0, y1 = FIRST + (ATTIC - 0.2 - FIRST) * k / rows, FIRST + (ATTIC - 0.2 - FIRST) * (k + 1) / rows
            half = wide / 2 - (0.1 if k % 2 else 0)
            m.box(STONE, x - half, x + half, y0 + (0.02 if m.near else 0), y1, -0.02, 0.09, skip="k" if m.near else "kbt")
    a, b = place(CENTRE[0]), place(CENTRE[1])
    for i in range(CENTRE[0], CENTRE[1] + 1):
        x = place(i)
        m.box(STONE, x - 0.36, x + 0.36, -0.1, FIRST - 0.55, -0.05, 0.2, skip="kbt")
        m.box(STONE, x - 0.34, x + 0.34, FIRST, ATTIC - 0.2, -0.05, 0.24, skip="kbt")
        m.box(STONE, x - 0.44, x + 0.44, ATTIC - 0.55, ATTIC - 0.2, -0.05, 0.34, skip="kt")
        m.box(STONE, x - 0.44, x + 0.44, FIRST, FIRST + 0.35, -0.05, 0.34, skip="k")
    # Pediment and clock, in front of a plain stone parapet.
    middle, y = (a + b) / 2, ATTIC + 0.35
    m.box(STONE, a - 0.5, b + 0.5, y, TOP + 0.75, -0.1, 0.12, skip="k")
    wide = (b - a) / 2 + 0.75
    if not m.far:
        m.panel(STONE, [(middle - wide, y), (middle + wide, y), (middle, y + 1.75)], [], 0.42, 0.1)
        for side in (-1, 1):
            m.bar(STONE, (middle + side * (wide + 0.15), y + 0.02, 0.4), (middle, y + 1.86, 0.4), 0.24, 0.5)
        disc = [(middle + 0.56 * math.cos(math.tau * i / 20), y + 0.78 + 0.56 * math.sin(math.tau * i / 20)) for i in range(20)]
        m.panel(DARK, disc, [], 0.47, 0.4)
        m.frame("painted-metal #b79a4c", disc, 0.06, 0.4, 0.5)
        if m.near:
            for i in range(12):
                c, s = math.cos(math.tau * i / 12), math.sin(math.tau * i / 12)
                m.bar(SIGN, (middle + 0.42 * c, y + 0.78 + 0.42 * s, 0.48), (middle + 0.51 * c, y + 0.78 + 0.51 * s, 0.48), 0.035, 0.02)
            m.bar(SIGN, (middle, y + 0.78, 0.49), (middle + 0.2, y + 1.02, 0.49), 0.05, 0.02)
            m.bar(SIGN, (middle, y + 0.78, 0.49), (middle - 0.18, y + 1.17, 0.49), 0.035, 0.02)
    else:
        m.panel(STONE, [(middle - wide, y), (middle + wide, y), (middle, y + 1.75)], [], 0.3, None)
    # A dark band with the name.
    m.box(DARK, a - 0.3, b + 0.3, FIRST - 0.62, FIRST + 0.02, 0.1, 0.34, skip="k")
    if not m.far:
        m.text(SIGN, "Y Swyddfa Nwyddau · The Goods Office", 0.27, middle, FIRST - 0.42, 0.34, 0.02)


def offices(m: Model, params: dict, solid: bool = False) -> None:
    foot = params["foot"]
    if solid:
        m.box("solid", -HALF, HALF, foot, TOP + 0.3, -DEEP, 0)
        return
    front(m, BAYS, foot)
    decoration(m)
    with m.at(0, 0, -DEEP, 180):
        front(m, BAYS, foot, False)
    for turn, x in ((90, HALF), (-90, -HALF)):
        with m.at(x, 0, -DEEP / 2, turn):
            half = DEEP / 2
            m.panel(BRICK, rect(-half, -BAY * 1.5, foot, TOP))
            m.panel(BRICK, rect(BAY * 1.5, half, foot, TOP))
            front(m, 3, foot, False)
            cornice(m, STONE, -half, half, ATTIC - 0.2, 0.55, 0.62, teeth=False)
            m.box(STONE, -half, half, TOP, TOP + 0.28, -0.3, 0.1, skip="k")
    m.box(ROOF, -HALF + 0.2, HALF - 0.2, TOP - 0.2, TOP, -DEEP + 0.2, -0.2, skip="blrfk")
    # A set-back top with plant, and the rail round the roof.
    m.box(BRICK, -13, -6, TOP, TOP + 2.2, -9, -4, skip="b")
    m.box(BRICK, 9, 14, TOP, TOP + 2.2, -9, -4, skip="b")
    if m.far:
        return
    edge = [(-HALF + 0.6, TOP, -0.7), (HALF - 0.6, TOP, -0.7), (HALF - 0.6, TOP, -DEEP + 0.7), (-HALF + 0.6, TOP, -DEEP + 0.7)]
    for up in (0.7, 1.2):
        m.sweep(STEEL, [(x, y + up, z) for x, y, z in edge], [(-0.03, -0.03), (0.03, -0.03), (0.03, 0.03), (-0.03, 0.03)], closed=True)
    for a, b in zip(edge, [*edge[1:], edge[0]]):
        count = round(math.dist(a, b) / (1.5 if m.near else 4))
        for i in range(count):
            x, z = a[0] + (b[0] - a[0]) * i / count, a[2] + (b[2] - a[2]) * i / count
            m.box(STEEL, x - 0.025, x + 0.025, TOP, TOP + 1.2, z - 0.025, z + 0.025, skip="bt")


def build(params: dict) -> None:
    build_levels(lambda m: offices(m, params), lambda m: offices(m, params, True), seed=31)
