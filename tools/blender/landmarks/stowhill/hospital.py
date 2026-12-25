"""The Royal Gwent Hospital: the long ward block of the 1960s in bands of brown brick, concrete and glass, with its blind
stair tower, the patchwork of coloured tiles along its foot, green canopies at the doors and a darker block behind.

The front looks towards +z. y 0 is the forecourt.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from hill import DARK, FELT, Model, build_levels, grid, math, rect, side, spread  # noqa: E402

BRICK = "red-brick-modern #836a58"
SOOTY = "brown-brick #4a3a32"
BAND = "concrete-cast #a39a8b"
FRAME = "painted-metal #c9cbc8"
COPPER = "painted-metal #4e8a78"
CANOPY = "painted-metal #2f6b5b"
PANEL = "steel-cladding #c2c5c6"
RED = "red-brick #7a4334"
FOOT = -4.0
FLOOR = 3.3
LEFT, RIGHT = -30.0, 20.0
TOWER = 28.0
TILES = ("#c98f8a", "#d6b08c", "#8fb0bd", "#c7c3b4", "#b8674f", "#a9a4bf", "#7f9aa8", "#dcc9a8")


def ribbon(m: Model, x0: float, x1: float, y: float, wall: str, sill: float = 1.0, high: float = 1.55, z: float = 0.0) -> None:
    """One storey: brick below, an unbroken row of windows, and a thin band of concrete."""
    m.panel(wall, rect(x0, x1, y, y + sill), [], z)
    m.box(BAND, x0, x1, y + sill - 0.16, y + sill, z - 0.1, z + 0.14, skip="klr")
    m.panel(wall, rect(x0, x1, y + sill + high, y + FLOOR), [], z)
    m.box(BAND, x0, x1, y + sill + high, y + sill + high + 0.2, z - 0.1, z + 0.14, skip="klr")
    count = max(1, round((x1 - x0) / 3.3))
    for i in range(count):
        a, b = x0 + (x1 - x0) * i / count, x0 + (x1 - x0) * (i + 1) / count
        m.glass("office", a, b, y + sill, y + sill + high, z - (0.14 if not m.far else 0), y)
        if m.far:
            continue
        m.box(wall if i % 3 == 0 else FRAME, a - (0.28 if i % 3 == 0 else 0.05), a + (0.28 if i % 3 == 0 else 0.05), y + sill, y + sill + high, z - 0.16, z + 0.02, skip="kbt")
        if m.near:
            for t in (1 / 3, 2 / 3):
                x = a + (b - a) * t
                m.box(FRAME, x - 0.035, x + 0.035, y + sill, y + sill + high, z - 0.14, z - 0.06, skip="kbt")
            m.box(FRAME, a, b, y + sill + high * 0.68, y + sill + high * 0.68 + 0.06, z - 0.14, z - 0.06, skip="klr")


def block(m: Model, x0: float, x1: float, z0: float, z1: float, floors: int, wall: str, start: int = 0, ends: bool = True) -> float:
    top = floors * FLOOR
    for a, b, windowed in (((x0, z1), (x1, z1), True), ((x1, z1), (x1, z0), ends), ((x1, z0), (x0, z0), True), ((x0, z0), (x0, z1), ends)):
        with side(m, a, b) as wide:
            h = wide / 2
            m.panel(wall, rect(-h, h, FOOT, start * FLOOR))
            if windowed:
                for i in range(start, floors):
                    ribbon(m, -h, h, i * FLOOR, wall)
            else:
                m.panel(wall, rect(-h, h, start * FLOOR, top))
            m.box(wall, -h, h, top, top + 0.9, -0.3, 0, skip="b")
            m.box(BAND, -h - 0.05, h + 0.05, top + 0.9, top + 1.1, -0.36, 0.08, skip="b")
    m.box(FELT, x0 + 0.2, x1 - 0.2, top - 0.1, top + 0.2, z0 + 0.2, z1 - 0.2, skip="b")
    return top


def wards(m: Model) -> None:
    top = block(m, LEFT, RIGHT, -7.0, 7.0, 8, BRICK)
    # The stair tower at the end is blind but for a column of round windows.
    high = top + 4.2
    m.box(BRICK, RIGHT, TOWER, FOOT, high, -7.6, 8.4, skip="b")
    m.box(BAND, RIGHT - 0.1, TOWER + 0.1, high, high + 0.25, -7.7, 8.5)
    for z, turn, x in ((8.4, 0, 24.0), (0.4, 90, TOWER)):
        with m.at(x, 0, z, turn):
            for i in range(1, 8):
                y = i * FLOOR + 1.6
                n = 12 if m.near else 7
                ring = [(0.62 * math.cos(math.tau * k / n), y + 0.62 * math.sin(math.tau * k / n)) for k in range(n)]
                m.add("glass-office", [(px, py, 0.05) for px, py in ring], [tuple(range(n))])
                if not m.far:
                    m.frame(BAND, ring, 0.16, 0, 0.12)
            if m.near:
                for i in range(1, 10):
                    m.box("brown-brick", -4 if turn == 0 else -8, 4 if turn == 0 else 8, i * FLOOR, i * FLOOR + 0.05, 0, 0.012, skip="klr")
    # A quarter barrel of green copper leans against it, and plant rooms stand along the roof.
    n = 7 if not m.far else 3
    for x0, x1, z0, z1 in ((13.0, RIGHT, -4.0, 7.4),):
        ring = [(x1, top - 2.0), *((x1 - (x1 - x0) * math.sin(math.pi / 2 * i / n), top - 2.0 + 5.6 * math.cos(math.pi / 2 * i / n)) for i in range(n + 1))]
        m.loft(COPPER, [ring, ring], [z0, z1])
        if m.near:
            for k in range(8):
                z = z0 + (z1 - z0) * k / 7
                for (ax, ay), (bx, by) in zip(ring[1:], ring[2:]):
                    m.bar(COPPER, (ax, ay, z), (bx, by, z), 0.08, caps=False)
    for x0, x1, h in ((-24, -15, 2.6), (-8, 2, 1.9)):
        m.box(PANEL, x0, x1, top, top + h, -3.5, 3.0, skip="b")
        if m.near:
            for x in spread(3, x1 - x0):
                m.turned("painted-metal #868b8c", [(0.5, top + h), (0.5, top + h + 0.5), (0.35, top + h + 0.6), (0, top + h + 0.6)], 9, (x0 + x1) / 2 + x, 0)
    if not m.far:
        for x in (-20.0, 25.0):
            y = top + (2.5 if x < 0 else 4.4)
            m.bar(DARK, (x, y, 0), (x, y + 7, 0), 0.07)


def podium(m: Model) -> None:
    """Out-patients: a low front whose wall is a patchwork of tiles."""
    x0, x1, z, top = LEFT + 2, RIGHT, 11.0, 4.6
    m.box(BRICK, x0, x1, FOOT, top - 0.1, 7.0, z - 0.02, skip="bf")
    m.box(BRICK, x0, x1, FOOT, 0.35, 7.0, z, skip="bk")
    size = 1.15 if not m.far else 4.6
    columns, rows = round((x1 - x0) / size), max(1, round(4.2 / size))
    wide, high = (x1 - x0) / columns, 4.2 / rows
    windows = {(c, r) for c in range(columns) for r in range(rows) if not m.far and c % 6 in (2, 3) and r in (1, 2)}
    for c in range(columns):
        for r in range(rows):
            a, b = x0 + wide * c, 0.35 + high * r
            if (c, r) in windows:
                if c % 6 == 2 and r == 1:
                    m.glass("office", a, a + 2 * wide, b, b + 2 * high, z - 0.1, 0)
                    m.frame(FRAME, rect(a, a + 2 * wide, b, b + 2 * high), 0.07, z - 0.02, z + 0.05)
                    m.box(FRAME, a + wide - 0.04, a + wide + 0.04, b, b + 2 * high, z - 0.1, z, skip="k")
                continue
            colour = TILES[(c * 5 + r * 3 + (c * c * 7 + r * r * 5) // 3) % len(TILES)]
            m.add(f"render {colour}", [(a, b, z), (a + wide, b, z), (a + wide, b + high, z), (a, b + high, z)], [(0, 1, 2, 3)])
            if m.near:
                m.box(BAND, a - 0.02, a + 0.02, b, b + high, z, z + 0.012, skip="kbt")
    if m.near:
        for r in range(rows + 1):
            m.box(BAND, x0, x1, 0.35 + high * r - 0.02, 0.35 + high * r + 0.02, z, z + 0.012, skip="klr")
    m.box(FRAME, x0 - 0.1, x1, top - 0.1, top + 0.25, 7.0, z + 0.25, skip="k")


def doors(m: Model) -> None:
    """The main doors, under two green barrel canopies."""
    a, b, z, top = TOWER, 44.0, 4.0, 4.4
    m.box(PANEL, a, b, FOOT, top + 0.6, -7.0, z, skip="bf")
    m.panel(BRICK, rect(a, b, FOOT, 0.05), [], z)
    m.glass("shop", a, b, 0.05, 3.2, z - 0.05, 0)
    m.panel(CANOPY, rect(a, b, 3.2, top + 0.6), [], z)
    if not m.far:
        for x in [a + 1.6 * i for i in range(11)]:
            m.box(FRAME, x - 0.05, x + 0.05, 0.05, 3.2, z - 0.05, z + 0.06, skip="kb")
        m.box(FRAME, a, b, 2.3, 2.4, z - 0.05, z + 0.06, skip="k")
        m.text("light-sign", "ROYAL GWENT HOSPITAL", 0.52, (a + b) / 2, 4.28, z, 0.06)
        m.text("light-sign", "YSBYTY BRENHINOL GWENT", 0.42, (a + b) / 2, 3.52, z, 0.06)
    n = 8 if m.near else 5 if not m.far else 3
    for x in (32.0, 40.0):
        ring = [(x + 3.3 * math.cos(math.pi * i / n), 2.95 + 1.35 * math.sin(math.pi * i / n)) for i in range(n + 1)]
        inner = [(x + 3.1 * math.cos(math.pi * i / n), 2.95 + 1.2 * math.sin(math.pi * i / n)) for i in range(n + 1)]
        m.loft(CANOPY, [ring + inner[::-1]] * 2, [z + 0.7, z + 9.0], caps=False)
        for face in (0, 1):
            depth = z + (9.0 if face else 0.7)
            for i in range(n):
                quad = [(*ring[i], depth), (*ring[i + 1], depth), (*inner[i + 1], depth), (*inner[i], depth)]
                m.add(CANOPY, quad if face else quad[::-1], [(0, 1, 2, 3)])
        if m.far:
            continue
        for s in (-3.2, 3.2):
            for d in (1.3, 4.9, 8.4):
                m.turned(FRAME, [(0.09, 0), (0.09, 3.0)], 7, x + s, z + d)
        m.box("light-tube", x - 0.12, x + 0.12, 3.95, 4.02, z + 1.5, z + 8.2)
    m.box("paving-slabs", a, b + 1, FOOT, 0.05, z, z + 10.0, skip="bk")
    if m.near:
        for x in (29.0, 36.0, 43.0):
            m.box("painted-metal #24548a", x - 0.5, x + 0.5, 0.45, 0.52, z + 0.6, z + 1.0)
            m.box(DARK, x - 0.45, x - 0.4, 0.05, 0.45, z + 0.7, z + 0.9)
            m.box(DARK, x + 0.4, x + 0.45, 0.05, 0.45, z + 0.7, z + 0.9)


def shape(m: Model) -> None:
    wards(m)
    podium(m)
    doors(m)
    # The darker block behind, and a pale one at the other end.
    block(m, 34.0, 56.0, -23.0, -7.0, 6, SOOTY)
    top = 3 * FLOOR
    a, b = -40.0, LEFT
    m.box(RED, a, b, FOOT, FLOOR, -5, 6.0, skip="b")
    m.box(PANEL, a - 0.15, b, FLOOR, top + 1.2, -5.1, 6.15)
    for y in (1.0, FLOOR + 1.2, 2 * FLOOR + 1.2):
        with m.at((a + b) / 2, 0, 6.0 if y < FLOOR else 6.15):
            for x in spread(3, b - a):
                m.glass("office", x - 0.9, x + 0.9, y, y + 1.4, 0.03, y - 1)
                if not m.far:
                    m.frame(FRAME, rect(x - 0.9, x + 0.9, y, y + 1.4), 0.07, 0, 0.08)
                if m.near:
                    grid(m, FRAME, x - 0.9, x + 0.9, y, y + 1.4, 0.9, 1.4, 0.04)
    sign(m)


def sign(m: Model) -> None:
    """White boards on the lawn, and the red H that drivers look for."""
    with m.at(10.0, 0, 21.0):
        for x in (-1.5, 1.5):
            m.box(FRAME, x - 0.06, x + 0.06, -0.6, 3.2, -0.05, 0.05, skip="b")
        m.box("light-board #e9ebe6", -1.6, 1.6, 1.0, 3.2, -0.05, 0.08)
        if not m.far:
            m.box("painted-metal #b5231f", -1.45, -0.55, 2.2, 3.05, 0.08, 0.1, skip="k")
            m.text("painted-metal #f1efe8", "H", 0.6, -1.0, 2.32, 0.1, 0.02)
            for i, words in enumerate(("MAIN ENTRANCE", "PRIF FYNEDFA", "OUTPATIENTS", "CLEIFION ALLANOL")):
                m.text("painted-metal #1d3f63", words, 0.13 if i > 1 else 0.17, 0.5 if i < 2 else 0, (2.75, 2.4, 1.75, 1.45)[i], 0.08, 0.015)


def solid(m: Model) -> None:
    top = 8 * FLOOR
    m.box("solid", LEFT, RIGHT, FOOT, top + 1, -7, 7)
    m.box("solid", RIGHT, TOWER, FOOT, top + 4.4, -7.6, 8.4)
    m.box("solid", 13, RIGHT, top, top + 2.6, -4, 7.4)
    m.box("solid", LEFT + 2, RIGHT, FOOT, 4.8, 7, 11.05)
    m.box("solid", TOWER, 44, FOOT, 5, -7, 4)
    m.box("solid", TOWER, 45, FOOT, 0.05, 4, 14)
    for x in (32.0, 40.0):
        m.box("solid", x - 3.3, x + 3.3, 3.0, 4.2, 4.7, 13)
        for s in (-3.2, 3.2):
            for d in (1.3, 4.9, 8.4):
                m.box("solid", x + s - 0.09, x + s + 0.09, 0, 3.1, 4 + d - 0.09, 4 + d + 0.09)
    m.box("solid", 34, 56, FOOT, 6 * FLOOR + 1, -23, -7)
    m.box("solid", -40.1, LEFT, FOOT, 3 * FLOOR + 1.2, -5.1, 6.1)
    m.box("solid", 8.4, 11.6, -0.6, 3.2, 20.95, 21.08)


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=447)
