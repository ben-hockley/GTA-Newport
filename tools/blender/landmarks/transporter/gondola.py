"""The gondola of the Transporter Bridge with its trolley, which runs under the boom. It moves as one piece.

x 0, z 0 is its middle and y 0 its deck, 0.6 m above the sea. The ropes between the two are lines that the game draws. The
gates are models of their own, because they turn: `gate.py`.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from frame import (  # noqa: E402
    BLUE, DECK, GIRDER, GONDOLA, RODS, SKY_BLUE, SOFFIT, STEEL, STEEL_DARK, TIMBER, WHITE,
    Model, build_levels, lattice, net, rail_solid, railing, strut,
)

LONG, WIDE = GONDOLA
ROAD = 4.27
"""Half the width of the part for vehicles."""
CABIN = (1.7, -5.15)
"""The middle of the driver's cabin, in x and z: over the north shelter."""
RADIUS, FLOOR, EAVES = 1.32, 2.95, 5.15
TROLLEY = 15.85
"""Half the length of the trolley."""


def deck(m: Model) -> None:
    # Boards lie across, with steel strips where wheels run.
    if m.near:
        n = 44
        for i in range(n):
            x0 = -LONG + 2 * LONG * i / n
            m.box(TIMBER, x0 + 0.008, x0 + 2 * LONG / n - 0.008, -0.1, -0.006 * (i % 3), -ROAD, ROAD, skip="bkf")
        m.box(STEEL_DARK, -LONG, LONG, -0.16, -0.1, -ROAD, ROAD, skip="t")
        for z in (-2.75, 0.02, 2.75):
            for dz in (-0.78, 0.78):
                m.box(STEEL, -LONG, LONG, -0.02, 0.012, z + dz - 0.16, z + dz + 0.16, skip="b")
        for z in (-1.4, 1.4):
            m.box(WHITE, -LONG, LONG, -0.01, 0.014, z - 0.05, z + 0.05, skip="b")
    else:
        m.box(TIMBER, -LONG, LONG, -0.16, 0, -ROAD, ROAD)
    for side in (-1, 1):
        z0, z1 = sorted((side * ROAD, side * WIDE))
        m.box(TIMBER, -LONG, LONG, -0.12, 0.12, z0, z1)
        k = side * ROAD
        m.box(BLUE, -LONG, LONG, -0.1, 0.13, min(k, k + side * 0.08), max(k, k + side * 0.08))
    # The steel below.
    for side in (-1, 1):
        m.box(STEEL_DARK, side * LONG - 0.07, side * LONG + 0.07, -0.42, -0.02, -WIDE, WIDE)
        m.box(STEEL_DARK, -LONG, LONG, -0.42, -0.1, side * WIDE - 0.07, side * WIDE + 0.07)
    for x in (-3.4, -1.15, 1.15, 3.4) if m.near else (-3.4, 3.4):
        strut(m, STEEL_DARK, (x, -0.28, -WIDE), (x, -0.28, WIDE), 0.14, 0.3)
        path = [(x, -0.4, -WIDE), (x, -1.15, -2.8), (x, -1.3, 0), (x, -1.15, 2.8), (x, -0.4, WIDE)]
        for a, b in zip(path, path[1:]):
            strut(m, STEEL_DARK, a, b, 0.12)
        for i in range(-4, 5):
            z = i * 1.22
            deep = -0.4 - 0.9 * max(0.0, 1 - (abs(z) / WIDE) ** 2)
            strut(m, STEEL_DARK, (x, -0.35, z), (x, deep, z), 0.08)
            if m.near and i < 4:
                strut(m, STEEL_DARK, (x, -0.35, z), (x, -0.4 - 0.9 * max(0.0, 1 - (abs(z + 1.22) / WIDE) ** 2), z + 1.22), 0.05)
    for z in (-2.8, 2.8):
        lattice(m, STEEL_DARK, (-LONG, -1.1, z), (LONG, -1.1, z), (0, 1, 0), 0.7, 0.1, 10 if m.near else 5, 0.07)


def shelter(m: Model, side: int) -> None:
    """A roof with a zigzag board over the footway, open to the road, with netting and a rail on the river's side."""
    inner, outer = side * (ROAD + 0.05), side * (WIDE - 0.06)
    low, high = 2.55, 3.0
    y0 = 0.12
    xs = [-LONG + 0.1 + (2 * LONG - 0.2) * i / 5 for i in range(6)]
    for x in xs:
        m.box(BLUE, x - 0.07, x + 0.07, y0, low, outer - 0.07, outer + 0.07, skip="bt")
        m.box(BLUE, x - 0.06, x + 0.06, y0, high, inner - 0.06, inner + 0.06, skip="bt")
        strut(m, BLUE, (x, low - 0.1, outer), (x, high - 0.1, inner), 0.08, 0.14)
        if m.near:
            strut(m, BLUE, (x, high - 0.75, inner), (x, high - 0.2, inner + side * 0.5), 0.05)
    x0, x1 = -LONG - 0.25, LONG + 0.25
    a, b = inner - side * 0.35, outer + side * 0.25
    slope = [(x0, high + 0.12, a), (x1, high + 0.12, a), (x1, low + 0.02, b), (x0, low + 0.02, b)]
    under = [(x, y - 0.07, z) for x, y, z in slope]
    top, bottom = [(0, 3, 2, 1), (0, 1, 2, 3)] if side < 0 else [(0, 1, 2, 3), (0, 3, 2, 1)]
    m.add(SKY_BLUE, slope, [top[::-1]])
    m.add(BLUE, under, [bottom[::-1]])
    # The zigzag board.
    tooth, drop = 0.16 if m.near else 0.5, 0.17
    for z, y in ((a, high + 0.14), (b, low + 0.04)):
        with m.at(0, 0, z, 0 if z > 0 else 180):
            zigzag(m, -x1, x1, y, tooth, drop)
    for x, turn in ((x1, 90), (x0, -90)):
        with m.at(x, 0, 0, turn):
            zigzag(m, *sorted((-a if turn > 0 else a, -b if turn > 0 else b)), low + 0.1, tooth, drop)
    # The river's side: boards to knee height, then netting, a wooden rail and an open top.
    m.box(BLUE, -LONG, LONG, y0, y0 + 0.1, *sorted((outer - 0.03, outer + 0.03)))
    for p, q in zip(xs, xs[1:]):
        net(m, "lattice-mesh", [(p, y0 + 0.1, outer), (q, y0 + 0.1, outer), (q, y0 + 1.1, outer), (p, y0 + 1.1, outer)])
        if m.near:
            strut(m, SKY_BLUE, (p, y0 + 0.1, outer), (q, y0 + 1.1, outer), 0.045)
            strut(m, SKY_BLUE, (p, y0 + 1.1, outer), (q, y0 + 0.1, outer), 0.045)
    m.box(TIMBER, -LONG, LONG, y0 + 1.1, y0 + 1.17, outer - 0.07, outer + 0.07)
    for end in (-1, 1):
        # Netting at the ends too: people come in by the road, as cars do.
        x = end * (LONG - 0.06)
        z = sorted((outer, inner))
        net(m, "lattice-mesh", [(x, y0, z[0]), (x, y0, z[1]), (x, y0 + 1.1, z[1]), (x, y0 + 1.1, z[0])])
        m.box(BLUE, x - 0.05, x + 0.05, y0 + 1.08, y0 + 1.16, *z)
    # Benches along the netting.
    for p in (-2.6, 2.2) if side > 0 else (-3.0,):
        m.box(TIMBER, p - 0.9, p + 0.9, y0 + 0.42, y0 + 0.47, *sorted((outer - side * 0.12, outer - side * 0.52)))
        for dx in (-0.75, 0.75):
            m.box(BLUE, p + dx - 0.03, p + dx + 0.03, y0, y0 + 0.42, *sorted((outer - side * 0.15, outer - side * 0.48)))
    # Lifebuoy on a post.
    if m.near:
        with m.at(-1.0 * side, y0 + 1.75, inner - side * 0.12, 90 - 90 * side):
            ring = [(0.3 * math.cos(math.tau * i / 16), 0.3 * math.sin(math.tau * i / 16), 0) for i in range(16)]
            m.rod("painted-metal #d8402a", ring, 0.065, 6, up=(0, 0, 1), closed=True)
            for i in range(4):
                a0 = math.tau * (i / 4)
                p, q = [(0.3 * math.cos(a0 + d), 0.3 * math.sin(a0 + d), 0) for d in (-0.14, 0.14)]
                m.rod(WHITE, [p, q], 0.07, 6, up=(0, 0, 1))
        with m.at(xs[2 if side > 0 else 3], 0, inner - side * 0.09, 90 - 90 * side):
            m.box("light-lantern", -0.1, 0.1, 2.35, 2.62, -0.02, 0.12)
    else:
        m.box("light-lantern", xs[2] - 0.1, xs[2] + 0.1, 2.35, 2.62, inner - 0.08, inner + 0.08)


def zigzag(m: Model, x0: float, x1: float, top: float, tooth: float, drop: float) -> None:
    n = max(1, round((x1 - x0) / tooth))
    w = (x1 - x0) / n
    points = [(x0, top, 0), (x1, top, 0), (x1, top - 0.13, 0), (x0, top - 0.13, 0)]
    m.add(BLUE, points, [(3, 2, 1, 0), (0, 1, 2, 3)])
    for i in range(n):
        a = x0 + w * i
        m.add(BLUE, [(a, top - 0.13, 0), (a + w, top - 0.13, 0), (a + w / 2, top - 0.13 - drop, 0)], [(2, 1, 0), (0, 1, 2)])


def cabin(m: Model) -> None:
    """Eight sides, windows all round and a roof like a pagoda's. A flag flies beside it."""
    x, z = CABIN
    n = 8
    ring = lambda r, y: [(x + r * math.cos(math.tau * (i + 0.5) / n), y, z + r * math.sin(math.tau * (i + 0.5) / n)) for i in range(n)]  # noqa: E731
    # It stands on posts through the shelter's roof. Below, boards close it in.
    m.prism(BLUE, [(p[0], p[2]) for p in ring(RADIUS - 0.2, 0)], 0.12, FLOOR, top=False)
    m.prism(SKY_BLUE, [(p[0], p[2]) for p in ring(RADIUS, 0)], FLOOR - 0.15, FLOOR + 0.95)
    m.prism(BLUE, [(p[0], p[2]) for p in ring(RADIUS + 0.07, 0)], FLOOR + 0.88, FLOOR + 0.97, bottom=True)
    m.prism(BLUE, [(p[0], p[2]) for p in ring(RADIUS + 0.05, 0)], EAVES - 0.22, EAVES, bottom=True)
    foot, head = ring(RADIUS, FLOOR + 0.95), ring(RADIUS, EAVES - 0.2)
    for i in range(n):
        j = (i + 1) % n
        strut(m, WHITE if m.near else SKY_BLUE, foot[i], head[i], 0.11)
        if m.near:
            for t in (1 / 3, 2 / 3):
                a = tuple(p + (q - p) * t for p, q in zip(foot[i], foot[j]))
                strut(m, SKY_BLUE, a, (a[0], EAVES - 0.2, a[2]), 0.045)
            strut(m, SKY_BLUE, (foot[i][0], EAVES - 0.65, foot[i][2]), (foot[j][0], EAVES - 0.65, foot[j][2]), 0.045)
        m.add("glass-clear", [foot[i], foot[j], head[j], head[i]], [(3, 2, 1, 0)])
    m.box("light-lantern", x - 0.12, x + 0.12, EAVES - 0.32, EAVES - 0.2, z - 0.12, z + 0.12)
    m.box(BLUE, x - 0.35, x + 0.35, FLOOR, FLOOR + 1.2, z - 0.25, z + 0.1, skip="b")
    # The roof sweeps up in curves to a knob and a spike.
    curve = [(RADIUS + 0.62, EAVES - 0.1), (RADIUS + 0.2, EAVES + 0.22), (1.05, EAVES + 0.62), (0.72, EAVES + 1.15), (0.46, EAVES + 1.7), (0.3, EAVES + 1.85), (0.34, EAVES + 1.95), (0.2, EAVES + 2.25), (0.07, EAVES + 2.9), (0.0, EAVES + 3.6)]
    if not m.near:
        curve = [curve[i] for i in (0, 1, 3, 4, 8, 9)]
    for (r0, y0), (r1, y1) in zip(curve, curve[1:]):
        a, b = ring(r0, y0), ring(r1, y1)
        for i in range(n):
            j = (i + 1) % n
            m.add(SKY_BLUE, [a[i], a[j], b[j], b[i]] if r1 else [a[i], a[j], b[i]], [(3, 2, 1, 0) if r1 else (2, 1, 0)])
    m.add(BLUE, ring(RADIUS + 0.62, EAVES - 0.1), [tuple(range(n))])
    if m.near:
        for (r0, y0), (r1, y1) in zip(curve[:5], curve[1:6]):
            for a, b in zip(ring(r0, y0 + 0.01), ring(r1, y1 + 0.01)):
                strut(m, BLUE, a, b, 0.05)
    # Flagpole with a flag of Wales, whose dragon is no more than a red shape at this size.
    px, pz = x + 2.1, z - 0.55
    m.rod(WHITE, [(px, 2.4, pz), (px, 8.6, pz)], 0.035, 6)
    if m.near:
        waves = 6
        for row, slot in enumerate(("painted-metal #1f8a45", "painted-metal #eef0ec")):
            for i in range(waves):
                at = lambda k, y: (px + 0.05 + 1.35 * k / waves, y, pz + 0.09 * math.sin(k * 1.5))  # noqa: E731
                y = 7.62 + 0.43 * row
                quad = [at(i, y), at(i + 1, y), at(i + 1, y + 0.43), at(i, y + 0.43)]
                m.add(slot, quad, [(0, 1, 2, 3), (3, 2, 1, 0)])
        for dz in (-0.13, 0.13):
            blob = [(0.3, 7.85), (0.62, 7.78), (1.0, 7.86), (1.18, 8.1), (0.98, 8.12), (0.86, 8.32), (0.66, 8.12), (0.42, 8.22), (0.26, 8.08)]
            face = tuple(range(len(blob)))
            m.add("painted-metal #c5232c", [(px + a, b, pz + dz + 0.05 * math.sin(a * 6)) for a, b in blob], [face if dz > 0 else face[::-1]])


def frames(m: Model) -> None:
    """Posts for the gates and the ropes, and the control desk on the road's north side."""
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (LONG - 0.12), sz * (ROAD + 0.12)
            m.box(BLUE, x - 0.12, x + 0.12, 0.0, 3.2, z - 0.12, z + 0.12, skip="b", chamfer=0.03)
            m.turned(SKY_BLUE, [(0.1, 3.2), (0.17, 3.32), (0.1, 3.46), (0, 3.5)], 8 if m.near else 5, x, z)
    # Where the ropes end: forks above the shelters' roofs.
    for x in ROPES:
        for z in (-WIDE + 0.05, -ROAD, ROAD, WIDE - 0.05):
            y = 2.62 if abs(z) > 5 else 3.1
            m.box(BLUE, x - 0.07, x + 0.07, y, y + 0.45, z - 0.05, z + 0.05, skip="b")
            if m.near:
                m.rod(BLUE, [(x, y + 0.45, z), (x, y + 0.75, z)], 0.045, 5)
    x, z = DESK
    m.box(BLUE, x - 0.22, x + 0.22, 0.12, 1.05, z - 0.2, z + 0.2, skip="b", chamfer=0.03)
    m.prism(SKY_BLUE, [(x - 0.26, z - 0.24), (x + 0.26, z - 0.24), (x + 0.26, z + 0.24), (x - 0.26, z + 0.24)], 1.05, [1.22, 1.22, 1.08, 1.08])
    if m.near:
        m.rod("painted-metal #b08d3a", [(x, 1.15, z), (x, 1.42, z + 0.12)], 0.022, 6)
        m.turned("painted-metal #b08d3a", [(0, 1.5), (0.05, 1.45), (0.06, 1.4), (0, 1.36)][::-1], 8, x, z + 0.12)
        # The bell, on a bracket.
        m.rod(BLUE, [(x, 2.05, z - 0.38), (x, 2.5, z - 0.3), (x, 2.5, z + 0.02)], 0.025, 5)
        m.turned("painted-metal #b08d3a", [(0.17, 2.12), (0.12, 2.18), (0.1, 2.32), (0.05, 2.42), (0, 2.43)], 12, x, z)


ROPES = [-4.6, -2.3, 0.0, 2.3, 4.6]
"""Where ropes are tied to the gondola, in x. `cables.ts` has the same."""
DESK = (-0.6, -4.62)
"""The control desk, in x and z."""


def trolley(m: Model) -> None:
    """The long carriage on 60 wheels that hangs from the boom's lower flanges."""
    top = SOFFIT - DECK
    for side in (-1, 1):
        z = side * GIRDER
        for dz in (-0.42, 0.42):
            m.box(STEEL_DARK, -TROLLEY, TROLLEY, top - 1.05, top + 0.42, z + dz - 0.04, z + dz + 0.04)
        for i in range(15 if m.near else 0):
            x = -TROLLEY + 0.9 + i * (2 * TROLLEY - 1.8) / 14
            for dz in (-0.3, 0.3):
                m.rod(STEEL, [(x, top + 0.26, z + dz - 0.08), (x, top + 0.26, z + dz + 0.08)], 0.17, 10)
    count = 9 if m.near else 5
    for i in range(count):
        x = -TROLLEY + 2 * TROLLEY * i / (count - 1)
        m.box(STEEL_DARK, x - 0.1, x + 0.1, top - 1.0, top - 0.5, -GIRDER - 0.4, GIRDER + 0.4)
        if i < count - 1:
            q = -TROLLEY + 2 * TROLLEY * (i + 1) / (count - 1)
            strut(m, STEEL_DARK, (x, top - 0.75, -GIRDER), (q, top - 0.75, GIRDER), 0.1, 0.08)
            strut(m, STEEL_DARK, (x, top - 0.75, GIRDER), (q, top - 0.75, -GIRDER), 0.1, 0.08)


def far_gondola(m: Model) -> None:
    m.box(TIMBER, -LONG, LONG, -0.42, 0.05, -WIDE, WIDE)
    x, z = CABIN
    for side in (-1, 1):
        inner, outer = sorted((side * ROAD, side * WIDE))
        m.box(SKY_BLUE, -LONG - 0.2, LONG + 0.2, 2.65, 3.0, inner - 0.2, outer + 0.2)
        for i in range(6):
            p = -LONG + 0.1 + (2 * LONG - 0.2) * i / 5
            m.box(BLUE, p - 0.08, p + 0.08, 0, 2.7, side * WIDE - 0.08, side * WIDE + 0.08, skip="tb")
        net(m, "lattice-mesh", [(-LONG, 0.1, side * WIDE), (LONG, 0.1, side * WIDE), (LONG, 1.2, side * WIDE), (-LONG, 1.2, side * WIDE)])
        m.box("light-lantern", -1.1, -0.9, 2.35, 2.62, side * ROAD - 0.1, side * ROAD + 0.1)
        m.box(STEEL_DARK, -TROLLEY, TROLLEY, SOFFIT - DECK - 1.05, SOFFIT - DECK + 0.3, side * GIRDER - 0.45, side * GIRDER + 0.45)
    m.box(SKY_BLUE, x - RADIUS, x + RADIUS, 2.9, FLOOR + 0.95, z - RADIUS, z + RADIUS, skip="b")
    m.box("painted-metal #56666e", x - RADIUS + 0.1, x + RADIUS - 0.1, FLOOR + 0.95, EAVES, z - RADIUS + 0.1, z + RADIUS - 0.1, skip="b")
    m.turned(SKY_BLUE, [(1.9, EAVES - 0.1), (1.0, EAVES + 0.6), (0.45, EAVES + 1.7), (0.1, EAVES + 2.6), (0, EAVES + 3.6)], 6, x, z)
    for i in range(5):
        p = -TROLLEY + 2 * TROLLEY * i / 4
        m.box(STEEL_DARK, p - 0.12, p + 0.12, SOFFIT - DECK - 1.0, SOFFIT - DECK - 0.5, -GIRDER, GIRDER)


def gondola(m: Model) -> None:
    if m.far:
        far_gondola(m)
        return
    deck(m)
    for side in (-1, 1):
        shelter(m, side)
    cabin(m)
    frames(m)
    trolley(m)


def solid(m: Model) -> None:
    """Only for looking at. The game makes boxes, because this moves: see `gondola-body.ts`."""
    m.box("solid", -LONG, LONG, -0.4, 0, -WIDE, WIDE)


def build(_params: dict) -> None:
    build_levels(gondola, solid, levels=3, seed=1906)
