"""Westgate Buildings on Commercial Street (1897): five bays of warm stone with bowed windows, a long iron balcony
and curved gables along the roof.

y 0 is the pavement at the middle of the front. `slope` is its rise to the right.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from parts import Model, build_levels, rect  # noqa: E402
from street import cornice, finial, light, pierced, rounded, segment, shopfront  # noqa: E402

STONE = "bath-stone #bd9d7c"
PALE = "bath-stone #c9ae8e"
CARVED = "bath-stone #b0906f"
PAINT = "painted-metal #d9d4c6"
IRON = "painted-metal #15181a"
LEAD = "painted-metal #565c60"
CREAM = "painted-metal #ddd2ac"
BRICK = "yellow-brick"

HALF = 10.0
FLANK = "rubble-stone #77706a"
BACK = -11.0
BAY = 4.0
FIRST, SECOND, THIRD, EAVES = 4.1, 8.5, 12.1, 14.7
OFF = -1.0
"""The door to the offices stands a little to the left of the middle."""


def make(params: dict):
    slope = params["slope"]
    foot = lambda x: slope * x  # noqa: E731

    def bow(m: Model, x: float) -> None:
        """A curved stone window on the second floor."""
        steps = 6 if m.near else 3
        half, out = 1.0, 0.6
        plan = [(x - half * math.cos(math.pi * i / steps), out * math.sin(math.pi * i / steps)) for i in range(steps + 1)]
        m.prism(PALE, plan, SECOND - 0.35, SECOND + 0.75, bottom=True)
        m.prism(PALE, plan, SECOND + 2.75, THIRD - 0.1, bottom=True)
        for i, ((ax, az), (bx, bz)) in enumerate(zip(plan, plan[1:])):
            size = math.hypot(bx - ax, bz - az)
            m.add("glass-office", [(ax, SECOND + 0.75, az), (bx, SECOND + 0.75, bz), (bx, SECOND + 2.75, bz), (ax, SECOND + 2.75, az)], [(0, 1, 2, 3)], [[(0.4 + i, 0.75), (0.4 + i + size, 0.75), (0.4 + i + size, 2.75), (0.4 + i, 2.75)]])
        if not m.far:
            for px, pz in plan[:: 2 if m.near else 1]:
                m.box(PALE, px - 0.09, px + 0.09, SECOND + 0.75, SECOND + 2.75, pz - 0.1, pz + 0.05, skip="bt")
            m.turned(CARVED, [(0.12, SECOND - 1.0), (0.4, SECOND - 0.7), (0.62, SECOND - 0.34)], 10 if m.near else 6, x, 0)

    def gable(m: Model, x: float, wide: float, high: float, lights: int, towers: bool) -> None:
        half = wide / 2
        y = EAVES + 0.2
        body = high * 0.62
        shape = [(x - half, y), (x + half, y), (x + half, y + body), *segment(x, y + body, wide * 0.86, high - body, 8 if m.near else 4), (x - half, y + body)]
        holes = [rect(x + (i - (lights - 1) / 2) * 0.95 - 0.34, x + (i - (lights - 1) / 2) * 0.95 + 0.34, y + 0.35, y + body - 0.25) for i in range(lights)]
        with m.at(0, 0, 0.05):
            m.panel(PALE, shape, [] if m.far else holes, 0, -1.8, inside="")
            for hole in holes:
                light(m, "office", hole, PAINT, 0.18, y - 0.6, (), (0.5,))
            if not m.far:
                m.box(PALE, x - half - 0.12, x + half + 0.12, y + body - 0.08, y + body + 0.1, -0.2, 0.2, skip="k")
                if m.near:
                    m.sweep(PALE, [(px, py + 0.04, 0.02) for px, py in segment(x, y + body, wide * 0.9, high - body + 0.05, 8)], [(-0.12, -0.08), (0.12, -0.08), (0.12, 0.08), (-0.12, 0.08)])
                finial(m, PALE, x, y + high, 0, 0.9)
            if towers:
                for side in (-1, 1):
                    m.turned(PALE, [(0.12, THIRD + 0.4), (0.42, THIRD + 1.1), (0.42, y + body), (0.5, y + body + 0.1), (0.5, y + body + 0.25), (0.34, y + body + 0.6), (0.0, y + body + 1.3)], 8, x + side * (half + 0.15), 0.1)

    def first(m: Model) -> list:
        """Three-light windows with a tall arch in the middle, and one great half circle over the door."""
        holes = []
        for i in (-2, -1, 1, 2):
            x = BAY * i
            holes += [(rounded(m, x, FIRST + 0.5, 1.35, 3.15), (0.5,), (0.6,))]
            for side in (-1, 1):
                holes.append((rect(x + side * 1.35 - 0.42, x + side * 1.35 + 0.42, FIRST + 0.5, FIRST + 2.5), (), (0.6,)))
                if m.near:
                    holes += [(rounded(m, x + side * 1.35 + dx, FIRST + 2.8, 0.34, 0.75), (), ()) for dx in (-0.22, 0.22)]
        half = 1.75
        n = 14 if m.near else 7
        great = [(half * math.cos(math.pi * i / n), FIRST + 1.55 + half * math.sin(math.pi * i / n)) for i in range(n + 1)]
        holes.append((great, (0.2, 0.4, 0.6, 0.8), (0.45,)))
        return holes

    def front(m: Model) -> None:
        holes = first(m)
        for i in range(-2, 3):
            x = BAY * i
            holes += [(rect(x + side * 1.45 - 0.33, x + side * 1.45 + 0.33, SECOND + 0.75, SECOND + 2.75), (), (0.68,)) for side in (-1, 1)]
            holes += [(rect(x + dx - 0.4, x + dx + 0.4, THIRD + 0.45, THIRD + 2.15), (), (0.5,)) for dx in (-1.15, 0, 1.15)]
        pierced(m, STONE, PALE, rect(-HALF, HALF, FIRST - 0.2, EAVES), [hole for hole, _, _ in holes], 0.26)
        for hole, bars, rails in holes:
            light(m, "office", hole, PAINT, 0.24, FIRST if hole[0][1] < SECOND else SECOND if hole[0][1] < THIRD else THIRD, bars, rails)
        for i in range(-2, 3):
            bow(m, BAY * i)
        if not m.far:
            for hole, _, _ in holes:
                if len(hole) > 4 and hole[0][1] < SECOND - 1.6 and max(x for x, _ in hole) - min(x for x, _ in hole) > 0.5:
                    m.frame(PALE, hole, 0.15, -0.02, 0.09, sill=False)
            # Leaves and scrolls beside the great window.
            if m.near:
                for side in (-1, 1):
                    m.panel(CARVED, [(side * 1.95, FIRST + 3.75), (side * 1.95, FIRST + 2.4), (side * 1.75, FIRST + 2.75), (side * 1.2, FIRST + 3.3), (side * 0.6, FIRST + 3.62), (side * 0.6, FIRST + 3.75)][:: -side], [], 0.05, 0)
                    for k in range(5):
                        a = math.radians(35 + k * 14)
                        cx, cy = side * (1.78 - k * 0.2), FIRST + 3.05 + k * 0.13
                        ring = [(cx + 0.12 * math.cos(math.tau * q / 7 + a), cy + 0.12 * math.sin(math.tau * q / 7 + a), 0.07) for q in range(7)]
                        m.rod(CARVED, ring, 0.03, 4, up=(0, 0, 1), closed=True)
        for x in [BAY * (i + 0.5) for i in range(-3, 3)]:
            if not m.far:
                m.box(PALE, max(-HALF, x - 0.13), min(HALF, x + 0.13), FIRST - 0.1, THIRD - 0.2, -0.05, 0.12, skip="kbt")
        m.box(PALE, -HALF, HALF, FIRST + 4.0, FIRST + 4.2, -0.05, 0.16, skip="k")
        cornice(m, PALE, -HALF, HALF, EAVES - 0.25, 0.45, 0.4)
        # The iron balcony on its brackets.
        y = THIRD - 0.05
        m.box(PALE, -HALF, HALF, y - 0.02, y + 0.12, -0.05, 0.95, skip="k")
        if m.far:
            m.box(IRON, -HALF, HALF, y + 0.12, y + 0.95, 0.88, 0.92, skip="b")
        else:
            for yy in (y + 0.2, y + 0.98):
                m.box(IRON, -HALF, HALF, yy, yy + 0.05, 0.87, 0.92)
            for i in range(21 if m.near else 0):
                px = -HALF + 0.05 + i * (2 * HALF - 0.1) / 20
                m.box(IRON, px - 0.03, px + 0.03, y + 0.1, y + 1.12, 0.87, 0.93, skip="b")
            for i in range(60 if m.near else 20):
                px = -HALF + (i + 0.5) * 2 * HALF / (60 if m.near else 20)
                r = 0.15
                if m.near:
                    m.rod(IRON, [(px + r * math.cos(math.tau * q / 8), y + 0.6 + 0.32 * math.sin(math.tau * q / 8), 0.895) for q in range(8)], 0.014, 3, up=(0, 0, 1), closed=True)
                else:
                    m.box(IRON, px - 0.03, px + 0.03, y + 0.12, y + 0.98, 0.88, 0.91, skip="btk")
            for x in [BAY * (i + 0.5) for i in range(-3, 3)]:
                for dx in (-0.25, 0.25):
                    if abs(x + dx) < HALF:
                        m.box(PALE, x + dx - 0.11, x + dx + 0.11, y - 0.8, y, 0, 0.75, skip="k", chamfer=0.16)

    def street(m: Model) -> None:
        shops = ((-HALF, -5.6, "painted-metal #26356e", "SMART REPAIRS", 0.75), (-5.6, OFF - 1.2, "painted-metal #26356e", "WICK & WAX", 0.25), (OFF + 1.2, 5.0, "painted-metal #5a1f28", "TARTAN & TWEED", 0.7), (5.0, HALF, "painted-metal #24483a", "Y BWTHYN TE", 0.3))
        for a, b, paint, name, door in shops:
            shopfront(m, a + 0.06, b - 0.06, FIRST - 0.15, paint, CREAM, name, foot=foot, door=door)
        # The offices' own doorway, under a broken pediment with a shield.
        x = OFF
        base = foot(x)
        with m.at(x, 0, 0.12):
            if m.far:
                m.box(PALE, -1.2, 1.2, base - 0.5, FIRST - 0.2, -0.6, 0.12, skip="kb")
            else:
                hole = rounded(m, 0, base, 1.3, 2.9)
                m.panel(PALE, rect(-1.2, 1.2, base - 0.01, FIRST + 0.3), [hole], 0.1, -0.7, inside="")
                m.box("timber-painted #3d2417", -0.65, 0.65, base, base + 2.2, -0.6, -0.52, skip="kb")
                m.glass("office", -0.65, 0.65, base + 2.2, base + 2.9, -0.56, base + 1)
                for side in (-1, 1):
                    m.box(PALE, side * 0.98 - 0.16, side * 0.98 + 0.16, base - 0.3, FIRST - 0.35, 0.1, 0.3, skip="kb", chamfer=0.03)
                m.box(PALE, -1.3, 1.3, FIRST - 0.35, FIRST - 0.1, 0, 0.42, skip="k")
                m.panel(CARVED, [(1.2, FIRST - 0.1), *segment(0, FIRST - 0.1, 2.4, 0.95, 8), (-1.2, FIRST - 0.1)][1:-1], [], 0.22, 0)
                m.sweep(PALE, [(px, py + 0.05, 0.2) for px, py in segment(0, FIRST - 0.1, 2.5, 1.0, 10 if m.near else 5)], [(-0.2, -0.09), (0.2, -0.09), (0.24, 0.09), (-0.2, 0.09)])
                m.text("painted-metal #6b4d34", "WASTEGATE BUILDINGS", 0.17, 0, FIRST - 0.31, 0.42, 0.02)
                m.panel(PALE, [(-0.28, FIRST + 0.45), (0, FIRST + 0.05), (0.28, FIRST + 0.45), (0.28, FIRST + 0.68), (-0.28, FIRST + 0.68)], [], 0.34, 0.2)

    def building(m: Model) -> None:
        front(m)
        street(m)
        gable(m, 0, 4.0, 4.0, 3, True)
        for i in (-2, -1, 1, 2):
            gable(m, BAY * i, 2.2, 2.8, 2, False)
        # A steep lead roof behind the gables.
        m.prism(LEAD, [(-HALF, 0.1), (HALF, 0.1), (HALF, BACK), (-HALF, BACK)], EAVES + 0.15, 18.0, taper=[(-HALF, -2.6), (HALF, -2.6), (HALF, BACK + 2.4), (-HALF, BACK + 2.4)])
        for x in (-HALF + 0.5, 6.0, -6.0, HALF - 0.5):
            m.box(STONE, x - 0.45, x + 0.45, EAVES, 20.0, -4.6, -2.8, skip="b")
            if not m.far:
                m.box(PALE, x - 0.55, x + 0.55, 19.6, 19.85, -4.7, -2.7)
                for k in range(4):
                    m.turned("clay-roof", [(0.12, 20.0), (0.1, 20.55), (0.13, 20.65), (0.06, 20.65)], 7 if m.near else 5, x, -4.35 + k * 0.43)
        for x, turn in ((HALF, 90), (-HALF, -90)):
            with m.at(x, 0, BACK / 2, turn):
                m.panel(FLANK, rect(BACK / 2, -BACK / 2, -1.0, EAVES + 0.2))
        with m.at(0, 0, BACK, 180):
            m.panel(BRICK, rect(-HALF, HALF, -1.0, EAVES + 0.2))
            for i in range(6):
                x = -HALF + 1.7 + i * 3.3
                for y in (4.8, 9.2, 12.4):
                    m.glass("office", x - 0.5, x + 0.5, y, y + 1.6, 0.02, y - 0.9)

    def solid(m: Model) -> None:
        m.box("solid", -HALF, HALF, -1.0, EAVES + 0.2, BACK, 0.14, skip="b")
        m.box("solid", -HALF, HALF, EAVES + 0.2, 18.0, BACK + 2, -2.2, skip="b")

    return building, solid


def build(params: dict) -> None:
    build_levels(*make(params), seed=97)
