"""The pavilion of Belle Vue Park (Thomas Mawson, 1910): a hall of grey-brown stone with shaped gables of red terracotta, and
a white glasshouse on each side.

+z looks over the terraces. y 0 is the floor. `terrace.py` has the same zero.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from hill import Model, arch, build_levels, gable_roof, hip_roof, math, rect, side, spread  # noqa: E402

STONE = "rubble-stone #7d6c62"
TERRA = "render #a84e30"
DEEP = "render #8c3c26"
TILE = "clay-roof #8a4632"
WHITE = "painted-metal #e4e5df"
ZINC = "painted-metal #8f9a9f"
RED = "painted-metal #6d1c1b"
DARK = "painted-metal #1f2224"
FOOT = -2.4

HALL = 5.6
DEEP_HALL = 10.0
EAVES, RIDGE = 6.6, 11.6
HOUSE = 19.0
"""The glasshouses end here and the stone ends begin."""


def ball(m: Model, x: float, y: float, z: float, r: float) -> None:
    if m.far:
        return
    n = 10 if m.near else 5
    m.turned(TERRA, [(r * 0.5, y), (r * 0.45, y + r * 0.35), *((r * math.cos(a), y + r * 1.25 + r * math.sin(a)) for a in (-0.9, -0.35, 0.2, 0.8, 1.25)), (0, y + r * 2.25)], n, x, z)


def baluster(m: Model, x: float, y: float, z: float, high: float = 0.7, fat: float = 0.1) -> None:
    m.turned(TERRA, [(fat * 0.8, y), (fat * 0.45, y + high * 0.12), (fat, y + high * 0.36), (fat * 0.42, y + high * 0.75), (fat * 0.75, y + high)], 6, x, z)


def gable(m: Model, loggia: bool) -> None:
    """A front, with its face at z = 0."""
    steps = 10 if m.near else 5
    curve = [(3.5 - 1.7 * math.sin(math.pi / 2 * i / steps), 10.5 + 1.9 * (1 - math.cos(math.pi / 2 * i / steps))) for i in range(steps + 1)]
    right = [(HALL, FOOT), (HALL, 7.4), (4.15, 8.6), (3.95, 10.5), *curve, (1.95, 12.9), (0, 14.8)]
    outline = right + [(-x, y) for x, y in reversed(right[:-1])]
    window = arch(0, 4.75, 5.5, 5.1, 2.75, steps)
    door = arch(0, 0, 1.7, 2.9, 0.85, max(3, steps // 2)) if not loggia else rect(-0.75, 0.75, 0, 2.3)
    small = [rect(x - 0.3, x + 0.3, 11.3, 12.5) for x in (-0.75, 0.75)]
    side_windows = [rect(s * 1.9 - 0.85, s * 1.9 + 0.85, 1.0, 2.3) for s in (-1, 1)] if loggia else []
    if m.far:
        m.panel(STONE, outline)
        m.add("glass-office" if not loggia else DARK, [(x, y, 0.05) for x, y in window], [tuple(range(len(window)))])
        m.add(RED, [(x, y, 0.05) for x, y in door], [tuple(range(len(door)))])
        for s in (-1, 1):
            m.box(TERRA, s * 3.5 - 0.45, s * 3.5 + 0.45, FOOT, 10.4, 0, 0.15, skip="kb")
        m.box(TERRA, -3.95, 3.95, 9.95, 10.5, 0, 0.15, skip="k")
        return
    m.panel(STONE, outline, [window, door, *small, *side_windows], 0, -0.45, reveal=TERRA)
    # The dressings.
    for s in (-1, 1):
        x = s * 3.5
        m.box(TERRA, x - 0.45, x + 0.45, FOOT, 9.9, 0, 0.18, skip="kb")
        m.box(TERRA, s * (HALL - 0.35) - 0.35, s * (HALL - 0.35) + 0.35, 3.9, 7.4, 0, 0.12, skip="kb")
        for y, out in ((3.55, 0.3), (6.3, 0.26)):
            m.box(TERRA, x - 0.55, x + 0.55, y, y + 0.28, 0, out, skip="k")
        m.box(TERRA, s * (HALL - 0.35) - 0.45, s * (HALL - 0.35) + 0.45, 7.3, 7.6, -0.5, 0.2)
        ball(m, s * (HALL - 0.35), 7.6, -0.15, 0.36)
        ball(m, s * 3.7, 10.75, -0.15, 0.3)
        # Copings on the slopes and curves.
        slope = [(s * (HALL - 0.75), 7.65, -0.2), (s * 4.0, 8.75, -0.2)]
        m.sweep(TERRA, slope if s < 0 else slope[::-1], rect(-0.34, 0.34, 0, 0.18))
        path = [(s * (cx + 0.02), cy + 0.05, -0.2) for cx, cy in curve]
        m.sweep(TERRA, path if s < 0 else path[::-1], rect(-0.34, 0.34, 0, 0.2))
        m.box(TERRA, s * 1.6 - 0.25, s * 1.6 + 0.25, 10.8, 13.0, 0, 0.12, skip="k")
        top = [(s * 2.1, 12.95, -0.2), (0, 14.85, -0.2)]
        m.sweep(TERRA, top if s < 0 else top[::-1], rect(-0.36, 0.36, 0, 0.24))
    m.box(TERRA, -HALL, HALL, 3.5, 3.78, 0, 0.16, skip="k")
    m.box(TERRA, -3.95, 3.95, 9.85, 10.55, 0, 0.12, skip="k")
    m.box(TERRA, -4.1, 4.1, 10.45, 10.72, -0.5, 0.32)
    m.box(TERRA, -2.15, 2.15, 12.85, 13.05, -0.45, 0.26)
    m.box(TERRA, -1.75, 1.75, 10.72, 11.1, 0, 0.1, skip="k")
    ball(m, 0, 14.75, -0.2, 0.3)
    m.frame(TERRA, window, 0.42, 0, 0.16, sill=False)
    m.frame(DEEP, window, 0.14, 0.02, 0.24, sill=False)
    if m.near:
        for i in range(11):
            # The frieze of leaves.
            x = -3 + 0.6 * i
            m.turned(DEEP, [(0.2, 9.95), (0.09, 10.12), (0.17, 10.3), (0, 10.44)], 5, x, 0.12)
        for hole in small:
            m.add(DARK, [(x, y, -0.4) for x, y in hole], [(0, 1, 2, 3)])
            m.frame(TERRA, hole, 0.13, 0, 0.1)
        m.box(DEEP, -0.4, 0.4, 13.2, 13.9, 0, 0.08, skip="k", chamfer=0.06)
    # Below the arch: a rail of balusters.
    m.box(TERRA, -2.75, 2.75, 3.75, 3.92, -0.45, 0.14, skip="k")
    m.box(TERRA, -2.85, 2.85, 4.62, 4.8, -0.45, 0.14, skip="k")
    m.box(DEEP, -2.75, 2.75, 3.9, 4.64, -0.3, 0.01, skip="kbt")
    if not loggia:
        m.add("glass-stained #6f7466", [(x, y, -0.36) for x, y in window], [tuple(range(len(window)))])
        for x in (-1.75, -0.65, 0.65, 1.75):
            high = 7.1 + math.sqrt(max(0, 2.75**2 - x * x))
            m.box(TERRA, x - 0.1, x + 0.1, 4.75, high - 0.05, -0.36, -0.12, skip="kbt")
        m.box(TERRA, -2.5, 2.5, 8.5, 8.68, -0.36, -0.12, skip="k")
        m.box(RED, -0.85, 0.85, 0, 2.2, -0.4, -0.25, skip="kb")
        m.add(RED, [(x, y, -0.25) for x, y in door], [tuple(range(len(door)))])
        m.frame(TERRA, door, 0.3, 0, 0.2, sill=False)
        for s in (-1, 1):
            m.box(TERRA, s * 1.45 - 0.2, s * 1.45 + 0.2, 0, 3.2, 0, 0.22, skip="kb")
        m.box(TERRA, -1.75, 1.75, 3.2, 3.45, 0, 0.32, skip="k")
        m.panel(TERRA, [(-1.8, 3.45), (1.8, 3.45), (0, 5.15)], [], 0.3, 0)
        if m.near:
            m.panel(DEEP, [(-1.2, 3.6), (1.2, 3.6), (0, 4.75)], [], 0.33)
            m.turned(TERRA, [(0.3, 3.7), (0.34, 4.0), (0.2, 4.3), (0, 4.4)], 6, 0, 0.32)
    else:
        # An open gallery behind the arch, with a cream ceiling.
        back = -2.2
        cream = "painted-metal #d9cfa6"
        ring = [(x, y) for x, y in window]
        points = [(x, y, z) for z in (-0.45, back) for x, y in ring]
        n = len(ring)
        m.add(cream, points, [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)])
        m.panel(cream, ring, [], back)
        for x0, x1 in ((-1.5, -0.55), (-0.45, 0.45), (0.55, 1.5)):
            m.box("glass-stained #6f7466", x0, x1, 5.0, 8.2, back, back + 0.05, skip="kbtlr")
        m.frame(TERRA, rect(-1.6, 1.6, 4.9, 8.3), 0.16, back, back + 0.12)
        for hole in side_windows:
            m.add("glass-office", [(x, y, -0.36) for x, y in hole], [(0, 1, 2, 3)])
            m.frame(TERRA, hole, 0.2, 0, 0.12)
            x = (hole[0][0] + hole[1][0]) / 2
            m.box(TERRA, x - 0.07, x + 0.07, 1.0, 2.3, -0.36, -0.05, skip="kbt")
        m.box(RED, -0.75, 0.75, 0, 2.3, -0.4, -0.3, skip="kb")
        m.box("light-lantern", -0.5, 0.5, 2.0, 2.2, -0.3, -0.27, skip="k")
        m.frame(TERRA, door, 0.2, 0, 0.14, sill=False)
        m.box(TERRA, -3.0, 3.0, 2.5, 2.75, 0, 0.16, skip="k")
    if m.near:
        for x in spread(12, 5.3):
            baluster(m, x, 3.92, 0.04)
    else:
        for x in spread(5, 5.0):
            m.box(TERRA, x - 0.12, x + 0.12, 3.9, 4.64, -0.1, 0.08, skip="kbt")


def glasshouse(m: Model) -> None:
    """To the right of the hall. White timber on a stone foot."""
    x0, x1, d = HALL, HOUSE, 5.4
    mid = (x0 + x1) / 2
    sill, head = 0.95, 3.7
    bay = 2.1
    for z, turn in ((d, 0), (-d, 180)):
        with m.at(mid, 0, z, turn):
            h = (x1 - x0) / 2
            for a, b, out in ((-h, -bay, 0.0), (-bay, bay, 1.2), (bay, h, 0.0)):
                panes(m, a, b, out, sill, head)
            if not m.far:
                for s in (-1, 1):
                    m.box(STONE, s * bay - 0.05, s * bay + 0.05, FOOT, sill, 0, 1.2, skip="kb")
                    m.box("glass-clear", s * bay - 0.01, s * bay + 0.01, sill, head, 0, 1.2, skip="kbtf")
                    m.box(WHITE, s * bay - 0.06, s * bay + 0.06, sill, head, 1.08, 1.2, skip="b")
            # The gable over the middle, and its roof back to the main one.
            m.panel(WHITE, [(-bay - 0.15, head), (bay + 0.15, head), (0, head + 2.3)], [] if m.far else [[(-1.2, head + 0.35), (1.2, head + 0.35), (0, head + 1.65)]], 1.25, 1.1)
            if not m.far:
                m.panel("glass-clear", [(-1.2, head + 0.35), (1.2, head + 0.35), (0, head + 1.65)], [], 1.17)
                for x in (-0.6, 0, 0.6):
                    m.box(WHITE, x - 0.04, x + 0.04, head + 0.35, head + 1.65 - abs(x) * 1.08, 1.12, 1.22, skip="kb")
            for s in (-1, 1):
                roof = [(s * (bay + 0.3), head - 0.05, 1.4), (s * (bay + 0.3), head - 0.05, -0.4), (0, head + 2.35, -2.9), (0, head + 2.35, 1.4)]
                m.add("glass-roof", roof if s > 0 else roof[::-1], [(0, 1, 2, 3)])
                if m.near:
                    for i in range(4):
                        z1 = 1.35 - 0.55 * i
                        m.bar(WHITE, (s * (bay + 0.3), head, z1), (0, head + 2.4, z1), 0.05, caps=False)
            if m.near:
                m.turned(WHITE, [(0.05, head + 2.3), (0.12, head + 2.55), (0.03, head + 2.7), (0, head + 3.0)], 6, 0, 1.25)
    with m.at(x1, 0, 0, 90):
        panes(m, -d, d, 0, sill, head)
    # Hipped roof of glass, a clerestory, and a hipped roof of zinc.
    lx, lz, top = 3.0, 2.1, 6.9
    corners = [(x0, -d), (x1, -d), (x1, d), (x0, d)]
    upper = [(mid - lx, -lz), (mid + lx, -lz), (mid + lx, lz), (mid - lx, lz)]
    for i in range(4):
        j = (i + 1) % 4
        (ax, az), (bx, bz), (cx, cz), (ex, ez) = corners[i], corners[j], upper[j], upper[i]
        m.add("glass-roof", [(bx, head + 0.1, bz), (ax, head + 0.1, az), (ex, top, ez), (cx, top, cz)], [(0, 1, 2, 3)])
        if not m.far:
            count = 11 if m.near else 3
            for k in range(count + 1):
                t = k / count
                a = (ax + (bx - ax) * t, head + 0.14, az + (bz - az) * t)
                b = (ex + (cx - ex) * t, top + 0.04, ez + (cz - ez) * t)
                m.bar(WHITE, a, b, 0.06 if 0 < k < count else 0.14, caps=False)
    m.box(WHITE, mid - lx, mid + lx, top, top + 1.0, -lz, lz, skip="bt")
    if not m.far:
        for turn, w, h in ((0, lx, lz), (180, lx, lz), (90, lz, lx), (270, lz, lx)):
            with m.at(mid, 0, 0, turn):
                for x in spread(round(w * 2 / 0.9), 2 * w):
                    m.add("glass-office", [(x - 0.36, top + 0.2, h + 0.02), (x + 0.36, top + 0.2, h + 0.02), (x + 0.36, top + 0.8, h + 0.02), (x - 0.36, top + 0.8, h + 0.02)], [(0, 1, 2, 3)])
    hip_roof(m, ZINC, mid - lx, mid + lx, -lz, lz, top + 1.0, top + 2.9, 0.35, 0.12, WHITE)
    if m.near:
        for i in range(9):
            x = mid - 0.9 + 1.8 * i / 8
            m.bar(DARK, (x, top + 3.0, 0), (x, top + 3.35, 0), 0.04)
        m.bar(DARK, (mid - 0.95, top + 3.22, 0), (mid + 0.95, top + 3.22, 0), 0.035)
        for x in (mid - 0.95, mid + 0.95):
            m.turned(DARK, [(0.05, top + 2.9), (0.05, top + 3.5), (0.1, top + 3.65), (0, top + 4.0)], 5, x, 0)
    if not m.far:
        # Palms and ferns inside.
        m.box("concrete-cast", x0 + 0.1, x1 - 0.1, -0.3, 0.02, -d + 0.1, d - 0.1, skip="b")
        for i in range(7 if m.near else 3):
            x, z = x0 + 1.6 + (i * 1.7) % 10.4, (-1) ** i * (1.4 + 0.5 * (i % 3))
            for k in range(7):
                a = math.tau * k / 7 + i
                r, y = 1.0 + 0.12 * (k % 3), 1.5 + 0.35 * (i % 3)
                leaf = [(x, y, z), (x + 0.6 * r * math.cos(a) - 0.12 * math.sin(a), y + 0.7, z + 0.6 * r * math.sin(a) + 0.12 * math.cos(a)), (x + 1.2 * r * math.cos(a), y + 0.25, z + 1.2 * r * math.sin(a)), (x + 0.6 * r * math.cos(a) + 0.12 * math.sin(a), y + 0.7, z + 0.6 * r * math.sin(a) - 0.12 * math.cos(a))]
                m.add("painted-metal #41693a", leaf, [(0, 1, 2, 3), (3, 2, 1, 0)])
            m.turned("painted-metal #5b4634", [(0.09, 0), (0.06, 1.6 + 0.35 * (i % 3))], 5, x, z)


def panes(m: Model, x0: float, x1: float, z: float, sill: float, head: float) -> None:
    """Big windows with a row of small panes above."""
    m.box(STONE, x0, x1, FOOT, sill - 0.12, z - 0.3, z + 0.04, skip="kb")
    m.box(TERRA, x0 - 0.03, x1 + 0.03, sill - 0.14, sill, z - 0.3, z + 0.1, skip="k")
    m.box(TERRA, x0 - 0.03, x1 + 0.03, FOOT, 0.12, z - 0.3, z + 0.12, skip="kb")
    m.panel("glass-clear" if not m.far else "glass-office", rect(x0, x1, sill, head - 0.1), [], z)
    m.box(WHITE, x0 - 0.05, x1 + 0.05, head - 0.12, head + 0.14, z - 0.15, z + 0.18, skip="b")
    if m.far:
        return
    count = max(1, round((x1 - x0) / 1.4))
    for i in range(count + 1):
        x = x0 + (x1 - x0) * i / count
        m.box(WHITE, x - 0.07, x + 0.07, sill, head, z - 0.06, z + 0.07, skip="bt")
    m.box(WHITE, x0, x1, 2.62, 2.76, z - 0.05, z + 0.07)
    if m.near:
        for i in range(count):
            a, b = x0 + (x1 - x0) * i / count + 0.07, x0 + (x1 - x0) * (i + 1) / count - 0.07
            for k in (1, 2, 3):
                x = a + (b - a) * k / 4
                m.box(WHITE, x - 0.02, x + 0.02, 2.76, head, z - 0.02, z + 0.04, skip="kbt")
            m.box(WHITE, a, b, 3.12, 3.16, z - 0.02, z + 0.04, skip="klr")
            m.box(WHITE, a, b, sill, sill + 0.09, z - 0.04, z + 0.05, skip="klr")


def shape(m: Model) -> None:
    with m.at(0, 0, DEEP_HALL):
        gable(m, True)
    with m.at(0, 0, -DEEP_HALL, 180):
        gable(m, False)
    for s in (-1, 1):
        with side(m, *(((HALL, DEEP_HALL), (HALL, -DEEP_HALL)) if s > 0 else ((-HALL, -DEEP_HALL), (-HALL, DEEP_HALL)))) as wide:
            m.panel(STONE, rect(-wide / 2, wide / 2, FOOT, EAVES))
            m.box(TERRA, -wide / 2, wide / 2, EAVES - 0.5, EAVES - 0.2, 0, 0.16, skip="klr")
            m.box(TERRA, -wide / 2, wide / 2, 3.5, 3.78, 0, 0.12, skip="klr")
    gable_roof(m, TILE, -HALL, HALL, -DEEP_HALL + 0.3, DEEP_HALL - 0.3, EAVES, RIDGE, 0.0, None, "z", 0.2)
    if m.near:
        for i in range(46):
            z = -DEEP_HALL + 0.6 + 0.415 * i
            m.box(TERRA, -0.09, 0.09, RIDGE + 0.1, RIDGE + 0.44, z - 0.13, z + 0.13, skip="b", chamfer=0.05)
    m.box(TERRA, -0.14, 0.14, RIDGE + 0.05, RIDGE + 0.26, -DEEP_HALL + 0.3, DEEP_HALL - 0.3, skip="b")
    for mirror in (False, True):
        with m.at(mirror=mirror):
            glasshouse(m)
            # Stone rooms at the end.
            a, b = HOUSE, HOUSE + 4.6
            m.box(STONE, a, b, FOOT, 3.0, -4.2, 4.2, skip="tb")
            m.box(TERRA, a, b + 0.08, 2.8, 3.05, -4.3, 4.3)
            hip_roof(m, TILE, a, b, -4.2, 4.2, 3.05, 4.9, 0.25, 0.12)
            if not m.far:
                for z, turn in ((4.2, 0), (-4.2, 180)):
                    with m.at((a + b) / 2, 0, z, turn):
                        door = arch(0, 0, 1.0, 2.2, 0.5, 4)
                        m.add(RED, [(x, y, 0.03) for x, y in door], [tuple(range(len(door)))])
                        m.frame(TERRA, door, 0.2, 0, 0.12, sill=False)


def solid(m: Model) -> None:
    m.box("solid", -HALL, HALL, FOOT, EAVES, -DEEP_HALL, DEEP_HALL)
    m.loft("solid", [[(-HALL, EAVES), (HALL, EAVES), (0, RIDGE + 0.3)]] * 2, [-DEEP_HALL, DEEP_HALL])
    for z0, z1 in ((-DEEP_HALL, -DEEP_HALL + 0.45), (DEEP_HALL - 0.45, DEEP_HALL)):
        m.box("solid", -3.9, 3.9, EAVES, 10.7, z0, z1)
    middle = (HALL + HOUSE) / 2
    for s in (-1, 1):
        a, b = sorted((s * HALL, s * HOUSE))
        m.box("solid", a, b, FOOT, 3.8, -5.4, 5.4)
        m.box("solid", s * middle - 2.1, s * middle + 2.1, FOOT, 3.8, -6.6, 6.6)
        lower = [(a, -5.4), (b, -5.4), (b, 5.4), (a, 5.4)]
        m.prism("solid", lower, 3.8, 9, taper=[(s * middle + x, z) for x, z in ((-3, -2.1), (3, -2.1), (3, 2.1), (-3, 2.1))])
        a, b = sorted((s * HOUSE, s * (HOUSE + 4.6)))
        m.box("solid", a, b, FOOT, 3.6, -4.2, 4.2)


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=443)
