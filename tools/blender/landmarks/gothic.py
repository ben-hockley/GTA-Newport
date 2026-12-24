"""The French Gothic row at the top of Commercial Street (1892-94): grey stone, white pointed windows and steep roofs.

y 0 is the pavement at the middle of the front. The street falls to the right, as `foot` says: pairs of metres
along the front and height.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from fronts import chimney  # noqa: E402
from parts import Model, build_levels, rect  # noqa: E402
from street import cornice, light, pierced, pointed, shopfront  # noqa: E402

STONE = "rubble-stone #6f6d68"
WHITE = "render #ddd8c8"
TRIM = "painted-metal #dcd8ca"
BUFF = "yellow-brick"
BLACK = "painted-metal #15181a"
SLATE = "slate-roof"
LEAD = "painted-metal #565c60"

HALF = 16.0
BACK = -11.0
FIRST, SECOND, EAVES = 4.6, 8.3, 11.3
CORNER = (-16.0, -7.2)
GREAT = (6.6, 16.0)
KERB = 2.2
"""How far the rounded corner reaches along each face."""


def make(params: dict):
    line = params["foot"]

    def foot(x: float) -> float:
        for (x0, y0), (x1, y1) in zip(line, line[1:]):
            if x <= x1:
                return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
        return line[-1][1]

    def lancets(m: Model, x0: float, x1: float, y: float, high: float, count: int, wide: float) -> list:
        step = (x1 - x0) / count
        return [pointed(m, x0 + step * (i + 0.5), y, wide, high) for i in range(count)]

    def dress(m: Model, holes, floor: float) -> None:
        for hole in holes:
            light(m, "office", hole, TRIM, 0.2, floor, (0.5,), (0.45,))
            if not m.far:
                m.frame(WHITE, hole, 0.17, -0.02, 0.09)

    def oriel(m: Model, x0: float, x1: float, count: int, y0: float = FIRST + 0.35, high: float = 3.0) -> None:
        """A broad white window that leans out over the shop, with a row of pointed lights."""
        out = 0.75
        cheek = 0.6
        plan = [(x0, 0), (x0 + cheek, out), (x1 - cheek, out), (x1, 0)]
        m.prism(BLACK, plan, y0 - 0.25, y0 + 0.55, bottom=True)
        m.prism(WHITE, plan, y0 + high - 0.35, y0 + high, bottom=True)
        a, b, sill, top = x0 + cheek, x1 - cheek, y0 + 0.55, y0 + high - 0.35
        holes = lancets(m, a, b, sill + 0.05, top - sill - 0.12, count, (b - a) / count - 0.16)
        with m.at(0, 0, out):
            pierced(m, WHITE, TRIM, rect(a, b, sill, top), holes, 0.14)
            for hole in holes:
                light(m, "office", hole, TRIM, 0.12, FIRST, (), (0.45,))
                if m.near:
                    m.frame(TRIM, hole, 0.05, 0, 0.05, sill=False)
        turn = math.degrees(math.atan2(out, cheek))
        size = math.hypot(out, cheek)
        for x, side in ((x0, -1), (x1, 1)):
            with m.at(x - side * cheek / 2, 0, out / 2, side * turn):
                hole = pointed(m, 0, sill + 0.05, size - 0.3, top - sill - 0.12)
                pierced(m, WHITE, TRIM, rect(-size / 2, size / 2, sill, top), [hole], 0.12)
                light(m, "office", hole, TRIM, 0.1, FIRST)
        if m.near:
            m.prism(LEAD, [(x0 - 0.1, 0), (x0 + cheek - 0.1, out + 0.12), (x1 - cheek + 0.1, out + 0.12), (x1 + 0.1, 0)], y0 + high, y0 + high + 0.1, bottom=True)
            for i in range(count + 1):
                x = a + (b - a) * i / count
                m.turned(TRIM, [(0.055, sill), (0.05, top - 0.95), (0.09, top - 0.88), (0.06, top - 0.8)], 6, x, out + 0.03)

    def gablet(m: Model, x: float, y: float, wide: float, high: float, z: float = 0.05) -> None:
        """A tall white dormer: two pointed lights under a round one, in a steep crocketed gable."""
        half = wide / 2
        body = high * 0.52
        shape = [(x - half, y), (x + half, y), (x + half, y + body), (x, y + high), (x - half, y + body)]
        lights = [pointed(m, x + side * wide * 0.2, y + 0.3, wide * 0.3, body * 0.86) for side in (-1, 1)]
        with m.at(0, 0, z):
            if m.far:
                m.panel(WHITE, shape, [], 0, -2.0)
                for hole in lights:
                    light(m, "office", hole, TRIM)
                return
            eye_y, r = y + body + 0.28 * wide * 0.55, wide * 0.115
            eye = [(x + r * math.cos(math.tau * i / 10), eye_y + r * math.sin(math.tau * i / 10)) for i in range(10)]
            m.panel(WHITE, shape, [*lights, eye], 0, -2.2, reveal=TRIM, inside="")
            for hole in lights:
                light(m, "office", hole, TRIM, 0.18, y - 0.5, (), (0.4,))
            m.add("glass-office", [(x - r, eye_y - r, -0.16), (x + r, eye_y - r, -0.16), (x + r, eye_y + r, -0.16), (x - r, eye_y + r, -0.16)], [(0, 1, 2, 3)], [[(0.5, 1), (0.7, 1), (0.7, 1.2), (0.5, 1.2)]])
            for side in (-1, 1):
                m.bar(WHITE, (x + side * (half + 0.14), y + body - 0.18, 0.02), (x, y + high + 0.1, 0.02), 0.2, 0.3)
                m.box(WHITE, x + side * half - 0.13, x + side * half + 0.13, y - 0.1, y + body, -0.1, 0.16, skip="k")
                if m.near:
                    m.turned(WHITE, [(0.15, y + body), (0.09, y + body + 0.2), (0, y + body + 0.75)], 6, x + side * (half + 0.02), 0.04)
                    # Crockets up both edges.
                    for i in range(1, 5):
                        t = i / 5
                        px, py = x + side * (half + 0.14) * (1 - t), y + body - 0.1 + (high - body + 0.2) * t
                        m.turned(WHITE, [(0.05, py + 0.05), (0.1, py + 0.16), (0, py + 0.26)], 5, px + side * 0.08, 0.02)
                    m.frame(WHITE, eye, 0.07, 0, 0.07)
                    for hole in lights:
                        m.frame(WHITE, hole, 0.07, 0, 0.08, sill=False)
            m.box(WHITE, x - half - 0.1, x + half + 0.1, y - 0.12, y + 0.08, -0.2, 0.22, skip="k")
            m.turned(BLACK, [(0.05, y + high + 0.1), (0.03, y + high + 0.55), (0.1, y + high + 0.62), (0, y + high + 0.95)], 5, x, 0.02)

    def pavilion(m: Model, x0: float, x1: float, back: float, top: float, neck: float = 0.38, front: float = 0.3, cut: float = 0) -> None:
        """A steep roof that curves in towards a flat top with an iron crown. `cut` takes off its front left corner."""
        cx, half = (x0 + x1) / 2, (x1 - x0) / 2
        cz, deep = (front + back) / 2, (front - back) / 2
        y0 = EAVES + 0.35
        rings = [(1.0, 0.0), (0.74, 0.32), (0.55, 0.66), (neck, 1.0)] if not m.far else [(1.0, 0.0), (neck, 1.0)]

        def square(k: float):
            c = cut * max(0.0, (k - neck) / (1 - neck)) + 0.001 * (cut > 0)
            front_left = [(cx - half * k, cz + deep * k - c), (cx - half * k + c, cz + deep * k)] if cut else [(cx - half * k, cz + deep * k)]
            return [*front_left, (cx + half * k, cz + deep * k), (cx + half * k, cz - deep * k), (cx - half * k, cz - deep * k)]

        for (k0, t0), (k1, t1) in zip(rings, rings[1:]):
            m.prism(SLATE, square(k0), y0 + (top - y0) * t0, y0 + (top - y0) * t1, taper=square(k1), top=False)
        m.prism(LEAD, square(neck + 0.03), top - 0.05, top + 0.1)
        if m.far:
            return
        w, d = half * neck, deep * neck
        for a, b in (((cx - w, cz + d), (cx + w, cz + d)), ((cx + w, cz + d), (cx + w, cz - d)), ((cx + w, cz - d), (cx - w, cz - d)), ((cx - w, cz - d), (cx - w, cz + d))):
            for y in (top + 0.2, top + 0.72):
                m.bar(BLACK, (a[0], y, a[1]), (b[0], y, b[1]), 0.045)
            size = math.dist(a, b)
            count = max(2, round(size / (0.28 if m.near else 0.6)))
            for i in range(count + 1):
                x, z = (a[k] + (b[k] - a[k]) * i / count for k in range(2))
                m.box(BLACK, x - 0.018, x + 0.018, top + 0.1, top + (0.95 if i % 2 == 0 else 0.72), z - 0.018, z + 0.018, skip="b")
        for px in (cx - w, cx + w):
            for pz in (cz - d, cz + d):
                m.turned(BLACK, [(0.05, top + 0.1), (0.04, top + 1.1), (0.1, top + 1.2), (0, top + 1.6)], 5, px, pz)

    def corner(m: Model) -> None:
        """The house at the square, round the corner of the street."""
        x0, x1 = CORNER
        a = x0 + KERB
        # Commercial Street.
        holes = lancets(m, a + 0.2, x1 - 0.3, SECOND + 0.65, 2.0, 4, 0.95)
        pierced(m, STONE, WHITE, rect(a, x1, FIRST - 0.2, EAVES), holes, 0.22)
        dress(m, holes, SECOND)
        oriel(m, a + 0.45, x1 - 0.5, 4)
        shopfront(m, a, x1 - 0.1, FIRST - 0.2, BLACK, TRIM, "PRYDE & PRICE", foot=foot, door=0.5)
        # The corner itself, as two flat faces, then the side towards the square.
        for i in range(2):
            with m.at(a, 0, -KERB, -22.5 - 45 * i):
                half = KERB * math.tan(math.radians(22.5))
                with m.at(0, 0, KERB):
                    hole2, hole1 = pointed(m, 0, SECOND + 0.65, 0.85, 2.0), pointed(m, 0, FIRST + 0.9, 0.95, 2.2)
                    pierced(m, STONE, WHITE, rect(-half, half, FIRST - 0.2, EAVES), [hole2, hole1], 0.22)
                    dress(m, [hole2], SECOND)
                    dress(m, [hole1], FIRST)
                    shopfront(m, -half, half, FIRST - 0.2, BLACK, TRIM, foot=lambda _: foot(x0))
                    cornice(m, WHITE, -half - 0.12, half + 0.12, EAVES - 0.25, 0.5, 0.5, teeth=False)
        with m.at(x0, 0, 0, -90):
            low, high = BACK, -KERB
            holes = lancets(m, low + 0.4, high - 0.1, SECOND + 0.65, 2.0, 5, 0.95)
            lower = lancets(m, low + 0.4, high - 0.1, FIRST + 0.9, 2.2, 5, 1.0)
            pierced(m, STONE, WHITE, rect(low, high, FIRST - 0.2, EAVES), [*holes, *lower], 0.22)
            dress(m, holes, SECOND)
            dress(m, lower, FIRST)
            shopfront(m, low, high, FIRST - 0.2, BLACK, TRIM, "PRYDE & PRICE", foot=lambda _: foot(x0), door=0.15)
            cornice(m, WHITE, low, high, EAVES - 0.25, 0.5, 0.5)
            m.box(WHITE, low, high, SECOND - 0.1, SECOND + 0.12, -0.05, 0.12, skip="k")
            gablet(m, (low + high) / 2, EAVES + 0.2, 2.9, 5.0)
        gablet(m, (a + x1) / 2 - 0.1, EAVES + 0.2, 2.9, 5.0)
        pavilion(m, x0 - 0.3, x1, BACK, 18.6, 0.42, cut=1.9)

    def houses(m: Model) -> None:
        names = (("CASTLE CARDS", "painted-metal #7a2430", 0.75), ("HWYL!", "painted-metal #1f4a4a", 0.25), ("MISS MABEL", "painted-metal #3a2a4e", 0.75))
        x0, x1 = CORNER[1], GREAT[0]
        step = (x1 - x0) / 3
        for i, (name, paint, door) in enumerate(names):
            a, b = x0 + step * i, x0 + step * (i + 1)
            count = 3 if i % 2 == 0 else 4
            holes = lancets(m, a + 0.25, b - 0.25, SECOND + 0.65, 2.0, count, 0.82)
            pierced(m, STONE, WHITE, rect(a, b, FIRST - 0.2, EAVES), holes, 0.22)
            dress(m, holes, SECOND)
            oriel(m, a + 0.55, b - 0.55, 3)
            shopfront(m, a + 0.05, b - 0.05, FIRST - 0.2, paint, TRIM, name, foot=foot, door=door)
            if not m.far:
                m.box(WHITE, a - 0.14, a + 0.14, FIRST - 0.2, EAVES - 0.2, -0.05, 0.12, skip="kbt")
            gablet(m, (a + b) / 2, EAVES + 0.2, 2.1, 3.6)
        # One slate slope for the three of them.
        ridge = 15.2
        m.add(SLATE, [(x0, EAVES + 0.3, 0.25), (x1, EAVES + 0.3, 0.25), (x1, ridge, BACK / 2), (x0, ridge, BACK / 2), (x0, EAVES + 0.3, BACK), (x1, EAVES + 0.3, BACK)], [(0, 1, 2, 3), (5, 4, 3, 2)])
        for x in (x0 + step, x0 + 2 * step):
            chimney(m, BUFF, WHITE, x, -3.4, EAVES + 1.5, 17.2, 0.8, 2.0, 4)

    def great(m: Model) -> None:
        """The tallest house, with its wall of glass and two crowned roofs."""
        x0, x1 = GREAT
        count = 8
        step = (x1 - x0 - 0.8) / count
        holes = [rect(x0 + 0.4 + step * i + 0.13, x0 + 0.4 + step * (i + 1) - 0.13, SECOND + 0.45, EAVES - 0.35) for i in range(count)]
        pierced(m, WHITE, TRIM, rect(x0, x1, FIRST - 0.2, EAVES), holes, 0.22)
        for hole in holes:
            light(m, "office", hole, TRIM, 0.2, SECOND, (), (0.68,))
            if m.near:
                m.turned(WHITE, [(0.1, SECOND + 0.45), (0.075, SECOND + 0.6), (0.07, EAVES - 0.75), (0.13, EAVES - 0.55), (0.13, EAVES - 0.4)], 7, hole[1][0] + 0.13, 0.06)
        oriel(m, x0 + 0.5, x1 - 0.5, 6, high=3.2)
        shopfront(m, x0 + 0.05, x1 - 0.05, FIRST - 0.2, BLACK, TRIM, "THE LUGGAGE ROOM", foot=foot, door=0.5, fascia=0.9)
        middle = (x0 + x1) / 2
        for a, b in ((x0, middle), (middle, x1)):
            pavilion(m, a, b, BACK, 19.4, 0.3)
            gablet(m, (a + b) / 2, EAVES + 0.25, 2.9, 5.6)
        if not m.far:
            for x in (x0, x1):
                m.box(WHITE, x - 0.16, x + 0.16, FIRST - 0.2, EAVES - 0.2, -0.05, 0.2, skip="kbt")

    def row(m: Model) -> None:
        corner(m)
        houses(m)
        great(m)
        cornice(m, WHITE, CORNER[0] + KERB, HALF, EAVES - 0.25, 0.5, 0.55, teeth=False)
        m.box(WHITE, CORNER[0] + KERB, GREAT[0], SECOND - 0.1, SECOND + 0.12, -0.05, 0.12, skip="k")
        if not m.far:
            # Brackets under the eaves.
            count = 40
            for i in range(count + 1):
                x = CORNER[0] + KERB + (HALF - CORNER[0] - KERB) * i / count
                m.box(WHITE, x - 0.07, x + 0.07, EAVES - 0.5, EAVES - 0.2, 0, 0.38, skip="kt")
        low = min(y for _, y in line) - 4.5
        with m.at(0, 0, BACK, 180):
            m.panel(BUFF, rect(-HALF, HALF, low, EAVES + 0.4))
            for i in range(9):
                x = -HALF + 1.9 + i * 3.5
                for y in (1.0, FIRST + 0.9, SECOND + 0.7):
                    m.glass("store", x - 0.5, x + 0.5, y, y + 1.6, 0.02, y - 0.9)
        m.box(BUFF, -HALF, HALF, low, EAVES + 0.4, BACK, -0.05, skip="fkbtl")
        m.box(BUFF, -HALF, HALF, low, foot(-HALF) - 0.4, BACK, -KERB, skip="fkbtr")

    def solid(m: Model) -> None:
        low = min(y for _, y in line) - 4.5
        a = CORNER[0]
        plan = [(a + KERB, 0.12), (HALF, 0.12), (HALF, BACK), (a, BACK), (a - 0.1, -KERB), (a + 0.6, -0.6)]
        m.prism("solid", plan, low, EAVES + 0.3)
        m.box("solid", -HALF + 0.8, HALF - 0.8, EAVES + 0.3, 15.4, BACK + 1.5, -1.6, skip="b")

    return row, solid


def build(params: dict) -> None:
    build_levels(*make(params), seed=92)
