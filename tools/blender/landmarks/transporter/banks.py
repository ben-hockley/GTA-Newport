"""What both banks have: the road out to the gondola, its railings and lamps, and the chamber that holds the cables."""

import math

from frame import (
    BLUE, CONCRETE, GONDOLA, MOSS, STEEL_DARK, STONE, TOWER, WHITE,
    Model, lerp, net, rail_solid, railing, strut,
)

STOP = TOWER + GONDOLA[0] + 0.12
"""Where the landing ends and the gondola begins, from the middle of the river."""
ROAD, SIDE = 4.25, 6.1
KERB = 0.12
PATH = (TOWER + 10.6, TOWER + 12.4)
"""Where the footway to the stair leaves the landing. As in tower.py."""


def height(profile, x: float) -> float:
    """`profile` holds (distance from the middle of the river, height) pairs, going inland."""
    for (x0, y0), (x1, y1) in zip(profile, profile[1:]):
        if x <= x1:
            return lerp(y0, y1, max(0.0, (x - x0) / (x1 - x0)))
    return profile[-1][1]


def landing_road(m: Model, profile, walks_from: float, stair_side: int, solid: bool = False) -> None:
    """Built for the east bank, where inland is +x. The west bank turns it round. `stair_side` is the side of the stair in z."""
    slot = (lambda name: "solid") if solid else (lambda name: name)
    xs = [x for x, _ in profile]
    foot = -7.0
    for x0, x1 in zip(xs, xs[1:]):
        y0, y1 = height(profile, x0), height(profile, x1)
        m.add(slot("asphalt-worn"), [(x0, y0, -ROAD), (x0, y0, ROAD), (x1, y1, ROAD), (x1, y1, -ROAD)], [(0, 1, 2, 3)])
        for side in (-1, 1):
            wide = SIDE if x0 < walks_from else ROAD + 0.35
            p = [(x0, y0 + KERB, side * ROAD), (x1, y1 + KERB, side * ROAD), (x1, y1 + KERB, side * wide), (x0, y0 + KERB, side * wide)]
            low = [(x, y - KERB, z) for x, y, z in p]
            m.add(slot("concrete-ground"), p, [(0, 1, 2, 3) if side < 0 else (3, 2, 1, 0)])
            m.add(slot("granite-setts"), [p[0], p[1], low[1], low[0]], [(0, 1, 2, 3) if side > 0 else (3, 2, 1, 0)])
            # The wall down to the ground, with a coping.
            q = [(x0, y0 + KERB, side * wide), (x1, y1 + KERB, side * wide), (x1, foot, side * wide), (x0, foot, side * wide)]
            m.add(slot(STONE), q, [(3, 2, 1, 0) if side > 0 else (0, 1, 2, 3)])
            if not solid and not m.far:
                strut(m, CONCRETE, (x0, y0 + KERB - 0.06, side * (wide - 0.12)), (x1, y1 + KERB - 0.06, side * (wide - 0.12)), 0.42, 0.24)
    y = height(profile, xs[0])
    m.box(slot(STONE), xs[0] - 0.02, xs[0] + 0.5, foot, y, -SIDE, SIDE, skip="tbr")
    if not solid and not m.far:
        m.box("painted-metal #d9b02c", xs[0], xs[0] + 0.35, y - 0.05, y + 0.012, -ROAD, ROAD, skip="b")
        m.box(WHITE, xs[0] + 1.6, xs[0] + 1.9, y - 0.05, y + 0.01, -ROAD, -0.1, skip="b")
    # The end of the wider part, inland.
    y = height(profile, walks_from) + KERB
    for side in (-1, 1):
        m.box(slot(STONE), walks_from - 0.05, walks_from, foot, y, *sorted((side * (ROAD + 0.35), side * SIDE)), skip="bl")
    # Railings, with a gap for the stair.
    for side in (-1, 1):
        z = side * (SIDE - 0.12)
        spans = [(xs[0] + 0.1, PATH[0]), (PATH[1], walks_from)] if side == stair_side else [(xs[0] + 0.1, walks_from)]
        for a, b in spans:
            path = [(x, height(profile, x) + KERB, z) for x in sorted({a, b, *(x for x in xs if a < x < b)})]
            if solid:
                rail_solid(m, path, 1.15)
            else:
                fence(m, path)
        # From the rail to the gate at the water's edge.
        path = [(xs[0] + 0.1, kerb(profile, xs[0]), side * (ROAD + 0.35)), (xs[0] + 0.1, kerb(profile, xs[0]), z)]
        if solid:
            rail_solid(m, path, 1.15)
        else:
            fence(m, path)
        x, z = xs[0] + 0.22, side * (ROAD + 0.2)
        pillar(m, x, height(profile, x), z, solid)


def kerb(profile, x: float) -> float:
    return height(profile, x) + KERB


def pillar(m: Model, x: float, y: float, z: float, solid: bool = False) -> None:
    """A square iron post with a ball on it."""
    if solid:
        m.box("solid", x - 0.16, x + 0.16, y, y + 1.9, z - 0.16, z + 0.16, skip="b")
        return
    if m.far:
        m.box(BLUE, x - 0.17, x + 0.17, y, y + 1.9, z - 0.17, z + 0.17, skip="b")
        return
    m.box(BLUE, x - 0.15, x + 0.15, y, y + 1.6, z - 0.15, z + 0.15, skip="b", chamfer=0.03)
    for h in (0.12, 1.25):
        m.box(BLUE, x - 0.2, x + 0.2, y + h, y + h + 0.1, z - 0.2, z + 0.2)
    m.turned(BLUE, [(0.09, y + 1.6), (0.09, y + 1.68), (0.17, y + 1.78), (0.17, y + 1.9), (0.09, y + 2.0), (0, y + 2.03)], 10 if m.near else 6, x, z)


def fence(m: Model, path) -> None:
    """Blue iron railings with spear heads."""
    lift = lambda p, h: (p[0], p[1] + h, p[2])  # noqa: E731
    for a, b in zip(path, path[1:]):
        if m.far:
            net(m, "lattice-bars", [lift(a, 0.1), lift(b, 0.1), lift(b, 1.2), lift(a, 1.2)])
            continue
        length = math.dist(a, b)
        for h in (0.16, 1.05):
            strut(m, BLUE, lift(a, h), lift(b, h), 0.05, 0.03)
        n = max(1, round(length / 2.2))
        for i in range(n + 1):
            p = tuple(lerp(u, v, i / n) for u, v in zip(a, b))
            m.box(BLUE, p[0] - 0.045, p[0] + 0.045, p[1], p[1] + 1.22, p[2] - 0.045, p[2] + 0.045, skip="b")
        if m.near:
            k = max(1, round(length / 0.16))
            for i in range(k):
                p = tuple(lerp(u, v, (i + 0.5) / k) for u, v in zip(a, b))
                strut(m, BLUE, lift(p, 0.1), lift(p, 1.24), 0.022)
        else:
            net(m, "lattice-bars", [lift(a, 0.1), lift(b, 0.1), lift(b, 1.2), lift(a, 1.2)])


def lamp_post(m: Model, x: float, y: float, z: float) -> None:
    if m.far:
        m.box(BLUE, x - 0.07, x + 0.07, y, y + 3.9, z - 0.07, z + 0.07, skip="bt")
        m.box("light-lantern", x - 0.18, x + 0.18, y + 3.9, y + 4.4, z - 0.18, z + 0.18, skip="b")
        return
    n = 10 if m.near else 5
    m.turned(BLUE, [(0.17, y), (0.17, y + 0.25), (0.1, y + 0.4), (0.09, y + 0.95), (0.06, y + 1.05), (0.045, y + 3.75), (0.09, y + 3.8), (0.05, y + 3.9)], n, x, z)
    m.prism("light-lantern", [(x - 0.13, z - 0.13), (x + 0.13, z - 0.13), (x + 0.13, z + 0.13), (x - 0.13, z + 0.13)], y + 3.92, y + 4.32, taper=[(x - 0.2, z - 0.2), (x + 0.2, z - 0.2), (x + 0.2, z + 0.2), (x - 0.2, z + 0.2)])
    m.prism(BLUE, [(x - 0.25, z - 0.25), (x + 0.25, z - 0.25), (x + 0.25, z + 0.25), (x - 0.25, z + 0.25)], y + 4.32, y + 4.58, taper=[(x - 0.05, z - 0.05), (x + 0.05, z - 0.05), (x + 0.05, z + 0.05), (x - 0.05, z + 0.05)], bottom=True)


def call_post(m: Model, x: float, y: float, z: float) -> None:
    """A post with a bell and a board with the timetable."""
    if m.far:
        return
    m.box(BLUE, x - 0.07, x + 0.07, y, y + 2.35, z - 0.07, z + 0.07, skip="b")
    m.box(STEEL_DARK, x - 0.05, x + 0.05, y + 1.25, y + 2.05, z - 0.42, z + 0.42)
    for s in (-1, 1):
        with m.at(x + s * 0.052, 0, z, 90 * s):
            m.panel("light-sign #e8e6da", [(-0.38, y + 1.29), (0.38, y + 1.29), (0.38, y + 2.01), (-0.38, y + 2.01)], [], 0)
            if m.near:
                m.text("painted-metal #1c4f86", "GONDOLA", 0.1, 0, y + 1.86, 0.002, 0.003)
                m.text("painted-metal #1c4f86", "05:30 - 23:00", 0.075, 0, y + 1.7, 0.002, 0.003)
                m.text("painted-metal #23282c", "Every few minutes", 0.05, 0, y + 1.58, 0.002, 0.003)
                m.text("painted-metal #23282c", "Bob ychydig funudau", 0.05, 0, y + 1.48, 0.002, 0.003)
                m.text("painted-metal #a8302a", "Night: ring / Nos: canwch", 0.045, 0, y + 1.35, 0.002, 0.003)
    m.rod(BLUE, [(x, y + 2.3, z), (x, y + 2.42, z - 0.3)], 0.025, 5)
    m.turned("painted-metal #b08d3a", [(0.15, y + 2.02), (0.11, y + 2.08), (0.09, y + 2.22), (0.04, y + 2.3), (0, y + 2.31)], 12 if m.near else 6, x, z - 0.3)


def chamber(m: Model, x: float, z: float, ground: float, solid: bool = False) -> None:
    """A block of rough brown stone that leans in as it rises. The cables go in on its river side, at -x here."""
    a, b, top = 8.0, 7.0, 8.6
    stone, trim = ("solid", "solid") if solid else (STONE, "bath-stone-weathered #6f6350")
    ring = lambda da, db: [(x - a + da, z - b + db), (x + a - da, z - b + db), (x + a - da, z + b - db), (x - a + da, z + b - db)]  # noqa: E731
    m.prism(trim, ring(-0.35, -0.35), ground - 2, ground + 0.5)
    m.prism(stone, ring(0, 0), ground + 0.4, top - 1.0, taper=ring(1.1, 0.9))
    if solid:
        m.prism(stone, ring(0.85, 0.65), top - 1.0, top)
        return
    m.prism(trim, ring(0.85, 0.65), top - 1.0, top - 0.6, bottom=True)
    m.prism(stone, ring(1.2, 1.0), top - 0.6, top)
    m.prism(MOSS, ring(1.0, 0.8), top, top + 0.22, bottom=True)
    if m.far:
        return
    # Iron doors for the cables, and a door for people.
    for s in (-1, 1):
        m.box("painted-metal #14171a", x - a + 0.75, x - a + 1.6, top - 2.6, top + 0.05, z + s * 3.6 - 0.9, z + s * 3.6 + 0.9, skip="b")
        m.box(trim, x - a + 0.55, x - a + 0.95, top - 2.85, top - 2.6, z + s * 3.6 - 1.2, z + s * 3.6 + 1.2)
    with m.at(x, 0, z + b, 0):
        m.box(trim, -0.95, 0.95, ground, ground + 2.75, -0.3, 0.12, skip="b")
        m.box(BLUE, -0.6, 0.6, ground, ground + 2.3, 0.1, 0.16, skip="b")
    # Buttresses.
    for s in (-1, 1):
        for dx in (-4.6, 0 if s < 0 else 4.6, 4.6):
            m.prism(stone, [(x + dx - 0.7, z + s * (b + 0.7)), (x + dx + 0.7, z + s * (b + 0.7)), (x + dx + 0.7, z + s * (b - 1.2)), (x + dx - 0.7, z + s * (b - 1.2))], ground, [6.2 if s > 0 else 6.2] * 4,
                    taper=[(x + dx - 0.7, z + s * (b - 0.55)), (x + dx + 0.7, z + s * (b - 0.55)), (x + dx + 0.7, z + s * (b - 1.2)), (x + dx - 0.7, z + s * (b - 1.2))])


def words(m: Model, slot: str, lines, x: float, y: float, z: float, turn: float) -> None:
    with m.at(x, 0, z, turn):
        for text, size, dy in lines:
            m.text(slot, text, size, 0, y + dy, 0, 0.03)

