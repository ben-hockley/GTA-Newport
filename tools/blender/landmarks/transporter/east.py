"""The east bank: the long jetty at the end of Stephenson Street, the motor house that stands over it, and the cable chamber."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from banks import KERB, STOP, call_post, chamber, height, landing_road, lamp_post  # noqa: E402
from frame import (  # noqa: E402
    BLUE, DECK, RISE, SKY_BLUE, STEEL, STEEL_DARK, TOWER, WHITE, Model, build_levels, lattice, railing, rail_solid, strut,
)

PROFILE = [(STOP, DECK), (112, DECK), (146, DECK), (150, 0.42), (167, -0.96), (172.6, -1.15)]
"""Distance from the middle of the river, and height of the road. It ends at the last node of Stephenson Street."""
WALKS = 167
CHAMBER = (235.7, 3.0, -1.15)
HOUSE = (113.6, 121.6, -5.4, 5.4)
"""The motor house: x0, x1, z0, z1."""
FLOOR, EAVES = 6.9, 10.3


def far_house(m: Model) -> None:
    x0, x1, z0, z1 = HOUSE
    cx = (x0 + x1) / 2
    for x in (x0 + 0.4, cx, x1 - 0.4):
        for z in (z0 - 0.45, z1 + 0.45):
            m.box(STEEL, x - 0.17, x + 0.17, DECK, FLOOR - 0.6, z - 0.17, z + 0.17, skip="bt")
    m.box(STEEL_DARK, x0 - 1.0, x1 + 1.0, FLOOR - 0.7, FLOOR, z0 - 1.0, z1 + 1.0)
    m.box("painted-metal #5f9fcb", x0, x1, FLOOR, EAVES, z0, z1, skip="bt")
    for x, z, turn, half in ((x0, 0, -90, 4.4), (x1, 0, 90, 4.4), (cx, z0, 180, 3), (cx, z1, 0, 3)):
        with m.at(x, 0, z, turn):
            m.glass("office", -half, half, FLOOR + 1.2, FLOOR + 2.55, 0.05, floor=FLOOR)
    eave = [(x0 - 0.7, z0 - 0.7), (x1 + 0.7, z0 - 0.7), (x1 + 0.7, z1 + 0.7), (x0 - 0.7, z1 + 0.7)]
    m.prism("slate-roof", eave, EAVES, EAVES + 2.5, taper=[(cx - 0.05, z0 + 3.4), (cx + 0.05, z0 + 3.4), (cx + 0.05, z1 - 3.4), (cx - 0.05, z1 - 3.4)], bottom=True)


def house(m: Model) -> None:
    """A long timber cabin on braced steel legs. The winch inside pulls the trolley."""
    x0, x1, z0, z1 = HOUSE
    cx = (x0 + x1) / 2
    legs = (z0 - 0.45, z1 + 0.45)
    for x in (x0 + 0.4, cx, x1 - 0.4):
        for z in legs:
            m.box(STEEL, x - 0.16, x + 0.16, DECK, FLOOR - 0.6, z - 0.16, z + 0.16, skip="bt")
            m.box("concrete-cast", x - 0.4, x + 0.4, DECK, DECK + 0.45, z - 0.4, z + 0.4, skip="b")
        lattice(m, STEEL, (x, FLOOR - 0.95, legs[0]), (x, FLOOR - 0.95, legs[1]), (0, 1, 0), 0.75, 0.2, 10, 0.1)
        for z, s in ((legs[0], 1), (legs[1], -1)):
            strut(m, STEEL, (x, FLOOR - 2.6, z), (x, FLOOR - 0.95, z + s * 1.7), 0.14)
    for z in legs:
        for a, b in ((x0 + 0.4, cx), (cx, x1 - 0.4)):
            strut(m, STEEL, (a, DECK + 3.0, z), (b, FLOOR - 0.8, z), 0.12)
            strut(m, STEEL, (b, DECK + 3.0, z), (a, FLOOR - 0.8, z), 0.12)
        lattice(m, STEEL, (x0, FLOOR - 0.8, z), (x1, FLOOR - 0.8, z), (0, 1, 0), 0.6, 0.18, 8, 0.1)
    # The balcony round the cabin.
    m.box(STEEL_DARK, x0 - 1.0, x1 + 1.0, FLOOR - 0.12, FLOOR, z0 - 1.0, z1 + 1.0)
    y = FLOOR
    railing(m, BLUE, [(x0 - 0.95, y, z0 - 0.95), (x1 + 0.95, y, z0 - 0.95), (x1 + 0.95, y, z1 + 0.95), (x0 - 0.95, y, z1 + 0.95), (x0 - 0.95, y, z0 - 0.95)], 1.05, 1.3, 2)
    # Walls of upright boards, with a band of windows.
    m.box("painted-metal #5f9fcb", x0, x1, FLOOR, EAVES, z0, z1, skip="bt")
    if m.near:
        for x, turn, wide in ((x0, -90, z1 - z0), (x1, 90, z1 - z0)):
            with m.at(x, 0, 0, turn):
                for i in range(int(wide / 0.3)):
                    p = -wide / 2 + 0.3 * i
                    m.box("painted-metal #4b8cba", p - 0.02, p + 0.02, FLOOR, EAVES, 0, 0.03, skip="bt")
        for z, turn in ((z0, 180), (z1, 0)):
            with m.at(cx, 0, z, turn):
                for i in range(int((x1 - x0) / 0.3)):
                    p = -(x1 - x0) / 2 + 0.3 * i
                    m.box("painted-metal #4b8cba", p - 0.02, p + 0.02, FLOOR, EAVES, 0, 0.03, skip="bt")
    for x, z, turn, half, n in ((x0, 0, -90, 4.6, 5), (x1, 0, 90, 4.6, 5), (cx, z0, 180, 3.2, 3), (cx, z1, 0, 3.2, 3)):
        with m.at(x, 0, z, turn):
            w = 2 * half / n
            for i in range(n):
                a = -half + w * i
                m.box(WHITE, a + 0.12, a + w - 0.12, FLOOR + 1.1, FLOOR + 2.65, 0, 0.09)
                m.glass("office", a + 0.22, a + w - 0.22, FLOOR + 1.2, FLOOR + 2.55, 0.095, floor=FLOOR)
                if m.near:
                    m.box(WHITE, a + w / 2 - 0.025, a + w / 2 + 0.025, FLOOR + 1.2, FLOOR + 2.55, 0.09, 0.12)
                    m.box(WHITE, a + 0.2, a + w - 0.2, FLOOR + 2.05, FLOOR + 2.1, 0.09, 0.12)
    # A hipped slate roof with an iron crest.
    e = 0.7
    eave = [(x0 - e, z0 - e), (x1 + e, z0 - e), (x1 + e, z1 + e), (x0 - e, z1 + e)]
    ridge = [(cx - 0.05, z0 + 3.4), (cx + 0.05, z0 + 3.4), (cx + 0.05, z1 - 3.4), (cx - 0.05, z1 - 3.4)]
    m.prism("slate-roof", eave, EAVES, EAVES + 2.5, taper=ridge)
    m.prism(BLUE, eave, EAVES - 0.25, EAVES + 0.02, bottom=True)
    top = EAVES + 2.5
    strut(m, STEEL_DARK, (cx, top + 0.1, z0 + 3.3), (cx, top + 0.1, z1 - 3.3), 0.06)
    if m.near:
        for i in range(17):
            z = z0 + 3.4 + (z1 - z0 - 6.8) * i / 16
            m.prism(STEEL_DARK, [(cx - 0.015, z - 0.1), (cx + 0.015, z - 0.1), (cx + 0.015, z + 0.1), (cx - 0.015, z + 0.1)], top + 0.1, top + 0.42, taper=[(cx - 0.01, z - 0.01), (cx + 0.01, z - 0.01), (cx + 0.01, z + 0.01), (cx - 0.01, z + 0.01)])
    for z in (z0 + 3.3, z1 - 3.3):
        m.turned(STEEL_DARK, [(0.09, top), (0.05, top + 0.4), (0.13, top + 0.55), (0.03, top + 0.75), (0, top + 1.5)], 8 if m.near else 4, cx, z)
    # A steep ladder up, and the ropes to the boom.
    if m.near:
        for z in (z1 + 1.15, z1 + 1.65):
            strut(m, STEEL, (x1 + 0.3, DECK, z), (x1 + 0.3, FLOOR + 1.0, z), 0.06)
        for i in range(20):
            strut(m, STEEL, (x1 + 0.3, DECK + 0.3 + 0.32 * i, z1 + 1.15), (x1 + 0.3, DECK + 0.3 + 0.32 * i, z1 + 1.65), 0.03)
    for z in (-3.5, 3.5):
        m.box("light-lantern", x0 - 0.35, x0 - 0.1, FLOOR - 0.5, FLOOR - 0.3, z - 0.2, z + 0.2)


def closed(m: Model, solid: bool = False) -> None:
    """A locked gate at the second landing of the stair, where the west bank has its link bridge."""
    y, x = DECK + 2 * RISE, TOWER + 4.35
    path = [(x, y, -11.5), (x, y, -14.2)]
    if solid:
        rail_solid(m, path)
    else:
        railing(m, STEEL, path, 1.1, 0.4)


def east(m: Model) -> None:
    landing_road(m, PROFILE, WALKS, -1)
    chamber(m, *CHAMBER)
    for x in (108.0, 126.0, 144.0, 160.0):
        lamp_post(m, x, height(PROFILE, x) + KERB, 5.7)
    lamp_post(m, 135.0, DECK + KERB, -5.7)
    call_post(m, STOP + 1.4, DECK + KERB, -5.3)
    if m.far:
        far_house(m)
        return
    house(m)
    closed(m)


def solid(m: Model) -> None:
    landing_road(m, PROFILE, WALKS, -1, True)
    chamber(m, *CHAMBER, True)
    x0, x1, z0, z1 = HOUSE
    m.box("solid", x0 - 1, x1 + 1, FLOOR - 0.9, FLOOR, z0 - 1, z1 + 1)
    m.box("solid", x0, x1, FLOOR, EAVES + 1, z0, z1, skip="b")
    for x in (x0 + 0.4, (x0 + x1) / 2, x1 - 0.4):
        for z in (z0 - 0.45, z1 + 0.45):
            m.box("solid", x - 0.3, x + 0.3, 0, FLOOR - 0.9, z - 0.3, z + 0.3, skip="bt")
    closed(m, True)


def build(_params: dict) -> None:
    build_levels(east, solid, levels=3, seed=1906)
