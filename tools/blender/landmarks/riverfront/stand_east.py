"""The east stand at Rodney Parade (2011): one bank of seats under a roof that leans out over the pitch, with boxes along the back."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from badges import badge, crest  # noqa: E402
from letters import write  # noqa: E402
from stadium import *  # noqa: E402, F403

FRONT, ROWS, DEEP, RISE = 37.4, 12, 0.74, 0.36
LONG = 104.0
BACK = 50.5
"""The rear wall, towards Corporation Road."""
GAPS = [(z - 0.6, z + 0.6) for z in (-39, -26, -13, 0, 13, 26, 39)]
BASE = 1.0
TOP = BASE + ROWS * RISE
SHELF = FRONT + ROWS * DEEP
EAVE_FRONT, EAVE_BACK = 12.2, 10.4


def roof(x: float) -> float:
    return EAVE_BACK + (EAVE_FRONT - EAVE_BACK) * (BACK - x) / (BACK - 36.0)


def shape(m: Model) -> None:
    h = LONG / 2
    m.box(CONCRETE, FRONT - 0.2, FRONT, FOOT, BASE + 0.05, -h, h, skip="br")
    # The first step is the way along the front.
    tier(m, FRONT, BASE, -1, 0, LONG, 1, DEEP, RISE, seated=False)
    tier(m, FRONT + DEEP, BASE + RISE, -1, 0, LONG, ROWS - 1, DEEP, RISE, GAPS)
    for i in range(6):
        m.box(STEP, FRONT, FRONT + 1.15, -0.2, (BASE + RISE) * (i + 1) / 6, h + 0.35 * (5 - i), h + 0.35 * (6 - i), skip="b")
    if not m.far:
        rail(m, (FRONT + 1.15, 0, h + 2.1), (FRONT + 1.15, BASE + RISE, h), 1.0, 2, 1.0)
    if not m.far:
        for z0, z1 in zip((-h, *(g[1] for g in GAPS)), (*(g[0] for g in GAPS), h)):
            rail(m, (FRONT + 0.05, BASE, z0), (FRONT + 0.05, BASE, z1), 0.95, 2, 2.2)
    # The boxes and the bars behind the last row, all glass, and pale panels above them.
    with m.at(SHELF + 0.6, 0, 0, -90):
        m.box(CONCRETE, -h, h, TOP - 0.3, TOP, -1, 0.7, skip="kb")
        m.box(DARK, -h, h, TOP, TOP + 2.75, -0.3, -0.05, skip="kb")
        count = 26 if not m.far else 8
        for x in spread(count, LONG):
            m.glass("office", x - LONG / count / 2 + 0.12, x + LONG / count / 2 - 0.12, TOP + 0.1, TOP + 2.6, -0.02, TOP)
        m.box(GREY, -h, h, TOP + 2.75, roof(SHELF) - 0.1, -0.3, 0.35, skip="k")
        if not m.far:
            grid(m, STEEL, -h, h, TOP + 2.75, roof(SHELF) - 0.2, 4.0, 1.1, 0.35, 0.03, 0.015)
            write(m, BLACK, "PORT CITY WYVERNS", 0.95, -24, TOP + 3.45, 0.36, 0.05)
            write(m, BLACK, "PORT CITY TOWN", 0.95, 24, TOP + 3.45, 0.36, 0.05)
            crest(m, 0, TOP + 3.95, 0.4, 2.0)
    # The roof, on beams that reach out from the rear wall.
    plan = [(36.0, -h - 1.2), (BACK + 0.4, -h - 1.2), (BACK + 0.4, h + 1.2), (36.0, h + 1.2)]
    slab(m, GREY, plan, [roof(x) for x, _ in plan], 0.22)
    m.box(RAIL, 35.85, 36.05, roof(36) - 0.15, roof(36) + 0.42, -h - 1.2, h + 1.2)
    beams = 14 if not m.far else 0
    for i in range(beams):
        z = -h + LONG * i / (beams - 1)
        z = min(h - 0.2, max(-h + 0.2, z))
        m.bar(STEEL, (SHELF + 0.4, roof(SHELF) - 1.35, z), (36.4, roof(36.4) - 0.16, z), 0.2, 0.34, caps=False)
        m.bar(STEEL, (SHELF + 0.4, roof(SHELF) - 0.2, z), (36.4, roof(36.4) - 0.12, z), 0.18, 0.24, caps=False)
    if m.near:
        for x in (38.5, 41.5, 44.5):
            m.box(STEEL, x - 0.06, x + 0.06, roof(x) - 0.14, roof(x), -h, h, skip="t")
    if not m.far:
        for z in (-42, -28, -14, 0, 14, 28, 42):
            m.box("light-sign #fff1d6", 42.0, 42.3, roof(42) - 0.24, roof(42) - 0.18, z - 0.7, z + 0.7, skip="t")
    # The gantry for the cameras.
    m.box(BLACK, 43.6, 46.4, 8.4, 8.6, -7, 7)
    if not m.far:
        rail(m, (43.6, 8.6, -7), (43.6, 8.6, 7), 1.0, 2, 1.8, BLACK)
        for z in (-6.8, 0, 6.8):
            m.box(BLACK, 43.6, 43.72, 8.6, roof(43.7), z - 0.06, z + 0.06)
    # Ends and the rear.
    for z, turn in ((-h - 0.05, 180), (h + 0.05, 0)):
        with m.at((SHELF + BACK) / 2, 0, z, turn):
            w = (BACK - SHELF) / 2
            m.box(GREY, -w, w, FOOT, EAVE_BACK, -0.3, 0.05, skip="kb")
            m.box(DARK, -0.7, 0.7, FOOT + 0.8, 2.6, 0.03, 0.09, skip="kb")
        points = [(FRONT + 1.15, FOOT, z), (SHELF, FOOT, z), (SHELF, TOP + 1.0, z), (FRONT + 1.15, BASE + 1.4, z)]
        m.add(CONCRETE, points, [(0, 1, 2, 3), (3, 2, 1, 0)])
        # A sheet of glass keeps the wind out.
        glass = [(FRONT + 1.15, BASE + 1.4, z), (SHELF, TOP + 1.0, z), (SHELF, roof(SHELF), z), (FRONT + 1.15, roof(FRONT + 1.15), z)]
        m.add("glass-clear", glass, [(0, 1, 2, 3), (3, 2, 1, 0)])
    with m.at(BACK, 0, 0, 90):
        m.box(BRICK, -h, h, FOOT, 2.6, -0.3, 0.1, skip="kb")
        m.box(GREY, -h, h, 2.6, EAVE_BACK, -0.3, 0.05, skip="kb")
        if not m.far:
            grid(m, STEEL, -h, h, 2.6, EAVE_BACK, 5.2, 1.3, 0.05, 0.04, 0.02)
            for x in spread(9, LONG):
                m.box(AMBER, x - 1.3, x + 1.3, FOOT, 2.35, 0.08, 0.16, skip="kb")
                m.box(DARK, x - 1.05, x + 1.05, FOOT, 2.1, 0.14, 0.19, skip="kb")
                m.glass("office", x - 2.4, x + 2.4, 4.6, 6.0, 0.08, 4)
            m.box("painted-metal #17181b", -13.5, 13.5, 6.3, 9.7, 0.02, 0.12, skip="k")
            write(m, "painted-metal #f1efe8", "ROWDY PARADE", 1.7, 0, 7.15, 0.12, 0.08)
            crest(m, -17.4, 8.0, 0.12, 3.6)
            badge(m, 17.4, 8.0, 0.12, 3.5)
    for z in (-39, -13, 13, 39):
        floodlight(m, 44.5, roof(44.5) + 0.2, z, 5.4, -1)


def solid(m: Model) -> None:
    h = LONG / 2
    m.box("solid", FRONT - 0.2, FRONT, FOOT, BASE + 0.5, -h, h, skip="b")
    m.add("solid", [(FRONT, BASE + 0.1, -h), (FRONT, BASE + 0.1, h), (SHELF, TOP + 0.05, h), (SHELF, TOP + 0.05, -h)], [(0, 1, 2, 3)])
    m.box("solid", SHELF + 0.5, BACK, FOOT, EAVE_BACK, -h, h, skip="b")
    plan = [(36.0, -h - 1.2), (BACK + 0.4, -h - 1.2), (BACK + 0.4, h + 1.2), (36.0, h + 1.2)]
    slab(m, "solid", plan, [roof(x) for x, _ in plan], 0.22)
    for z in (-h - 0.15, h - 0.05):
        x = FRONT if z < 0 else FRONT + 1.15
        m.prism("solid", [(x, z), (SHELF + 0.6, z), (SHELF + 0.6, z + 0.2), (x, z + 0.2)], FOOT, [BASE + 1.4, TOP + 1, TOP + 1, BASE + 1.4])
    m.add("solid", [(FRONT, 0, h + 2.1), (FRONT + 1.15, 0, h + 2.1), (FRONT + 1.15, BASE + 0.45, h), (FRONT, BASE + 0.45, h)], [(0, 1, 2, 3)])


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=48)
