"""The old Technical Institute on Clarence Place (Charles F. Ward, 1910): red brick and Bath stone on a wedge between two roads,
with a hollow corner behind a round granite porch and a green dome above.

x runs east and z south, so the corner looks towards -z. y 0 is the ground.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from common import Model, Opening, build_levels, cornice, front, math, segment, side, spread  # noqa: E402

BRICK = "red-brick #84513f"
SOOT = "red-brick #3a2a25"
STONE = "bath-stone #c2b28e"
GRANITE = "concrete-cast #a9a7a0"
SLATE = "slate-roof"
COPPER = "painted-metal #78a893"
PAINT = "painted-metal #dcdad0"
CUT = "painted-metal #57544d"
IRON = "painted-metal #25282b"
FOOT = -1.4

WEST, EAST = (-6.5, 0.0), (7.0, 0.0)
SOUTH_WEST, SOUTH_EAST = (12.6, 47.0), (41.0, 30.0)
"""Corners of the plan. The long sides follow Rodney Road and Corporation Road."""
CORNICE = 11.6
SAG = 3.0


def bands(m: Model, x0: float, x1: float, y0: float, y1: float) -> None:
    """Brick courses that stand forward between grooves, as on the real walls."""
    if not m.near:
        return
    count = round((y1 - y0) / 0.62)
    for i in range(count):
        y = y0 + (y1 - y0) * i / count
        m.box(BRICK, x0, x1, y + 0.05, y + (y1 - y0) / count - 0.05, -0.02, 0.05, skip="k")


def hollow(m: Model) -> None:
    """The corner. x runs to the west and z to the north here."""
    half = (EAST[0] - WEST[0]) / 2
    radius = (half * half + SAG * SAG) / (2 * SAG)
    reach = math.asin(half / radius)
    ahead = radius - SAG
    count = 7 if not m.far else 3

    def point(k: float, out: float = 0) -> tuple[float, float]:
        a = -reach + 2 * reach * k / count
        return (radius - out) * math.sin(a), ahead - (radius - out) * math.cos(a)

    for k in range(count):
        with side(m, point(k), point(k + 1)) as wide:
            h = wide / 2 + 0.01
            lit = count == 3 or k % 2 == 1
            stone = [Opening(0, 6.5, 1.35, 2.6, "office", 5.4, bar=0.62, head="none")] if lit else []
            if k == count // 2:
                stone.append(Opening(0, 0.35, 1.7, 3.3, "office", 0, bar=0.75, head="none"))
            # Under the porch the wall is black with soot, and always in shade.
            low, high = [o for o in stone if o.y < 5], [o for o in stone if o.y > 5]
            front(m, SOOT, STONE, PAINT, [(-h, FOOT), (h, FOOT), (h, 5.2), (-h, 5.2)], low, 0.3, 0.26)
            front(m, BRICK, STONE, PAINT, [(-h, 5.2), (h, 5.2), (h, 9.4), (-h, 9.4)], high, 0.3, 0.26)
            if not lit:
                bands(m, -h + 0.1, h - 0.1, 5.6, 9.2)
            m.box(STONE, -h, h, 9.4, CORNICE - 0.7, -0.3, 0.08, skip="klr")
            m.box(STONE, -h - 0.1, h + 0.1, CORNICE - 0.7, CORNICE - 0.3, -0.3, 0.35, skip="klr")
            m.box(STONE, -h - 0.25, h + 0.25, CORNICE - 0.3, CORNICE, -0.3, 0.75, skip="klr")
            if m.near:
                for x in spread(4, 2 * h):
                    m.box(STONE, x - 0.13, x + 0.13, CORNICE - 0.62, CORNICE - 0.3, 0.3, 0.62, skip="kt")
            m.box(BRICK, -h, h, CORNICE, 15.0, -0.3, 0.0, skip="klr")
            m.box(STONE, -h - 0.1, h + 0.1, 15.0, 15.35, -0.4, 0.25, skip="klr")
            if lit and not m.far:
                # A round window in a carved square of garlands.
                m.box(STONE, -1.05, 1.05, 12.3, 14.4, 0, 0.16, skip="k", chamfer=0.05)
                if m.near:
                    m.rod(STONE, [(0.62 * math.cos(math.tau * i / 14), 13.35 + 0.62 * math.sin(math.tau * i / 14), 0.2) for i in range(14)], 0.13, 6, up=(0, 0, 1), closed=True)
                    for x, y in ((-0.72, 12.6), (0.72, 12.6), (-0.72, 14.1), (0.72, 14.1), (0, 12.5), (0, 14.2)):
                        m.box(STONE, x - 0.2, x + 0.2, y - 0.16, y + 0.16, 0.05, 0.36, skip="k", chamfer=0.08)
                m.add("glass-office", [(0.5 * math.cos(math.tau * i / 12), 13.35 + 0.5 * math.sin(math.tau * i / 12), 0.18) for i in range(12)], [tuple(range(12))])
    # The porch bulges as far out as the wall falls back.
    steps = 14 if m.near else 7 if not m.far else 4
    big, back = 7.0, -3.0

    def ring(r: float, a0: float = -62, a1: float = 62) -> list[tuple[float, float]]:
        return [(r * math.sin(math.radians(a0 + (a1 - a0) * i / steps)), back + r * math.cos(math.radians(a0 + (a1 - a0) * i / steps))) for i in range(steps + 1)]

    m.prism(GRANITE, [*ring(big + 0.9), (0, back - 0.5)], FOOT, 0.17)
    m.prism(GRANITE, [*ring(big + 0.5), (0, back - 0.5)], 0.1, 0.34)
    for r, y0, y1, slot in ((big, 4.0, 4.95, GRANITE), (big + 0.55, 4.95, 5.25, GRANITE), (big - 0.1, 5.25, 5.95, GRANITE), (big + 0.05, 5.95, 6.1, GRANITE)):
        m.prism(slot, [*ring(r), (0, back + 0.4)], y0, y1, bottom=True)
    if not m.far:
        for a in (-50, -17, 17, 50):
            for r in (big - 0.45, big - 1.5):
                x, z = r * math.sin(math.radians(a)), back + r * math.cos(math.radians(a))
                m.turned(GRANITE, [(0.42, 0.34), (0.42, 0.5), (0.34, 0.6), (0.33, 2.0), (0.28, 3.65), (0.4, 3.82), (0.4, 4.0)], 12 if m.near else 6, x, z)
        for start, words in ((-50, "PORT CITY"), (-19, "TECHNICAL"), (17, "INSTITUTE")):
            for i, letter in enumerate(words):
                with m.at(0, 0, back, start + 3.6 * i):
                    m.text(CUT, letter, 0.36, 0, 4.3, big - 0.015, 0.03)


def long_side(m: Model, a, b, bays: int) -> None:
    with side(m, a, b) as wide:
        h = wide / 2
        end = 7.4
        # A stone bay at each end with a half-round window at the top.
        for s in (-1, 1):
            x = s * (h - end / 2)
            low = Opening(x, 1.0, 2.6, 3.0, "office", 0, lights=2, bar=0.7, head="none")
            high = Opening(x, 5.7, 3.4, 3.6, "office", 5.2, rise=1.6, lights=3, bar=0.55, head="key")
            front(m, STONE, STONE, PAINT, [(x - end / 2, FOOT), (x + end / 2, FOOT), (x + end / 2, CORNICE), (x - end / 2, CORNICE)], [low, high], 0.3, 0.2)
            if not m.far:
                for e in (x - end / 2 + 0.4, x + end / 2 - 0.4):
                    m.box(STONE, e - 0.4, e + 0.4, 0.5, 10.4, 0, 0.18, skip="k")
            m.box(STONE, x - end / 2, x + end / 2, CORNICE, 13.4, -0.5, 0.0, skip="b")
            crest = segment(x, 13.4, end - 0.6, 1.2, 8 if m.near else 4)
            m.panel(STONE, [(x + end / 2 - 0.3, 13.4), *crest[1:-1], (x - end / 2 + 0.3, 13.4)], [], 0.0, -0.5)
        inner = h - end
        step = 2 * inner / bays
        holes = []
        for i in range(bays):
            x = -inner + step * (i + 0.5)
            holes += [Opening(x, 0.9, 1.9, 2.9, "office", 0, lights=2, bar=0.68, head="none"), Opening(x, 5.4, 1.9, 4.0, "office", 4.8, lights=2, bar=0.66, head="key")]
        front(m, BRICK, STONE, PAINT, [(-inner, FOOT), (inner, FOOT), (inner, 10.2), (-inner, 10.2)], holes, 0.28, 0.24)
        if not m.far:
            for i in range(bays + 1):
                x = -inner + step * i
                x0, x1 = max(-inner, x - 0.42), min(inner, x + 0.42)
                m.box(BRICK, x0, x1, 0.6, 10.2, 0, 0.14, skip="kb")

        m.box(STONE, -h, h, FOOT, 0.6, -0.1, 0.12, skip="kb")
        m.box(STONE, -inner, inner, 4.2, 4.75, -0.1, 0.18, skip="klr")
        m.box(STONE, -inner, inner, 10.2, CORNICE - 0.7, -0.1, 0.06, skip="klr")
        cornice(m, STONE, -h, h, CORNICE - 0.7, 0.7, 0.75)
        # The roof slopes back, and its foot is glazed for the studios.
        low, high = (0.0, CORNICE), (-3.2, 15.2)
        mid = (-1.5, CORNICE + 1.7)
        m.add("glass-roof" if not m.far else SLATE, [(-inner, low[1], low[0]), (inner, low[1], low[0]), (inner, mid[1], mid[0]), (-inner, mid[1], mid[0])], [(0, 1, 2, 3)])
        m.add(SLATE, [(-inner, mid[1], mid[0]), (inner, mid[1], mid[0]), (inner, high[1], high[0]), (-inner, high[1], high[0])], [(0, 1, 2, 3)])
        if m.near:
            for i in range(bays * 3 + 1):
                x = -inner + step * i / 3
                m.bar(PAINT, (x, low[1] + 0.03, low[0]), (x, mid[1] + 0.03, mid[0]), 0.06, caps=False)
        if not m.far:
            for i in range(bays):
                x = -inner + step * (i + 0.5)
                if m.near:
                    m.box(IRON, x - 0.02 + step / 2, x + 0.06 + step / 2, 0.6, 10.2, 0.14, 0.24, skip="k")


def dome(m: Model) -> None:
    n = 16 if m.near else 12 if not m.far else 8
    x, z = 6.2, 11.0
    m.turned(STONE, [(5.0, 11.0), (5.0, 15.6), (4.6, 15.8), (4.4, 15.8), (4.4, 18.6), (4.9, 18.8), (4.9, 19.2), (4.3, 19.3)], 8, x, z, 22.5)
    if not m.far:
        for i in range(8):
            with m.at(x, 0, z, 45 * i):
                m.glass("office", -0.6, 0.6, 16.4, 18.0, 4.12, 16)
                m.box(STONE, -0.78, -0.6, 16.2, 18.2, 4.0, 4.2)
                m.box(STONE, 0.6, 0.78, 16.2, 18.2, 4.0, 4.2)
    m.turned(COPPER, [(4.35, 19.2), (4.3, 20.0), (3.9, 21.6), (3.1, 23.0), (1.9, 24.0), (0.9, 24.4)], n, x, z)
    if m.near:
        for i in range(8):
            a = math.tau * (i + 0.5) / 8
            path = [(x + r * math.cos(a), y, z + r * math.sin(a)) for r, y in ((4.4, 19.3), (4.34, 20.0), (3.95, 21.62), (3.14, 23.05), (1.92, 24.05), (0.9, 24.45))]
            m.rod(COPPER, path, 0.09, 4)
    m.turned(STONE, [(0.95, 24.3), (0.8, 24.5), (0.7, 26.0), (1.0, 26.15), (1.0, 26.3)], 8, x, z)
    m.turned(COPPER, [(0.95, 26.3), (0.7, 26.9), (0.12, 27.5), (0.05, 28.8), (0, 29.0)], 8 if not m.far else 5, x, z)


def shape(m: Model) -> None:
    with m.at((WEST[0] + EAST[0]) / 2, 0, 0, 180):
        hollow(m)
    long_side(m, WEST, SOUTH_WEST, 7)
    long_side(m, SOUTH_EAST, EAST, 6)
    # A plain brick back.
    with side(m, SOUTH_WEST, SOUTH_EAST) as wide:
        h = wide / 2
        holes = [Opening(x, y, 1.3, 2.4, "office", y - 0.9, bar=0.5, head="none") for x in spread(7, wide - 2) for y in (1.1, 4.9, 8.4)]
        front(m, "red-brick #8a4434", STONE, PAINT, [(-h, FOOT), (h, FOOT), (h, 12.6), (-h, 12.6)], holes, 0.2, 0)
    m.prism("roofing-felt", [(-1, 6), (9, 6), (37.0, 30.2), (15.5, 43.4)], CORNICE, 15.2)
    dome(m)


def solid(m: Model) -> None:
    m.prism("solid", [WEST, (-3.4, 2.4), (0.25, 3.0), (0.25, 20), SOUTH_WEST], FOOT, 13.4)
    m.prism("solid", [EAST, (3.9, 2.4), (0.25, 3.0), (0.25, 20), SOUTH_WEST, SOUTH_EAST], FOOT, 13.4)
    with m.at((WEST[0] + EAST[0]) / 2, 0, 0, 180):
        ring = [(7.6 * math.sin(math.radians(a)), -3.0 + 7.6 * math.cos(math.radians(a))) for a in range(-60, 61, 20)]
        m.prism("solid", [*ring, (0, -3.3)], FOOT, 0.3)
        m.prism("solid", [*ring, (0, -3.3)], 4.0, 6.1, bottom=True)
        for a in (-50, -17, 17, 50):
            x, z = 6.0 * math.sin(math.radians(a)), -3.0 + 6.0 * math.cos(math.radians(a))
            m.box("solid", x - 0.4, x + 0.4, 0.3, 4.0, z - 0.4, z + 0.4, skip="bt")


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=51)
