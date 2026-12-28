"""The memorial gates of Rodney Parade on the road from Clarence Place (1923), with the ticket office behind the brick wall.

The street side looks towards +z. y 0 is the pavement, and the gates stand open.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from badges import badge, crest, flag  # noqa: E402
from common import Model, Opening, build_levels, front, math, spread  # noqa: E402

BRICK = "red-brick #7f4f40"
STONE = "bath-stone #9f988a"
IRON = "painted-metal #1f2123"
GOLD = "painted-metal #c79a35"
YELLOW = "painted-metal #e0b02c"
BLACK = "painted-metal #1d1e20"
RENDER = "render #ddd6be"
TILES = "clay-roof"
PAINT = "painted-metal #e4e2da"
FOOT = -1.4
LEFT, RIGHT = -17.0, 11.0


def shape(m: Model) -> None:
    for x0, x1 in ((LEFT, -3.1), (3.1, RIGHT)):
        m.box(BRICK, x0, x1, FOOT, 2.15, -0.34, 0, skip="b")
        m.box(BRICK, x0 - 0.05, x1 + 0.05, 2.15, 2.3, -0.4, 0.06, skip="b")
    for s in (-1, 1):
        x = s * 2.6
        m.box(STONE, x - 0.62, x + 0.62, FOOT, 0.55, -0.75, 0.45, skip="b", chamfer=0.06)
        m.box(STONE, x - 0.5, x + 0.5, 0.55, 3.3, -0.64, 0.34, skip="b")
        m.box(STONE, x - 0.68, x + 0.68, 3.3, 3.52, -0.82, 0.52, chamfer=0.05)
        m.prism(STONE, [(x - 0.5, -0.64), (x + 0.5, -0.64), (x + 0.5, 0.34), (x - 0.5, 0.34)], 3.52, 4.1, taper=[(x - 0.16, -0.3), (x + 0.16, -0.3), (x + 0.16, 0.0), (x - 0.16, 0.0)])
        if not m.far:
            m.turned(STONE, [(0.1, 4.05), (0.2, 4.2), (0.2, 4.35), (0.08, 4.5), (0, 4.55)], 8, x, -0.15)
            m.box(BLACK, x - 0.27, x + 0.27, 0.95, 2.95, 0.3, 0.36, skip="k")
        if m.near:
            m.text(GOLD, "1914", 0.13, x, 2.7, 0.36, 0.01)
            m.text(GOLD, "1919", 0.13, x, 2.48, 0.36, 0.01)
            for k in range(9):
                m.box(GOLD, x - 0.2, x + 0.2, 1.05 + k * 0.15, 1.08 + k * 0.15, 0.355, 0.365, skip="k")
        # A leaf of the gate, folded back into the ground.
        with m.at(s * 2.08, 0, -0.5, 90 if s < 0 else -90):
            a, b = (0, 1.95) if s < 0 else (-1.95, 0)
            for y in (0.12, 1.15, 2.35):
                m.box(IRON, a, b, y, y + 0.07, -0.03, 0.03)
            if not m.far:
                for i in range(14 if m.near else 7):
                    x1 = a + (b - a) * (i + 0.5) / (14 if m.near else 7)
                    m.box(IRON, x1 - 0.014, x1 + 0.014, 0.12, 2.62, -0.014, 0.014, skip="b")
                    if m.near:
                        m.turned(GOLD, [(0.03, 2.6), (0.035, 2.66), (0, 2.8)], 4, x1, 0)
                for sx in (a + 0.5, b - 0.5):
                    m.box(GOLD, sx - 0.13, sx + 0.13, 0.55, 0.81, -0.04, 0.04)
    # The sign over the way in.
    m.box(YELLOW, -2.5, 2.5, 3.72, 4.42, -0.2, -0.1)
    if not m.far:
        for x in (-2.0, 2.0):
            m.box(IRON, x - 0.03, x + 0.03, 3.4, 3.72, -0.18, -0.12)
        m.text(BLACK, "ROWDY PARADE", 0.36, 0, 3.9, -0.1, 0.02)
        with m.at(0, 0, -0.3, 180):
            m.text(BLACK, "DIOLCH", 0.36, 0, 3.9, -0.1, 0.02)
    # The clubs on the wall beside the way in, and a flag.
    for x, draw in ((6.2, crest), (8.4, badge)):
        draw(m, x, 1.2, 0.03, 1.7)
    flag(m, 3.7, -0.9, FOOT, 8.0)
    # The ticket office.
    x0, x1, z0, z1 = -16.2, -4.6, -11.0, -1.6
    walls = (((x0, z1), (x1, z1)), ((x1, z1), (x1, z0)), ((x1, z0), (x0, z0)), ((x0, z0), (x0, z1)))
    for k, (a, b) in enumerate(walls):
        dx, dz = b[0] - a[0], b[1] - a[1]
        long = math.hypot(dx, dz)
        with m.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, math.degrees(math.atan2(-dz, dx))):
            holes = [Opening(x, 2.5, 1.2, 1.3, "home", 1.6, head="none") for x in ((3.6,) if k == 0 else spread(2, long))]
            front(m, RENDER, PAINT, PAINT, [(-long / 2, FOOT), (long / 2, FOOT), (long / 2, 4.6), (-long / 2, 4.6)], holes, 0.16, 0.08)
            if k == 0:
                m.box(YELLOW, -4.9, 1.5, 2.45, 4.35, 0.02, 0.1, skip="k")
                if not m.far:
                    m.text(BLACK, "TOCYNNAU  -  TICKET OFFICE", 0.3, -1.7, 3.8, 0.1, 0.015)
                    m.text(BLACK, "RECEPTION & CLUB SHOP", 0.32, -1.7, 3.25, 0.1, 0.015)
                    m.text(BLACK, "100 YARDS", 0.24, -1.7, 2.75, 0.1, 0.015)
            if k == 1:
                m.box(BLACK, -0.6, 0.6, 0, 2.1, 0.0, 0.05, skip="k")
    e = 0.55
    xa, xb, za, zb = x0 - e, x1 + e, z0 - e, z1 + e
    mid = (za + zb) / 2
    top, eave = 7.6, 4.55
    points = [(xa, eave, za), (xb, eave, za), (xb, eave, zb), (xa, eave, zb), (xa + 4.6, top, mid), (xb - 4.6, top, mid)]
    m.add(TILES, points, [(3, 2, 5, 4), (1, 0, 4, 5), (2, 1, 5), (0, 3, 4)])
    m.box(PAINT, xa, xb, eave - 0.2, eave, za, zb, skip="t")
    # Its little gable to the street, with a yellow board.
    gx = -10.4
    m.panel(RENDER, [(gx - 2.4, 4.5), (gx + 2.4, 4.5), (gx, 7.1)], [], zb - 0.35, zb - 0.6)
    m.panel(YELLOW, [(gx - 1.35, 5.0), (gx + 1.35, 5.0), (gx, 6.5)], [], zb - 0.3, zb - 0.36)
    for s in (-1, 1):
        slope = [(gx, 7.25, zb - 0.1), (gx + s * 2.8, 4.35, zb - 0.1), (gx + s * 2.8, 4.35, zb - 2.0), (gx, 7.25, mid)]
        m.add(TILES, slope, [(0, 1, 2, 3)[::-s], (0, 1, 2, 3)[::s]])
        if not m.far:
            m.bar(PAINT, (gx, 7.2, zb - 0.1), (gx + s * 2.8, 4.32, zb - 0.1), 0.1, 0.2, caps=False)


def solid(m: Model) -> None:
    for x0, x1 in ((LEFT, -3.1), (3.1, RIGHT)):
        m.box("solid", x0, x1, FOOT, 2.3, -0.36, 0.03, skip="b")
    for x in (-2.6, 2.6):
        m.box("solid", x - 0.6, x + 0.6, FOOT, 3.6, -0.75, 0.45, skip="b")
    for s in (-1, 1):
        m.box("solid", *sorted((s * 2.05, s * 2.15)), 0, 2.4, -2.45, -0.5)
    m.box("solid", -2.5, 2.5, 3.72, 4.42, -0.2, -0.1)
    m.box("solid", -16.2, -4.6, FOOT, 4.6, -11, -1.6, skip="b")
    m.prism("solid", [(-16.7, -11.5), (-4.1, -11.5), (-4.1, -1.1), (-16.7, -1.1)], 4.5, 7.5, taper=[(-12.0, -6.4), (-8.7, -6.4), (-8.7, -6.2), (-12.0, -6.2)])


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=53)
