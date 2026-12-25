"""The Roman museum at Caerleon (1850): a Greek temple front of Bath stone with a plain modern hall behind it.

The front looks along +z and y 0 is the pavement. Sizes are in docs/reference/north.md.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from parts import Model, build_levels, rect  # noqa: E402

STONE = "bath-stone #b9a988"
WALL = "render #ad9a77"
MODERN = "render-rough #a89a7e"
ROOF = "painted-metal #5b6166"
DOOR = "timber-painted #a8662f"
FRAME = "painted-metal #2c3a40"
WHITE = "painted-metal #d8d6cc"
RUBBLE = "rubble-stone #83776a"
PAVING = "paving-slabs"
DARK = "painted-metal #24282b"

HALF = 5.4
FLOOR = 0.62
TOP = 5.9
"""Top of the columns."""
PORCH = 3.6
DEPTH = 15.0


def column(m: Model, x: float, z: float) -> None:
    sides = 8 if m.far else 20
    if m.far:
        m.turned(STONE, [(0.52, FLOOR), (0.4, TOP - 0.45), (0.62, TOP - 0.2)], sides, x, z)
    else:
        # The lower part is plain and the upper part fluted, as on the real ones.
        m.turned(STONE, [(0.55, FLOOR), (0.53, FLOOR + 1.6)], sides, x, z)
        flutes = 40 if m.near else 20
        rows = [(0.53, FLOOR + 1.6), (0.47, FLOOR + 3.4), (0.41, TOP - 0.62)]
        points = [(x + r * (1 if i % 2 else 0.93 if m.near else 1) * math.cos(math.tau * i / flutes), y, z - r * (1 if i % 2 else 0.93 if m.near else 1) * math.sin(math.tau * i / flutes)) for r, y in rows for i in range(flutes)]
        m.add(STONE, points, [(k * flutes + i, k * flutes + (i + 1) % flutes, (k + 1) * flutes + (i + 1) % flutes, (k + 1) * flutes + i) for k in range(2) for i in range(flutes)])
        m.turned(STONE, [(0.41, TOP - 0.62), (0.44, TOP - 0.55), (0.42, TOP - 0.5), (0.64, TOP - 0.24), (0.64, TOP - 0.2)], sides, x, z)
    m.box(STONE, x - 0.68, x + 0.68, TOP - 0.2, TOP, z - 0.68, z + 0.68)


def temple(m: Model) -> None:
    for i in range(3):
        m.box(PAVING if i == 2 else STONE, -HALF - 0.9 + i * 0.35, HALF + 0.9 - i * 0.35, -1.2 if i == 0 else 0, 0.2 * (i + 1) + (0.02 if i == 2 else 0), -PORCH - 1, 1.1 - i * 0.35, skip="bk")
    for x in (-HALF + 0.75, -HALF / 3 + 0.25, HALF / 3 - 0.25, HALF - 0.75):
        column(m, x, -0.25)
    for x in (-HALF + 0.75, HALF - 0.75):
        m.box(STONE, x - 0.45, x + 0.45, FLOOR, TOP, -PORCH - 0.2, -PORCH + 0.25, skip="bk")
    # Beam, frieze and cornice all round.
    back = -DEPTH
    m.box(STONE, -HALF, HALF, TOP, TOP + 0.62, back, 0.35, skip="k")
    m.box(STONE, -HALF - 0.05, HALF + 0.05, TOP + 0.62, TOP + 0.72, back, 0.4, skip="k")
    m.box(STONE, -HALF, HALF, TOP + 0.72, TOP + 1.42, back, 0.35, skip="kb")
    m.box(STONE, -HALF - 0.5, HALF + 0.5, TOP + 1.42, TOP + 1.7, back, 0.85, skip="k")
    if not m.far:
        for i in range(7):
            x = -HALF + 0.3 + (2 * HALF - 0.6) * i / 6
            for dx in (-0.2, 0, 0.2) if m.near else (0,):
                w = 0.075 if m.near else 0.27
                m.box(STONE, x + dx - w, x + dx + w, TOP + 0.74, TOP + 1.4, 0.35, 0.42, skip="kbt")
            m.box(STONE, x - 0.27, x + 0.27, TOP + 0.52, TOP + 0.62, 0.35, 0.41, skip="kt")
            m.box(STONE, x - 0.27, x + 0.27, TOP + 1.38, TOP + 1.42, 0.4, 0.82, skip="kt")
        for s, turn in ((-1, -90), (1, 90)):
            with m.at(s * HALF, 0, 0, turn):
                for i in range(9):
                    x = s * (0.05 + i * 1.55)
                    m.box(STONE, x - 0.27, x + 0.27, TOP + 0.74, TOP + 1.4, 0, 0.06, skip="kbt")
    ridge = TOP + 1.7 + 1.75
    m.panel(STONE, [(-HALF - 0.55, TOP + 1.7), (HALF + 0.55, TOP + 1.7), (0, ridge + 0.08)], [], 0.35)
    for s in (-1, 1):
        a, b = (s * (HALF + 0.55), TOP + 1.7), (0, ridge + 0.14)
        order = (0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)
        # The slope's thick edge at the front, then the roof itself.
        m.add(STONE, [(a[0], a[1], 0.9), (a[0], a[1] + 0.26, 0.9), (0, b[1] + 0.24, 0.9), (0, b[1] - 0.06, 0.9)], [order])
        m.add(STONE, [(a[0], a[1], 0.9), (0, b[1] - 0.06, 0.9), (0, b[1] - 0.06, 0.35), (a[0], a[1], 0.35)], [order])
        m.add(STONE, [(a[0], a[1], 0.9), (a[0], a[1], back), (a[0], a[1] + 0.26, back), (a[0], a[1] + 0.26, 0.9)], [order[::-1]])
        m.add(ROOF, [(a[0], a[1] + 0.26, 0.9), (a[0], a[1] + 0.26, back), (0, b[1] + 0.24, back), (0, b[1] + 0.24, 0.9)], [order])
    # The wall behind the columns, with tall doors.
    with m.at(0, 0, -PORCH):
        door = rect(-1.15, 1.15, FLOOR, 4.6)
        m.panel(WALL, rect(-HALF + 0.2, HALF - 0.2, 0, TOP), [] if m.far else [door], 0, -0.3, inside="", rim=False)
        m.box(DOOR, -1.15, 1.15, FLOOR, 4.6, -0.3, 0.02 if m.far else -0.18, skip="kb")
        if not m.far:
            m.frame(STONE, door, 0.26, -0.02, 0.1, sill=False)
            m.box(STONE, -1.6, 1.6, 4.86, 5.05, 0, 0.3, skip="k")
            m.box(DARK, -0.02, 0.02, FLOOR, 4.6, -0.19, -0.17, skip="k")
            if m.near:
                for x in (-0.62, 0.62):
                    for y0, y1 in ((0.95, 1.9), (2.1, 3.1), (3.3, 4.3)):
                        m.box("timber-painted #98592a", x - 0.36, x + 0.36, y0, y1, -0.18, -0.145, skip="k", chamfer=0.02)
            m.box(DARK, 2.2, 3.0, 1.9, 2.9, 0, 0.05, skip="k")
    m.box(WALL, -HALF + 0.3, HALF - 0.3, TOP - 0.02, TOP, -PORCH, 0.2, skip="tklrf")
    long = DEPTH - PORCH
    for s, turn in ((-1, -90), (1, 90)):
        with m.at(s * (HALF - 0.2), 0, -PORCH - long / 2, turn):
            m.panel(WALL, rect(-long / 2, long / 2, -2.6, TOP))
            if not m.far:
                m.box(WHITE, 1.0, 1.14, 0, TOP, 0, 0.12, skip="kbt")
                m.box(STONE, -long / 2, long / 2, -2.6, 0.7, 0, 0.1, skip="k")


def hall(m: Model) -> None:
    """The museum itself, added later: a plain block, and a glass corridor in front of it."""
    m.box(MODERN, -HALF + 1, 17.0, -2.6, 6.4, -DEPTH - 13, -DEPTH, skip="b")
    m.box(MODERN, 1.0, 11.0, 6.4, 8.8, -DEPTH - 10, -DEPTH - 1, skip="b")
    m.box(ROOF, -HALF + 0.9, 17.1, 6.4, 6.55, -DEPTH - 13.1, -DEPTH + 0.1, skip="b")
    m.box(ROOF, 0.9, 11.1, 8.8, 8.95, -DEPTH - 10.1, -DEPTH - 0.9, skip="b")
    # The corridor beside the temple.
    x0, x1, z0, z1 = HALF - 0.2, 14.5, -DEPTH, -7.0
    with m.at(0, 0, z1):
        m.glass("office", x0, x1, 0.15, 4.4, 0, 0)
        m.box(MODERN, x0, x1, 4.4, 5.2, -0.3, 0.12, skip="k")
        if not m.far:
            for i in range(7):
                x = x0 + 0.05 + (x1 - x0 - 0.1) * i / 6
                m.box(FRAME, x - 0.05, x + 0.05, 0, 4.4, -0.05, 0.08, skip="kbt")
            m.box(FRAME, x0, x1, 2.4, 2.5, -0.05, 0.08, skip="klr")
            m.text(DARK, "AMGUEDDFA · MUSEUM", 0.42, (x0 + x1) / 2, 4.58, 0.12, 0.04)
        m.box(FRAME, x0, x1, -2.6, 0.15, -0.1, 0.05, skip="k")
    with m.at(x1, 0, (z0 + z1) / 2, 90):
        half = (z1 - z0) / 2
        m.glass("office", -half, half, 0.15, 4.4, 0, 0)
        m.box(MODERN, -half, half, 4.4, 5.2, -0.3, 0.12, skip="k")
        m.box(FRAME, -half, half, -2.6, 0.15, -0.1, 0.05, skip="k")
        if not m.far:
            for i in range(6):
                x = -half + 2 * half * i / 5
                m.box(FRAME, x - 0.05, x + 0.05, 0, 4.4, -0.05, 0.08, skip="kbt")
    m.box("glass-roof", x0, x1, 5.2, 5.26, z0, z1, skip="b")


def forecourt(m: Model) -> None:
    """Paving with a low stone wall, two pillars and a board."""
    m.box(PAVING, -HALF - 2, 15.5, -1.0, 0.05, -7, 3.2, skip="bk")
    for a, b in ((-HALF - 2, -3.2), (3.2, 15.5)):
        m.box(RUBBLE, a, b, -1.0, 0.75, 2.8, 3.2, skip="b")
        m.box(STONE, a - 0.05, b + 0.05, 0.75, 0.87, 2.74, 3.26)
    for x in (-3.2, 3.2):
        m.box(RUBBLE, x - 0.35, x + 0.35, -1.0, 1.3, 2.65, 3.35, skip="b")
        m.panel(STONE, [(x - 0.42, 1.3), (x + 0.42, 1.3), (x, 1.62)], [], 3.42, 2.58)
    if m.far:
        return
    with m.at(7.5, 0, 1.6, 0):
        for x in (-0.9, 0.9):
            m.box(FRAME, x - 0.05, x + 0.05, 0, 1.75, -0.05, 0.05, skip="b")
        m.box("painted-metal #7d2f2a", -1.05, 1.05, 0.7, 1.8, 0.05, 0.1)
        m.text(WHITE, "RHUFEINIAID", 0.2, 0, 1.44, 0.1, 0.01)
        m.text(WHITE, "THE ROMANS IN WALES", 0.11, 0, 1.22, 0.1, 0.01)
        if m.near:
            m.text(WHITE, "MYNEDIAD AM DDIM · FREE ENTRY", 0.08, 0, 0.9, 0.1, 0.01)


def museum(m: Model) -> None:
    temple(m)
    hall(m)
    forecourt(m)


def solid(m: Model) -> None:
    for i in range(3):
        m.box("solid", -HALF - 0.9 + i * 0.35, HALF + 0.9 - i * 0.35, -1.2, 0.2 * (i + 1) + (0.02 if i == 2 else 0), -PORCH - 1, 1.1 - i * 0.35, skip="b")
    for x in (-HALF + 0.75, -HALF / 3 + 0.25, HALF / 3 - 0.25, HALF - 0.75):
        m.box("solid", x - 0.45, x + 0.45, FLOOR, TOP, -0.7, 0.2, skip="b")
    m.box("solid", -HALF, HALF, TOP, TOP + 1.7, -DEPTH, 0.8)
    m.panel("solid", [(-HALF - 0.5, TOP + 1.7), (HALF + 0.5, TOP + 1.7), (0, TOP + 3.7)], [], 0.8, -DEPTH)
    m.box("solid", -HALF + 0.2, HALF - 0.2, -1.2, TOP, -DEPTH, -PORCH, skip="b")
    m.box("solid", -HALF + 1, 17.0, -1.2, 6.5, -DEPTH - 13, -DEPTH, skip="b")
    m.box("solid", 1.0, 11.0, 6.4, 8.9, -DEPTH - 10, -DEPTH - 1, skip="b")
    m.box("solid", HALF - 0.2, 14.5, -1.0, 5.25, -DEPTH, -7, skip="b")
    m.box("solid", -HALF - 2, 15.5, -1.0, 0.05, -7, 3.2, skip="b")
    for a, b in ((-HALF - 2, -2.9), (2.9, 15.5)):
        m.box("solid", a, b, -1.0, 0.87, 2.7, 3.3, skip="b")
    m.box("solid", 6.4, 8.6, 0, 1.8, 1.5, 1.7, skip="b")


def build(_params: dict) -> None:
    build_levels(museum, solid, seed=1850)
