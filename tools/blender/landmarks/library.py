"""The museum and library on John Frost Square (1960s): a dark ribbed box that hangs over a brick ground floor, with
a glazed stair hall at the front and a cast relief above its doors.

y 0 is the pavement at the doors, and z 0 the front of the ribbed box. The relief is a new design: the river, its
bridges and the docks, in blocks.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from parts import Model, build_levels, rect  # noqa: E402

BRICK = "brown-brick #5f4a3d"
RIB = "concrete-cast #6b5d4e"
DEEP = "concrete-cast #463d34"
BRONZE = "painted-metal #6a4a2c"
RELIEF = "concrete-cast #a08a6c"
FRAME = "painted-metal #1d1b19"
SOFFIT = "render #b5ab98"
TILE = "painted-metal #7a6a58"
SIGN = "light-sign"
TUBE = "light-tube"

HALF = 15.0
BACK = -14.0
FLOOR, TOP = 4.3, 10.4
TOWER = 5.6
"""Half the width of the stair hall."""
OUT = 3.4
CROWN = 11.6


def ribs(m: Model, x0: float, x1: float, y0: float, y1: float, windows=()) -> None:
    """Upright ribs over a dark wall. `windows` are slots at the foot of it."""
    m.panel(DEEP, rect(x0, x1, y0, y1))
    if m.far:
        count = round((x1 - x0) / 1.4)
        for i in range(count):
            x = x0 + (x1 - x0) * (i + 0.5) / count
            m.box(RIB, x - 0.4, x + 0.4, y0, y1, 0, 0.14, skip="kbt")
    else:
        count = round((x1 - x0) / 0.36)
        step = (x1 - x0) / count
        for i in range(count):
            x = x0 + step * (i + 0.5)
            low = y0
            if any(a - 0.1 < x < b + 0.1 for a, b in windows):
                low = y0 + 1.75
            m.prism(RIB, [(x - 0.13, 0), (x + 0.13, 0), (x + 0.075, 0.18), (x - 0.075, 0.18)], low, y1, bottom=True)
    for a, b in windows:
        m.glass("office", a, b, y0 + 0.45, y0 + 1.6, 0.03, y0 - 0.4)
        if not m.far:
            # A slanting hood over each slot.
            m.add(RIB, [(a - 0.1, y0 + 1.75, 0), (b + 0.1, y0 + 1.75, 0), (b + 0.1, y0 + 1.5, 0.6), (a - 0.1, y0 + 1.5, 0.6), (a - 0.1, y0 + 1.6, 0), (b + 0.1, y0 + 1.6, 0)], [(3, 2, 1, 0), (4, 5, 2, 3), (0, 4, 3), (1, 2, 5)])
            for x in (a, (a + b) / 2, b):
                m.box(FRAME, x - 0.03, x + 0.03, y0 + 0.45, y0 + 1.6, 0, 0.08, skip="kbt")
    m.box(RIB, x0, x1, y1 - 0.25, y1 + 0.12, -0.3, 0.24, skip="b")
    m.box(RIB, x0, x1, y0 - 0.12, y0 + 0.12, -0.3, 0.22, skip="k")


def ground(m: Model, x0: float, x1: float) -> None:
    """Brick piers with a window between each pair, set back under the box."""
    count = max(1, round((x1 - x0) / 2.4))
    step = (x1 - x0) / count
    m.panel(BRICK, rect(x0, x1, -0.9, FLOOR), [] if m.far else [rect(x0 + step * i + 0.55, x0 + step * (i + 1) - 0.55, 1.0, 3.0) for i in range(count)], 0, -0.3, reveal=BRICK, inside="", rim=False)
    for i in range(count):
        a, b = x0 + step * i + 0.55, x0 + step * (i + 1) - 0.55
        m.glass("office", a, b, 1.0, 3.0, 0.02 if m.far else -0.22, 0)
        if m.far:
            continue
        m.box(FRAME, (a + b) / 2 - 0.03, (a + b) / 2 + 0.03, 1.0, 3.0, -0.22, -0.12, skip="kbt")
        m.box(RIB, a - 0.05, b + 0.05, 0.86, 1.0, -0.2, 0.08, skip="k")
        m.box(RIB, a - 0.05, b + 0.05, 3.0, 3.25, -0.2, 0.05, skip="k")
        m.box(BRICK, x0 + step * i - 0.18, x0 + step * i + 0.18, -0.9, FLOOR, 0, 0.22, skip="kbt")


def relief(m: Model, x0: float, x1: float, y0: float, y1: float) -> None:
    """A tall panel of cast stone. From the bottom: the tide, an arched bridge, warehouses, and the two towers and the
    boom of a transporter bridge."""
    m.box(RELIEF, x0, x1, y0, y1, -0.2, 0.12, skip="k")
    if m.far:
        return
    wide, cx = x1 - x0, (x0 + x1) / 2
    r = m.random
    # The tide, in long waves.
    for k in range(6 if m.near else 3):
        y = y0 + 0.2 + k * 0.2
        points = [(x0 + 0.12 + (wide - 0.24) * i / 12, y + 0.07 * math.sin(i * 1.4 + k), 0.13 + 0.05 * (k % 2)) for i in range(13)]
        m.rod(RELIEF, points, 0.06, 5)
    # Three arches of a bridge.
    base = y0 + 1.55
    for i in range(3):
        c = x0 + wide * (i + 0.5) / 3
        radius = wide / 6 - 0.12
        m.rod(RELIEF, [(c + radius * math.cos(math.pi * q / 8), base + radius * 0.9 * math.sin(math.pi * q / 8), 0.18) for q in range(9)], 0.07, 5, up=(0, 0, 1))
    m.box(RELIEF, x0 + 0.05, x1 - 0.05, base + wide / 6, base + wide / 6 + 0.16, 0.1, 0.34, skip="k")
    # Roofs and quays, tumbling over each other.
    for i in range(34 if m.near else 12):
        x, y = r.uniform(x0 + 0.3, x1 - 0.3), r.uniform(base + 0.9, y1 - 2.4)
        w, h, d = r.uniform(0.14, 0.42), r.uniform(0.16, 0.6), r.uniform(0.16, 0.42)
        if i % 3 == 0:
            m.panel(RELIEF, [(x - w / 2, y - h / 2), (x + w / 2, y - h / 2), (x + w / 2, y + h / 4), (x, y + h / 2), (x - w / 2, y + h / 4)], [], d, 0.1)
        else:
            m.box(RELIEF, max(x0, x - w / 2), min(x1, x + w / 2), y - h / 2, y + h / 2, 0.1, d, skip="k")
    # The towers and the boom, with the cables that hold them.
    low, high = y1 - 2.9, y1 - 0.35
    for side in (-1, 1):
        x = cx + side * wide * 0.27
        for dx in (-0.12, 0.12):
            m.bar(BRONZE, (x + dx * 2, low, 0.4), (x + dx * 0.4, high, 0.4), 0.07)
        for k in range(5):
            y = low + 0.3 + k * 0.45
            m.bar(BRONZE, (x - 0.22 + k * 0.035, y, 0.4), (x + 0.22 - k * 0.035, y + 0.3, 0.4), 0.04)
        m.bar(BRONZE, (x, high, 0.4), (cx + side * wide * 0.48, high - 1.6, 0.36), 0.04)
        m.bar(BRONZE, (x, high, 0.4), (cx, high - 0.85, 0.4), 0.04)
    m.box(BRONZE, x0 + 0.1, x1 - 0.1, high - 1.0, high - 0.86, 0.34, 0.48)
    m.box(BRONZE, cx - 0.32, cx + 0.32, low + 0.1, low + 0.3, 0.34, 0.52)
    for dx in (-0.26, 0.26):
        m.bar(BRONZE, (cx + dx, low + 0.3, 0.42), (cx + dx * 0.4, high - 1.0, 0.42), 0.02)


def hall(m: Model) -> None:
    """The stair hall that stands forward, with glass below and ribs above."""
    x0, x1 = -TOWER, TOWER
    split = 1.6
    with m.at(0, 0, OUT):
        for a, b in ((x0, split), (split + 2.9, x1)):
            ribs(m, a, b, FLOOR + 0.35, CROWN)
        relief(m, split, split + 2.9, FLOOR - 0.1, CROWN + 0.35)
        # Glass from side to side, and three pairs of doors.
        m.glass("office", x0 + 0.3, x1 - 0.3, 0.15, FLOOR - 0.1, -1.3, 0)
        m.box(SOFFIT, x0, x1, FLOOR - 0.12, FLOOR + 0.35, -1.5, 0.05, skip="k")
        m.box(RIB, x0, x1, FLOOR + 0.05, FLOOR + 0.36, 0.0, 0.24, skip="k")
        if not m.far:
            for i in range(10):
                x = x0 + 0.3 + (2 * TOWER - 0.6) * i / 9
                m.box(FRAME, x - 0.04, x + 0.04, 0, FLOOR - 0.1, -1.34, -1.2, skip="bt")
            m.box(FRAME, x0 + 0.3, x1 - 0.3, 2.35, 2.45, -1.34, -1.2)
            m.box(FRAME, x0 + 0.3, x1 - 0.3, 0.0, 0.15, -1.34, -1.2)
            for i in range(5):
                x = x0 + 1.2 + i * 2.2
                m.box(TUBE, x - 0.45, x + 0.45, FLOOR - 0.16, FLOOR - 0.12, -0.75, -0.6, skip="t")
            m.text(SIGN, "AMGUEDDFA  ·  LLYFRGELL", 0.3, -1.9, FLOOR + 0.02 + 0.03, 0.24, 0.03)
        for x in (x0 + 0.22, x1 - 0.22, split - 0.02):
            m.box(RIB, x - 0.22, x + 0.22, -0.9, FLOOR, -0.45, 0.0, skip="bt")
    for x, turn in ((x0, -90), (x1, 90)):
        with m.at(x, 0, OUT / 2, turn):
            half = OUT / 2
            ribs(m, -half, half, FLOOR + 0.35, CROWN)
            m.glass("office", *((-half + 0.2, half - 1.3) if turn < 0 else (-half + 1.3, half - 0.2)), 0.15, FLOOR - 0.1, 0.0, 0)
    m.box("roofing-felt", x0, x1, CROWN - 0.2, CROWN, BACK * 0.4, OUT - 0.1, skip="bf")
    m.box(RIB, x0, x1, TOP, CROWN, BACK * 0.4, 0, skip="bft")
    m.box("paving-slabs", x0, x1, -0.1, 0.0, -0.8, OUT, skip="bk")


def library(m: Model) -> None:
    # The ribbed box.
    slots = [(a, a + 1.5) for a in (-13.6, -10.7, -7.8, 6.6, 9.4, 12.2)]
    for x0, x1 in ((-HALF, -TOWER), (TOWER, HALF)):
        ribs(m, x0, x1, FLOOR, TOP, [w for w in slots if x0 < w[0] and w[1] < x1])
        with m.at(0, 0, -1.1):
            ground(m, x0, x1)
        m.box(SOFFIT, x0, x1, FLOOR - 0.12, FLOOR - 0.1, -1.1, 0, skip="tfklr")
    for x, turn in ((-HALF, -90), (HALF, 90)):
        with m.at(x, 0, BACK / 2, turn):
            half = -BACK / 2
            ribs(m, -half, half, FLOOR, TOP, [(-4.8, -3.3), (-1.0, 0.5), (3.0, 4.5)])
        with m.at(x - (0.9 if x > 0 else -0.9), 0, BACK / 2 - 0.55, turn):
            half = -BACK / 2 - 0.55
            ground(m, -half, half)
        m.box(SOFFIT, *sorted((x, x - (0.9 if x > 0 else -0.9))), FLOOR - 0.12, FLOOR - 0.1, BACK, 0, skip="tfklr")
    with m.at(0, 0, BACK, 180):
        ribs(m, -HALF, HALF, FLOOR, TOP)
        m.panel(BRICK, rect(-HALF, HALF, -0.9, FLOOR))
        m.box(FRAME, -3, 3, -0.2, 3.0, 0, 0.04, skip="kb")
    m.box("roofing-felt", -HALF, HALF, TOP - 0.3, TOP - 0.1, BACK, 0, skip="bfklr")
    if not m.far:
        for x, z, w in ((-9.5, -7, 2.4), (9.2, -9, 3.2)):
            m.box("concrete-cast", x - w / 2, x + w / 2, TOP - 0.2, TOP + 1.3, z - 1.2, z + 1.2, skip="b")
    hall(m)
    if not m.far:
        m.box(TILE, -HALF, HALF, -0.9, 0.35, -1.12, -1.02, skip="kb")


def solid(m: Model) -> None:
    m.box("solid", -HALF + 0.9, HALF - 0.9, -0.9, FLOOR, BACK, -1.0, skip="b")
    m.box("solid", -HALF, HALF, FLOOR - 0.12, TOP, BACK, 0.18)
    m.box("solid", -TOWER, TOWER, FLOOR - 0.12, CROWN, -2, OUT + 0.24)
    m.box("solid", -TOWER, TOWER, -0.9, FLOOR, -2, OUT - 1.25, skip="b")
    for x in (-TOWER + 0.22, TOWER - 0.22, 1.58):
        m.box("solid", x - 0.22, x + 0.22, -0.9, FLOOR, OUT - 0.45, OUT, skip="b")


def build(_params: dict) -> None:
    build_levels(library, solid, seed=68)
