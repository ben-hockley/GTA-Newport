"""The terraces below the pavilion of Belle Vue Park (Thomas Mawson, 1910): brown stone walls with balusters, copings and
balls of red terracotta, an arcade of five arches, a lawn, a broad terrace for the bandstand, and stairs down the hill.

It has the same zero as `pavilion.py`: +z looks down the hill. The hill was levelled for it in `data/terrain/terrain.json`.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from hill import Model, bench, build_levels, math, rect, segment, side, spread  # noqa: E402
from pavilion import DEEP, RED, STONE, TERRA, WHITE, ball, baluster  # noqa: E402
from stair_solid import solid_steps  # noqa: E402

GRAVEL = "concrete-ground #b3a488"
STEP = "concrete-cast #a39b8c"
GRASS = "grass"
SEAT = "painted-metal #6e2430"
SOIL = "painted-metal #3a2c20"

MID, LOW, LANDING, END = -3.3, -5.0, -7.15, -19.6
"""Heights of the terraces and of the foot of the stairs. The pavilion's floor is 0."""
WALL, BANK, EDGE = 19.0, 24.6, 56.0
"""Where the arcade stands, where the lawn starts to slope, and where the hill drops away."""
WIDE, LOWER = 24.0, 19.0
SIDE = (8.0, 11.6)
"""Where the steps at each end come up, along z."""
RISE, TREAD = 0.17, 0.298
INNER, OUTER = 4.4, 7.4
HALF = 2.6
CURVED = 13
"""Steps in each of the two curved stairs."""


def rail(m: Model, a, b, piers: bool = True, wall: float = 0.0) -> None:
    """Balusters between two (x, y, z) points, which may be at different heights. `wall` is how far the stone below goes."""
    (ax, ay, az), (bx, by, bz) = a, b
    length = math.hypot(bx - ax, bz - az)
    with side(m, (ax, az), (bx, bz)):
        def y(x: float) -> float:
            return ay + (by - ay) * (x / length + 0.5)

        def strip(slot: str, x0: float, x1: float, low: float, high: float, thick: float) -> None:
            ring = [(x0, y(x0) + low), (x1, y(x1) + low), (x1, y(x1) + high), (x0, y(x0) + high)]
            m.loft(slot, [ring, ring], [-thick, thick])

        h = length / 2
        if wall:
            strip(STONE, -h, h, -wall, 0.02, 0.24)
        strip(TERRA, -h, h, 0, 0.16, 0.22)
        strip(TERRA, -h, h, 0.86, 1.04, 0.24)
        parts = max(1, round(length / 3.0))
        if m.far:
            strip(TERRA, -h, h, 0.16, 0.86, 0.07)
        for i in range(parts):
            x0, x1 = -h + length * i / parts, -h + length * (i + 1) / parts
            if m.near:
                for x in spread(max(2, round((x1 - x0 - 0.6) / 0.27)), x1 - x0 - 0.6):
                    at = (x0 + x1) / 2 + x
                    baluster(m, at, y(at) + 0.15, 0, 0.72, 0.105)
            elif not m.far:
                strip(TERRA, x0 + 0.3, x1 - 0.3, 0.16, 0.86, 0.06)
            if i and not m.far:
                m.box(STONE, x0 - 0.3, x0 + 0.3, y(x0) - 0.05, y(x0) + 0.9, -0.2, 0.2, skip="b")
        if piers:
            for x in (-h, h):
                m.box(STONE, x - 0.34, x + 0.34, y(x) - 0.3 - wall, y(x) + 1.0, -0.34, 0.34, skip="b")
                m.box(TERRA, x - 0.42, x + 0.42, y(x) + 1.0, y(x) + 1.2, -0.42, 0.42)
                ball(m, x, y(x) + 1.18, 0, 0.27)


def steps(m: Model, x0: float, x1: float, y: float, z: float, count: int, foot: float = 2.0) -> float:
    """Down towards +z from (y, z). Gives the z of the last edge."""
    if m.far:
        ring = [(z, y - foot), (z + count * TREAD, y - count * RISE - foot), (z + count * TREAD, y - count * RISE), (z, y)]
        with m.at(turn=-90):
            m.loft(STEP, [ring, ring], [-x1, -x0])
        return z + count * TREAD
    for i in range(count):
        m.box(STEP, x0, x1, y - (i + 1) * RISE - (foot if m.near and i % 6 == 0 else 0.3), y - i * RISE - RISE, z + i * TREAD - 0.02, z + (i + 1) * TREAD, skip="kb")
    return z + count * TREAD


def arcade(m: Model) -> None:
    """The wall below the pavilion, which holds stores behind five arches."""
    pitch = 4.1
    n = 6 if m.near else 3
    with m.at(0, 0, WALL):
        holes = []
        for i in range(-2, 3):
            holes.append([(pitch * i - 1.45, MID), (pitch * i + 1.45, MID), *segment(pitch * i, MID + 1.75, 2.9, 0.75, n)])
        outline = rect(-WIDE, WIDE, -6.5, 0)
        if m.far:
            m.panel(STONE, outline)
            for i, hole in enumerate(holes):
                m.add(TERRA if i == 2 else WHITE, [(x, y, 0.04) for x, y in hole], [tuple(range(len(hole)))])
            return
        m.panel(STONE, outline, holes, 0, -0.5, reveal=TERRA, inside="", rim=False)
        for i, hole in enumerate(holes):
            x = pitch * (i - 2)
            m.add(STONE if i != 2 else RED, [(px, py, -0.45) for px, py in hole], [tuple(range(len(hole)))])
            m.frame(TERRA, hole, 0.24, 0, 0.1, sill=False)
            if i == 2:
                m.box(TERRA, x - 0.95, x - 0.75, MID, MID + 2.4, -0.45, -0.3, skip="kb")
                m.box(TERRA, x + 0.75, x + 0.95, MID, MID + 2.4, -0.45, -0.3, skip="kb")
            else:
                m.box(TERRA, x - 1.45, x + 1.45, MID + 1.3, MID + 1.45, -0.45, -0.2, skip="k")
                for k in (-0.95, 0, 0.95):
                    m.box(WHITE, x + k - 0.42, x + k + 0.42, MID + 1.5, MID + 2.2 - abs(k) * 0.12, -0.45, -0.38, skip="k")
        for i in range(-3, 3):
            x = pitch * (i + 0.5)
            m.box(TERRA, x - 0.3, x + 0.3, MID, MID + 1.7, 0, 0.12, skip="kb")
            m.box(TERRA, x - 0.38, x + 0.38, MID + 1.7, MID + 1.9, 0, 0.2, skip="k")
        m.box(TERRA, -WIDE, WIDE, -0.22, 0.02, -0.3, 0.14, skip="k")


def upper(m: Model) -> None:
    m.box("paving-slabs", -WIDE, WIDE, -0.3, 0, 8.0, WALL, skip="bf" if not m.far else "b")
    # The pavement carries on round the pavilion.
    for s in (-1, 1):
        a, b = sorted((s * 5.7, s * WIDE))
        m.box("paving-slabs", a, b, -1.2, -0.02, 6.7, 8.1, skip="b")
        m.box(STONE, s * WIDE - 0.1, s * WIDE + 0.1, -4.5, 0, 6.7, WALL, skip="b")
    rail(m, (-10.4, 0, WALL - 0.3), (10.4, 0, WALL - 0.3))
    for s in (-1, 1):
        a, b = (s * 13.2, 0, WALL - 0.3), (s * WIDE, 0, WALL - 0.3)
        rail(m, *((a, b) if s > 0 else (b, a)))
        a, b = (s * WIDE, 0, WALL - 0.3), (s * WIDE, 0, SIDE[1])
        rail(m, *((a, b) if s > 0 else (b, a)))
        # Steps come up at each end, from the path round the pavilion.
        count = 9 if not m.far else 3
        for i in range(count):
            x0, x1 = sorted((s * (WIDE + 2.88 * i / count), s * (WIDE + 2.88 * (i + 1) / count)))
            m.box(STEP, x0, x1, -2.6, -1.5 * (i + 1) / count, *SIDE, skip="b")
        for z0, z1 in ((SIDE[0] - 0.35, SIDE[0]), (SIDE[1], SIDE[1] + 0.35)):
            m.box(STONE, *sorted((s * (WIDE - 0.1), s * (WIDE + 1.5))), -2.8, 0.5, z0, z1, skip="b")
            m.box(TERRA, *sorted((s * (WIDE - 0.2), s * (WIDE + 1.6))), 0.5, 0.62, z0 - 0.06, z1 + 0.06)
        # The flights run outwards along the wall, from a gap in the balusters.
        top = 13.0
        m.box("paving-slabs", *sorted((s * 10.4, s * top)), -1.0, 0, WALL - 0.4, WALL + 2.5, skip="b")
        m.box(STONE, *sorted((s * 10.4, s * top)), MID - 0.6, -0.3, WALL, WALL + 2.5, skip="bt")
        count = 19
        rise, tread = -MID / count, 0.31
        for i in range(count if not m.far else 6):
            k = count / (count if not m.far else 6)
            x0, x1 = sorted((s * (top + i * k * tread), s * (top + (i + 1) * k * tread)))
            m.box(STEP, x0, x1, MID - 0.3, -(i + 1) * k * rise, WALL, WALL + 2.3, skip="kb")
        foot = top + count * tread
        rail(m, *(((s * top, 0, WALL + 2.4), (s * foot, MID, WALL + 2.4)) if s > 0 else ((s * foot, MID, WALL + 2.4), (s * top, 0, WALL + 2.4))), wall=0.4)
        ring = [(s * top, 0.0), (s * foot, MID), (s * foot, MID - 0.6), (s * top, MID - 0.6)]
        m.add(STONE, [(x, y, WALL + 2.52) for x, y in (ring if s < 0 else ring[::-1])], [(0, 1, 2, 3)])
        rail(m, *((((s * 10.4, 0, WALL + 2.4), (s * top, 0, WALL + 2.4))) if s > 0 else ((s * top, 0, WALL + 2.4), (s * 10.4, 0, WALL + 2.4))), piers=False)
        a, b = (s * 10.4, 0, WALL - 0.3), (s * 10.4, 0, WALL + 2.4)
        rail(m, *((a, b) if s < 0 else (b, a)), piers=False)


def middle(m: Model) -> None:
    """The narrow terrace and the lawn that falls from it."""
    m.box(GRAVEL, -WIDE, WIDE, MID - 0.8, MID, WALL, BANK, skip="bk")
    m.box(TERRA, -WIDE, WIDE, MID - 0.2, MID + 0.05, BANK - 0.1, BANK + 0.1, skip="b")
    foot = BANK + 3.4
    for a, b in ((-WIDE, -18.4), (-15.6, 15.6), (15.6 + 2.8, WIDE)):
        top = LOW + 0.85
        m.add(GRASS, [(a, MID, BANK), (a, top, foot), (b, top, foot), (b, MID, BANK)], [(0, 1, 2, 3)])
        m.box(STONE, a, b, LOW - 1.5, top - 0.02, foot - 0.3, foot + 0.1, skip="b")
        m.box(TERRA, a, b, top - 0.02, top + 0.1, foot - 0.32, foot + 0.18, skip="b")
    for s in (-1, 1):
        steps(m, s * 17 - 1.4, s * 17 + 1.4, MID, BANK + 0.1, 10)
        for x in (s * 17 - 1.5, s * 17 + 1.5):
            ring = [(BANK + 0.1, MID - 1.2), (foot + 0.5, LOW - 0.6), (foot + 0.5, LOW + 0.5), (foot, LOW + 1.0), (BANK + 0.1, MID + 0.45)]
            with m.at(turn=-90):
                m.loft(STONE, [ring, ring], [-x - 0.16, -x + 0.16])
            ball(m, x, LOW + 0.55, foot + 0.35, 0.3)
        m.box(STONE, s * WIDE - 0.12, s * WIDE + 0.12, LOW - 2, MID + 0.5, WALL, BANK, skip="b")
        m.box(TERRA, s * WIDE - 0.18, s * WIDE + 0.18, MID + 0.5, MID + 0.6, WALL, BANK)
    for x in (-9.5, -4.8, 4.8, 9.5):
        bench(m, SEAT, x, MID, BANK - 0.7)


def lower(m: Model) -> None:
    """The broad terrace for the bandstand, on walls that lean back."""
    top = BANK + 3.4
    m.box(GRAVEL, -LOWER, LOWER, LOW - 0.6, LOW, top, EDGE, skip="b")
    n = 14 if m.near else 8 if not m.far else 5
    deep = -15.0
    lean = 0.09
    # The outer walls. The hill hides their feet.
    for s in (-1, 1):
        a, b = ((s * LOWER, EDGE), (s * LOWER, top)) if s > 0 else ((s * LOWER, top), (s * LOWER, EDGE))
        with side(m, a, b) as wide:
            h = wide / 2
            wall(m, -h, h, deep, lean)
            for x in (-6, 2):
                m.box(STONE, x - 0.7, x + 0.7, deep, LOW - 1.6, 0, 1.3, skip="kb")
                m.add(TERRA, [(x - 0.7, LOW - 1.6, 1.3), (x + 0.7, LOW - 1.6, 1.3), (x + 0.7, LOW - 0.7, 0), (x - 0.7, LOW - 0.7, 0)], [(0, 1, 2, 3)])
        with m.at(0, 0, EDGE):
            x0, x1 = sorted((s * OUTER, s * LOWER))
            wall(m, x0, x1, deep, lean)
            x = (x0 + x1) / 2
            m.box(STONE, x - 0.7, x + 0.7, deep, LOW - 1.6, 0, 1.5, skip="kb")
            m.add(TERRA, [(x - 0.7, LOW - 1.6, 1.5), (x + 0.7, LOW - 1.6, 1.5), (x + 0.7, LOW - 0.7, 0), (x - 0.7, LOW - 0.7, 0)], [(0, 1, 2, 3)])
        # Round bastions at the corners.
        m.turned(STONE, [(3.5, deep), (2.8, LOW - 0.2), (2.8, LOW + 0.55)], n, s * LOWER, EDGE)
        m.turned(TERRA, [(2.8, LOW + 0.55), (2.95, LOW + 0.55), (2.95, LOW + 0.72), (2.35, LOW + 0.72), (2.35, LOW + 0.5)], n, s * LOWER, EDGE)
        m.turned(STONE, [(2.4, LOW + 0.6), (2.4, LOW)], n, s * LOWER, EDGE)
        m.turned(GRAVEL, [(2.5, LOW + 0.01), (0, LOW + 0.012)], n, s * LOWER, EDGE)
        if m.near:
            m.turned("painted-metal #38542f", [(1.0, LOW), (1.15, LOW + 0.4), (0.8, LOW + 0.8), (0, LOW + 1.0)], 9, s * LOWER, EDGE)
        for x, z in ((s * 12.5, 33.5), (s * 12.5, 49.5)):
            bed(m, x, z, 2.6, 1.3)
        for z in (38.0, 44.5):
            bench(m, SEAT, s * (LOWER - 1.0), LOW, z, -90 * s, 2.4)


def wall(m: Model, x0: float, x1: float, deep: float, lean: float) -> None:
    """Leans out towards its foot. With a parapet and a red coping."""
    out = (LOW - deep) * lean
    m.add(STONE, [(x0, deep, out), (x1, deep, out), (x1, LOW, 0), (x0, LOW, 0)], [(0, 1, 2, 3)])
    m.box(STONE, x0, x1, LOW - 0.05, LOW + 0.55, -0.45, 0, skip="b")
    m.box(TERRA, x0, x1, LOW + 0.55, LOW + 0.72, -0.55, 0.12)
    m.box(TERRA, x0, x1, LOW - 0.1, LOW + 0.05, -0.1, 0.1, skip="k")


def bed(m: Model, x: float, z: float, a: float, b: float) -> None:
    """Red primulas behind a low kerb."""
    m.box(TERRA, x - a, x + a, LOW, LOW + 0.14, z - b, z + b, skip="b")
    m.box(SOIL if not m.far else "painted-metal #7d2f22", x - a + 0.12, x + a - 0.12, LOW + 0.1, LOW + 0.17, z - b + 0.12, z + b - 0.12, skip="b")
    if not m.near:
        return
    for i in range(12):
        for j in range(6):
            px, pz = x - a + 0.35 + (2 * a - 0.7) * i / 11 + m.random.uniform(-0.08, 0.08), z - b + 0.3 + (2 * b - 0.6) * j / 5 + m.random.uniform(-0.08, 0.08)
            y = LOW + 0.16
            m.turned("painted-metal #3d6a2f", [(0.14, y), (0.2, y + 0.14), (0, y + 0.18)], 5, px, pz)
            colour = "#b8261d" if (i + j) % 4 else "#d8a92c"
            m.turned(f"painted-metal {colour}", [(0.11, y + 0.15), (0.1, y + 0.22), (0, y + 0.26)], 5, px, pz)


def descent(m: Model) -> None:
    """Two curved stairs that meet, and the long flight down to the valley."""
    count = CURVED
    parts = 26 if m.near else 13 if not m.far else 6
    rise = (LOW - LANDING) / count
    deep = -15.0
    # The bastion between them is part of the terrace.
    n = 12 if not m.far else 5
    ring = [(INNER * math.cos(math.pi * i / n), EDGE + INNER * math.sin(math.pi * i / n)) for i in range(n + 1)]
    m.prism(STONE, [(x * 1.0, z) for x, z in ring], deep, LOW - 0.02, top=False)
    m.prism(GRAVEL, ring, LOW - 0.1, LOW + 0.01)
    parapet(m, ring, LOW)
    for s in (-1, 1):
        for i in range(count if not m.far else 4):
            k = count / (count if not m.far else 4)
            a0, a1 = (math.pi / 2 * i * k / count, math.pi / 2 * (i + 1) * k / count)
            y = LOW - rise * (i + 1) * k
            plan = [(s * r * math.cos(a), EDGE + r * math.sin(a)) for r, a in ((INNER, a0), (OUTER, a0), (OUTER, a1), (INNER, a1))]
            m.prism(STEP, plan, y - 0.5, y)
        # The outer wall and its coping follow the steps down.
        path = [(s * OUTER * math.cos(math.pi / 2 * i / parts), LOW - (LOW - LANDING) * i / parts, EDGE + OUTER * math.sin(math.pi / 2 * i / parts)) for i in range(parts + 1) if OUTER * math.cos(math.pi / 2 * i / parts) > HALF]
        for (ax, ay, az), (bx, by, bz) in zip(path, path[1:]):
            points = [(ax, deep, az), (bx, deep, bz), (bx, by + 0.8, bz), (ax, ay + 0.8, az)]
            m.add(STONE, points if s < 0 else points[::-1], [(0, 1, 2, 3), (3, 2, 1, 0)])
        coping = [(x, y + 0.8, z) for x, y, z in path]
        m.sweep(TERRA, coping, rect(-0.24, 0.24, 0, 0.18))
        ball(m, path[0][0], path[0][1] + 0.95, path[0][2], 0.3)
    z = EDGE + INNER
    m.box("paving-slabs", -HALF, HALF, LANDING - 0.8, LANDING, z, z + 4.8, skip="b")
    z += 4.8
    flights = ((LANDING, 37), (LANDING - 37 * RISE, 36))
    for i, (y, risers) in enumerate(flights):
        last = steps(m, -HALF, HALF, y, z, risers)
        low = y - risers * RISE
        for s in (-1, 1):
            x = s * (HALF + 0.25)
            points = [(x, y - 0.4, z), (x, low - 0.4, last), (x, low - 4, last), (x, y - 5, z)]
            for off, flip in ((0.24, s < 0), (-0.24, s > 0)):
                face = [(px + off * s, py, pz) for px, py, pz in points]
                m.add(STONE, face if flip == (off > 0) else face[::-1], [(0, 1, 2, 3)])
            a, b = (x, y, z), (x, low, last)
            rail(m, *((b, a) if s > 0 else (a, b)), wall=0.5)
        z = last
        if i == 0:
            m.box("paving-slabs", -HALF - 0.2, HALF + 0.2, low - 1.2, low, z, z + 2.0, skip="b")
            for s in (-1, 1):
                x = s * (HALF + 0.25)
                m.box(STONE, x - 0.24, x + 0.24, low - 5, low + 0.75, z, z + 2.0, skip="b")
                m.box(TERRA, x - 0.3, x + 0.3, low + 0.75, low + 0.92, z, z + 2.0)
            z += 2.0


def parapet(m: Model, path, y: float) -> None:
    line = [(x, y, z) for x, z in path]
    m.sweep(STONE, line, rect(-0.2, 0.2, -0.05, 0.6))
    m.sweep(TERRA, [(x, y + 0.6, z) for x, _, z in line], rect(-0.28, 0.28, 0, 0.16))


def shape(m: Model) -> None:
    upper(m)
    arcade(m)
    middle(m)
    lower(m)
    descent(m)
    if m.near:
        m.box(DEEP, -0.3, 0.3, -0.2, -0.02, WALL + 0.14, WALL + 0.2, skip="k")


def ramp(m: Model, x0: float, x1: float, y0: float, z0: float, y1: float, z1: float, foot: float = 3.0) -> None:
    """A slope: lawns, and what runs beside the stairs."""
    m.add("solid", [(x, y, z) for x in (x0, x1) for y, z in ((y0, z0), (y1, z1), (y1 - foot, z1), (y0 - foot, z0))], [(0, 1, 2, 3), (7, 6, 5, 4), (4, 5, 1, 0), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)])


def solid(m: Model) -> None:
    def block(x0, x1, y0, y1, z0, z1):
        m.box("solid", min(x0, x1), max(x0, x1), y0, y1, z0, z1)

    top = BANK + 3.4
    block(-WIDE, WIDE, -7, 0, 6.7, WALL)
    block(-10.6, 10.6, 0, 1.04, WALL - 0.5, WALL - 0.1)
    block(-WIDE, WIDE, -9, MID, WALL, BANK)
    for s in (-1, 1):
        block(s * 13.2, s * WIDE, 0, 1.04, WALL - 0.5, WALL - 0.1)
        block(s * WIDE - 0.2, s * WIDE + 0.2, -7, 1.04, SIDE[1], WALL)
        block(s * WIDE - 0.2, s * WIDE + 0.2, -7, 0, 6.7, SIDE[1])
        solid_steps(m, (s * (WIDE + 2.88), -1.5, sum(SIDE) / 2), (s * WIDE, 0, sum(SIDE) / 2), 9, (0, (SIDE[1] - SIDE[0]) / 2), sunk=True)
        for z0, z1 in ((SIDE[0] - 0.35, SIDE[0]), (SIDE[1], SIDE[1] + 0.35)):
            block(s * (WIDE - 0.1), s * (WIDE + 1.5), -2.8, 0.62, z0, z1)
        block(s * 10.4, s * 13, -7, 0, WALL, WALL + 2.5)
        block(s * 10.3, s * 13, 0, 1.04, WALL + 2.3, WALL + 2.5)
        block(s * 10.3, s * 10.6, 0, 1.04, WALL - 0.3, WALL + 2.4)
        foot = 13 + 19 * 0.31
        solid_steps(m, (s * foot, MID, WALL + 1.15), (s * 13, 0, WALL + 1.15), 19, (0, 1.15), sunk=True)
        with m.at(turn=90 * s):
            # Turned, x runs along -z or z, and z along x.
            a, b = sorted((-s * (WALL + 2.3), -s * (WALL + 2.5)))
            ramp(m, a, b, 1.04, 13, MID + 1.04, foot, 1.3)
        block(s * WIDE - 0.12, s * WIDE + 0.12, -8, MID + 0.6, WALL, BANK)
        block(s * 17 - 1.4, s * 17 + 1.4, -9, MID, BANK, BANK + 0.1)
        solid_steps(m, (s * 17, MID - 10 * RISE, BANK + 0.1 + 10 * TREAD), (s * 17, MID, BANK + 0.1), 10, (1.4, 0), sunk=True)
        block(s * LOWER - 0.3, s * LOWER + 0.1, -15, LOW + 0.72, top, EDGE)
        block(s * OUTER, s * LOWER, LOW - 1, LOW + 0.72, EDGE - 0.45, EDGE + 0.1)
        m.turned("solid", [(3.5, -15), (2.9, LOW), (2.9, LOW + 0.72), (0, LOW + 0.72)], 8, s * LOWER, EDGE)
        for z in (33.5, 49.5):
            block(s * 9.9, s * 15.1, LOW, LOW + 0.15, z - 1.3, z + 1.3)
    for a, b in ((-WIDE, -18.4), (-15.6, 15.6), (18.4, WIDE)):
        ramp(m, a, b, MID, BANK, LOW + 0.9, top, 4)
    block(-LOWER, LOWER, -15, LOW, top, EDGE)
    n = 8
    ring = [(INNER * math.cos(math.pi * i / n), EDGE + INNER * math.sin(math.pi * i / n)) for i in range(n + 1)]
    m.prism("solid", ring, -15, LOW)
    for (ax, az), (bx, bz) in zip(ring, ring[1:]):
        m.sweep("solid", [(ax, LOW, az), (bx, LOW, bz)], rect(-0.25, 0.25, 0, 0.76))
    for s in (-1, 1):
        for i in range(n):
            a0, a1 = math.pi / 2 * i / n, math.pi / 2 * (i + 1) / n
            y0, y1 = LOW - (LOW - LANDING) * i / n, LOW - (LOW - LANDING) * (i + 1) / n
            if OUTER * math.cos(a1) > HALF:
                rim = [(s * r * math.cos(a), EDGE + r * math.sin(a)) for r, a in ((OUTER, a0), (OUTER + 0.4, a0), (OUTER + 0.4, a1), (OUTER, a1))]
                m.prism("solid", rim, -15, [y0 + 0.95, y0 + 0.95, y1 + 0.95, y1 + 0.95])
        for i in range(CURVED):
            a0, a1 = math.pi / 2 * i / CURVED, math.pi / 2 * (i + 1) / CURVED
            plan = [(s * r * math.cos(a), EDGE + r * math.sin(a)) for r, a in ((INNER, a0), (OUTER, a0), (OUTER, a1), (INNER, a1))]
            m.prism("solid", plan, -15, LOW - (LOW - LANDING) * (i + 1) / CURVED)
    z = EDGE + INNER
    m.box("solid", -HALF, HALF, LANDING - 6, LANDING, z, z + 4.8)
    z += 4.8
    for y, risers, flat in ((LANDING, 37, 2.0), (LANDING - 37 * RISE, 36, 0)):
        low, last = y - risers * RISE, z + risers * TREAD
        solid_steps(m, (0, low, last), (0, y, z), risers, (HALF, 0), sunk=True)
        for s in (-1, 1):
            a, b = sorted((s * HALF, s * (HALF + 0.5)))
            ramp(m, a, b, y + 1.04, z, low + 1.04, last, 6)
            if flat:
                m.box("solid", a, b, low - 5, low + 0.92, last, last + flat)
        if flat:
            m.box("solid", -HALF, HALF, low - 4, low, last, last + flat)
        z = last + flat


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=444)
