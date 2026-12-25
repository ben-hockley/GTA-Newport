"""The smaller things of Belle Vue Park: `what` picks the bandstand, a half-timbered lodge, the gates, the rustic tea house,
the stone circle of 1897 or the cascade. y 0 is the ground, and the front looks towards +z.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from hill import Model, build_levels, gable_roof, grid, hip_roof, math, rect, side, spread  # noqa: E402
from pavilion import DARK, TERRA  # noqa: E402

MAROON = "painted-metal #6b2128"
CREAM = "painted-metal #ddd3b0"
ZINC = "painted-metal #93a8b4"
BROWN_STONE = "rubble-stone #7a5a4a"
TILE = "clay-roof #74412f"
TIMBER = "painted-metal #26211c"
PLASTER = "render #ddd8cb"
GREEN = "painted-metal #1d5049"
GOLD = "painted-metal #c39a3c"
GRIT = "rubble-stone #6f675c"


# --- Bandstand ----------------------------------------------------------------------------------------


def bandstand(m: Model) -> None:
    r, floor, eaves = 4.7, 0.85, 4.3
    m.turned(TERRA, [(r + 0.25, -0.4), (r + 0.25, 0.15), (r + 0.1, 0.2), (r + 0.1, 0.62), (r + 0.3, 0.7), (r + 0.3, floor)], 8, 0, 0, 22.5)
    m.turned("concrete-cast #a99f8c", [(r + 0.3, floor), (0, floor + 0.001)], 8, 0, 0, 22.5)
    n = 24 if m.near else 16 if not m.far else 8
    # The dome curves in and then up to its point, like an onion.
    m.turned(ZINC, [(5.75, eaves), (5.0, 4.62), (4.0, 5.0), (3.0, 5.42), (2.1, 5.95), (1.3, 6.6), (0.65, 7.2), (0.22, 7.65), (0.12, 7.9)], n, 0, 0, 22.5)
    m.turned(CREAM, [(0, eaves + 0.12), (5.6, eaves)], 8, 0, 0, 22.5)
    m.turned(MAROON, [(5.6, eaves - 0.02), (5.85, eaves), (5.85, eaves + 0.2), (5.7, eaves + 0.24)], n, 0, 0, 22.5)
    if not m.far:
        m.turned(DARK, [(0.1, 7.85), (0.22, 8.05), (0.05, 8.25), (0.05, 8.6), (0.16, 8.72), (0, 9.2)], 6)
        for i in range(8 if m.near else 0):
            a = math.tau * i / 8 + math.pi / 8
            path = [(q * math.cos(a), y + 0.03, q * math.sin(a)) for q, y in ((5.7, eaves + 0.05), (4.0, 5.0), (3.0, 5.42), (2.1, 5.95), (1.3, 6.6), (0.65, 7.2), (0.2, 7.7))]
            m.rod(ZINC, path, 0.05, 4)
        m.box("light-lantern", -0.35, 0.35, eaves - 0.12, eaves + 0.1, -0.35, 0.35)
    rim = r - 0.12
    for i in range(8):
        a = math.tau * i / 8 + math.pi / 8
        x, z = rim * math.cos(a), rim * math.sin(a)
        if m.near:
            # Columns twisted like barley sugar.
            m.turned(MAROON, [(0.16, floor), (0.16, 1.1), (0.1, 1.2), (0.09, 3.3)], 8, x, z)
            for k in range(3):
                path = [(x + 0.085 * math.cos(math.tau * (j / 14 * 3 + k / 3)), 1.25 + 2.0 * j / 14, z + 0.085 * math.sin(math.tau * (j / 14 * 3 + k / 3))) for j in range(15)]
                m.rod(MAROON, path, 0.04, 4, up=(1, 0, 0.3))
            m.turned(CREAM, [(0.1, 3.3), (0.13, 3.45), (0.26, 3.75), (0.26, 3.85), (0.1, 3.86)], 8, x, z)
            m.turned(DARK, [(0.09, 3.85), (0.09, eaves)], 6, x, z)
        else:
            m.turned(MAROON, [(0.11, floor), (0.11, eaves)], 4, x, z)
        b = a + math.tau / 8
        x2, z2 = rim * math.cos(b), rim * math.sin(b)
        middle = math.degrees(a + math.pi / 8)
        with m.at((x + x2) / 2, 0, (z + z2) / 2, 90 - middle):
            h = math.hypot(x2 - x, z2 - z) / 2
            if not m.far:
                for s in (-1, 1):
                    bracket(m, s * h, eaves, s)
            if i == 5:
                # The way in looks at the pavilion.
                for k in range(4):
                    m.box("concrete-cast #a99f8c", -1.2, 1.2, -0.4, floor - 0.21 * (k + 1), 0.3 + 0.3 * k, 0.62 + 0.3 * k, skip="kb")
                for s in (-1, 1):
                    railing(m, *sorted((s * 1.25, s * h)), floor)
                continue
            railing(m, -h, h, floor)


def bracket(m: Model, x: float, top: float, s: int) -> None:
    """A quarter of iron lace between a column and the eaves."""
    size = 1.05
    count = 6 if m.near else 3
    arc = [(x - s * (0.1 + size - size * math.cos(math.pi / 2 * i / count)), top - size + size * math.sin(math.pi / 2 * i / count)) for i in range(count + 1)]
    if not m.near:
        return
    m.sweep(DARK, [(px, py, 0) for px, py in arc], rect(-0.03, 0.03, -0.04, 0.04), up=(0, 0, 1))
    m.rod(DARK, [(x - s * (0.38 + 0.2 * math.cos(math.tau * i / 8)), top - 0.36 + 0.2 * math.sin(math.tau * i / 8), 0) for i in range(8)], 0.03, 4, up=(0, 0, 1), closed=True)
    for a in (0.2, 0.9, 1.6):
        m.bar(DARK, (x - s * 0.38, top - 0.36, 0), (x - s * (0.38 + 0.36 * math.cos(a)), top - 0.36 + 0.36 * math.sin(a), 0), 0.035)
    m.bar(DARK, (x - s * 0.05, top - 0.95, 0), (x - s * 0.38, top - 0.4, 0), 0.04)


def railing(m: Model, x0: float, x1: float, y: float) -> None:
    m.box(MAROON, x0, x1, y + 0.95, y + 1.02, -0.035, 0.035)
    if m.far:
        m.box(MAROON, x0, x1, y + 0.45, y + 0.52, -0.03, 0.03)
        return
    m.box(MAROON, x0, x1, y + 0.1, y + 0.15, -0.025, 0.025)
    count = max(1, round((x1 - x0) / 0.24))
    for i in range(count):
        x = x0 + (x1 - x0) * (i + 0.5) / count
        if m.near:
            m.turned(MAROON, [(0.02, y + 0.12), (0.02, y + 0.35), (0.05, y + 0.5), (0.02, y + 0.65), (0.02, y + 0.95)], 4, x, 0)
        elif i % 2:
            m.box(MAROON, x - 0.03, x + 0.03, y + 0.1, y + 0.95, -0.02, 0.02, skip="bt")


def bandstand_solid(m: Model) -> None:
    r, floor = 4.7, 0.85
    m.turned("solid", [(r + 0.3, -0.4), (r + 0.3, floor), (0, floor)], 8, 0, 0, 22.5)
    m.turned("solid", [(0, 4.3), (5.8, 4.3), (5.8, 4.5), (2.1, 6.0), (0, 7.9)], 8, 0, 0, 22.5)
    for i in range(8):
        a = math.tau * i / 8 + math.pi / 8
        rim = r - 0.12
        x, z = rim * math.cos(a), rim * math.sin(a)
        m.box("solid", x - 0.12, x + 0.12, floor, 4.4, z - 0.12, z + 0.12)
        with m.at(rim * math.cos(math.pi / 8) * math.cos(a + math.pi / 8), 0, rim * math.cos(math.pi / 8) * math.sin(a + math.pi / 8), 90 - math.degrees(a + math.pi / 8)):
            h = rim * math.sin(math.pi / 8)
            if i == 5:
                m.add("solid", [(x, y, z) for x in (-1.2, 1.2) for y, z in ((floor, 0.3), (-0.1, 1.75), (-0.6, 1.75), (-0.6, 0.3))], [(0, 1, 2, 3), (7, 6, 5, 4), (4, 5, 1, 0), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)])
                for s in (-1, 1):
                    m.box("solid", *sorted((s * 1.25, s * h)), floor, floor + 1.02, -0.05, 0.05)
            else:
                m.box("solid", -h, h, floor, floor + 1.02, -0.05, 0.05)


# --- Lodge and gates ------------------------------------------------------------------------------------


def framed(m: Model, width: float, y0: float, y1: float, gable: float = 0.0, windows=()) -> None:
    """Black timbers on white plaster, on a wall whose face is at z = 0."""
    h = width / 2
    outline = [(-h, y0), (h, y0), (h, y1), *([(0, gable)] if gable else []), (-h, y1)]
    m.panel(PLASTER, outline)
    for x0, x1, a, b in windows:
        m.glass("home", x0, x1, a, b, 0.02, a - 0.9)
        if not m.far:
            m.frame(TIMBER, rect(x0, x1, a, b), 0.1, 0, 0.08)
        if m.near:
            grid(m, "painted-metal #d9d6cc", x0, x1, a, b, 0.45, 0.7, 0.03, 0.05, 0.04)
    if m.far:
        for y in (y0, y1 - 0.15):
            m.box(TIMBER, -h, h, y, y + 0.16, 0, 0.05, skip="k")
        return
    for y in (y0, (y0 + y1) / 2 - 0.1, y1 - 0.18):
        for x0, x1 in clear(-h, h, y + 0.08, windows):
            m.box(TIMBER, x0, x1, y, y + 0.18, 0, 0.06, skip="k")
    count = round(width / (0.62 if m.near else 1.24))
    for i in range(count + 1):
        x = -h + 0.08 + (width - 0.16) * i / count
        top = y1 if not gable else y1 + (gable - y1) * (1 - abs(x) / h) - 0.12
        spans = [(y0, top)]
        for x0, x1, a, b in windows:
            if x0 - 0.08 < x < x1 + 0.08:
                spans = [(y0, a), (b, top)]
        for a, b in spans:
            if b - a > 0.15:
                m.box(TIMBER, x - 0.08, x + 0.08, a, b, 0, 0.055, skip="kbt")


def clear(x0: float, x1: float, y: float, windows) -> list[tuple[float, float]]:
    result, at = [], x0
    for a, b, low, high in sorted(windows):
        if low < y < high:
            result.append((at, a))
            at = b
    return [*result, (at, x1)]


def lodge(m: Model) -> None:
    """Two gabled wings at right angles, stone below and timber above, under brown tiles."""
    w, floor, eaves, ridge = 5.4, 3.0, 5.3, 8.6
    # The wing towards the viewer, and the one along the road.
    front = ((-w / 2, 4.2), (w / 2, 4.2))
    right = w / 2 + 5.4
    walls = [
        (front[0], front[1], True, [(-1.5, 1.5, 3.7, 4.8)], [(-1.6, 1.6, 0.9, 2.5)]),
        ((w / 2, 4.2), (w / 2, 0.2), False, [(-0.7, 0.7, 3.8, 4.8)], []),
        ((w / 2, 0.2), (right, 0.2), False, [(-0.9, 0.9, 3.8, 4.8)], [(0.6, 1.8, 0.9, 2.3)]),
        ((right, 0.2), (right, -5.2), True, [(-1.1, 1.1, 3.7, 4.8)], [(-1.2, 1.2, 0.9, 2.4)]),
        ((right, -5.2), (-w / 2, -5.2), False, [(-3.3, -2.0, 3.8, 4.8), (2.0, 3.3, 3.8, 4.8)], [(-3.2, -2.0, 0.9, 2.3)]),
        ((-w / 2, -5.2), (-w / 2, 4.2), False, [(-2.6, -1.4, 3.8, 4.8), (1.4, 2.6, 3.8, 4.8)], [(-2.6, -1.4, 0.9, 2.3)]),
    ]
    for a, b, gabled, high, low in walls:
        with side(m, a, b) as wide:
            h = wide / 2
            m.panel(BROWN_STONE, rect(-h, h, -1.4, floor))
            for x0, x1, y0, y1 in low:
                m.glass("home", x0, x1, y0, y1, 0.02, 0)
                if not m.far:
                    m.frame("bath-stone #a08872", rect(x0, x1, y0, y1), 0.16, 0, 0.1)
                    grid(m, "painted-metal #d9d6cc", x0, x1, y0, y1, 0.55, 0.8, 0.03, 0.07, 0.06)
            m.box(TIMBER, -h - 0.1, h + 0.1, floor, floor + 0.22, 0, 0.28, skip="k")
            with m.at(0, 0, 0.18):
                framed(m, wide, floor + 0.2, eaves, ridge if gabled else 0, high)
    gable_roof(m, TILE, -w / 2 - 0.15, w / 2 + 0.15, -5.2 + 2.7, 4.35, eaves, ridge, 0.4, None, "z")
    gable_roof(m, TILE, -w / 2 - 0.1, right + 0.15, -5.35, 0.35, eaves, ridge, 0.4, PLASTER)
    # The door under an arch, in the corner.
    if not m.far:
        with m.at(w / 2 + 1.6, 0, 0.2):
            m.box("painted-metal #46532a", -0.55, 0.55, 0, 2.2, 0, 0.06, skip="kb")
            m.frame("bath-stone #a08872", rect(-0.55, 0.55, 0, 2.2), 0.2, 0, 0.14, sill=False)
            gable_roof(m, TILE, -1.0, 1.0, 0, 1.3, 2.5, 3.3, 0.15, None, "z", 0.1)
            for x in (-0.95, 0.95):
                m.box(TIMBER, x - 0.06, x + 0.06, 0, 2.6, 1.1, 1.22, skip="b")
            m.box("light-lantern", -0.14, 0.14, 2.15, 2.45, 0.9, 1.15)
    # A tall chimney with a cap.
    for x, z in ((-w / 2 + 0.2, -1.2), (right - 2.2, -2.6)):
        m.box(BROWN_STONE, x - 0.75, x + 0.75, 0, 9.0, z - 0.5, z + 0.5, skip="b")
        m.box("red-brick-old", x - 0.65, x + 0.65, 9.0, 10.6, z - 0.42, z + 0.42, skip="b")
        m.box("red-brick-old", x - 0.8, x + 0.8, 10.3, 10.6, z - 0.56, z + 0.56)
        if not m.far:
            for dx in (-0.35, 0.35):
                m.turned("clay-roof", [(0.14, 10.6), (0.11, 11.1), (0, 11.1)], 7, x + dx, z)


def lodge_solid(m: Model) -> None:
    m.box("solid", -2.8, 2.8, -1.4, 5.4, -5.3, 4.3)
    m.box("solid", 2.7, 8.1, -1.4, 5.4, -5.3, 0.3)
    m.loft("solid", [[(-3.1, 5.2), (3.1, 5.2), (0, 8.8)]] * 2, [-2.6, 4.7])
    with m.at(turn=90):
        m.loft("solid", [[(-0.7, 5.2), (5.7, 5.2), (2.5, 8.8)]] * 2, [-3.1, 8.5])
    m.box("solid", -3.25, -1.75, -1, 10.6, -1.7, -0.7)
    m.box("solid", 5.1, 6.6, 5, 10.6, -3.1, -2.1)


def gates(m: Model) -> None:
    """Big gates that stand open and a small one on each side, green with gold, between square piers with balls."""
    for x in (-6.0, -3.2, 3.2, 6.0):
        big = abs(x) < 4
        w, top = (0.62, 3.5) if big else (0.5, 2.7)
        m.box(BROWN_STONE, x - w, x + w, -1.2, top, -w, w, skip="b")
        m.box(BROWN_STONE, x - w - 0.1, x + w + 0.1, -1.2, 0.35, -w - 0.1, w + 0.1, skip="b")
        m.box("bath-stone #96806e", x - w - 0.14, x + w + 0.14, top, top + 0.22, -w - 0.14, w + 0.14)
        if not m.far:
            m.prism("bath-stone #96806e", [(x - w, -w), (x + w, -w), (x + w, w), (x - w, w)], top + 0.22, top + 0.62, taper=[(x - 0.2, -0.2), (x + 0.2, -0.2), (x + 0.2, 0.2), (x - 0.2, 0.2)])
            n = 10 if m.near else 5
            y = top + 0.6
            m.turned("bath-stone #96806e", [(0.16, y), (0.34, y + 0.2), (0.4, y + 0.42), (0.32, y + 0.65), (0, y + 0.82)], n, x, 0)
    for s in (-1, 1):
        # Leaves swung back into the park.
        with m.at(s * 2.55, 0, -0.1, s * 98 + (180 if s < 0 else 0)):
            leaf(m, 2.4, 2.5, 3.6, s)
        with m.at(s * 4.6, 0, 0):
            leaf(m, 2.0, 2.0, 2.5, 0)
        a, b = sorted((s * 6.4, s * 11.0))
        m.box(BROWN_STONE, a, b, -1.2, 1.5, -0.24, 0.24, skip="b")
        m.box(TERRA, a, b, 1.5, 1.66, -0.32, 0.32)
        if not m.far:
            grid(m, GREEN, a, b, 1.66, 2.6, 0.2, 0.9, -0.02, 0.035)


def leaf(m: Model, width: float, low: float, high: float, s: int) -> None:
    """Upright bars whose tops rise in a curve. `s` says at which end they are tallest."""
    count = round(width / (0.14 if m.near else 0.3 if not m.far else 0.6))
    if s:
        x0 = 0.0 if s > 0 else -width
    else:
        x0 = -width / 2
    for i in range(count + 1):
        t = i / count
        share = t if s > 0 else 1 - t if s < 0 else 1 - abs(2 * t - 1)
        x, top = x0 + width * t, low + (high - low) * share * share
        w = 0.035 if i in (0, count) else 0.014 if m.near else 0.02
        m.box(GREEN, x - w, x + w, 0.08, top, -w, w, skip="bt")
        if m.near:
            m.turned(GOLD, [(0.03, top), (0.05, top + 0.06), (0, top + 0.2)], 4, x, 0)
    for y in (0.12, 1.15, 2.0):
        m.box(GREEN, x0, x0 + width, y, y + 0.05, -0.025, 0.025)
    if m.near:
        middle = x0 + width / 2
        m.panel(GOLD, [(middle, 1.25), (middle + 0.2, 1.45), (middle + 0.22, 1.9), (middle - 0.22, 1.9), (middle - 0.2, 1.45)], [], 0.06, -0.06)
        m.panel("painted-metal #7c1b20", [(middle, 1.42), (middle + 0.21, 1.78), (middle + 0.21, 1.9), (middle, 1.6), (middle - 0.21, 1.9), (middle - 0.21, 1.78)], [], 0.075)
        for k in (-0.6, 0.6):
            m.rod(GREEN, [(middle + k + 0.2 * math.cos(math.tau * j / 9), 1.58 + 0.2 * math.sin(math.tau * j / 9), 0) for j in range(9)], 0.022, 4, up=(0, 0, 1), closed=True)


def gates_solid(m: Model) -> None:
    for x in (-6.0, -3.2, 3.2, 6.0):
        w = 0.62 if abs(x) < 4 else 0.5
        m.box("solid", x - w, x + w, -1.2, 4, -w, w)
    for s in (-1, 1):
        m.box("solid", *sorted((s * 6.4, s * 11.0)), -1.2, 2.4, -0.24, 0.24)
        m.box("solid", *sorted((s * 3.6, s * 5.6)), 0, 2.4, -0.06, 0.06)
        m.box("solid", *sorted((s * 2.45, s * 2.9)), 0, 2.8, -2.5, -0.1)


# --- Tea house --------------------------------------------------------------------------------------------


def teahouse(m: Model) -> None:
    """A long shelter of green posts and white lattice, under a hipped roof of brown tiles."""
    w, d, post = 7.0, 2.7, 2.75
    m.box("paving-slabs", -w - 0.3, w + 0.3, -0.8, 0.1, -d - 0.3, d + 0.3, skip="b")
    hip_roof(m, TILE, -w, w, -d, d, post + 0.35, post + 2.6, 0.75, 0.14, "painted-metal #d9d6cc")
    columns = [-w + 2 * w * i / 5 for i in range(6)]
    for z, turn in ((d, 0), (-d, 180)):
        with m.at(0, 0, z, turn):
            for x in columns:
                m.box("painted-metal #1c3d33", x - 0.12, x + 0.12, 0, post + 0.35, -0.12, 0.12, skip="b")
            m.box("painted-metal #1c3d33", -w, w, post + 0.1, post + 0.35, -0.1, 0.1)
            for i in range(5):
                a, b = columns[i] + 0.12, columns[i + 1] - 0.12
                if not m.far:
                    # An arched brace, and the fringe of boards under the eaves.
                    arc = [(a + (b - a) * k / 6, post - 0.65 + 0.7 * math.sin(math.pi * k / 6), 0) for k in range(7)]
                    m.sweep("painted-metal #1c3d33", arc, rect(-0.05, 0.05, -0.08, 0.08), up=(0, 0, 1))
                if m.near:
                    for k in range(9):
                        x = a + (b - a) * (k + 0.5) / 9
                        m.box("painted-metal #e2e0d6", x - 0.08, x + 0.08, post - 0.02 + 0.06 * (k % 2), post + 0.4, 0.13, 0.16, skip="k")
                if i != 2:
                    lattice(m, a, b, 0.25, 1.15 if turn == 0 else 2.1)
    for s in (-1, 1):
        with m.at(s * w, 0, 0, 90 * s):
            lattice(m, -d + 0.1, d - 0.1, 0.25, 2.1)
    if not m.far:
        m.box("timber-weathered", -w + 0.4, -1.6, 0.42, 0.48, -d + 0.2, -d + 0.65)
        m.box("timber-weathered", 1.6, w - 0.4, 0.42, 0.48, -d + 0.2, -d + 0.65)


def lattice(m: Model, x0: float, x1: float, y0: float, y1: float) -> None:
    white = "painted-metal #e2e0d6"
    for y in (y0, y1):
        m.box(white, x0, x1, y - 0.04, y + 0.04, -0.03, 0.03)
    if not m.near:
        m.box(white, x0, x1, (y0 + y1) / 2 - 0.04, (y0 + y1) / 2 + 0.04, -0.02, 0.02)
        return
    step, high = 0.3, y1 - y0
    for s in (-1, 1):
        x = x0 - high
        while x < x1:
            a, b = max(x0, x), min(x1, x + high)
            if b - a > 0.05:
                ya, yb = a - x, b - x
                pa, pb = (a, y0 + ya if s > 0 else y1 - ya, 0.012 * s), (b, y0 + yb if s > 0 else y1 - yb, 0.012 * s)
                m.bar(white, pa, pb, 0.035, 0.015, caps=False)
            x += step


def teahouse_solid(m: Model) -> None:
    w, d, post = 7.0, 2.7, 2.75
    m.box("solid", -w - 0.3, w + 0.3, -0.8, 0.1, -d - 0.3, d + 0.3)
    m.box("solid", -w - 0.7, w + 0.7, post + 0.35, post + 0.6, -d - 0.7, d + 0.7)
    m.prism("solid", [(-w - 0.7, -d - 0.7), (w + 0.7, -d - 0.7), (w + 0.7, d + 0.7), (-w - 0.7, d + 0.7)], post + 0.6, post + 2.6, taper=[(-w + 2.8, -0.1), (w - 2.8, -0.1), (w - 2.8, 0.1), (-w + 2.8, 0.1)])
    for z in (-d, d):
        for i in range(5):
            a, b = -w + 2 * w * i / 5, -w + 2 * w * (i + 1) / 5
            if i != 2:
                m.box("solid", a, b, 0, 1.2 if z > 0 else 2.2, z - 0.06, z + 0.06)
        for i in range(6):
            x = -w + 2 * w * i / 5
            m.box("solid", x - 0.12, x + 0.12, 0, post + 0.4, z - 0.12, z + 0.12)
    for x in (-w, w):
        m.box("solid", x - 0.06, x + 0.06, 0, 2.2, -d, d)


# --- Stone circle ---------------------------------------------------------------------------------------------


def stones(m: Model) -> list[tuple[float, float, float, float, float]]:
    """x, z, width, height and turn of each stone of the Gorsedd."""
    result = [(0.0, 0.0, 2.1, 0.75, 20.0)]
    for i in range(12):
        a = math.tau * i / 12
        result.append((9.0 * math.sin(a), 9.0 * math.cos(a), 0.85 + 0.3 * ((i * 5) % 3) / 2, 1.35 + 0.75 * ((i * 7) % 5) / 4, math.degrees(a)))
    return [*result, (-1.4, 13.0, 0.9, 1.5, 5.0), (1.4, 13.0, 0.95, 1.7, -8.0)]


def circle(m: Model) -> None:
    for number, (x, z, w, h, turn) in enumerate(stones(m)):
        with m.at(x, 0, z, turn):
            boulder(m, w, h, 0.5 if number else 1.5, number)


def boulder(m: Model, width: float, height: float, deep: float, seed: int, slot: str = GRIT) -> None:
    """A rough stone, smaller towards its top."""
    count = 8 if m.near else 6 if not m.far else 4
    rows = 4 if m.near else 2
    rings = []
    for j in range(rows + 1):
        t = j / rows
        shrink = 1 - 0.38 * t * t
        rings.append([(width / 2 * shrink * math.cos(math.tau * i / count) * (1 + 0.12 * math.sin(seed * 2.3 + i * 1.9 + j)), deep / 2 * shrink * math.sin(math.tau * i / count) * (1 + 0.14 * math.sin(seed + i * 2.7 + j * 1.3))) for i in range(count)])
    points = [(x, -0.4 + (height + 0.4) * j / rows + 0.1 * height * math.sin(seed + i) * (j == rows), z) for j, ring in enumerate(rings) for i, (x, z) in enumerate(ring)]
    faces = [((j + 1) * count + i, (j + 1) * count + (i + 1) % count, j * count + (i + 1) % count, j * count + i) for j in range(rows) for i in range(count)]
    faces.append(tuple(rows * count + i for i in range(count - 1, -1, -1)))
    m.add(slot, points, faces)


def circle_solid(m: Model) -> None:
    for number, (x, z, w, h, turn) in enumerate(stones(m)):
        with m.at(x, 0, z, turn):
            d = 0.5 if number else 1.5
            m.box("solid", -w * 0.42, w * 0.42, -0.4, h, -d * 0.42, d * 0.42)


KINDS = {
    "bandstand": (bandstand, bandstand_solid),
    "lodge": (lodge, lodge_solid),
    "gates": (gates, gates_solid),
    "teahouse": (teahouse, teahouse_solid),
    "circle": (circle, circle_solid),
}


def build(params: dict) -> None:
    shape, solid = KINDS[params["what"]]
    build_levels(shape, solid, seed=445)
