"""The Lysaght Institute off Corporation Road (1928), built for the men of the Orb steelworks: two square towers of brown brick
with white bands, joined by a white veranda with a balcony of pierced concrete, and a steep hipped roof with a small lantern.

The front looks towards +z. y 0 is the ground.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from shared import Model, Opening, build_levels, front, hipped, light, math, pierced, rect, segment_top, side, spread  # noqa: E402

BRICK = "red-brick #7a4c3a"
WHITE = "render #d9d8d0"
FRAME = "painted-metal #e1e2de"
TILE = "concrete-tile-roof #5b4a42"
LEAD = "painted-metal #59636a"
LETTERS = "painted-metal #57564f"
DOOR = "painted-metal #2d4a40"
FOOT = -1.4

INNER, OUTER = 12.6, 19.8
"""Where a tower begins and ends, from the middle."""
BACK = -19.0
TOP = 8.7
FLOOR = 4.15
SET = -3.6
"""How far the wall stands back behind the veranda."""


def white_bands(m: Model, x0: float, x1: float) -> None:
    for y0, y1, out in ((6.95, 7.35, 0.08), (TOP - 0.28, TOP, 0.12)):
        m.box(WHITE, x0 - 0.03, x1 + 0.03, y0, y1, -0.2, out, skip="lr" if m.far else "")
    if not m.far:
        m.box(WHITE, x0, x1, 3.55, 3.85, -0.1, 0.05, skip="klr")


def tower(m: Model, s: int) -> None:
    x0, x1 = sorted((s * INNER, s * OUTER))
    corners = [(x0, 1.2), (x1, 1.2), (x1, -7.0), (x0, -7.0)]
    for k in range(4):
        with side(m, corners[k], corners[(k + 1) % 4]) as long:
            h = long / 2
            # In the photographs a wide window above, and a small one with white blocks round it below.
            high = [rect(-1.75 + i * 1.2, -0.75 + i * 1.2, 4.55, 6.75) for i in range(3)]
            low = [rect(x - 0.38, x + 0.38, 1.0, 2.7) for x in (-1.8, 1.8)]
            holes = [*high, *low]
            pierced(m, BRICK, WHITE, rect(-h, h, FOOT, TOP), holes, 0.2)
            for hole in high:
                light(m, "office", hole, FRAME, 0.18, bars=(0.5,), rails=(0.68,))
            for hole in low:
                light(m, "office", hole, FRAME, 0.18, rails=(0.5,))
            if not m.far:
                m.box(WHITE, -1.95, 1.85, 4.33, 4.55, -0.05, 0.1, skip="k")
                for x in (-0.65, 0.55):
                    m.box(WHITE, x - 0.1, x + 0.1, 4.55, 6.95, -0.15, 0.06, skip="kbt")
                for x in (-1.95, 1.75):
                    m.box(WHITE, x - 0.1, x + 0.1, 4.55, 6.95, -0.05, 0.06, skip="kbt")
                for x in (-1.8, 1.8):
                    m.box(WHITE, x - 0.55, x + 0.55, 2.7, 3.0, 0, 0.05, skip="k")
                    m.box(WHITE, x - 0.55, x + 0.55, 0.78, 1.0, 0, 0.07, skip="k")
                    for dx in (-0.48, 0.48):
                        for i in range(3 if m.near else 0):
                            m.box(WHITE, x + dx - (0.1 if i % 2 else 0.17), x + dx + (0.1 if i % 2 else 0.17), 1.0 + i * 0.57, 1.5 + i * 0.57, 0, 0.045, skip="k")
            white_bands(m, -h, h)
            if k in (0, 1, 3) and not m.far:
                # A low curved crest.
                m.panel(WHITE, [(1.3, TOP), *segment_top(0, TOP + 0.15, 2.6, 0.4)[1:-1], (-1.3, TOP)], [], 0.02, -0.3)
    m.box(LEAD, x0 + 0.1, x1 - 0.1, TOP - 0.5, TOP - 0.35, -6.9, 1.1, skip="b")


def fret(m: Model, x0: float, x1: float, y: float, z: float) -> None:
    """One panel of the balcony: bars that cross in stretched diamonds."""
    a, b, high = x0, x1, 0.86
    mid = (a + b) / 2
    lines = [((a, y), (mid, y + high)), ((mid, y + high), (b, y)), ((a, y + high), (mid, y)), ((mid, y), (b, y + high)), ((a, y + high / 2), (b, y + high / 2))]
    if not m.near:
        lines = lines[:4]
    for (ax, ay), (bx, by) in lines:
        m.bar(WHITE, (ax, ay, z), (bx, by, z), 0.13, 0.12)


def veranda(m: Model) -> None:
    bays = 7
    step = 2 * INNER / bays
    m.box(WHITE, -INNER, INNER, FOOT, 0.12, SET, 0.6, skip="kblr")
    # The balcony's floor, its beam and the rail.
    m.box(WHITE, -INNER, INNER, FLOOR - 0.65, FLOOR, SET, 0.45, skip="klr")
    m.box(WHITE, -INNER, INNER, FLOOR + 0.02, FLOOR + 0.16, 0.12, 0.4, skip="lr")
    m.box(WHITE, -INNER, INNER, FLOOR + 1.02, FLOOR + 1.2, 0.08, 0.44, skip="lr")
    for i in range(bays + 1):
        x = -INNER + i * step
        if 0 < i < bays:
            if m.far:
                m.box(WHITE, x - 0.2, x + 0.2, 0.1, FLOOR - 0.6, 0.0, 0.4, skip="tb")
            else:
                m.turned(WHITE, [(0.34, 0.12), (0.34, 0.3), (0.25, 0.4), (0.24, 1.6), (0.2, 3.1), (0.3, 3.25), (0.32, 3.5)], 12 if m.near else 7, x, 0.2)
            m.box(WHITE, x - 0.2, x + 0.2, FLOOR, FLOOR + 1.28, 0.05, 0.47, skip="b")
        if i < bays:
            fret(m, x + 0.2, x + step / 2, FLOOR + 0.16, 0.26)
            fret(m, x + step / 2, x + step - 0.2, FLOOR + 0.16, 0.26)
    # The wall behind, white above and brick below.
    with m.at(0, 0, SET):
        doors = [Opening(x, 0.12, 1.5, 2.7, "office", 0.1, lights=2, bar=0.75, head="none") for x in spread(bays, 2 * INNER)]
        front(m, BRICK, WHITE, FRAME, rect(-INNER, INNER, FOOT, FLOOR), doors, 0.2, 0.18)
        windows = [Opening(x, FLOOR + 0.75, 2.1, 1.9, "office", FLOOR, lights=3, bar=0.66, head="none") for x in spread(bays, 2 * INNER)]
        front(m, WHITE, WHITE, FRAME, rect(-INNER, INNER, FLOOR, 7.6), windows, 0.2, 0.0)
        m.box(WHITE, -INNER, INNER, 7.4, 7.7, -0.2, 0.45, skip="lr")
        # Its name on the parapet, which rises in the middle.
        m.box(WHITE, -7.4, 7.4, 7.7, 8.75, -0.3, 0.2, skip="b")
        m.box(WHITE, -7.55, 7.55, 8.75, 8.9, -0.35, 0.28)
        if not m.far:
            m.text(LETTERS, "THE · LYSAGHT · INSTITUTE", 0.52, 0, 7.96, 0.2, 0.03)
    if m.near:
        for x in spread(bays, 2 * INNER):
            m.box("light-tube", x - 0.3, x + 0.3, FLOOR - 0.7, FLOOR - 0.65, -1.9, -1.7)
    for i in range(3):
        m.box(WHITE, -2.6, 2.6, FOOT, 0.12 - 0.15 * (i + 1), 0.6 + i * 0.32, 0.92 + i * 0.32, skip="kb")


def hall(m: Model) -> None:
    """The recreation hall under the big roof, and the caretaker's end with its gable."""
    x = OUTER - 1.8
    for a, b in (((x, -7.0), (x, BACK)), ((-x, BACK), (-x, -7.0))):
        with side(m, a, b) as long:
            holes = [Opening(px, y, 1.7, 1.7, "office", y - 0.9, lights=2, bar=0.65, head="none") for px in spread(4, long) for y in (1.0, 4.7)]
            front(m, BRICK, WHITE, FRAME, rect(-long / 2, long / 2, FOOT, 7.2), holes, 0.18, 0.0)
            m.box(WHITE, -long / 2, long / 2, 3.5, 3.8, -0.1, 0.05, skip="klr")
            m.box(WHITE, -long / 2, long / 2, 6.9, 7.25, -0.2, 0.3, skip="lr")
    with m.at(0, 0, BACK, 180):
        holes = [Opening(px, y, 1.6, 1.7, "office", y - 0.9, lights=2, bar=0.65, head="none") for px in spread(8, 2 * x) for y in (1.0, 4.7)]
        front(m, BRICK, WHITE, FRAME, rect(-x, x, FOOT, 7.2), holes, 0.18, 0.0)
        m.box(WHITE, -x, x, 6.9, 7.25, -0.2, 0.3, skip="lr")
    m.box(LEAD, -x, x, 7.0, 7.2, BACK, -7.0, skip="b")
    m.box(LEAD, -INNER, INNER, 7.2, 7.6, -7.0, SET, skip="b")
    hipped(m, TILE, -INNER - 1, INNER + 1, BACK + 0.6, SET - 0.8, 7.5, 13.9, 0.3)
    y, z = 13.2, (BACK + SET) / 2
    m.box(FRAME, -0.75, 0.75, y, y + 1.0, z - 0.75, z + 0.75, skip="b")
    m.box(FRAME, -0.95, 0.95, y + 1.0, y + 1.14, z - 0.95, z + 0.95)
    if not m.far:
        for sx in (-1, 1):
            for sz in (-1, 1):
                m.box(FRAME, sx * 0.55 - 0.1, sx * 0.55 + 0.1, y + 1.14, y + 2.2, z + sz * 0.55 - 0.1, z + sz * 0.55 + 0.1, skip="tb")
    m.turned(LEAD, [(1.05, y + 2.2), (0.95, y + 2.35), (0.35, y + 2.9), (0.06, y + 3.1), (0.05, y + 4.4), (0, y + 4.5)], 8, 0, z, 22.5)


def shape(m: Model) -> None:
    veranda(m)
    for s in (-1, 1):
        tower(m, s)
    hall(m)
    if not m.far:
        m.box(DOOR, -0.75, 0.75, 0.12, 2.82, SET - 0.12, SET + 0.02, skip="k")


def solid(m: Model) -> None:
    for s in (-1, 1):
        x0, x1 = sorted((s * INNER, s * OUTER))
        m.box("solid", x0, x1, FOOT, TOP, -7, 1.2, skip="b")
    m.box("solid", -OUTER + 1.8, OUTER - 1.8, FOOT, 7.3, BACK, SET, skip="b")
    m.box("solid", -INNER, INNER, FOOT, 0.12, SET, 0.6, skip="b")
    m.box("solid", -INNER, INNER, FLOOR - 0.65, FLOOR, SET, 0.45)
    m.box("solid", -INNER, INNER, FLOOR, FLOOR + 1.2, 0.08, 0.44)
    for i in range(1, 7):
        x = -INNER + i * 2 * INNER / 7
        m.box("solid", x - 0.25, x + 0.25, 0.1, FLOOR - 0.6, -0.05, 0.45, skip="tb")
    m.box("solid", -INNER, INNER, 7.2, 11.0, BACK + 3, SET - 3, skip="b")
    for i in range(3):
        m.box("solid", -2.6, 2.6, FOOT, 0.12 - 0.15 * (i + 1), 0.6 + i * 0.32, 0.92 + i * 0.32, skip="b")


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=28)
