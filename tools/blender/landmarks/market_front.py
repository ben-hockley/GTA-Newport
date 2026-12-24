"""The High Street end of Newport Market (1934): plain pale Portland stone on a granite foot, with a way through.

y 0 is the pavement at the middle of the front, which climbs to the right as `slope` says. A passage runs
down through the building to the hall behind it.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from parts import Model, build_levels, rect  # noqa: E402
from street import balustrade, cornice, light, pierced, shopfront  # noqa: E402

STONE = "bath-stone #cfcbbd"
SHADE = "bath-stone #b9b4a4"
GRANITE = "render #77736c"
STEEL = "painted-metal #2f4a44"
BLUE = "painted-metal #1f3a7d"
CREAM = "painted-metal #d8cfb2"
DARK = "painted-metal #1b1f22"
TILES = "painted-metal #c9c4b4"
SIGN = "light-sign"

HALF = 11.0
BACK = -8.8
WAY = 2.1
"""Half the width of the passage."""
WAY_HIGH = 3.5
FIRST, SECOND, THIRD, TOP = 4.5, 8.0, 11.3, 14.2
XS = (-9.2, -6.6, -4.0, 0.0, 4.0, 6.6, 9.2)


def make(params: dict):
    slope, drop = params["slope"], params["drop"]
    foot = lambda x: slope * x  # noqa: E731

    def windows(m: Model) -> None:
        holes, marks = [], []
        for x in XS:
            wide = 1.9 if x == 0 else 1.45
            for floor, high in ((FIRST, 1.75), (SECOND, 1.95), (THIRD, 1.35)):
                holes.append(rect(x - wide / 2, x + wide / 2, floor + 0.85, floor + 0.85 + high))
                marks.append((wide, floor))
        pierced(m, STONE, SHADE, rect(-HALF, HALF, FIRST - 0.2, TOP), holes, 0.26)
        for hole, (wide, floor) in zip(holes, marks):
            light(m, "office", hole, STEEL, 0.22, floor, (0.33, 0.66), (0.3, 0.55, 0.8))
            if not m.far:
                m.box(STONE, hole[0][0] - 0.12, hole[1][0] + 0.12, hole[0][1] - 0.18, hole[0][1], -0.05, 0.12, skip="k")
        if m.near:
            # Channels in the stone of the first floor.
            for i in range(1, 7):
                y = FIRST + i * 0.5
                spans, at = [], -HALF
                for x in XS:
                    wide = 1.9 if x == 0 else 1.45
                    if FIRST + 0.7 < y < FIRST + 2.65:
                        spans.append((at, x - wide / 2 - 0.02))
                        at = x + wide / 2 + 0.02
                for a, b in [*spans, (at, HALF)]:
                    m.box("painted-metal #7d796d", a, b, y - 0.02, y + 0.02, -0.01, 0.004, skip="klrbt")
        # Three windows of the second floor have a frame, a pediment and a small balcony.
        for x in (XS[1], 0.0, XS[5]):
            wide = (1.9 if x == 0 else 1.45) / 2
            if m.far:
                m.box(STONE, x - wide - 0.4, x + wide + 0.4, SECOND + 2.95, SECOND + 3.4, 0, 0.35, skip="k")
                m.box(STONE, x - wide - 0.4, x + wide + 0.4, SECOND - 0.1, SECOND + 0.8, 0, 0.6, skip="k")
                continue
            for side in (-1, 1):
                px = x + side * (wide + 0.24)
                m.box(STONE, px - 0.16, px + 0.16, SECOND + 0.8, SECOND + 2.95, -0.05, 0.22, skip="kbt")
                m.box(STONE, px - 0.14, px + 0.14, SECOND - 0.55, SECOND - 0.1, 0, 0.5, skip="k", chamfer=0.1)
            m.box(STONE, x - wide - 0.5, x + wide + 0.5, SECOND + 2.95, SECOND + 3.13, -0.05, 0.36, skip="k")
            m.panel(STONE, [(x - wide - 0.55, SECOND + 3.13), (x + wide + 0.55, SECOND + 3.13), (x, SECOND + 3.72)], [], 0.4, 0)
            m.box(STONE, x - wide - 0.5, x + wide + 0.5, SECOND - 0.1, SECOND + 0.06, -0.05, 0.75, skip="k", chamfer=0.03)
            with m.at(0, 0, 0.62):
                balustrade(m, STONE, x - wide - 0.42, x + wide + 0.42, SECOND + 0.06, 0, 0.78)

    def street(m: Model) -> None:
        """Shops under a long flat canopy."""
        shops = ((-HALF + 0.5, -6.9, BLUE, "CAFFI WYSG", 0.75), (-6.7, -WAY - 0.35, DARK, "LLYFRAU · BOOKS", 0.25), (WAY + 0.35, 6.7, DARK, "DAFFODIL DELI", 0.75), (6.9, HALF - 0.5, BLUE, "VALLEY VINYL", 0.25))
        for a, b, paint, name, door in shops:
            shopfront(m, a, b, 3.75, paint, CREAM, name, foot=foot, fascia=0.72, door=door)
        m.box(GRANITE, -HALF, HALF, 3.75, FIRST + 0.1, -0.4, 0.05, skip="k")
        for x0, x1 in ((-HALF, -HALF + 0.5), (-6.9, -6.7), (-WAY - 0.35, -WAY), (WAY, WAY + 0.35), (6.7, 6.9), (HALF - 0.5, HALF)):
            m.box(GRANITE, x0, x1, min(foot(x0), foot(x1)) - 0.6, 3.8, -0.4, 0.16, skip="kbt")
        m.box(STONE, -HALF + 0.2, HALF - 0.2, 4.12, 4.36, 0, 1.7, skip="k")
        if m.near:
            m.box(BLUE, -HALF + 0.19, HALF - 0.19, 4.2, 4.28, 1.69, 1.72, skip="k")
            for i in range(9):
                x = -9.6 + i * 2.4
                m.box("light-tube", x - 0.35, x + 0.35, 4.09, 4.12, 0.7, 0.85, skip="t")
        if m.far:
            return
        # The name stands on the canopy.
        m.text(BLUE, "MARCHNAD CASNEWYDD   NEWPORT MARKET", 0.55, 0, 4.4, 1.5, 0.08)
        m.box(BLUE, -8.2, 8.2, 4.36, 4.41, 1.5, 1.58)

    def passage(m: Model) -> None:
        z1 = BACK
        # Its floor slopes down to the hall.
        m.add("paving-slabs", [(-WAY, foot(-WAY), 0.05), (WAY, foot(WAY), 0.05), (WAY, -drop, z1), (-WAY, -drop, z1)], [(0, 1, 2, 3)])
        for side in (-1, 1):
            x = side * WAY
            wall = [(x, foot(x) - 0.3, 0), (x, -drop - 0.3, z1), (x, WAY_HIGH, z1), (x, WAY_HIGH, 0)]
            m.add(TILES, wall, [(0, 1, 2, 3) if side < 0 else (3, 2, 1, 0)])
            if m.near:
                band = [(x - side * 0.02, foot(x) + 1.0, 0), (x - side * 0.02, -drop + 1.0, z1), (x - side * 0.02, -drop + 1.18, z1), (x - side * 0.02, foot(x) + 1.18, 0)]
                m.add(BLUE, band, [(0, 1, 2, 3) if side < 0 else (3, 2, 1, 0)])
        m.add(CREAM, [(-WAY, WAY_HIGH, 0), (WAY, WAY_HIGH, 0), (WAY, WAY_HIGH, z1), (-WAY, WAY_HIGH, z1)], [(3, 2, 1, 0)])
        m.box(STONE, -WAY, WAY, WAY_HIGH, 3.8, -0.4, 0.05, skip="ktlr")
        if m.far:
            return
        m.text(SIGN, "I'R FARCHNAD  ·  TO THE MARKET", 0.2, 0, WAY_HIGH + 0.02, 0.05, 0.02)
        for z in (-1.6, -4.4, -7.2):
            m.box("light-tube", -0.7, 0.7, WAY_HIGH - 0.09, WAY_HIGH - 0.01, z - 0.08, z + 0.08, skip="t")

    def crest(m: Model) -> None:
        """A stepped badge on each side of the top floor, in the fashion of its year."""
        if not m.near:
            return
        for x in (-10.45, 10.45):
            for w, y0, y1, z in ((0.3, 9.2, 10.4, 0.08), (0.2, 9.0, 10.65, 0.12), (0.08, 8.8, 10.9, 0.16)):
                m.box("painted-metal #3a3f3f", x - w, x + w, y0, y1, 0, z, skip="k")

    def front(m: Model) -> None:
        windows(m)
        street(m)
        passage(m)
        crest(m)
        m.box(STONE, -HALF, HALF, SECOND - 0.12, SECOND + 0.12, -0.1, 0.13, skip="k")
        cornice(m, STONE, -HALF - 0.1, HALF + 0.1, TOP, 0.55, 0.7)
        m.box(STONE, -HALF, HALF, TOP + 0.5, TOP + 1.25, -0.45, 0, skip="b")
        for side, turn in ((-1, -90), (1, 90)):
            with m.at(side * HALF, 0, BACK / 2, turn):
                half = -BACK / 2
                m.panel(STONE, rect(-half, half, -drop - 0.8, TOP))
                for x in (-2.4, 0, 2.4):
                    for floor in (FIRST, SECOND, THIRD):
                        m.glass("office", x - 0.6, x + 0.6, floor + 0.85, floor + 2.5, 0.02, floor)
                        if not m.far:
                            m.frame(SHADE, rect(x - 0.6, x + 0.6, floor + 0.85, floor + 2.5), 0.12, 0, 0.06)
                cornice(m, STONE, -half, half, TOP, 0.55, 0.7, teeth=False)
                m.box(STONE, -half, half, TOP + 0.5, TOP + 1.25, -0.4, 0, skip="b")
        # Towards the hall.
        with m.at(0, 0, BACK, 180):
            m.panel("yellow-brick", rect(-HALF, HALF, -drop - 0.8, TOP + 1.25), [rect(-WAY, WAY, -drop - 0.7, WAY_HIGH)])
            for x in XS:
                for floor in (FIRST, SECOND, THIRD):
                    m.glass("store", x - 0.6, x + 0.6, floor + 0.85, floor + 2.4, 0.02, floor)
            if not m.far:
                m.frame(STONE, rect(-WAY, WAY, -drop, WAY_HIGH), 0.3, 0, 0.1, sill=False)
        m.box("roofing-felt", -HALF + 0.3, HALF - 0.3, TOP + 0.3, TOP + 0.5, BACK, -0.3, skip="bfklr")
        # A flagpole with the city's colours, over the way in.
        if not m.far:
            m.rod(CREAM, [(0, TOP + 1.2, -0.7), (0, TOP + 7.2, -0.7)], 0.05, 6, up=(0, 0, 1))
            points = [(0.05 + i * 0.32, TOP + 5.6 - 0.05 * i, -0.7 + 0.12 * (-1) ** i * (i > 0)) for i in range(7)]
            for slot, y0, y1 in (("painted-metal #c79a2c", 0, 0.7), ("painted-metal #1c1c1c", 0.7, 1.4)):
                n = len(points)
                quads = [(i, i + 1, i + 1 + n, i + n) for i in range(n - 1)]
                m.add(slot, [(x, y + y0, z) for x, y, z in points] + [(x, y + y1, z) for x, y, z in points], quads + [f[::-1] for f in quads])

    def solid(m: Model) -> None:
        s = "solid"
        for side in (-1, 1):
            m.box(s, *sorted((side * WAY, side * HALF)), -drop - 1.2, WAY_HIGH, BACK, 0.12, skip="b")
        m.box(s, -HALF, HALF, WAY_HIGH, TOP + 1.25, BACK, 0.05)
        m.box(s, -HALF + 0.2, HALF - 0.2, 4.12, 4.36, 0, 1.7)
        m.add(s, [(-WAY - 0.1, foot(-WAY), 0.05), (WAY + 0.1, foot(WAY), 0.05), (WAY + 0.1, -drop, BACK), (-WAY - 0.1, -drop, BACK)], [(0, 1, 2, 3)])

    return front, solid


def build(params: dict) -> None:
    build_levels(*make(params), seed=34)
