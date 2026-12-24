"""The old Head Post Office on High Street (1907): red brick and pale Portland stone, with a pedimented bay at each end.

y 0 is the pavement at the middle of the front, and z 0 the wall between the end bays.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from parts import Model, arch, build_levels, rect  # noqa: E402
from street import balustrade, cornice, dentils, light, mansard, pierced, rounded, segment, shell  # noqa: E402

STONE = "bath-stone #cbc6b6"
BRICK = "red-brick #8e3b2a"
PAINT = "painted-metal #d8d6cc"
DOOR = "timber-painted #3d2417"
IRON = "painted-metal #1a1d1f"
SLATE = "slate-roof"
LEAD = "painted-metal #62686b"
SIGN = "light-sign"

HALF = 13.5
BACK = -12.0
END = 4.3
"""Width of the bay at each end, which stands forward by STEP."""
STEP = 0.55
INNER = HALF - END
BAY = 2 * INNER / 5
FIRST, SECOND, FRIEZE, TOP = 4.4, 8.3, 12.6, 13.9


def ground(m: Model, x0: float, x1: float, openings) -> None:
    """Pale stone in deep courses, with blocks at the sides of each opening."""
    holes = [rect(x - w / 2, x + w / 2, y, y + h) for x, y, w, h, _ in openings]
    pierced(m, STONE, STONE, rect(x0, x1, -0.6, FIRST - 0.35), holes, 0.35)
    for hole, (x, y, w, h, door) in zip(holes, openings):
        if door:
            m.box(DOOR, x - w / 2, x + w / 2, y, y + h * 0.74, -0.34, -0.26, skip="kb")
            m.glass("office", x - w / 2, x + w / 2, y + h * 0.76, y + h, -0.3, y - 1)
        else:
            light(m, "office", hole, PAINT, 0.32, 0, (0.5,), (0.5,))
        if m.far:
            continue
        for side in (-1, 1):
            for i in range(5 if m.near else 3):
                yy = y + 0.05 + i * h / (5 if m.near else 3)
                m.box(STONE, *sorted((x + side * w / 2, x + side * (w / 2 + (0.34 if i % 2 == 0 else 0.22)))), yy, yy + h / (5 if m.near else 3) * 0.62, -0.05, 0.09, skip="k")
        m.panel(STONE, [(x - 0.17, y + h - 0.04), (x + 0.17, y + h - 0.04), (x + 0.26, y + h + 0.5), (x - 0.26, y + h + 0.5)], [], 0.17, 0)
    if m.near:
        # Joints between the courses.
        for i in range(1, 8):
            y = -0.1 + i * 0.52
            spans, at = [], x0
            for x, y0, w, h, _ in sorted(openings):
                if y0 - 0.1 < y < y0 + h + 0.1:
                    spans.append((at, x - w / 2 - 0.34))
                    at = x + w / 2 + 0.34
            for a, b in [*spans, (at, x1)]:
                if b - a > 0.1:
                    m.box("painted-metal #6f6b60", a, b, y - 0.018, y + 0.018, -0.01, 0.004, skip="klrbt")
    m.box(STONE, x0, x1, -0.6, 0.55, -0.1, 0.1, skip="kb")
    m.box(STONE, x0, x1, FIRST - 0.35, FIRST, -0.3, 0.2, skip="k")


def middle(m: Model) -> None:
    openings = []
    for i in range(5):
        x = -INNER + BAY * (i + 0.5)
        openings += [(x - 0.82, 0.75, 1.0, 2.75, False), (x + 0.82, 0.75, 1.0, 2.75, False)]
    ground(m, -INNER, INNER, openings)
    holes, kinds = [], []
    for i in range(5):
        x = -INNER + BAY * (i + 0.5)
        for dx, w in ((-1.08, 0.42), (0, 1.12), (1.08, 0.42)):
            holes.append(rect(x + dx - w / 2, x + dx + w / 2, FIRST + 0.85, FIRST + 2.55))
            kinds.append(((0.5,) if w > 1 else (), (0.5,), FIRST))
        holes.append(rounded(m, x, SECOND + 0.75, 2.3, 2.6))
        kinds.append(((0.2, 0.4, 0.6, 0.8), (0.3, 0.55), SECOND))
    pierced(m, BRICK, STONE, rect(-INNER, INNER, FIRST, FRIEZE), holes, 0.3)
    for hole, (bars, rails, floor) in zip(holes, kinds):
        light(m, "office", hole, PAINT, 0.27, floor, bars, rails)
    for i in range(5):
        x = -INNER + BAY * (i + 0.5)
        if m.far:
            m.box(STONE, x - 1.45, x + 1.45, FIRST + 2.55, FIRST + 2.95, 0, 0.12, skip="k")
            continue
        # The group of three lights under its pediment.
        m.box(STONE, x - 1.45, x + 1.45, FIRST + 0.6, FIRST + 0.85, -0.05, 0.2, skip="k")
        m.box(STONE, x - 1.45, x + 1.45, FIRST + 2.55, FIRST + 2.95, -0.05, 0.16, skip="k")
        for px in (-1.38, -0.72, 0.72, 1.38):
            m.box(STONE, x + px - 0.11, x + px + 0.11, FIRST + 0.85, FIRST + 2.55, -0.1, 0.14, skip="kbt")
        m.panel(STONE, [(x - 0.95, FIRST + 2.95), (x + 0.95, FIRST + 2.95), (x, FIRST + 3.5)], [], 0.24, 0)
        # The great round-headed window above.
        m.frame(STONE, rounded(m, x, SECOND + 0.75, 2.3, 2.6), 0.24, -0.02, 0.1, sill=False)
        m.box(STONE, x - 1.45, x + 1.45, SECOND + 0.5, SECOND + 0.75, -0.05, 0.16, skip="k")
        m.panel(STONE, [(x - 0.15, SECOND + 3.3), (x + 0.15, SECOND + 3.3), (x + 0.24, SECOND + 3.85), (x - 0.24, SECOND + 3.85)], [], 0.2, 0)
    # Giant columns with scrolled heads.
    for i in range(6):
        x = -INNER + BAY * i
        x += 0.32 if i == 0 else -0.32 if i == 5 else 0
        if m.far:
            m.box(STONE, x - 0.3, x + 0.3, FIRST, FRIEZE, 0, 0.3, skip="kbt")
            continue
        m.box(STONE, x - 0.46, x + 0.46, FIRST, FIRST + 0.55, 0, 0.5, skip="kb")
        m.turned(STONE, [(0.4, FIRST + 0.55), (0.4, FIRST + 0.68), (0.33, FIRST + 0.8), (0.3, FRIEZE - 0.55)], 14 if m.near else 8, x, 0.14, start=-90 - 90, sweep=1)
        m.box(STONE, x - 0.4, x + 0.4, FRIEZE - 0.16, FRIEZE, 0, 0.48, skip="kt")
        for side in (-1, 1):
            with m.at(x + side * 0.31, FRIEZE - 0.32, 0.0):
                if m.near:
                    m.loft(STONE, [[(0.17 * math.cos(math.tau * k / 10), 0.17 * math.sin(math.tau * k / 10)) for k in range(10)]] * 2, [0.05, 0.5])
                else:
                    m.box(STONE, -0.15, 0.15, -0.15, 0.15, 0, 0.48, skip="k")
    m.box(STONE, -INNER, INNER, FRIEZE, FRIEZE + 0.7, -0.3, 0.34, skip="k")
    cornice(m, STONE, -INNER, INNER, FRIEZE + 0.7, 0.55, 0.95, teeth=False)
    with m.at(0, 0, 0.34):
        dentils(m, STONE, -INNER, INNER, FRIEZE + 0.72, 0.28, 0.44, 0.2)
    if not m.far:
        m.text("painted-metal #6d685c", "POST  OFFICE", 0.42, 0, FRIEZE + 0.13, 0.34, 0.03)
    balustrade(m, STONE, -INNER, INNER, FRIEZE + 1.25, 0.1, 0.9, [-INNER + BAY * i for i in range(1, 5)])


def shield(m: Model, x: float, y: float) -> None:
    """A shield under a crown between two scrolls. An invented one: a bridge over water."""
    if m.far:
        m.box(STONE, x - 0.45, x + 0.45, y - 0.55, y + 0.7, 0, 0.14, skip="k")
        return
    m.panel(STONE, [(x - 0.42, y - 0.1), (x - 0.22, y - 0.48), (x, y - 0.62), (x + 0.22, y - 0.48), (x + 0.42, y - 0.1), (x + 0.42, y + 0.35), (x - 0.42, y + 0.35)], [], 0.24, 0)
    m.box(STONE, x - 0.36, x + 0.36, y + 0.42, y + 0.56, 0, 0.26, skip="k")
    if not m.near:
        return
    for i in range(5):
        px = x - 0.32 + i * 0.16
        m.box(STONE, px - 0.045, px + 0.045, y + 0.56, y + (0.74 if i % 2 else 0.86), 0.05, 0.22, skip="kb")
    m.frame(STONE, arch(x, y - 0.22, 0.46, 0.34, 0.2, 5), 0.06, 0.24, 0.29, sill=False)
    for i in range(3):
        m.box(STONE, x - 0.28, x + 0.28, y - 0.32 - i * 0.07, y - 0.29 - i * 0.07, 0.24, 0.27, skip="k")
    for side in (-1, 1):
        points = []
        for i in range(15):
            a = math.radians(-80 + i * 32)
            r = 0.34 - i * 0.017
            points.append((x + side * (0.72 + r * 0.8 * math.cos(a)), y + 0.1 + r * 1.35 * math.sin(a), 0.1))
        m.rod(STONE, points, 0.07, 5, up=(0, 0, 1))
        m.rod(STONE, [(x + side * 0.5, y - 0.5, 0.08), (x + side * 0.85, y - 0.72, 0.08), (x + side * 1.02, y - 0.5, 0.08)], 0.06, 5, up=(0, 0, 1))


def end(m: Model) -> None:
    """One bay at the end: striped stone piers, two windows in brick, and a round pediment with a shield."""
    half = END / 2
    way = arch(0, 0.12, 2.1, 3.45, 1.05, 8 if m.near else 4)
    pierced(m, STONE, STONE, rect(-half, half, -0.6, FIRST - 0.35), [way], 0.5)
    if m.far:
        m.box(DOOR, -1.0, 1.0, 0.1, 3.0, 0, 0.04, skip="kb")
    else:
        m.frame(STONE, way, 0.3, -0.02, 0.14, sill=False)
        m.box(DOOR, -1.05, 1.05, 0.12, 2.5, -0.48, -0.4, skip="kb")
        m.glass("office", -1.05, 1.05, 2.5, 3.57, -0.44, 1.0)
        m.box(STONE, -1.05, 1.05, 2.44, 2.62, -0.5, -0.3, skip="klr")
        m.box(DOOR, -0.02, 0.02, 0.12, 2.44, -0.4, -0.375, skip="kbt")
        m.panel(STONE, [(-0.2, 3.5), (0.2, 3.5), (0.32, 4.15), (-0.32, 4.15)], [], 0.26, 0)
        if m.near:
            for side in (-1, 1):
                for y in (0.5, 1.5):
                    m.frame(DOOR, rect(*sorted((side * 0.16, side * 0.92)), y, y + 0.75), 0.05, -0.4, -0.37)
            m.box(STONE, -1.2, 1.2, -0.4, 0.12, -0.5, 0.4, skip="kb")
    m.box(STONE, -half, half, FIRST - 0.35, FIRST, -0.3, 0.2, skip="k")
    red = 1.05
    holes = [rect(-0.5, 0.5, FIRST + 0.75, FIRST + 2.75), rect(-0.5, 0.5, SECOND + 0.7, SECOND + 2.6)]
    top = FRIEZE + 0.2
    pierced(m, BRICK, STONE, rect(-red - 0.1, red + 0.1, FIRST, top), holes, 0.26)
    for k, hole in enumerate(holes):
        light(m, "office", hole, PAINT, 0.24, (FIRST, SECOND)[k], (1 / 3, 2 / 3), (0.33, 0.66))
        y = hole[2][1]
        if m.far:
            continue
        m.frame(STONE, hole, 0.2, -0.02, 0.1)
        m.box(STONE, -0.86, 0.86, y + 0.22, y + 0.36, -0.02, 0.24, skip="k")
        if k:
            m.panel(STONE, [(-0.86, y + 0.36), (0.86, y + 0.36), (0, y + 0.95)], [], 0.24, 0)
        m.box(STONE, -0.8, 0.8, FIRST + 0.5 if k == 0 else SECOND + 0.45, FIRST + 0.72 if k == 0 else SECOND + 0.67, -0.02, 0.2, skip="k")
    # Piers in bands.
    for side in (-1, 1):
        a, b = sorted((side * red, side * half))
        if m.near:
            rows = 15
            step = (top - FIRST) / rows
            m.box("bath-stone #aaa594", a, b, FIRST, top, -0.2, 0.08, skip="kbt")
            for i in range(rows):
                m.box(STONE, a, b, FIRST + i * step + 0.05, FIRST + (i + 1) * step - 0.03, -0.2, 0.16, skip="k")
        else:
            m.box(STONE, a, b, FIRST, top, -0.2, 0.14, skip="kbt")
    # An open pediment: two stumps of cornice under one great arch, with the shield between them.
    rise, spring = 1.55, FRIEZE + 0.75
    crown = segment(0, spring, END + 0.7, rise, 14 if m.near else 6)
    m.panel(STONE, [(-half, top), (half, top), (half, spring), *[(x * 0.94, y) for x, y in crown[1:-1]], (-half, spring)], [], 0, -1.6)
    for side in (-1, 1):
        a, b = sorted((side * 0.95, side * (half + 0.35)))
        m.box(STONE, a, b, FRIEZE + 0.2, spring, -0.5, 0.45, skip="k")
        if m.near:
            for i in range(4):
                x = side * (1.12 + i * 0.36)
                m.box(STONE, x - 0.09, x + 0.09, FRIEZE + 0.0, FRIEZE + 0.2, 0, 0.36, skip="kt")
    path = [(x, y, 0.1) for x, y in crown]
    m.sweep(STONE, path, [(-0.34, -0.16), (0.34, -0.16), (0.42, 0.16), (-0.34, 0.16)], up=(0, 1, 0))
    if m.near:
        for i in range(1, len(crown) - 1):
            x, y = crown[i]
            m.box(STONE, x * 0.95 - 0.09, x * 0.95 + 0.09, y - 0.4, y - 0.15, 0, 0.3, skip="k")
    shield(m, 0, FRIEZE + 0.95)


def office(m: Model) -> None:
    middle(m)
    for side in (-1, 1):
        with m.at(side * (HALF - END / 2), 0, STEP):
            end(m)
        x0, x1 = sorted((side * INNER, side * HALF))
        m.box(STONE, x0, x1, -0.6, FIRST, -0.05, STEP, skip="fkbt")
        m.box(STONE, x0, x1, FIRST, FRIEZE + 0.75, -0.05, STEP, skip="fkb")
        m.box(LEAD, x0 + 0.1, x1 - 0.1, FRIEZE + 0.7, FRIEZE + 1.0, BACK * 0.3, STEP - 1.4, skip="b")
    shell(m, BRICK, -HALF, HALF, BACK, -0.8, TOP)
    with m.at(0, 0, BACK, 180):
        m.panel(BRICK, rect(-HALF, HALF, -0.8, TOP))
        for i in range(8):
            for y in (1.2, FIRST + 0.9, SECOND + 0.9):
                x = -HALF + 1.8 + i * 3.35
                m.glass("office", x - 0.6, x + 0.6, y, y + 1.9, 0.02, y - 0.9)
                if not m.far:
                    m.box(STONE, x - 0.75, x + 0.75, y - 0.16, y, 0, 0.1, skip="k")
    for side in (-1, 1):
        with m.at(side * HALF, 0, BACK / 2, side * 90):
            for x in (-3.4, 0, 3.4):
                for y in (1.4, FIRST + 0.9, SECOND + 0.9):
                    m.glass("office", x - 0.55, x + 0.55, y, y + 1.9, 0.02, y - 0.9)
                    if not m.far:
                        m.frame(STONE, rect(x - 0.55, x + 0.55, y, y + 1.9), 0.16, 0, 0.07)
            m.box(STONE, BACK / 2, -BACK / 2, FIRST - 0.3, FIRST, 0, 0.12, skip="k")
            m.box(STONE, BACK / 2, -BACK / 2, TOP - 0.35, TOP, 0, 0.2, skip="k")
    with m.at(0, 0, -1.4):
        mansard(m, SLATE, LEAD, -HALF + 0.2, HALF - 0.2, BACK + 1.6, TOP - 0.2, 16.6, 1.2, ends=True)
    # Railings along the pavement.
    if not m.far:
        for i in range(5):
            x = -INNER + BAY * (i + 0.5)
            a, b = x - BAY / 2 + 0.5, x + BAY / 2 - 0.5
            for y in (0.2, 1.05):
                m.box(IRON, a, b, y, y + 0.04, 0.5, 0.53)
            count = 22 if m.near else 0
            for k in range(count + 1 if count else 0):
                px = a + (b - a) * k / count
                m.box(IRON, px - 0.01, px + 0.01, 0, 1.18, 0.505, 0.525, skip="bt")


def solid(m: Model) -> None:
    m.box("solid", -HALF, HALF, -0.8, TOP, BACK, 0.1, skip="b")
    for side in (-1, 1):
        m.box("solid", *sorted((side * INNER, side * HALF)), -0.8, FRIEZE + 0.9, -0.1, STEP + 0.1, skip="b")
    m.box("solid", -INNER, INNER, -0.8, 1.15, 0, 0.55, skip="b")
    m.box("solid", -HALF + 1, HALF - 1, TOP, 16.6, BACK + 1, -1.6, skip="b")


def build(_params: dict) -> None:
    build_levels(office, solid, seed=7)
