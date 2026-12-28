"""Newport station's platforms, for trains to run between: 4 against the hill, an island for 2 and 3, and 1 on a brick wall above Queensway.

`params`: `line` as in line.py, and `from` and `to` along it, because the station is built in two halves so that the one
further away is drawn more simply. Tracks, wires and signals belong to the railway's own issue.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from line import BALLAST, BRICK, COPING, CONCRETE, CREAM, DARK, EAST, FACE, GREEN, ISLAND, LIME, NAVY, P1, P4, RUBBLE, SIGN, SLATE, STEEL, STONE, SURFACE, TACTILE, TOP, TUBE, WEST, WHITE, YELLOW, Line, Model, barrier, build_levels, cornice, fence, flight, light, math, pierced, rect, rounded, words  # noqa: E402

CANOPY = (118.0, 172.0)
"""The old canopy over the island."""
OLD = (150.0, 174.0)
"""The stone building on platform 4."""
MODERN = (120.0, 146.0)
"""The plain steel canopy on platform 4."""
FIRST = (120.0, 170.0)
"""The canopy of platform 1."""
STAIR = 134.0
"""Where the stairs from platform 1 down to the forecourt begin."""
DOOR = (93.0, 96.5)
"""The terminal's door to platform 1."""


def clip(a: float, b: float, part) -> tuple[float, float] | None:
    a, b = max(a, part[0]), min(b, part[1])
    return (a, b) if b - a > 0.05 else None


def paved(m: Model, line: Line, a: float, b: float, n0: float, n1: float, edges: str, solid: bool) -> None:
    """A platform between two offsets. `edges` says on which sides trains stop: n, s."""
    step = 12 if m.far else 4 if m.near or solid else 8
    path = line.path(a, b, 0, TOP, step)
    if solid:
        m.sweep("solid", path, [(n0, -1.6), (n1, -1.6), (n1, 0), (n0, 0)])
        return
    m.sweep(SURFACE, path, [(n0, -0.12), (n1, -0.12), (n1, 0), (n0, 0)])
    m.sweep(FACE, path, [(n0 + 0.14, -1.5), (n1 - 0.14, -1.5), (n1 - 0.14, -0.1), (n0 + 0.14, -0.1)])
    if m.far:
        return
    for side in edges:
        e, k = (n0, 1) if side == "n" else (n1, -1)

        def strip(slot: str, near: float, wide: float, up: float) -> None:
            x0, x1 = sorted((e + k * near, e + k * (near + wide)))
            m.sweep(slot, path, [(x0, -0.05), (x1, -0.05), (x1, up), (x0, up)], caps=False)

        strip(COPING, 0, 0.5, 0.008)
        strip(TACTILE, 0.62, 0.42, 0.012)
        strip(YELLOW, 1.14, 0.1, 0.012)
        # White paint on the nose, which the drivers see.
        x0, x1 = sorted((e - k * 0.012, e + k * 0.05))
        m.sweep(WHITE, path, [(x0, -0.2), (x1, -0.2), (x1, 0.014), (x0, 0.014)], caps=False)


def ends(m: Model, line: Line, part, solid: bool) -> None:
    """Slopes from the platforms' ends down to the ballast."""
    for s, out in ((WEST, -1), (EAST, 1)):
        if not part[0] <= s <= part[1]:
            continue
        for n0, n1 in (P4, ISLAND, P1):
            a, b = line.at(s, 0, TOP), line.at(s + out * 7.5, 0, 0.1)
            path = [a, b] if out > 0 else [b, a]
            section = [(n0, -0.5), (n1, -0.5), (n1, 0), (n0, 0)]
            m.sweep("solid" if solid else SURFACE, path, section)


def bed(m: Model, line: Line, part, solid: bool) -> None:
    """The embankment is too narrow for the southern track beside platform 1. This carries its ballast."""
    a = part[0] if part[0] > WEST else WEST - 30
    b = part[1] if part[1] < EAST else EAST + 22
    count = max(1, round((b - a) / (12 if m.far else 4)))
    rows = []
    for i in range(count + 1):
        s = a + (b - a) * i / count
        ease = max(0.0, min(1.0, (WEST - s) / 30, 1.0)) if s < WEST else max(0.0, min(1.0, (s - EAST) / 22)) if s > EAST else 0.0
        rows.append((s, 12.9 - 2.5 * ease))
    top = "solid" if solid else CONCRETE if m.far else BALLAST
    wall = "solid" if solid else FACE
    points = []
    for s, out in rows:
        points += [line.at(s, 9.0, 0.1), line.at(s, out, 0.1), line.at(s, out + 0.25, -6.5)]
    m.add(top, points, [(3 * i, 3 * i + 1, 3 * i + 4, 3 * i + 3) for i in range(count)])
    m.add(wall, points, [(3 * i + 1, 3 * i + 2, 3 * i + 5, 3 * i + 4) for i in range(count)])
    if solid or m.far:
        return
    for x, y in ((a, WEST), (EAST, b)):
        if x < y and part[0] <= max(x, WEST) <= part[1]:
            shown = [(s, out) for s, out in rows if x - 0.1 <= s <= y + 0.1]
            fence(m, STEEL, [line.at(s, out - 0.1) for s, out in shown], 1.1, 1.2, 2.4)


def ballast(m: Model, line: Line, part, solid: bool) -> None:
    """What the rails will lie on, between the platforms and a little further."""
    a = part[0] if part[0] > WEST else WEST - 30
    b = part[1] if part[1] < EAST else EAST + 22
    if not solid:
        m.sweep(CONCRETE if m.far else BALLAST, line.path(a, b, 0, 0, 12 if m.far else 4), [(-8.6, -0.4), (9.2, -0.4), (9.2, 0.12), (-8.6, 0.12)])


def wall(m: Model, line: Line, part, solid: bool) -> None:
    """The brick wall below platform 1, with blind arches between piers, and the railings on it."""
    span = clip(WEST, EAST, part)
    if not span:
        return
    n = P1[1]
    if solid:
        m.sweep("solid", line.path(*span, n, TOP), [(-0.25, -9), (0.1, -9), (0.1, 0), (-0.25, 0)])
        for a, b in ((WEST, DOOR[0]), (DOOR[1], STAIR - 2.4), (STAIR, EAST)):
            own = clip(a, b, part)
            if own:
                barrier(m, line.path(*own, n - 0.15, TOP))
        return
    if m.far:
        m.sweep(BRICK, line.path(*span, n, TOP, 12), [(-0.25, -9), (0, -9), (0, 0.1), (-0.25, 0.1)])
        for a, b in ((WEST, DOOR[0]), (STAIR, EAST)):
            own = clip(a, b, part)
            if own:
                m.sweep(GREEN, line.path(*own, n - 0.15, TOP, 12), [(-0.02, 0.9), (0.02, 0.9), (0.02, 1.15), (-0.02, 1.15)])
        return
    bay = 4.0
    count = round((span[1] - span[0]) / bay)
    for i in range(count):
        s = span[0] + (span[1] - span[0]) * (i + 0.5) / count
        with line.frame(m, s, n, TOP):
            half = (span[1] - span[0]) / count / 2 + 0.01
            hole = rounded(m, 0, -7.2, 2.7, 6.1)
            m.panel(BRICK, rect(-half, half, -9, 0), [hole], 0, -0.32, inside="", rim=False)
            m.panel(FACE, [(-1.5, -9), (1.5, -9), (1.5, -0.8), (-1.5, -0.8)], [], -0.32)
            m.box(BRICK, -half - 0.36, -half + 0.36, -9, -0.5, 0, 0.22, skip="kb")
            if m.near:
                m.frame("blue-brick #3f3c42", hole, 0.24, -0.02, 0.05, sill=False)
                m.box(COPING, -half - 0.42, -half + 0.42, -0.62, -0.42, 0, 0.3, skip="k")
    m.sweep(COPING, line.path(*span, n, TOP), [(-0.42, -0.16), (0.26, -0.16), (0.26, 0.06), (-0.42, 0.06)])
    for a, b in ((WEST, DOOR[0]), (DOOR[1], STAIR - 2.4), (STAIR, EAST)):
        own = clip(a, b, part)
        if own:
            fence(m, GREEN, line.path(*own, n - 0.15, TOP + 0.05), 1.3, 0.16, 2.4, CREAM)


def behind(m: Model, line: Line, part, solid: bool) -> None:
    """The low wall at the back of platform 4, which holds the hill."""
    n = P4[0]
    for a, b in ((WEST, OLD[0] - 0.4), (OLD[1] + 0.4, EAST)):
        own = clip(a, b, part)
        if not own:
            continue
        step = 12 if m.far else 4 if m.near or solid else 8
        m.sweep("solid" if solid else BRICK, line.path(*own, n, TOP, step), [(-0.4, -8), (0, -8), (0, 1.0), (-0.4, 1.0)])
        if solid:
            barrier(m, line.path(*own, n - 0.2, TOP + 1.0), 1.4)
            continue
        m.sweep(COPING, line.path(*own, n, TOP, step), [(-0.48, 1.0), (0.08, 1.0), (0.08, 1.12), (-0.48, 1.12)])
        if not m.far:
            fence(m, GREEN, line.path(*own, n - 0.2, TOP + 1.1), 1.2, 0.18, 2.4)


def column(m: Model, x: float, z: float, high: float, slot: str = CREAM, foot: str = GREEN, radius: float = 0.11) -> None:
    sides = 10 if m.near else 6
    m.turned(slot, [(radius, 0), (radius, high)], sides, x, z)
    if m.near:
        m.turned(foot, [(radius + 0.09, 0), (radius + 0.08, 0.9), (radius + 0.02, 1.0)], sides, x, z)
        m.turned(slot, [(radius, high - 0.45), (radius + 0.1, high - 0.3), (radius + 0.02, high - 0.22)], sides, x, z)


def valance(m: Model, line: Line, own, n: float, y0: float, y1: float) -> None:
    """The boards along a canopy's edge, with their pointed feet."""
    m.sweep(GREEN, line.path(*own, n, 0, 12 if m.far else 4), [(-0.03, y0), (0.03, y0), (0.03, y1), (-0.03, y1)])
    if m.near:
        long = own[1] - own[0]
        count = round(long / 0.5)
        for i in range(count):
            with line.frame(m, own[0] + long * (i + 0.5) / count, n, 0):
                m.box(DARK, -0.015, 0.015, y0, y1, -0.036, 0.036, skip="tblr")


def lattice(m: Model, x: float, z0: float, z1: float, foot, top: float, slot: str = CREAM) -> None:
    """A truss across the platform. `foot(z)` is the height of its lower edge."""
    count = max(2, round((z1 - z0) / 0.8))
    nodes = [z0 + (z1 - z0) * i / count for i in range(count + 1)]
    for a, b in zip(nodes, nodes[1:]):
        m.bar(slot, (x, foot(a), a), (x, foot(b), b), 0.07, caps=False)
    m.bar(slot, (x, top, z0), (x, top, z1), 0.09, caps=False)
    if m.near:
        for i, (a, b) in enumerate(zip(nodes, nodes[1:])):
            ends_ = ((x, foot(a), a), (x, top, b)) if i % 2 == 0 else ((x, top, a), (x, foot(b), b))
            m.bar(slot, *ends_, 0.045, caps=False)


def canopy(m: Model, line: Line, span, part, n0: float, n1: float, columns, solid: bool, roof: str = "corrugated-steel #8b9692", high: float = 3.15) -> None:
    """The old kind: a glazed ridge on trusses, on iron columns, with deep green boards at both edges."""
    own = clip(*span, part)
    if not own:
        return
    count = round((span[1] - span[0]) / 6)
    places = [span[0] + (span[1] - span[0]) * (i + 0.5) / count for i in range(count)]
    base = TOP
    mid = (n0 + n1) / 2
    if solid:
        for s in places:
            if own[0] <= s < own[1]:
                with line.frame(m, s, 0, base):
                    for z in columns:
                        m.box("solid", -0.13, 0.13, 0, high, z - 0.13, z + 0.13)
        m.sweep("solid", line.path(*own, 0, base), [(n0, high), (n1, high), (n1, high + 0.3), (mid, high + 0.85), (n0, high + 0.3)])
        return
    path = line.path(*own, 0, base, 12 if m.far else 4)
    eaves, ridge = high + 0.12, high + 0.82
    half = 0.06
    for a, b in ((n0, mid), (mid, n1)):
        ya, yb = (eaves, ridge) if a == n0 else (ridge, eaves)
        # Metal at the edges and glass towards the ridge.
        k0, k1 = (0.0, 0.42) if a == n0 else (0.58, 1.0)
        g0, g1 = (0.42, 1.0) if a == n0 else (0.0, 0.58)

        def slab(slot: str, t0: float, t1: float) -> None:
            p, q = (a + (b - a) * t0, ya + (yb - ya) * t0), (a + (b - a) * t1, ya + (yb - ya) * t1)
            m.sweep(slot, path, [p, q, (q[0], q[1] + half), (p[0], p[1] + half)])

        slab(roof, k0, k1)
        slab(roof if m.far else "glass-roof", g0, g1)
    for n in (n0, n1):
        valance(m, line, own, n, base + high - 0.42, base + eaves + 0.14)
    if m.far:
        return
    for s in places:
        if not own[0] <= s < own[1]:
            continue
        with line.frame(m, s, 0, base):
            for z in columns:
                column(m, 0, z, high)
            lattice(m, 0, n0 + 0.1, n1 - 0.1, lambda z: high - 0.05 - 0.42 * max(0.0, 1 - min(abs(z - c) for c in columns) / 1.3), high + 0.1)
            if m.near:
                for z in columns:
                    for k in (-1, 1):
                        m.bar(CREAM, (0, high - 0.75, z), (k * 1.4, high + 0.04, z), 0.06, caps=False)
            m.box(TUBE, 1.9, 3.1, high - 0.12, high - 0.06, mid - 0.06, mid + 0.06, skip="t")
    for z in columns:
        m.sweep(CREAM, line.path(*own, z, base), [(-0.06, high - 0.02), (0.06, high - 0.02), (0.06, high + 0.14), (-0.06, high + 0.14)], caps=False)


def modern(m: Model, line: Line, part, solid: bool) -> None:
    """Platform 4's newer canopy: white pipes that lean back, and one flat wing."""
    own = clip(*MODERN, part)
    if not own:
        return
    inner, outer = P4[1] - 0.7, P4[0] + 0.15
    path = line.path(*own, 0, TOP, 12 if m.far else 4)
    m.sweep("solid" if solid else WHITE, path, [(outer, 3.5), (inner, 2.95), (inner, 3.13), (outer, 3.68)])
    count = round((MODERN[1] - MODERN[0]) / 5.7)
    for i in range(count):
        s = MODERN[0] + (MODERN[1] - MODERN[0]) * (i + 0.5) / count
        if not own[0] <= s < own[1]:
            continue
        with line.frame(m, s, 0, TOP):
            z = P4[0] + 1.0
            if solid:
                m.box("solid", -0.16, 0.16, 0, 3.3, z - 0.16, z + 0.16)
                continue
            if m.far:
                continue
            m.rod(WHITE, [(0, -0.1, z), (0, 3.35, z - 0.12)], 0.16, 12 if m.near else 6, up=(0, 0, 1))
            m.bar(WHITE, (0, 3.36, outer), (0, 2.86, inner), 0.13, 0.2)
            m.rod(WHITE, [(0, 1.9, z), (0, 2.98, z + 1.7)], 0.05, 6, up=(1, 0, 0))
            m.box(TUBE, 1.6, 2.8, 3.13, 3.18, -9.3, -9.18, skip="t")
    if m.near:
        for i in range(1, 8):
            t = i / 8
            z, y = outer + (inner - outer) * t, 3.5 - 0.55 * t
            m.sweep(STEEL, path, [(z - 0.02, y - 0.03), (z + 0.02, y - 0.03), (z + 0.02, y + 0.01), (z - 0.02, y + 0.01)], caps=False)


def stone(m: Model, line: Line, part, solid: bool) -> None:
    """The old station building: brown rubble with pale arched windows in pairs, and an upper floor above the canopy."""
    s = (OLD[0] + OLD[1]) / 2
    if not part[0] <= s < part[1]:
        return
    half, face, back, top = (OLD[1] - OLD[0]) / 2, P4[0] + 0.55, P4[0] - 8.0, 8.0
    with line.frame(m, s, 0, TOP):
        if solid:
            m.box("solid", -half, half, -8, top + 0.6, back, face)
            return
        m.box(SURFACE, -half - 0.4, half + 0.4, -0.12, 0, P4[0] - 0.1, face, skip="b")
        m.box(RUBBLE, -half, half, -9, -0.02, back, face, skip="tbk" if m.far else "tb")
        for turn, z, wide in ((0, face, half), (180, -back, half)):
            with m.at(0, 0, 0, turn):
                holes, floors, doors = [], [], []
                for i in range(6):
                    x = -wide + 2 * wide * (i + 0.5) / 6
                    if i in (1, 4) and turn == 0:
                        hole = rounded(m, x, 0.0, 1.25, 3.0)
                        doors.append(hole)
                        holes.append(hole)
                        floors.append(0)
                    else:
                        for dx in (-0.62, 0.62):
                            holes.append(rounded(m, x + dx, 0.95, 0.86, 2.0))
                            floors.append(0)
                    for dx in (-0.62, 0.62):
                        holes.append(rect(x + dx - 0.42, x + dx + 0.42, 5.0, 6.7))
                        floors.append(4.1)
                with m.at(0, 0, z):
                    pierced(m, RUBBLE, STONE, rect(-wide, wide, -0.05, top), holes, 0.26)
                    for hole, floor in zip(holes, floors):
                        if hole in doors:
                            xs = [p[0] for p in hole]
                            m.box(GREEN, min(xs), max(xs), 0, 2.3, -0.2, -0.14, skip="kb")
                            m.glass("home", min(xs), max(xs), 2.32, 3.0, -0.18, 0)
                        else:
                            light(m, "home", hole, WHITE, 0.24, floor, (0.5,), (0.5,))
                        if not m.far:
                            m.frame(STONE, hole, 0.2, -0.02, 0.05, sill=hole not in doors)
                    if not m.far:
                        m.box(STONE, -wide, wide, 4.25, 4.5, -0.05, 0.1, skip="k")
                        for x in (-wide + 0.2, wide - 0.2):
                            for k in range(13 if m.near else 0):
                                w = 0.34 if k % 2 else 0.22
                                m.box(STONE, x - w, x + w, k * 0.6 + 0.02, k * 0.6 + 0.58, -0.02, 0.05, skip="k")
                    cornice(m, STONE, -wide - 0.15, wide + 0.15, top - 0.5, 0.5, 0.35, teeth=False)
        for turn, x in ((90, half), (-90, half)):
            with m.at(0, 0, (face + back) / 2, turn):
                with m.at(0, 0, x):
                    deep = (face - back) / 2
                    holes = [rounded(m, dx, 0.95, 0.86, 2.0) for dx in (-0.62, 0.62)] + [rect(dx - 0.42, dx + 0.42, 5.0, 6.7) for dx in (-0.62, 0.62)]
                    pierced(m, RUBBLE, STONE, rect(-deep, deep, -0.05, top), holes, 0.26)
                    for hole, floor in zip(holes, (0, 0, 4.1, 4.1)):
                        light(m, "home", hole, WHITE, 0.24, floor, (0.5,), (0.5,))
                        if not m.far:
                            m.frame(STONE, hole, 0.2, -0.02, 0.05)
                    if not m.far:
                        m.box(STONE, -deep, deep, 4.25, 4.5, -0.05, 0.1, skip="k")
                    cornice(m, STONE, -deep - 0.3, deep + 0.3, top - 0.5, 0.5, 0.35, teeth=False)
        # A low hipped roof.
        e = 0.3
        x0, x1, z0, z1 = -half - e, half + e, back - e, face + e
        rise, inset = 2.1, (z1 - z0) / 2
        mid = (z0 + z1) / 2
        p = [(x0, top, z1), (x1, top, z1), (x1, top, z0), (x0, top, z0), (x0 + inset, top + rise, mid), (x1 - inset, top + rise, mid)]
        m.add(SLATE, p, [(0, 1, 5, 4), (1, 2, 5), (2, 3, 4, 5), (3, 0, 4)])
        for x in (-half + 4.6, half - 4.6):
            m.box(RUBBLE, x - 0.8, x + 0.8, top, top + 3.2, mid - 0.45, mid + 0.45, skip="b")
            if not m.far:
                m.box(STONE, x - 0.9, x + 0.9, top + 3.2, top + 3.42, mid - 0.55, mid + 0.55)
                for k in range(3):
                    m.turned("clay-roof", [(0.14, top + 3.4), (0.11, top + 4.0), (0.07, top + 4.0)], 7, x - 0.5 + k * 0.5, mid)


def name_board(m: Model, x: float, z: float, turn: float) -> None:
    with m.at(x, 0, z, turn):
        for k in (-0.95, 0.95):
            m.box(STEEL, k - 0.04, k + 0.04, 0, 2.6, -0.04, 0.04, skip="b")
        for side in (0, 180):
            with m.at(0, 0, 0, side):
                m.box(SIGN, -1.2, 1.2, 1.7, 2.55, 0.03, 0.07, skip="k")
                if not m.far:
                    words(m, NAVY, "Dinas Borthladd", 0.24, 0, 2.17, 0.07)
                    words(m, NAVY, "Port City", 0.24, 0, 1.82, 0.07)


def bench(m: Model, x: float, z: float, turn: float, solid: bool) -> None:
    with m.at(x, 0, z, turn):
        if solid:
            m.box("solid", -0.9, 0.9, 0, 0.46, -0.25, 0.25)
            return
        for k in (-0.75, 0.75):
            m.box(LIME, k - 0.05, k + 0.05, 0, 0.42, -0.22, 0.22, skip="b")
            m.box(LIME, k - 0.05, k + 0.05, 0.42, 0.9, -0.24, -0.18, skip="b")
        for z0 in (-0.2, -0.02, 0.16):
            m.box(LIME, -0.92, 0.92, 0.42, 0.47, z0 - 0.07, z0 + 0.07)
        m.box(LIME, -0.92, 0.92, 0.62, 0.86, -0.25, -0.2)


def lamp(m: Model, x: float, z: float, arm: float) -> None:
    """A column with a lantern at the end of its arm."""
    m.turned(WHITE, [(0.07, 0), (0.05, 5.0)], 8 if m.near else 4, x, z)
    m.bar(WHITE, (x, 4.95, z), (x, 5.0, z + arm), 0.06)
    m.box(STEEL, x - 0.13, x + 0.13, 4.98, 5.06, z + arm - 0.3, z + arm + 0.3)
    m.box("light-lantern", x - 0.1, x + 0.1, 4.94, 4.98, z + arm - 0.25, z + arm + 0.25, skip="t")


def board(m: Model, x: float, z: float, lines_: tuple[str, ...]) -> None:
    """Departures, hung from the canopy, on both sides."""
    m.box(DARK, x - 0.09, x + 0.09, 2.35, 2.95, z - 1.0, z + 1.0)
    for turn in (90, -90):
        with m.at(x, 0, z, turn):
            for i, text in enumerate(lines_):
                words(m, "light-lantern #ff9a2a", text, 0.105, 0, 2.77 - i * 0.18, 0.09)


def shelter(m: Model, solid: bool) -> None:
    """A glazed waiting room on the island, with the curved green roof of the help desk."""
    if solid:
        m.box("solid", -3.6, 3.6, 0, 2.7, -1.25, 1.25)
        return
    m.box(STEEL, -3.6, 3.6, 0, 0.55, -1.25, 1.25, skip="b")
    for turn, z, half in ((0, 1.25, 3.6), (180, 1.25, 3.6), (90, 3.6, 1.25), (-90, 3.6, 1.25)):
        with m.at(0, 0, 0, turn):
            m.glass("office", -half, half, 0.55, 2.35, z - 0.03, 0)
            for i in range(round(half * 2 / 1.2) + 1):
                x = -half + i * 2 * half / round(half * 2 / 1.2)
                m.box(WHITE, x - 0.04, x + 0.04, 0.55, 2.35, z - 0.05, z + 0.02, skip="tb")
    section = [(1.55 * math.cos(math.pi * i / 6), 2.35 + 0.5 * math.sin(math.pi * i / 6)) for i in range(7)]
    m.sweep(GREEN, [(-3.9, 0, 0), (3.9, 0, 0)], section)
    if not m.far:
        for turn in (0, 180):
            with m.at(0, 0, 0, turn):
                m.box(SIGN, -1.6, 1.6, 2.0, 2.32, 1.24, 1.3, skip="k")
                words(m, NAVY, "Gwybodaeth · Information", 0.15, 0, 2.09, 1.3)


def furniture(m: Model, line: Line, part, solid: bool) -> None:
    def here(s: float) -> bool:
        return part[0] <= s < part[1]

    p4, island, p1 = -10.6, 2.5, 15.9
    for s, n in ((58, p4), (92, p4), (62, island), (84, island), (60, p1), (90, p1)):
        if here(s):
            with line.frame(m, s, n, TOP):
                if solid:
                    m.box("solid", -0.08, 0.08, 0, 4, -0.08, 0.08)
                else:
                    lamp(m, 0, 0, 1.6 if n > 0 else 1.9)
                    if n == island:
                        lamp(m, 0.01, 0, -1.6)
    for s, n, turn in ((68, p4 - 0.8, 0), (128, p4 - 0.8, 0), (74, island, 0), (142, island, 0), (163, island, 0), (72, p1 + 0.8, 180), (117, p1 + 0.8, 180), (155, p1 + 0.8, 180)):
        if here(s):
            with line.frame(m, s, n, TOP):
                if solid:
                    m.box("solid", -1.2, 1.2, 0, 2.55, -0.1, 0.1)
                else:
                    name_board(m, 0, 0, turn)
    for s, n, turn in ((56, island, 0), (80, island, 0), (122, island + 0.4, 0), (122, island - 0.4, 180), (146, island + 0.4, 0), (146, island - 0.4, 180), (169, island + 0.4, 0),
                       (66, p1 + 0.9, 180), (82, p1 + 0.9, 180), (125, p1 + 0.9, 180), (144, p1 + 0.9, 180), (160, p1 + 0.9, 180), (120, p4 - 0.7, 0), (134, p4 - 0.7, 0), (62, p4 - 0.7, 0)):
        if here(s) and not (m.far and not solid):
            with line.frame(m, s, n, TOP):
                bench(m, 0, 0, turn, solid)
    for s in (133.0, 155.0):
        if here(s):
            with line.frame(m, s, island, TOP):
                shelter(m, solid)
    if solid or m.far:
        return
    for s, n, rows in ((126.0, island, ("14:09  Paddington", "14:21  Caerdydd · Cardiff", "Ar amser · On time")), (150.0, island, ("14:21  Caerdydd · Cardiff", "14:36  Manceinion", "Ar amser · On time")), (140.0, 15.2, ("14:09  Paddington", "14:40  Bryste · Bristol", "Ar amser · On time"))):
        if here(s):
            with line.frame(m, s, n, TOP):
                board(m, 0, 0, rows)
    # Which platform it is.
    for s, n, a, b in ((130.0, island, "3", "2"), (160.0, island, "3", "2")):
        if here(s):
            with line.frame(m, s, 0, TOP):
                for z, digit in ((n - 2.2, a), (n + 2.2, b)):
                    m.box(NAVY, -0.05, 0.05, 2.4, 2.95, z - 0.27, z + 0.27)
                    for turn in (90, -90):
                        with m.at(0, 0, z, turn):
                            words(m, SIGN, digit, 0.34, 0, 2.51, 0.05)


def way_down(m: Model, line: Line, part, foot: float, solid: bool) -> None:
    """Stairs beside the wall, from platform 1 to the forecourt, whose ground is at the height `foot`."""
    if not part[0] <= STAIR < part[1]:
        return
    n = P1[1] + 1.35
    top = line.at(STAIR, n, TOP)[1]
    rise = top - foot
    run = rise * 1.72
    with line.frame(m, STAIR - 1.2, n, TOP):
        # A landing outside the gate, from which they go east.
        slot = "solid" if solid else SURFACE
        m.box(slot, -1.25, 1.2, -0.3, -0.01, -1.5, 1.15)
        if not solid:
            m.box(BRICK, -1.25, 1.2, -9, -0.3, -1.3, 1.1, skip="tb")
        a = [(-1.2, 0, -1.3), (-1.2, 0, 1.1), (1.2, 0, 1.1)]
        if solid:
            barrier(m, a, 1.2)
            m.box("solid", -1.25, 1.2, -9, -0.3, -1.3, 1.1)
        else:
            fence(m, GREEN, a, 1.2, 0.16, 2.4)
    x, y, z = line.at(STAIR + run, n, 0)
    tx, tz = line.ahead(STAIR + run / 2)
    with m.at(x, foot, z, math.degrees(math.atan2(-tz, tx)) + 180):
        flight(m, SURFACE, BRICK, run, rise, 2.2, solid, GREEN, 0.5)
        if solid:
            m.prism("solid", [(1.5, -1.1), (run, -1.1), (run, 1.1), (1.5, 1.1)], -4, [0.2, rise - 0.5, rise - 0.5, 0.2])
        else:
            m.prism(BRICK, [(0.6, -1.1), (run, -1.1), (run, 1.1), (0.6, 1.1)], -4, [0.1, rise - 0.3, rise - 0.3, 0.1])
    if not solid and not m.far:
        with line.frame(m, STAIR - 1.2, P1[1] - 0.15, TOP):
            for k in (-1.2, 1.2):
                m.box(GREEN, k - 0.08, k + 0.08, 0, 2.7, -0.08, 0.08, skip="b")
            m.box(SIGN, -1.25, 1.25, 2.4, 2.85, -0.05, 0.05)
            for turn in (0, 180):
                with m.at(0, 0, 0, turn):
                    words(m, NAVY, "Allan · Way out", 0.18, 0, 2.55, 0.05)


def platforms(m: Model, params: dict, solid: bool = False) -> None:
    line = Line(params["line"])
    part = (params["from"], params["to"])
    own = clip(WEST, EAST, part)
    paved(m, line, *own, *P4, "s", solid)
    paved(m, line, *own, *ISLAND, "ns", solid)
    paved(m, line, *own, *P1, "n", solid)
    ends(m, line, part, solid)
    bed(m, line, part, solid)
    ballast(m, line, part, solid)
    wall(m, line, part, solid)
    behind(m, line, part, solid)
    canopy(m, line, CANOPY, part, ISLAND[0] + 0.45, ISLAND[1] - 0.45, (0.9, 4.1), solid)
    canopy(m, line, FIRST, part, P1[0] + 0.5, P1[1] - 0.05, (16.6,), solid)
    canopy(m, line, (OLD[0] - 1, OLD[1] + 1), part, P4[0] + 0.6, P4[1] - 0.5, (-9.6,), solid)
    modern(m, line, part, solid)
    stone(m, line, part, solid)
    furniture(m, line, part, solid)
    way_down(m, line, part, params["foot"], solid)


def build(params: dict) -> None:
    build_levels(lambda m: platforms(m, params), lambda m: platforms(m, params, True), seed=51)
