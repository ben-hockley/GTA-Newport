"""Tredegar House (1664 to 1672): red brick round a courtyard, with Bath stone windows under broken pediments, garlands below
the upper ones, a deep carved cornice, slate hipped roofs with half-round dormers, and doors between twisted columns.

The entrance front, with eleven bays, looks towards +z. The front of nine bays is on the left, and the old hall of rubble on
the right. y 0 is the ground.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from manor import BRICK, CREAM, LEAD, SLATE, STONE, Model, Opening, broken_pediment, build_levels, chimney, front, hipped, math, quoins, rect, side, solid_box, twisted  # noqa: E402

RUBBLE = "rubble-stone"
RENDER = "render #b9b09a"
LEADED = "painted-metal #6f6a5e"
FOOT = -1.4

W, D = 20.0, 36.0
"""Half the width of the entrance front, and the depth."""
OUT = 1.3
"""How far the corner pavilions stand out."""
PAV = 7.6
FLOOR, UPPER, TOP = 1.0, 6.2, 10.4


def garland(m: Model, x: float, y: float, wide: float) -> None:
    """Fruit and leaves that hang in a curve below an upper window."""
    m.box(STONE, x - wide / 2, x + wide / 2, y - 0.8, y, 0, 0.05, skip="k")
    if not m.near:
        return
    for i in range(7):
        t = i / 6 * 2 - 1
        size = 0.09 + 0.05 * (1 - abs(t))
        px, py = x + t * wide * 0.42, y - 0.2 - 0.36 * (1 - t * t)
        m.box(STONE, px - size, px + size, py - size, py + size, 0.03, 0.05 + size, skip="k", chamfer=0.05)
    for s in (-1, 1):
        m.box(STONE, x + s * wide * 0.42 - 0.06, x + s * wide * 0.42 + 0.06, y - 0.62, y - 0.22, 0.03, 0.12, skip="k", chamfer=0.03)


def beast(m: Model, x: float, y: float, z: float, s: int) -> None:
    """The lion or the griffin of the Morgans, sitting on the horn of a pediment."""
    m.box(STONE, x - 0.09, x + 0.09, y, y + 0.32, z - 0.08, z + 0.1, chamfer=0.04)
    m.box(STONE, *sorted((x - s * 0.02, x + s * 0.17)), y + 0.28, y + 0.46, z - 0.07, z + 0.12, chamfer=0.04)


def wall(m: Model, a: tuple[float, float], b: tuple[float, float], bays: int, brick: str = BRICK, grand: bool = True, door: bool = False) -> None:
    """One flat stretch of a front from a to b, two (x, z) points, from left to right as seen from outside."""
    with side(m, a, b) as long:
        h = long / 2
        xs = [long * ((i + 0.5) / bays - 0.5) for i in range(bays)] if bays else []
        openings = []
        for x in xs:
            if not (door and abs(x) < 0.1):
                openings.append(Opening(x, FLOOR + 0.75, 1.45, 2.65, "home", FLOOR, lights=2, bar=0.64, head="none"))
            openings.append(Opening(x, UPPER + 0.95, 1.45, 2.35, "home", UPPER, lights=2, bar=0.62, head="none"))
        front(m, brick, STONE, LEADED, rect(-h, h, FOOT, TOP), openings, 0.2, 0.19)
        m.box(STONE, -h - 0.12, h + 0.12, FOOT, FLOOR - 0.15, -0.12, 0.12, skip="kb")
        if grand:
            m.box(STONE, -h, h, 5.15, 5.42, -0.1, 0.13, skip="klr")
            for x in xs:
                if not m.far:
                    garland(m, x, UPPER + 0.78, 1.7)
                    if not (door and abs(x) < 0.1):
                        broken_pediment(m, STONE, x, FLOOR + 3.62, 2.15, 0.42, 0.02, 0.26)
                if m.near and not (door and abs(x) < 0.1):
                    for s in (-1, 1):
                        beast(m, x + s * 0.72, FLOOR + 4.0, 0.16, -s)
        # The carved timber cornice under the eaves.
        m.box(CREAM, -h, h, TOP - 0.62, TOP - 0.2, -0.1, 0.22, skip="k")
        m.box(CREAM, -h - 0.55, h + 0.55, TOP - 0.2, TOP + 0.06, -0.1, 0.72, skip="k")
        if m.near:
            count = max(2, round(long / 0.62))
            for i in range(count):
                x = -h + long * (i + 0.5) / count
                m.box(CREAM, x - 0.11, x + 0.11, TOP - 0.44, TOP - 0.2, 0.2, 0.62, skip="kt")
        if m.near and grand:
            for x, s in ((-h, 1), (h, -1)):
                quoins(m, STONE, x, FLOOR, TOP - 0.62, s)


def doorway(m: Model, porch: float = 0.0) -> None:
    """The door, between pairs of twisted columns on tall plinths, under the arms of the Morgans. `porch` brings it forward."""
    z = porch
    m.box("painted-metal #3d2a20", -0.95, 0.95, FLOOR, FLOOR + 2.9, -0.05, 0.04, skip="kb")
    if not m.far:
        m.panel(STONE, rect(-1.55, 1.55, FLOOR, FLOOR + 3.75), [[(-0.92, FLOOR + 0.02), (0.92, FLOOR + 0.02), *((0.92 * math.cos(math.pi * i / 8), FLOOR + 2.1 + 0.92 * math.sin(math.pi * i / 8)) for i in range(9))]], 0.22, 0.0)
        if m.near:
            for i in range(2):
                for k in range(3):
                    m.box("painted-metal #4b3528", -0.82 + i * 0.88, -0.06 + i * 0.88, FLOOR + 0.2 + k * 0.8, FLOOR + 0.85 + k * 0.8, 0.03, 0.08, skip="k", chamfer=0.03)
    for s in (-1, 1):
        for x, depth in ((1.55, 0.45), (2.05, 0.35)):
            px = s * x
            m.box(STONE, px - 0.26, px + 0.26, FOOT, FLOOR + 0.75, 0, z + depth + 0.3, skip="kb")
            twisted(m, STONE, px, FLOOR + 0.75, FLOOR + 3.75, z + depth, 0.2)
        m.box(STONE, *sorted((s * 1.2, s * 2.4)), FLOOR + 3.75, FLOOR + 4.35, 0, z + 0.85, skip="k")
    m.box(STONE, -2.4, 2.4, FLOOR + 3.8, FLOOR + 4.3, 0, z + 0.55, skip="k")
    m.box(STONE, -2.6, 2.6, FLOOR + 4.3, FLOOR + 4.55, 0, z + 1.0, skip="k")
    broken_pediment(m, STONE, 0, FLOOR + 4.55, 5.0, 1.0, z + 0.35, 0.6)
    if not m.far:
        # The coat of arms, held by the lion and the griffin.
        m.box(STONE, -0.5, 0.5, FLOOR + 4.7, FLOOR + 6.0, 0, z + 0.7, skip="k", chamfer=0.12)
        for s in (-1, 1):
            with m.at(0, 0, z + 0.65):
                m.box(STONE, *sorted((s * 0.6, s * 0.95)), FLOOR + 4.8, FLOOR + 5.7, -0.2, 0.15, chamfer=0.1)
                m.box(STONE, *sorted((s * 0.5, s * 0.8)), FLOOR + 5.6, FLOOR + 6.0, -0.18, 0.18, chamfer=0.08)
    m.box("light-lantern", -0.12, 0.12, FLOOR + 3.2, FLOOR + 3.55, z + 0.3, z + 0.5)
    for i in range(5):
        m.box(STONE, -2.6 - i * 0.12, 2.6 + i * 0.12, FOOT, FLOOR - 0.02 - 0.2 * i, z + 0.7 + 0.36 * i, z + 1.06 + 0.36 * i, skip="kb")


def dormer(m: Model, x: float, y: float, z: float) -> None:
    """A half-round window in a small lead hood."""
    with m.at(x, y, z):
        steps = 8 if m.near else 4
        arc = [(1.0 * math.cos(math.pi * i / steps), 0.25 + 0.95 * math.sin(math.pi * i / steps)) for i in range(steps + 1)]
        body = [(-1.0, -0.4), (1.0, -0.4), *arc]
        m.loft(LEAD, [body, body], [-2.6, 0])
        if not m.far:
            m.frame(CREAM, [(p[0] * 0.84, 0.2 + (p[1] - 0.2) * 0.84) for p in arc], 0.13, 0, 0.09)
        m.glass("home", -0.72, 0.72, 0.24, 0.98, 0.03, -0.6)
        if m.near:
            for s in (-0.28, 0.28):
                m.box(CREAM, s - 0.035, s + 0.035, 0.22, 0.98, 0.02, 0.07, skip="k")


def roofs(m: Model) -> None:
    x0, x1, z0, z1 = -W + OUT, W - OUT, -D + OUT, -OUT
    eaves, ridge, low = 0.6, 14.3, TOP + 0.05
    inner = (-8.0, 8.0, -24.5, -11.5)
    outer = [(x0 - eaves, z1 + eaves), (x1 + eaves, z1 + eaves), (x1 + eaves, z0 - eaves), (x0 - eaves, z0 - eaves)]
    mid = [((x0 + inner[0]) / 2, (z1 + inner[3]) / 2), ((x1 + inner[1]) / 2, (z1 + inner[3]) / 2), ((x1 + inner[1]) / 2, (z0 + inner[2]) / 2), ((x0 + inner[0]) / 2, (z0 + inner[2]) / 2)]
    court = [(inner[0] - 0.3, inner[3] + 0.3), (inner[1] + 0.3, inner[3] + 0.3), (inner[1] + 0.3, inner[2] - 0.3), (inner[0] - 0.3, inner[2] - 0.3)]
    points = [(x, low, z) for x, z in outer] + [(x, ridge, z) for x, z in mid] + [(x, low, z) for x, z in court]
    faces = []
    for i in range(4):
        j = (i + 1) % 4
        faces += [(i, j, j + 4, i + 4), (i + 4, j + 4, j + 8, i + 8)]
    m.add(SLATE, points, faces)
    # The pavilions at the corners have hipped roofs of their own.
    for sx in (-1, 1):
        for front_ in (True, False):
            a, b = sorted((sx * W, sx * (W - PAV)))
            c, d = (-PAV, 0) if front_ else (-D, -D + PAV)
            hipped(m, SLATE, a, b, c, d, low, 14.0, eaves)
    for x, z, wide, deep, pots in ((-13.4, -9, 2.6, 1.1, 4), (13.4, -9, 2.6, 1.1, 4), (-13.4, -26, 1.1, 2.6, 4), (13.4, -27, 1.1, 2.6, 4), (-5.5, -5.9, 1.1, 2.4, 3), (5.5, -5.9, 1.1, 2.4, 3)):
        chimney(m, BRICK, STONE, x, z, 11.5, 17.2, wide, deep, pots)
    for x in (-8.2, -2.75, 2.75, 8.2):
        dormer(m, x, 11.35, -OUT - 0.4)
    for sx in (-1, 1):
        dormer(m, sx * (W - PAV / 2), 11.35, 0.0 - 0.6)
    with m.at(-W, 0, 0, -90):
        for z in (4, 13.5, 18, 22.5, 32):
            pav = z < PAV or z > D - PAV
            dormer(m, -z, 11.35, -0.6 if pav else -OUT - 0.4)


def shape(m: Model) -> None:
    p = PAV
    # Entrance front.
    wall(m, (-W, 0), (-W + p, 0), 2)
    wall(m, (-W + p, 0), (-W + p, -OUT), 0)
    wall(m, (-W + p, -OUT), (W - p, -OUT), 7, door=True)
    wall(m, (W - p, -OUT), (W - p, 0), 0)
    wall(m, (W - p, 0), (W, 0), 2)
    with m.at(0, 0, -OUT):
        doorway(m)
    # The front of nine bays, towards the lake.
    wall(m, (-W, -D), (-W, -D + p), 2)
    wall(m, (-W, -D + p), (-W + OUT, -D + p), 0)
    wall(m, (-W + OUT, -D + p), (-W + OUT, -p), 5, door=True)
    wall(m, (-W + OUT, -p), (-W, -p), 0)
    wall(m, (-W, -p), (-W, 0), 2)
    with m.at(-W + OUT, 0, -D / 2, -90):
        doorway(m, 1.5)
        m.box(STONE, -2.4, 2.4, FOOT, FLOOR, 0, 2.2, skip="kb")
    # The garden side: the Gilt Room's three windows, then the old hall.
    wall(m, (W, 0), (W, -11), 3)
    wall(m, (W, -11), (W - OUT, -11), 0)
    hall(m)
    # The back, rebuilt in the 19th century with three rows of windows.
    wall(m, (W, -D), (W - p, -D), 2, grand=False)
    wall(m, (W - p, -D), (W - p, -D + OUT), 0, grand=False)
    with side(m, (W - p, -D + OUT), (-W + p, -D + OUT)) as long:
        h = long / 2
        rows = [Opening(x, y, 1.5, high, "home", y - 0.8, lights=2, bar=0.5, head="none") for y, high in ((1.2, 2.5), (5.0, 1.9), (8.0, 1.6)) for x in [long * ((i + 0.5) / 5 - 0.5) for i in range(5)]]
        front(m, BRICK, STONE, CREAM, rect(-h, h, FOOT, TOP), rows, 0.18, 0.15)
        m.box(CREAM, -h, h, TOP - 0.4, TOP + 0.05, -0.1, 0.5, skip="k")
    wall(m, (-W + p, -D + OUT), (-W + p, -D), 0, grand=False)
    wall(m, (-W + p, -D), (-W, -D), 2)
    # The courtyard, which one sees only from the air.
    with m.at(0, 0, 0):
        m.add(RENDER, [(-8, 0, -11.5), (8, 0, -11.5), (8, 0, -24.5), (-8, 0, -24.5), (-8, TOP, -11.5), (8, TOP, -11.5), (8, TOP, -24.5), (-8, TOP, -24.5)], [(0, 1, 5, 4)[::-1], (1, 2, 6, 5)[::-1], (2, 3, 7, 6)[::-1], (3, 0, 4, 7)[::-1], (0, 1, 2, 3)])
    roofs(m)


def hall(m: Model) -> None:
    """The hall of about 1490: rubble, a rendered gable, small windows with stone bars, and two huge chimneys."""
    x = W - OUT
    with side(m, (x, -11), (x, -D + PAV)) as long:
        h = long / 2
        rows = [Opening(-h + 2.2 + i * 3.1, 1.3, 1.6, 1.5, "home", 0.5, lights=3, bar=None, head="hood") for i in range(5)]
        rows += [Opening(-h + 2.2 + i * 3.1, 5.6, 1.4, 1.3, "home", 5.0, lights=2, bar=None, head="hood") for i in range(5)]
        front(m, RUBBLE, STONE, LEADED, rect(-h, h, FOOT, TOP), rows, 0.3, 0.14)
        m.box(CREAM, -h, h, TOP - 0.3, TOP + 0.05, -0.1, 0.5, skip="k")
        for at in (-3.6, 4.0):
            m.box(RUBBLE, at - 1.0, at + 1.0, FOOT, 12.6, 0, 1.1, skip="kb")
            if not m.far:
                m.box(STONE, at - 1.1, at + 1.1, 12.6, 12.85, -0.1, 1.2)
        # The gable of the oldest part.
    wall(m, (x, -D + PAV), (W, -D + PAV), 0, brick=RENDER, grand=False)
    wall(m, (W, -D + PAV), (W, -D), 2, brick=RENDER, grand=False)


def solid(m: Model) -> None:
    solid_box(m, -W + OUT, W - OUT, FOOT, 12.4, -D + OUT, -OUT)
    for s in (-1, 1):
        a, b = sorted((s * W, s * (W - PAV)))
        solid_box(m, a, b, FOOT, 12.4, -PAV, 0)
        solid_box(m, a, b, FOOT, 12.4, -D, -D + PAV)
    solid_box(m, W - OUT, W, FOOT, 12.4, -11, 0)
    for turn, x, z, porch in ((0, 0, -OUT, 0.0), (-90, -W + OUT, -D / 2, 1.5)):
        with m.at(x, 0, z, turn):
            solid_box(m, -2.4, -1.3, FOOT, 5.4, 0, porch + 0.75)
            solid_box(m, 1.3, 2.4, FOOT, 5.4, 0, porch + 0.75)
            solid_box(m, -2.6, 2.6, FOOT, FLOOR - 0.02, 0, porch + 0.7)
            for i in range(5):
                solid_box(m, -2.6 - i * 0.12, 2.6 + i * 0.12, FOOT, FLOOR - 0.02 - 0.2 * i, porch + 0.7 + 0.36 * i, porch + 1.06 + 0.36 * i)


def build(params: dict) -> None:
    build_levels(shape, solid, seed=50)
