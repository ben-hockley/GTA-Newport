"""The club shop of Rowdy Parade, on the road just past the memorial gates.

The street side looks towards +z. y 0 is the pavement at its door, and z 0 the front of the glass.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from badges import badge, crest, flag  # noqa: E402
from common import Model, build_levels  # noqa: E402

# isort: split
from boutique import case, door, dummy, pile  # noqa: E402
from letters import write  # noqa: E402

AMBER = "painted-metal #e09a1a"
BLACK = "painted-metal #18181b"
CHALK = "painted-metal #dcdad2"
BRICK = "brown-brick #35322f"
SIGN = "light-sign #ffb52e"
PALE = "light-sign #f3efe2"
HALF, DEEP, HIGH, FOOT = 6.6, 7.0, 4.7, -1.4
HEAD = 2.95
"""The top of the glass."""


def shape(m: Model) -> None:
    # Black brick all round, with a band of amber under the roof.
    for x0, x1 in ((-HALF, -6.0), (6.0, HALF)):
        m.box(BRICK, x0, x1, FOOT, HEAD, -DEEP, 0.12, skip="b")
    m.box(BRICK, -6.0, 6.0, FOOT, HEAD, -DEEP, -0.9, skip="bf")
    m.box(BRICK, -6.0, -1.15, FOOT, 0.35, -0.9, 0.05, skip="bk")
    m.box(BRICK, 1.15, 6.0, FOOT, 0.35, -0.9, 0.05, skip="bk")
    m.box("concrete-cast #77756f", -1.15, 1.15, FOOT, 0.03, -0.9, 0.05, skip="bk")
    m.box(BLACK, -HALF, HALF, HEAD, HIGH, -DEEP, 0.12, skip="t")
    m.prism("roofing-felt", [(-HALF, -DEEP), (HALF, -DEEP), (HALF, 0.1), (-HALF, 0.1)], HIGH - 0.4, HIGH - 0.3)
    for z0, z1 in ((0.0, 0.2), (-DEEP - 0.08, -DEEP + 0.1)):
        m.box(AMBER, -HALF - 0.08, HALF + 0.08, HIGH - 0.02, HIGH + 0.16, z0, z1)
    for s in (-1, 1):
        m.box(AMBER, *sorted((s * (HALF - 0.12), s * (HALF + 0.08))), HIGH - 0.02, HIGH + 0.16, -DEEP, 0)
        # The clubs' stripes along both sides.
        with m.at(s * HALF, 0, -DEEP / 2, s * 90):
            for i in range(5):
                x = -DEEP / 2 + 0.7 + i * 1.4
                m.box(AMBER, x - 0.35, x + 0.35, 0.35 if i % 2 else 0.35, HEAD, 0, 0.03, skip="k")
            if not m.far:
                write(m, SIGN, "ROWDY PARADE", 0.62, 0, 3.5, 0, 0.03, room=6.2)

    # The board over the street, with a crest at each end.
    m.box(AMBER, -HALF - 0.02, HALF + 0.02, HEAD, HEAD + 0.12, 0.1, 0.24, skip="k")
    crest(m, -5.35, 3.9, 0.25, 2.15)
    badge(m, 5.35, 3.9, 0.25, 2.0)
    if not m.far:
        write(m, SIGN, "ROWDY PARADE", 0.66, 0, 3.86, 0.12, 0.06, room=7.6)
        write(m, PALE, "CLUB SHOP  ·  SIOP Y CLWB", 0.3, 0, 3.32, 0.12, 0.04, room=7.4)
    flag(m, HALF - 0.5, -0.6, HIGH - 0.4, 4.6)

    # Two windows, rugby on the left and football on the right.
    case(m, -6.0, -1.15, 0.4, HEAD, -0.85, 0, AMBER, BLACK, BLACK, 3)
    case(m, 1.15, 6.0, 0.4, HEAD, -0.85, 0, BLACK, AMBER, BLACK, 3)
    door(m, -1.15, 1.15, 0.05, HEAD, -0.35, AMBER)
    if m.far:
        return
    for x, y, turn, top, trim in ((-5.1, 0.4, 14, (AMBER, BLACK), BLACK), (-3.55, 0.6, 0, (CHALK, AMBER), BLACK), (-2.05, 0.4, -14, (AMBER, BLACK), BLACK)):
        dummy(m, x, y, -0.45, top, BLACK, BLACK, turn, trim=trim, cap=BLACK if y > 0.5 else "")
        with m.at(x, y, -0.45, turn):
            crest(m, 0.07, 1.33, 0.131, 0.13)
    for x, y, turn, top, trim in ((2.05, 0.4, 14, AMBER, BLACK), (3.55, 0.6, 0, CHALK, BLACK), (5.1, 0.4, -14, AMBER, BLACK)):
        dummy(m, x, y, -0.45, top, BLACK, CHALK, turn, trim=trim, cap=CHALK if y > 0.5 else "")
        with m.at(x, y, -0.45, turn):
            badge(m, 0.07, 1.33, 0.131, 0.12)
    for x in (-3.55, 3.55):
        m.box(CHALK, x - 0.42, x + 0.42, 0.4, 0.6, -0.72, -0.18, skip="b")
    for x, colours in ((-4.35, (AMBER, BLACK, AMBER)), (-2.75, (BLACK, CHALK, AMBER)), (2.8, (CHALK, AMBER, CHALK)), (4.35, (AMBER, CHALK, BLACK))):
        pile(m, x, 0.4, -0.3, colours)
    # Each word is on the glass, with a pane of its own.
    for colour, x, word in ((BLACK, -5.19, "RYGBI"), (BLACK, -1.96, "RUGBY"), (SIGN, 1.96, "PÊL-DROED"), (SIGN, 5.19, "FOOTBALL")):
        write(m, colour, word, 0.3, x, 2.38, 0.005, 0.01, room=1.3)


def solid(m: Model) -> None:
    m.box("solid", -HALF, HALF, FOOT, HIGH, -DEEP, 0.12, skip="b")


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=57)
