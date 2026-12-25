"""Small places behind the terraces: lock-up garages, an allotment, a playground, and the kiosk on the Maindee Triangle.
`params["place"]` says which. The front looks towards +z and y 0 is the ground."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from shared import Model, build_levels, hipped, math, rect, spread  # noqa: E402

FOOT = -1.2
WALL = "red-brick #7d5040"
SHEET = "painted-metal #8f938f"
WHITE = "painted-metal #d9dad5"
DARK = "painted-metal #2b2e30"
WOOD = "painted-metal #6d5a44"
EARTH = "painted-metal #41332a"
LEAF = "painted-metal #4c6b34"
CANE = "painted-metal #a88e5c"
STEEL = "painted-metal #a4abac"
TEAL = "painted-metal #12998a"
DEEP_TEAL = "painted-metal #0d6f66"
RED = "painted-metal #b23a2c"
YELLOW = "painted-metal #d8a72b"
BLUE = "painted-metal #2f62a6"
DOORS = ("#3f6a4f", "#7d2f2b", "#2e4a73", "#8b8d86", "#a58a3f", "#59606a", "#cfcdc2")


def garages(m: Model, count: int) -> None:
    """A row of lock-ups with up-and-over doors, some newer than others."""
    wide, deep = 2.75, 5.4
    half = count * wide / 2
    m.box(WALL, -half, half, FOOT, 2.45, -deep, -0.12, skip="bf")
    m.add(SHEET, [(-half - 0.15, 2.72, 0.2), (half + 0.15, 2.72, 0.2), (half + 0.15, 2.45, -deep - 0.2), (-half - 0.15, 2.45, -deep - 0.2)], [(0, 1, 2, 3), (3, 2, 1, 0)])
    m.box(WHITE, -half - 0.15, half + 0.15, 2.5, 2.74, 0.16, 0.22)
    for i in range(count + 1 if not m.far else 0):
        x = -half + i * wide
        m.box(WALL, x - 0.16, x + 0.16, FOOT, 2.6, -0.3, 0.05, skip="kb")
    for i, x in enumerate(spread(count, 2 * half)):
        paint = f"painted-metal {DOORS[(i * 3 + count) % len(DOORS)]}"
        m.box(paint, x - 1.22, x + 1.22, FOOT, 2.2, -0.2, -0.12, skip="kb")
        m.box(WALL, x - 1.22, x + 1.22, 2.2, 2.55, -0.2, 0, skip="k")
        if m.near:
            for k in range(8):
                gx = x - 1.05 + k * 0.3
                m.box(paint, gx - 0.03, gx + 0.03, 0.08, 2.12, -0.12, -0.095, skip="k")
            m.box(DARK, x - 0.07, x + 0.07, 0.95, 1.05, -0.12, -0.06, skip="k")


def garages_solid(m: Model, count: int) -> None:
    half = count * 2.75 / 2
    m.box("solid", -half - 0.1, half + 0.1, FOOT, 2.65, -5.5, 0.05, skip="b")


SHEDS = ((-9.5, -7.2, 0, "#5d6b4a"), (1.5, -7.4, 0, "#6d5a44"), (10.0, 3.4, 180, "#46616b"))
GLASS = (-3.8, -6.9)


def shed(m: Model, x: float, z: float, turn: float, colour: str) -> None:
    paint = f"painted-metal {colour}"
    with m.at(x, 0, z, turn):
        m.loft(paint, [[(-1.1, 0), (1.1, 0), (1.1, 1.9), (0, 2.5), (-1.1, 1.9)]] * 2, [-2.4, 0])
        for s in (-1, 1):
            m.add(DARK, [(s * 1.25, 1.84, 0.12), (s * 1.25, 1.84, -2.5), (0, 2.56, -2.5), (0, 2.56, 0.12)], [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)])
        m.box(WOOD, -0.42, 0.42, 0.03, 1.8, 0, 0.04, skip="k")
        if m.near:
            for i in range(9):
                m.box(paint, -1.1, 1.1, 0.05 + i * 0.2, 0.075 + i * 0.2, 0, 0.018, skip="k")
        if not m.far:
            m.turned("painted-metal #2f4a35", [(0.32, 0), (0.36, 0.5), (0.32, 1.0), (0, 1.02)], 10 if m.near else 6, 1.5, -0.6)


def allotment(m: Model) -> None:
    """Beds of dark earth with rows of vegetables, sheds, a greenhouse, bean canes and a scarecrow."""
    for column, x in enumerate((-9.0, -3.0, 3.0, 9.0)):
        for line, z in enumerate((-2.6, 2.2, 6.6)):
            if column == 3 and line == 1:
                continue
            w, d = 2.3, 1.9
            m.box(EARTH, x - w, x + w, FOOT, 0.14, z - d, z + d, skip="b")
            if m.far:
                continue
            for s in (-1, 1):
                m.box(WOOD, x - w - 0.06, x + w + 0.06, -0.3, 0.22, z + s * d - 0.04, z + s * d + 0.04, skip="b")
            kind = (column + line * 2) % 4
            for r in range(4):
                gz = z - d + 0.5 + r * 0.95
                if kind == 0:
                    # Canes, tied together at the top.
                    if r % 2 == 0:
                        for i in range(8 if m.near else 4):
                            gx = x - w + 0.4 + i * (4.0 / (8 if m.near else 4))
                            for s in (-1, 1):
                                m.bar(CANE, (gx, 0.1, gz + 0.45 + s * 0.45), (gx, 2.1, gz + 0.45 - s * 0.05), 0.03, caps=False)
                            if m.near:
                                m.box(LEAF, gx - 0.14, gx + 0.14, 0.2, 1.5 + 0.3 * m.random.random(), gz + 0.25, gz + 0.6, skip="b", chamfer=0.1)
                        m.bar(CANE, (x - w + 0.3, 2.1, gz + 0.45), (x + w - 0.4, 2.1, gz + 0.45), 0.035)
                    continue
                count = (9 if m.near else 4) if kind != 2 else (6 if m.near else 3)
                for i in range(count):
                    gx = x - w + 0.35 + i * (2 * w - 0.7) / (count - 1)
                    size = {1: 0.17, 2: 0.27, 3: 0.12}[kind] * (0.8 + 0.4 * m.random.random())
                    tint = {1: LEAF, 2: "painted-metal #6f8f56", 3: "painted-metal #7a9440"}[kind]
                    m.turned(tint, [(size * 0.4, 0.12), (size, 0.12 + size * 0.7), (size * 0.6, 0.12 + size * 1.4), (0, 0.12 + size * (1.6 if kind < 3 else 3))], 6 if m.near else 4, gx, gz)
    for each in SHEDS:
        shed(m, *each)
    x, z = GLASS
    m.loft("glass-clear", [[(x - 1.2, 0.1), (x + 1.2, 0.1), (x + 1.2, 1.7), (x, 2.4), (x - 1.2, 1.7)]] * 2, [z - 3, z])
    if not m.far:
        for gz in (z, z - 1, z - 2, z - 3):
            for (ax, ay), (bx, by) in (((-1.2, 0), (-1.2, 1.7)), ((-1.2, 1.7), (0, 2.4)), ((0, 2.4), (1.2, 1.7)), ((1.2, 1.7), (1.2, 0))):
                m.bar(WHITE, (x + ax, ay, gz), (x + bx, by, gz), 0.05)
        for ax, ay in ((-1.2, 1.7), (0, 2.4), (1.2, 1.7), (-1.2, 0.1), (1.2, 0.1)):
            m.bar(WHITE, (x + ax, ay, z - 3), (x + ax, ay, z), 0.05)
    # A scarecrow in a rugby shirt.
    m.box(WOOD, 8.95, 9.05, 0, 1.9, 2.15, 2.25, skip="b")
    m.box("painted-metal #c98a1c", 8.72, 9.28, 0.95, 1.55, 2.08, 2.32)
    m.box("painted-metal #1f1f20", 8.72, 9.28, 1.15, 1.32, 2.06, 2.34)
    m.box("painted-metal #c98a1c", 8.2, 9.8, 1.36, 1.52, 2.12, 2.28)
    m.turned(CANE, [(0.05, 1.55), (0.16, 1.7), (0.15, 1.88), (0.3, 1.9), (0.13, 1.96), (0.1, 2.15), (0, 2.18)], 8 if m.near else 5, 9.0, 2.2)


def allotment_solid(m: Model) -> None:
    for x, z, turn, _ in SHEDS:
        with m.at(x, 0, z, turn):
            m.box("solid", -1.15, 1.15, FOOT, 2.3, -2.4, 0, skip="b")
    m.box("solid", GLASS[0] - 1.2, GLASS[0] + 1.2, FOOT, 2.1, GLASS[1] - 3, GLASS[1], skip="b")
    for x in (-9.0, -3.0, 3.0, 9.0):
        for line, z in enumerate((-2.6, 2.2, 6.6)):
            if x != 9.0 or line != 1:
                m.box("solid", x - 2.3, x + 2.3, FOOT, 0.14, z - 1.9, z + 1.9, skip="b")


def playground(m: Model) -> None:
    """Swings, a slide on a tower and a roundabout, on red rubber."""
    m.box("painted-metal #7c3f36", -8, 8, -0.4, 0.07, -5, 5, skip="b")
    m.box("painted-metal #2f6b62", -7, -1.6, 0.07, 0.085, -3.4, 3.4, skip="b")
    # Swings.
    for x in (-7, -1.6):
        for s in (-1, 1):
            m.bar(BLUE, (x, 0, s * 1.2), (x, 2.5, 0), 0.09)
    m.bar(BLUE, (-7.1, 2.5, 0), (-1.5, 2.5, 0), 0.11)
    if not m.far:
        for x in (-5.6, -4.3, -3.0):
            for dx in (-0.22, 0.22):
                m.bar(STEEL, (x + dx, 0.55, 0), (x + dx, 2.5, 0), 0.025, caps=False)
            m.box(DARK, x - 0.26, x + 0.26, 0.5, 0.56, -0.11, 0.11)
    # The tower and its slide.
    for x in (2.4, 3.8):
        for z in (-3.6, -2.2):
            m.box(RED, x - 0.06, x + 0.06, 0, 2.9, z - 0.06, z + 0.06, skip="b")
    m.box(YELLOW, 2.35, 3.85, 1.4, 1.5, -3.65, -2.15)
    m.add(RED, [(2.2, 2.8, -2.0), (4.0, 2.8, -2.0), (4.0, 2.8, -3.8), (2.2, 2.8, -3.8), (3.1, 3.6, -2.9)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)])
    m.bar(STEEL, (3.1, 1.48, -2.2), (3.1, 0.32, 0.4), 0.5, 0.06)
    m.bar(STEEL, (3.1, 0.32, 0.38), (3.1, 0.28, 1.1), 0.5, 0.06)
    for s in (-1, 1):
        m.bar(YELLOW, (3.1 + s * 0.27, 1.62, -2.2), (3.1 + s * 0.27, 0.46, 0.4), 0.05, 0.2)
        if not m.far:
            m.bar(BLUE, (3.1 + s * 0.3, 0, -4.7), (3.1 + s * 0.3, 1.5, -3.65), 0.06)
    if m.near:
        for i in range(1, 6):
            t = i / 6
            m.box(BLUE, 2.8, 3.4, 1.5 * t - 0.03, 1.5 * t + 0.03, -4.7 + 1.05 * t - 0.03, -4.7 + 1.05 * t + 0.03)
    # The roundabout.
    m.turned(YELLOW, [(0, 0.16), (1.25, 0.16), (1.25, 0.26), (0, 0.26)], 16 if m.near else 8, 5.4, 2.6)
    if not m.far:
        for i in range(6):
            a = math.tau * i / 6
            m.rod(BLUE, [(5.4 + 1.1 * math.cos(a), 0.26, 2.6 + 1.1 * math.sin(a)), (5.4 + 1.1 * math.cos(a), 1.0, 2.6 + 1.1 * math.sin(a)), (5.4, 1.0, 2.6)], 0.03, 5)


def playground_solid(m: Model) -> None:
    m.box("solid", -8, 8, -0.4, 0.07, -5, 5, skip="b")
    for x in (-7, -1.6):
        m.box("solid", x - 0.08, x + 0.08, 0, 2.5, -0.9, 0.9, skip="b")
    m.box("solid", 2.35, 3.85, 0, 3.2, -3.7, -2.1, skip="b")
    m.bar("solid", (3.1, 1.48, -2.2), (3.1, 0.3, 0.4), 0.6, 0.12)
    m.prism("solid", [(5.4 + 1.25 * math.cos(math.tau * i / 8), 2.6 + 1.25 * math.sin(math.tau * i / 8)) for i in range(8)], 0, 0.6)


def kiosk(m: Model) -> None:
    """Once the toilets, now a small café: a low brick building with a hipped tile roof, painted with triangles."""
    w, d, top = 5.0, 5.6, 2.9
    m.box(WALL, -w, w, -3.0, top, -d, 0, skip="b")
    hipped(m, "clay-roof #76503f", -w, w, -d, 0, top, 4.9, 0.8)
    # The wide roof stands on blue posts in front.
    for x in (-w - 0.4, -1.7, 1.7, w + 0.4):
        m.box(TEAL, x - 0.07, x + 0.07, -3.0, top, 0.5, 0.64, skip="tb")
    # Triangles in two greens and yellow on every wall.
    for turn, z, half, clear in ((0, 0, w, (-1.5, 1.6)), (90, w, d / 2, (-0.5, 0.5)), (-90, w, d / 2, (-0.5, 0.5))):
        with m.at(0, 0, 0 if turn == 0 else -d / 2, turn), m.at(0, 0, z):
            count = 8 if turn == 0 else 5
            size = 2 * half / count
            for k in range(count if not m.far else 0):
                x = -half + k * size
                if x + size > clear[0] and x < clear[1]:
                    continue
                for r in range(2):
                    y = 0.25 + r * 1.15
                    shades = (TEAL, DEEP_TEAL, YELLOW, WHITE)
                    m.add(shades[(k + r) % 2], [(x + 0.03, y, 0.03), (x + size - 0.06, y, 0.03), (x + size / 2, y + 1.1, 0.03)], [(0, 1, 2)])
                    m.add(shades[(k * 3 + r) % 4], [(x + size / 2 + 0.05, y + 1.1, 0.03), (x + size - 0.02, y + 0.04, 0.03), (x + size - 0.02, y + 1.1, 0.03)], [(0, 1, 2)])
    m.box(DEEP_TEAL, -1.4, 1.5, 0.95, 2.35, 0, 0.05, skip="k")
    m.glass("shop", -1.25, 1.35, 1.05, 2.25, 0.07, 0)
    m.box(WOOD, -1.5, 1.6, 0.92, 1.0, 0, 0.45, skip="k")
    m.box(TEAL, -2.6, 2.6, top + 0.02, top + 0.62, 0.78, 0.86)
    if not m.far:
        m.text(WHITE, "Y TRIONGL · THE TRIANGLE", 0.26, 0, top + 0.2, 0.86, 0.02)
        m.box("light-tube", -1.2, 1.3, 2.5, 2.55, 0.25, 0.4)
    for s in (-1, 1):
        with m.at(s * w, 0, -d / 2, 90 * s):
            m.box(DEEP_TEAL, -0.5, 0.5, 0.05, 2.1, 0, 0.04, skip="k")


def kiosk_solid(m: Model) -> None:
    m.box("solid", -5, 5, -3.0, 4.0, -5.6, 0, skip="b")
    for x in (-5.4, -1.7, 1.7, 5.4):
        m.box("solid", x - 0.08, x + 0.08, -3.0, 2.9, 0.49, 0.65, skip="tb")


def build(params: dict) -> None:
    place = params["place"]
    if place == "garages":
        build_levels(lambda m: garages(m, params["count"]), lambda m: garages_solid(m, params["count"]), seed=71)
    else:
        shape, solid = {"allotment": (allotment, allotment_solid), "playground": (playground, playground_solid), "kiosk": (kiosk, kiosk_solid)}[place]
        build_levels(shape, solid, seed=72)
