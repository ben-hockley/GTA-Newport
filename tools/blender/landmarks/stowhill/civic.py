"""Newport Civic Centre (Thomas Cecil Howitt, 1937 to 1964): long pale fronts of Portland stone under brown pantiles, a plain
centre block with one tall round-headed window over the doors, and a tapering clock tower 55 m high.

The front looks towards +z. y 0 is the forecourt.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from hill import Model, Opening, arch, bench, build_levels, front, grid, hip_roof, math, rect, side, spread  # noqa: E402

STONE = "bath-stone #cbc5b3"
SHADE = "bath-stone #b3ac99"
PLINTH = "rubble-stone #6e6152"
TILE = "clay-roof #5d463b"
EAVES = "painted-metal #4a3a31"
PAINT = "painted-metal #dedcd2"
BRONZE = "painted-metal #6a5230"
BLACK = "painted-metal #15171a"
GREEN = "painted-metal #1f5147"
FOOT = -4.5

CENTRE = 13.5
"""Half the width of the centre block."""
FLANK = 24.0
END = 46.0
FRONT, BACK = 0.0, -15.0
WING = -46.0
ADVANCE = 4.0
TOWER = -7.5


def windows(count: int, width: float, rows, wide: float = 1.5) -> list[Opening]:
    """Steel casements at (sill, height)."""
    return [Opening(x, y, wide, h, "office", y - 0.9, bar=0.72, head="none", lights=2) for y, h in rows for x in spread(count, width)]


def wall(m: Model, width: float, top: float, holes, foot: float = FOOT) -> None:
    h = width / 2
    front(m, STONE, SHADE, PAINT, [(-h, 0.7), (h, 0.7), (h, top), (-h, top)], holes, 0.32, 0.0)
    m.box(PLINTH, -h, h, foot, 0.7, -0.3, 0.12, skip="klrb")
    if m.near:
        # The joints between the panels.
        for i in range(1, round((top - 0.7) / 0.62)):
            y = 0.7 + 0.62 * i
            for x0, x1 in gaps(-h, h, y, holes):
                m.box(SHADE, x0, x1, y - 0.012, y + 0.012, 0, 0.012, skip="klr")


def gaps(x0: float, x1: float, y: float, holes) -> list[tuple[float, float]]:
    """Where a level line crosses the wall and no opening."""
    cuts = sorted((o.x - o.width / 2, o.x + o.width / 2) for o in holes if o.y - 0.05 < y < o.y + o.height + 0.05)
    result, at = [], x0
    for a, b in cuts:
        if a > at:
            result.append((at, a))
        at = max(at, b)
    if at < x1:
        result.append((at, x1))
    return result


def parapet(m: Model, width: float, y: float) -> None:
    h = width / 2
    m.box(STONE, -h, h, y, y + 1.0, -0.4, 0.0, skip="b")
    m.box(SHADE, -h - 0.02, h + 0.02, y - 0.12, y + 0.06, -0.1, 0.16, skip="klr")
    m.box(SHADE, -h - 0.05, h + 0.05, y + 1.0, y + 1.16, -0.45, 0.08, skip="b")


def flank(m: Model, s: int) -> None:
    """Two floors and a third that stands back under a brown roof, between the centre and the end."""
    a, b = (CENTRE, CENTRE + FLANK) if s > 0 else (-CENTRE - FLANK, -CENTRE)
    with side(m, (a, FRONT), (b, FRONT)) as wide:
        wall(m, wide, 8.2, windows(7, wide, ((1.7, 2.3), (5.2, 2.1))))
        parapet(m, wide, 8.2)
    with side(m, (a, FRONT - 1.6), (b, FRONT - 1.6)) as wide:
        front(m, STONE, SHADE, PAINT, rect(-wide / 2, wide / 2, 8.2, 12.2), windows(7, wide, ((9.8, 1.7),)), 0.3, 0)
    with side(m, (b, BACK), (a, BACK)) as wide:
        wall(m, wide, 12.2, windows(7, wide, ((1.7, 2.3), (5.2, 2.1), (9.0, 1.9))))
    x0, x1 = (a - 1, b + 0.2) if s > 0 else (a - 0.2, b + 1)
    hip_roof(m, TILE, x0, x1, BACK, FRONT - 1.6, 12.2, 14.9, 1.1, 0.25, EAVES)
    if m.near:
        # Coffers under the eaves.
        for x in spread(32, x1 - x0):
            m.box(EAVES, (x0 + x1) / 2 + x - 0.1, (x0 + x1) / 2 + x + 0.1, 12.0, 12.22, FRONT - 1.6, FRONT - 0.6, skip="kt")


def end(m: Model, s: int) -> None:
    """The last bays stand forward, and the wing runs back from them."""
    a, b = (CENTRE + FLANK, END) if s > 0 else (-END, -CENTRE - FLANK)
    top = 9.4
    out, inner = (b, a) if s > 0 else (a, b)
    ahead = FRONT + 1.4
    with side(m, (a, ahead), (b, ahead)) as wide:
        wall(m, wide, top, windows(3, wide, ((1.7, 2.3), (5.4, 2.3)), 1.4))
        parapet(m, wide, top)
    # Outer side: a door under a tall arch with a cable moulding.
    long = (out, ahead), (out, WING)
    with side(m, *(long if s > 0 else long[::-1])) as wide:
        holes = [o for o in windows(11, wide, ((1.7, 2.3), (5.4, 2.3)), 1.4) if abs(o.x) > 2.5]
        door = Opening(0, 0.2, 3.4, 7.2, "none", 0)
        wall(m, wide, top, [*holes, door])
        parapet(m, wide, top)
        portal(m)
    # The court side, and the end of the wing.
    court = (inner, WING), (inner, BACK)
    with side(m, *(court if s > 0 else court[::-1])) as wide:
        wall(m, wide, top, windows(7, wide, ((1.7, 2.3), (5.4, 2.3)), 1.4))
        parapet(m, wide, top)
    if not m.far:
        close = (inner, FRONT), (inner, ahead)
        with side(m, *(close if s < 0 else close[::-1])) as wide:
            wall(m, wide, top + 1, [])
    with side(m, (b, WING), (a, WING)) as wide:
        wall(m, wide, top, windows(3, wide, ((1.7, 2.3), (5.4, 2.3)), 1.4))
        parapet(m, wide, top)
    m.box("roofing-felt", a + 0.3, b - 0.3, top, top + 0.35, WING + 0.3, ahead - 0.3, skip="b")
    if not m.far:
        # Where the higher roofs of the front meet the flat one.
        m.box(STONE, a if s > 0 else b - 0.2, a + 0.2 if s > 0 else b, top, 12.2, BACK, FRONT - 1.6)


def portal(m: Model) -> None:
    """What fills the tall side door: bronze glazing over a door in black granite."""
    if m.far:
        m.glass("office", -1.7, 1.7, 0.2, 7.2, 0.03, 0)
        return
    m.glass("office", -1.7, 1.7, 0.2, 7.2, -0.5, 0)
    grid(m, BRONZE, -1.7, 1.7, 3.2, 7.2, 0.55, 0.55, -0.48)
    m.box(BLACK, -1.15, -0.8, 0, 3.2, -0.5, 0.12, skip="b")
    m.box(BLACK, 0.8, 1.15, 0, 3.2, -0.5, 0.12, skip="b")
    m.box(BLACK, -1.15, 1.15, 2.85, 3.2, -0.5, 0.12)
    m.box("painted-metal #5a2f1c", -0.8, 0.8, 0.2, 2.85, -0.45, -0.3, skip="kb")
    m.box(PLINTH, -2.4, 2.4, FOOT, 0.2, 0, 1.6, skip="kb")
    for i in range(4):
        m.box(SHADE, -2.4, 2.4, FOOT, 0.03 - 0.17 * i, 1.6 + 0.32 * i, 1.92 + 0.32 * i, skip="kb")
    if m.near:
        for x in (-1.78, 1.78):
            for i in range(20):
                m.box(SHADE, x - 0.09, x + 0.09, 0.4 + 0.34 * i, 0.66 + 0.34 * i, -0.05, 0.13, skip="k", chamfer=0.05)
        # The borough's arms with the year.
        m.box(BLACK, -1.3, 1.3, 7.75, 8.15, 0, 0.05, skip="k")
        m.text("painted-metal #b8923a", "MCM", 0.22, -0.8, 7.84, 0.05)
        m.text("painted-metal #b8923a", "XXXIX", 0.22, 0.82, 7.84, 0.05)
    shield(m, 0, 7.6, 0.06, 0.75)


def shield(m: Model, x: float, y: float, z: float, size: float) -> None:
    """Gold with a red chevron upside down, as Newport's arms are."""
    s = size
    m.panel("painted-metal #c39a3c", [(x, y), (x + 0.32 * s, y + 0.3 * s), (x + 0.36 * s, y + s), (x - 0.36 * s, y + s), (x - 0.32 * s, y + 0.3 * s)], [], z + 0.08, z - 0.06)
    if not m.far:
        m.panel("painted-metal #8c1f1d", [(x, y + 0.2 * s), (x + 0.33 * s, y + 0.82 * s), (x + 0.33 * s, y + s), (x + 0.24 * s, y + s), (x, y + 0.5 * s), (x - 0.24 * s, y + s), (x - 0.33 * s, y + s), (x - 0.33 * s, y + 0.82 * s)], [], z + 0.1)


def centre(m: Model) -> None:
    top = 16.6
    ahead = FRONT + ADVANCE
    steps = 10 if m.near else 5
    arched = arch(0, 5.6, 5.4, 8.4, 2.7, steps)
    door = rect(-2.9, 2.9, 0.1, 3.7)
    low = [rect(x - 0.8, x + 0.8, 1.5, 3.8) for x in (-8.6, 8.6)]
    with m.at(0, 0, ahead):
        outline = [(-CENTRE, 0), (CENTRE, 0), (CENTRE, top), (-CENTRE, top)]
        if m.far:
            m.panel(STONE, outline)
            m.add("glass-office", [(x, y, 0.04) for x, y in arched], [tuple(range(len(arched)))])
            m.glass("office", -2.9, 2.9, 0.1, 3.7, 0.04, 0)
        else:
            # The middle bay lies back between two broad plain panels.
            m.panel(STONE, rect(-4.6, 4.6, 0, 15.2), [arched, door], -0.45, -1.3, reveal=SHADE, inside="", rim=False)
            for s in (-1, 1):
                a, b = (4.6, CENTRE) if s > 0 else (-CENTRE, -4.6)
                m.panel(STONE, rect(a, b, 0, 15.2), [low[1 if s > 0 else 0]], 0, -0.45, reveal=SHADE, inside="")
                m.glass("office", s * 8.6 - 0.8, s * 8.6 + 0.8, 1.5, 3.8, -0.4, 0)
                grid(m, PAINT, s * 8.6 - 0.8, s * 8.6 + 0.8, 1.5, 3.8, 0.53, 0.76, -0.38, 0.045)
            m.box(STONE, -CENTRE, CENTRE, 15.2, top, -0.9, 0, skip="kb")
            m.add("glass-office", [(x, y, -1.2) for x, y in arched], [tuple(range(len(arched)))], [[(x + 3, y - 5) for x, y in arched]])
            grid(m, BLACK, -2.7, 2.7, 5.6, 11.3, 0.68, 0.7, -1.18, 0.06, 0.08)
            if m.near:
                for i in range(1, 4):
                    y = 11.3 + 0.7 * i
                    half = math.sqrt(max(0, 2.7**2 - (y - 11.3) ** 2))
                    m.box(BLACK, -half, half, y - 0.03, y + 0.03, -1.18, -1.1, skip="k")
                for i in range(-3, 4):
                    x = 0.68 * i
                    m.box(BLACK, x - 0.03, x + 0.03, 11.3, 11.3 + math.sqrt(2.7**2 - x * x), -1.18, -1.1, skip="kb")
                m.frame(SHADE, arched, 0.4, -0.5, -0.36, sill=False)
                for y in [0.62 * i for i in range(1, 25)]:
                    for x0, x1 in ((-CENTRE, -9.5 if 1.5 < y < 3.9 else -4.6), (9.5 if 1.5 < y < 3.9 else 4.6, CENTRE)):
                        m.box(SHADE, x0, x1, y - 0.014, y + 0.014, 0, 0.012, skip="klr")
            m.glass("office", -2.9, 2.9, 0.1, 3.7, -1.25, 0)
            for x in (-2.9, -1.45, 0, 1.45, 2.9):
                m.box(BLACK, x - 0.06, x + 0.06, 0.1, 3.7, -1.25, -1.1, skip="kb")
            m.box(BLACK, -2.9, 2.9, 2.6, 2.75, -1.25, -1.1, skip="k")
            # The curved balcony.
            ring = [(2.95 * math.cos(math.pi * i / steps), -0.45 + 1.75 * math.sin(math.pi * i / steps)) for i in range(steps + 1)]
            m.prism(STONE, ring, 3.8, 5.6, bottom=True)
            m.prism(SHADE, [(x * 1.03, z + 0.05 if z > 0 else z) for x, z in ring], 5.6, 5.72, bottom=True)
        m.box(SHADE, -CENTRE - 0.1, CENTRE + 0.1, 15.1, 15.35, -0.2, 0.18, skip="klr")
        m.box(SHADE, -CENTRE - 0.12, CENTRE + 0.12, top, top + 0.2, -1, 0.12, skip="b")
        m.box(PLINTH, -CENTRE, CENTRE, FOOT, 0.02, -0.4, 0.1, skip="kb")
        # The landing, and its white railings.
        m.box("paving-slabs", -11, 11, FOOT, 0.08, 0.1, 3.4, skip="kb")
        if not m.far:
            for x0, x1 in ((-11, -3.4), (3.4, 11)):
                railing(m, x0, x1, 3.3)
        if m.near:
            for s in (-1, 1):
                # Green boards with the council's notices, and clipped trees in tubs.
                m.box(GREEN, s * 3.75 - 0.5, s * 3.75 + 0.5, 0.5, 2.6, 0.16, 0.24)
                m.box("painted-metal #d9dccf", s * 3.75 - 0.36, s * 3.75 + 0.36, 1.2, 1.9, 0.24, 0.25, skip="k")
                m.turned("painted-metal #3f4243", [(0.3, 0.08), (0.38, 0.6), (0, 0.6)], 10, s * 5.1, 0.8)
                m.turned("painted-metal #2c4a2b", [(0, 0.55), (0.42, 0.75), (0.5, 1.1), (0.36, 1.5), (0, 1.68)], 9, s * 5.1, 0.8)
        for s in (-1, 1):
            flagpole(m, s * 6.8, 2.2, "#b3202c" if s < 0 else "#2a7d3f")
    for s in (-1, 1):
        a, b = (s * CENTRE, FRONT + ADVANCE), (s * CENTRE, BACK - 1)
        with side(m, *((a, b) if s > 0 else (b, a))) as wide:
            m.panel(STONE, rect(-wide / 2, wide / 2, FOOT, top))
            m.box(SHADE, -wide / 2, wide / 2, top, top + 0.2, -0.6, 0.12, skip="b")
    with side(m, (CENTRE, BACK - 1), (-CENTRE, BACK - 1)) as wide:
        wall(m, wide, top, windows(7, wide, ((1.7, 2.3), (5.2, 2.1), (9.0, 4.2))))
        m.box(SHADE, -wide / 2, wide / 2, top, top + 0.2, -0.6, 0.12, skip="b")
    m.box("roofing-felt", -CENTRE + 0.3, CENTRE - 0.3, top - 0.6, top - 0.1, BACK - 0.7, ahead - 0.8, skip="b")


def railing(m: Model, x0: float, x1: float, z: float) -> None:
    count = max(1, round((x1 - x0) / 0.62))
    for y in (0.2, 0.95):
        m.box(PAINT, x0, x1, y, y + 0.05, z - 0.025, z + 0.025)
    for i in range(count + 1):
        x = x0 + (x1 - x0) * i / count
        m.box(PAINT, x - 0.022, x + 0.022, 0.08, 0.95, z - 0.022, z + 0.022, skip="bt")
        if m.near and i < count:
            mid = x + (x1 - x0) / count / 2
            m.frame(PAINT, rect(mid - 0.12, mid + 0.12, 0.35, 0.8), 0.03, z - 0.015, z + 0.015)


def flagpole(m: Model, x: float, z: float, colour: str) -> None:
    n = 8 if m.near else 4
    m.turned(PAINT, [(0.09, 0), (0.05, 11), (0.0, 11.02)], n, x, z)
    if m.far:
        return
    m.turned("painted-metal #b8923a", [(0, 10.95), (0.12, 11.08), (0, 11.24)], 6, x, z)
    # It hangs in folds.
    points = []
    for i in range(6):
        points += [(x + 0.1 + 0.26 * i, 10.8 - 0.09 * i, z + 0.13 * math.sin(i * 1.5)), (x + 0.1 + 0.2 * i, 9.2 - 0.26 * i, z + 0.16 * math.sin(i * 1.5 + 0.6))]
    faces = [(2 * i + 1, 2 * i + 3, 2 * i + 2, 2 * i) for i in range(5)]
    white = f"painted-metal {colour}"
    m.add(white, points, [*faces, *(f[::-1] for f in faces)])


def tower(m: Model) -> None:
    foot, base, shaft, crown = 15.9, 21.2, 47.0, 51.0
    with m.at(0, 0, TOWER):
        m.box(STONE, -7.4, 7.4, foot, 18.6, -7.4, 7.4, skip="b")
        m.box(SHADE, -7.5, 7.5, 18.6, 18.8, -7.5, 7.5, skip="b")
        m.box(STONE, -6.1, 6.1, 18.8, base, -6.1, 6.1, skip="b")
        for turn in range(4):
            with m.at(turn=90 * turn):
                low, high = 5.5, 4.35

                def across(k: float, share: float) -> float:
                    return (low + (high - low) * share) * k

                def face(slot: str, k0: float, k1: float, s0: float, s1: float, out: float) -> None:
                    """A part of the leaning side, between shares of its width and height."""
                    ys = [base + (shaft - base) * s for s in (s0, s1)]
                    corners = [(k0, 0), (k1, 0), (k1, 1), (k0, 1)]
                    points = [(across(k, (s0, s1)[j]), ys[j], across(1, (s0, s1)[j]) + o) for o in (0, out) for k, j in corners]
                    m.add(slot, points, [(4, 5, 6, 7), (1, 2, 6, 5), (3, 0, 4, 7), (2, 3, 7, 6), (0, 1, 5, 4)] if out else [(0, 1, 2, 3)])

                face(STONE, -1, 1, 0, 1, 0)
                if not m.far:
                    face(STONE, -0.76, 0.76, 0.03, 0.965, 0.22)
                    face(SHADE, -0.8, 0.8, 0, 0.03, 0.4)
                if m.near:
                    for i in range(2, 38):
                        face(SHADE, -0.75, 0.75, i / 39, i / 39 + 0.0016, 0.232)
                # The clock has no dial: only bronze strokes on the stone.
                share = 0.845
                lean = math.atan2(low - high, shaft - base)
                y, z = base + (shaft - base) * share, across(1, share) + 0.24
                size = 2.0
                for i in range(12):
                    a = math.tau * i / 12
                    r0, w = (0.68, 0.09) if i % 3 else (0.6, 0.13)
                    if m.far and i % 3:
                        continue
                    corners = [(r * size, d * size) for r, d in ((r0, -w / 2), (r0, w / 2), (1, w / 2), (1, -w / 2))]
                    placed = [(r * math.sin(a) + d * math.cos(a), r * math.cos(a) - d * math.sin(a)) for r, d in corners]
                    m.add("light-lantern #57472a", [(px, y + py, z + 0.05 - py * math.tan(lean)) for px, py in placed], [(3, 2, 1, 0), (0, 1, 2, 3)])
                for a, reach, w in ((math.radians(305), 0.5, 0.1), (math.radians(60), 0.8, 0.07)):
                    placed = [(r * math.sin(a) + d * math.cos(a), r * math.cos(a) - d * math.sin(a)) for r, d in ((-0.3, -w), (-0.3, w), (reach * size, w * 0.6), (reach * size, -w * 0.6))]
                    m.add("light-lantern #57472a", [(px, y + py, z + 0.1 - py * math.tan(lean)) for px, py in placed], [(3, 2, 1, 0), (0, 1, 2, 3)])
                # The top stage with three small square openings.
                h = 4.5
                holes = [rect(x - 0.55, x + 0.55, 48.4, 49.6) for x in (-2.4, 0, 2.4)]
                with m.at(0, 0, h):
                    if m.far:
                        m.panel(STONE, rect(-h, h, shaft, crown))
                        for hole in holes:
                            m.add(BLACK, [(px, py, 0.03) for px, py in hole], [(0, 1, 2, 3)])
                    else:
                        m.panel(STONE, rect(-h, h, shaft, crown), holes, 0, -0.5, reveal=SHADE, inside="", rim=False)
                        for hole in holes:
                            m.add("light-lantern #6b5a3c", [(px, py, -0.48) for px, py in hole], [(0, 1, 2, 3)])
                    m.box(SHADE, -h - 0.12, h + 0.12, shaft - 0.15, shaft + 0.2, -0.3, 0.12, skip="k")
        hip_roof(m, TILE, -4.5, 4.5, -4.5, 4.5, crown, 55, 1.25, 0.3, EAVES)
        if m.near:
            for turn in range(4):
                with m.at(turn=90 * turn):
                    for x in spread(9, 10.6):
                        m.box(EAVES, x - 0.12, x + 0.12, crown - 0.25, crown + 0.02, 4.4, 5.6, skip="kt")
            m.turned(DARK_ROD, [(0.05, 54.9), (0.03, 57.2), (0, 57.21)], 5)


DARK_ROD = "painted-metal #1f2224"


def shape(m: Model) -> None:
    centre(m)
    for s in (-1, 1):
        flank(m, s)
        end(m, s)
    tower(m)
    if m.near:
        for x in (-30, -20, 20, 30):
            bench(m, "painted-metal #6e2430", x, 0.02, 0.9)


def solid(m: Model) -> None:
    m.box("solid", -CENTRE, CENTRE, FOOT, 16.8, BACK - 1, FRONT + ADVANCE - 0.4)
    m.box("solid", -11, 11, FOOT, 0.08, FRONT, FRONT + ADVANCE + 3.4)
    for s in (-1, 1):
        a, b = sorted((s * CENTRE, s * (CENTRE + FLANK)))
        m.box("solid", a, b, FOOT, 9.3, BACK, FRONT)
        m.box("solid", a, b, 9.2, 13.6, BACK, FRONT - 1.6)
        a, b = sorted((s * (CENTRE + FLANK), s * END))
        m.box("solid", a, b, FOOT, 10.5, WING, FRONT + 1.4)
        middle = (WING + FRONT + 1.4) / 2
        x0, x1 = sorted((s * END, s * (END + 1.6)))
        m.box("solid", x0, x1, FOOT, 0.2, middle - 2.4, middle + 2.4)
        run = s * (END + 2.88)
        wedge = [(s * (END + 1.6), 0.2), (run, -0.65), (run, FOOT), (s * (END + 1.6), FOOT)]
        ring = wedge if sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(wedge, wedge[1:] + wedge[:1])) > 0 else wedge[::-1]
        m.loft("solid", [ring, ring], [middle - 2.4, middle + 2.4])
        x0, x1 = sorted((s * 3.4, s * 11))
        m.box("solid", x0, x1, 0, 1.0, FRONT + ADVANCE + 3.22, FRONT + ADVANCE + 3.38)
    m.box("solid", -6.4, 6.4, 16.8, 21.2, TOWER - 6.4, TOWER + 6.4)
    h, t = 5.5, 4.5
    m.prism("solid", [(-h, TOWER - h), (h, TOWER - h), (h, TOWER + h), (-h, TOWER + h)], 21.2, 51, taper=[(-t, TOWER - t), (t, TOWER - t), (t, TOWER + t), (-t, TOWER + t)])
    m.box("solid", -5.6, 5.6, 51, 53, TOWER - 5.6, TOWER + 5.6)


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=441)
