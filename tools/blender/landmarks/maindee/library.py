"""The old Carnegie library on Corporation Road: one floor of bright red brick and Bath stone, with a carved doorway between two
bays of tall white windows, a hipped slate roof and a white lantern on top. Iron railings stand along the pavement.

The front looks towards +z. y 0 is the ground.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from shared import IRON, PAINT, SLATE, STONE, Model, Opening, build_levels, front, hipped, math, pierced, railings, rect, segment_top, side  # noqa: E402

BRICK = "red-brick #85564a"
PLAIN = "red-brick #79523f"
DARK = "painted-metal #2b2320"
GREEN = "painted-metal #1f6a52"
CREAM = "painted-metal #e8e2cf"
WHITE = "painted-metal #e2e4e2"
FOOT = -1.5
HALF, DEEP = 15.0, -17.0
CORNICE, TOP = 4.7, 6.0
BAY = 8.4
"""From the middle to the middle of a bay."""


def wall(m: Model, a, b, windows, wide: float = 1.25) -> None:
    """A stretch of the front, from the plinth to the parapet."""
    with side(m, a, b) as long:
        h = long / 2
        holes = [Opening(x, 1.15, wide, 2.75, "office", 0.3, bar=0.62, head="none") for x in windows]
        front(m, BRICK, STONE, PAINT, [(-h, FOOT), (h, FOOT), (h, CORNICE), (-h, CORNICE)], holes, 0.2, 0.0)
        if m.near:
            for o in holes:
                for k in range(1, 3):
                    m.box(PAINT, o.x - wide / 2 + wide * k / 3 - 0.018, o.x - wide / 2 + wide * k / 3 + 0.018, o.y, o.y + o.height, -0.17, -0.1, skip="kbt")
                for k in (0.2, 0.41, 0.82):
                    m.box(PAINT, o.x - wide / 2, o.x + wide / 2, o.y + o.height * k - 0.018, o.y + o.height * k + 0.018, -0.17, -0.1, skip="klr")
        m.box(STONE, -h, h, FOOT, 0.75, -0.1, 0.1, skip="kb")
        if not m.far:
            m.box(STONE, -h, h, 1.0, 1.15, -0.1, 0.08, skip="klr")
        if windows:
            m.box(STONE, -h, h, 3.9, CORNICE, -0.1, 0.05, skip="klr")
        for y0, y1, out in ((CORNICE, CORNICE + 0.2, 0.2), (CORNICE + 0.2, CORNICE + 0.42, 0.42)):
            m.box(STONE, -h - out * 0.4, h + out * 0.4, y0, y1, -0.2, out)
        m.box(BRICK, -h, h, CORNICE + 0.42, TOP - 0.2, -0.3, 0.02, skip="b")
        m.box(STONE, -h - 0.04, h + 0.04, TOP - 0.2, TOP, -0.36, 0.1)


def bay(m: Model, x: float) -> None:
    """Three sides of an octagon, and a curved piece of stone on the parapet."""
    out, w, half = 1.35, 1.35, 2.75
    points = [(x - half, 0), (x - w, out), (x + w, out), (x + half, 0)]
    for a, b in zip(points, points[1:]):
        middle = a[1] == b[1]
        wall(m, a, b, (0,), 1.75 if middle else 1.05)
    m.prism(SLATE, [*points], TOP - 0.5, TOP - 0.4)
    if not m.far:
        with m.at(x, 0, out + 0.12):
            m.panel(STONE, [(-1.0, TOP - 0.7), (1.0, TOP - 0.7), (1.0, TOP + 0.05), *segment_top(0, TOP + 0.05, 2.0, 0.4)[1:-1], (-1.0, TOP + 0.05)], [], 0, -0.4)


def doorway(m: Model) -> None:
    """All of stone, and a step forward: rusticated piers, a flat arch and a pediment full of carving."""
    w, top = 2.75, 5.5
    z = 0.75
    with m.at(0, 0, z):
        crest = segment_top(0, 2.5, 2.3, 0.7)
        hole = [(-1.15, 0.0), (1.15, 0.0), (1.15, 2.5), *crest[1:-1], (-1.15, 2.5)]
        pierced(m, STONE, STONE, rect(-w, w, FOOT, top), [hole], 0.7)
        if m.far:
            m.box(DARK, -1.1, 1.1, 0, 2.9, 0, 0.04, skip="k")
        else:
            m.panel(DARK, hole, front=-1.0)
            m.glass("office", -0.95, 0.95, 0.3, 2.3, -0.97, 0)
            for s in (-1, 1):
                x = s * (w - 0.55)
                m.box(STONE, x - 0.55, x + 0.55, FOOT, 0.8, 0, 0.35, skip="kb")
                for i in range(6 if m.near else 1):
                    y0 = 0.86 + i * 0.6
                    m.box(STONE, x - 0.45, x + 0.45, y0, y0 + 0.53 if m.near else 4.4, 0, 0.24, skip="k", chamfer=0.05)
                m.box(STONE, x - 0.55, x + 0.55, 4.45, 4.75, 0, 0.36, skip="k")
            if m.near:
                m.panel(STONE, [(-0.22, 2.95), (0.22, 2.95), (0.32, 3.75), (-0.32, 3.75)], [], 0.2, 0)
                m.frame(STONE, hole, 0.32, -0.02, 0.1, sill=False)
                m.text(DARK, "PUBLIC LIBRARY", 0.24, 0, 4.02, 0.0, 0.03)
        m.box(STONE, -w - 0.1, w + 0.1, 4.75, 5.1, -0.1, 0.45, skip="k")
        # The pediment.
        m.panel(STONE, [(-w - 0.1, 5.1), (w + 0.1, 5.1), (0, 7.0)], [], 0.12, -1.6)
        for s in (-1, 1):
            m.sweep(STONE, [(s * (w + 0.25), 5.15, 0.15), (0, 7.12, 0.15)], [(-0.4, -0.13), (0.4, -0.13), (0.4, 0.13), (-0.4, 0.13)])
        if m.near:
            m.box(STONE, -0.42, 0.42, 5.3, 6.3, 0.1, 0.34, skip="k", chamfer=0.12)
            for s in (-1, 1):
                m.box(STONE, s * 0.95 - 0.42, s * 0.95 + 0.42, 5.28, 5.85, 0.1, 0.28, skip="k", chamfer=0.1)
                m.box(STONE, s * 1.6 - 0.25, s * 1.6 + 0.25, 5.24, 5.5, 0.1, 0.22, skip="k", chamfer=0.08)
    m.box(STONE, -w, w, FOOT, 0.0, 0.7, 1.9, skip="kb")
    m.box(STONE, -w, w, FOOT, -0.16, 1.9, 2.3, skip="kb")
    if not m.far:
        for s in (-1, 1):
            x = s * (w + 0.75)
            m.box(IRON, x - 0.07, x + 0.07, 0.4, 4.1, 0, 0.14, skip="k")
            m.box(IRON, x - 0.24, x + 0.24, 4.0, 4.4, 0, 0.4, skip="k")


def lantern(m: Model) -> None:
    x, z, y = 0.0, DEEP / 2, 9.2
    m.box(WHITE, x - 1.0, x + 1.0, y - 1.2, y + 0.55, z - 1.0, z + 1.0, skip="b")
    m.box(WHITE, x - 1.12, x + 1.12, y + 0.55, y + 0.72, z - 1.12, z + 1.12)
    m.turned(DARK, [(0.62, y + 0.72), (0.62, y + 2.3)], 8, x, z, 22.5)
    if not m.far:
        for i in range(8):
            a = math.tau * (i + 0.5) / 8
            m.box(WHITE, x + 0.72 * math.cos(a) - 0.08, x + 0.72 * math.cos(a) + 0.08, y + 0.72, y + 2.3, z + 0.72 * math.sin(a) - 0.08, z + 0.72 * math.sin(a) + 0.08, skip="tb")
            if m.near:
                for k in range(5):
                    b = math.tau * i / 8
                    m.box(WHITE, x + 0.64 * math.cos(b) - 0.13, x + 0.64 * math.cos(b) + 0.13, y + 0.86 + k * 0.28, y + 0.94 + k * 0.28, z + 0.64 * math.sin(b) - 0.13, z + 0.64 * math.sin(b) + 0.13)
    m.turned(WHITE, [(0.98, y + 2.3), (0.98, y + 2.45), (0.82, y + 2.8), (0.5, y + 3.15), (0.12, y + 3.35), (0.08, y + 3.6), (0.0, y + 3.8)], 12 if m.near else 8, x, z)


def shape(m: Model) -> None:
    edges = [-HALF, -BAY - 2.75, -BAY + 2.75, -2.75]
    for s in (-1, 1):
        x = [e * -s for e in edges] if s > 0 else edges
        spans = [(x[0], x[1]), (x[2], x[3])]
        for a, b in spans:
            lo, hi = min(a, b), max(a, b)
            wall(m, (lo, 0), (hi, 0), ())
        bay(m, s * BAY)
        # Stone blocks at the corners.
        px = s * (HALF - 0.4)
        for i in range(6 if m.near else 1):
            m.box(STONE, px - 0.4, px + 0.44, 0.8 + i * 0.65, 0.8 + i * 0.65 + (0.58 if m.near else 3.8), 0, 0.12, skip="k")
    wall(m, (HALF, 0), (HALF, DEEP), (-4.5, 0, 4.5))
    wall(m, (-HALF, DEEP), (-HALF, 0), (-4.5, 0, 4.5))
    with m.at(0, 0, DEEP, 180):
        m.panel(PLAIN, rect(-HALF, HALF, FOOT, TOP), [], 0, -0.3)
    m.box(SLATE, -HALF + 0.2, HALF - 0.2, 5.0, 5.4, DEEP + 0.2, -0.2, skip="b")
    hipped(m, SLATE, -10.6, 10.6, DEEP + 2.2, -2.2, 5.4, 9.3)
    doorway(m)
    lantern(m)
    if not m.far:
        m.box(GREEN, 4.0, 6.6, 1.7, 2.6, 5.6, 5.66)
        for x in (4.2, 6.4):
            m.box(IRON, x - 0.04, x + 0.04, FOOT, 2.6, 5.55, 5.6, skip="b")
        m.text(CREAM, "LLYFRGELL · LIBRARY", 0.17, 5.3, 2.05, 5.66, 0.012)
    for a, b in ((-HALF - 1, -1.6), (1.6, HALF + 1)):
        railings(m, IRON, (a, 6.6), (b, 6.6), 0.0, 1.45)


def solid(m: Model) -> None:
    m.box("solid", -HALF, HALF, FOOT, TOP, DEEP, 0, skip="b")
    m.box("solid", -10.6, 10.6, TOP - 0.5, 8.0, DEEP + 4, -4, skip="b")
    for s in (-1, 1):
        x = s * BAY
        m.prism("solid", [(x - 2.75, 0), (x - 1.35, 1.35), (x + 1.35, 1.35), (x + 2.75, 0)], FOOT, TOP)
    m.box("solid", -2.75, 2.75, FOOT, 5.5, 0, 0.75, skip="b")
    m.box("solid", -2.75, 2.75, FOOT, 0.0, 0.75, 1.9, skip="b")
    m.box("solid", -2.75, 2.75, FOOT, -0.16, 1.9, 2.3, skip="b")
    for a, b in ((-HALF - 1, -1.6), (1.6, HALF + 1)):
        m.box("solid", a, b, FOOT, 1.45, 6.56, 6.64, skip="b")


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=64)
