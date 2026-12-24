"""The front of the Westgate Hotel (1886) on its corner of Westgate Square.

z 0 is the Commercial Street front, which looks towards +z. The square lies at the right-hand end, round a
curved corner. y 0 is the pavement near that corner.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from fronts import Opening, chimney, front  # noqa: E402
from parts import Model, build_levels, rect  # noqa: E402

STONE = "rubble-stone #6a6660"
PALE = "bath-stone #cdbf9f"
SHOP = "render #cfc6ae"
PAINT = "painted-metal #dcd9cd"
BLUE = "painted-metal #2b459a"
GOLD = "painted-metal #a98a45"
SLATE = "slate-roof"
LEAD = "painted-metal #62686b"
BUFF = "yellow-brick"
DOOR = "timber-painted #4a2f22"
SIGN = "light-sign"

X0, X1, BACK = -12.0, 12.0, -15.0
CURVE = 4.0
FACETS = 3
FIRST, SECOND, THIRD, EAVES, TOP = 4.4, 8.0, 11.3, 14.2, 17.5
PORCH = -2.6
PORCH_FOOT = -0.82
"""Height of the pavement at the door."""


def storeys(xs, narrow: bool = False) -> list[Opening]:
    width = 1.05 if narrow else 1.2
    result = []
    for x in xs:
        result += [
            Opening(x, FIRST + 0.75, width, 2.1, "home", FIRST, head="pediment"),
            Opening(x, SECOND + 0.75, width, 1.85, "home", SECOND, head="hood"),
            Opening(x, THIRD + 0.7, width, 1.5, "home", THIRD, head="key"),
        ]
    return result


def shopfront(m: Model, x0: float, x1: float, door: bool, last: bool = False, foot: float = 0) -> None:
    """A deep fascia, large panes and a pale pilaster on the left, or on both sides of the `last` one in a row.

    `foot` is the height of the pavement, which climbs along the front.
    """
    m.box(SHOP, x0, x1, foot - 0.4, foot + 0.55, -0.4, 0.02, skip="kblr")
    m.glass("shop", x0 + 0.2, x1 - 0.2, foot + 0.55, 3.35, -0.22, foot)
    m.box(SHOP, x0, x1, 3.35, FIRST, -0.4, 0.04, skip="klr")
    if m.far:
        return
    for x in (x0, x1) if last else (x0,):
        m.box(PALE, x - 0.2, x + 0.2, foot - 0.4, 3.55, -0.3, 0.14, skip="kb")
        if m.near:
            m.box(PALE, x - 0.26, x + 0.26, foot - 0.4, foot + 0.45, -0.3, 0.2, skip="kb")
            m.box(PALE, x - 0.24, x + 0.24, 3.55, 4.1, -0.1, 0.28, skip="k", chamfer=0.05)
    bars = max(2, round((x1 - x0) / 1.25))
    for i in range(1, bars):
        x = x0 + (x1 - x0) * i / bars
        m.box(PAINT, x - 0.04, x + 0.04, foot + 0.55, 3.35, -0.24, -0.14, skip="kbt")
    if m.near:
        m.box(PAINT, x0 + 0.2, x1 - 0.2, 2.65, 2.73, -0.24, -0.14, skip="klr")
    if door:
        x = x1 - 1.0
        m.box(DOOR, x - 0.5, x + 0.5, foot, min(3.3, foot + 2.65), -0.2, -0.1, skip="kb")
        m.glass("shop", x - 0.34, x + 0.34, foot + 0.9, min(3.1, foot + 2.45), -0.085, foot)


def bands(m: Model, x0: float, x1: float, skip: str = "k") -> None:
    for y, high, out in ((FIRST - 0.22, 0.34, 0.3), (SECOND - 0.1, 0.2, 0.12), (THIRD - 0.1, 0.2, 0.12), (EAVES - 0.5, 0.22, 0.14), (EAVES - 0.1, 0.38, 0.48)):
        m.box(PALE, x0, x1, y, y + high, -0.1, out, skip=skip)
    if m.near:
        count = round((x1 - x0) / 0.42)
        for i in range(count):
            x = x0 + (x1 - x0) * (i + 0.5) / count
            m.box(PALE, x - 0.07, x + 0.07, EAVES - 0.3, EAVES - 0.1, 0, 0.32, skip="kt")


def dormer(m: Model, x: float) -> None:
    y = EAVES + 0.3
    if m.far:
        m.glass("home", x - 0.5, x + 0.5, y + 0.35, y + 1.9, 0.05, EAVES)
        return
    with m.at(0, 0, -0.12):
        m.panel(PALE, [(x - 0.8, y), (x + 0.8, y), (x + 0.8, y + 2.05), (x, y + 2.75), (x - 0.8, y + 2.05)], [rect(x - 0.48, x + 0.48, y + 0.35, y + 1.9)], 0, -1.3, inside="")
        m.glass("home", x - 0.48, x + 0.48, y + 0.35, y + 1.9, -0.14, EAVES)
        if m.near:
            m.box(PAINT, x - 0.48, x + 0.48, y + 1.1, y + 1.17, -0.14, -0.06, skip="klr")
            for side in (-1, 1):
                m.bar(PALE, (x + side * 0.98, y + 1.98, 0.04), (x, y + 2.86, 0.04), 0.16, 0.24)
            m.turned(PALE, [(0.09, y + 2.8), (0.13, y + 2.95), (0.05, y + 3.05), (0, y + 3.25)], 6, x, 0.0)


def wall(m: Model, x0: float, x1: float, xs, shops, dormers) -> None:
    """One straight face, from the pavement to the eaves."""
    front(m, STONE, PALE, PAINT, rect(x0, x1, FIRST, EAVES), storeys(xs))
    bands(m, x0, x1)
    for a, b, door, foot in shops:
        shopfront(m, a, b, door, last=b != X1 - CURVE and all(b != other[0] for other in shops), foot=foot)
    for x in dormers:
        dormer(m, x)
    if m.near:
        # Upright strips of pale stone between groups of windows.
        for x in (x0 + 0.3, x1 - 0.3):
            m.box(PALE, x - 0.25, x + 0.25, FIRST, EAVES - 0.1, -0.05, 0.09, skip="kbt")


def curve(m: Model) -> None:
    """The rounded corner, as three flat faces."""
    angle = 90 / FACETS
    half = CURVE * math.tan(math.radians(angle / 2))
    for i in range(FACETS):
        with m.at(X1 - CURVE, 0, -CURVE, angle * (i + 0.5)):
            with m.at(0, 0, CURVE):
                front(m, STONE, PALE, PAINT, rect(-half, half, FIRST, EAVES), storeys([0], narrow=True))
                bands(m, -half - 0.09, half + 0.09)
                shopfront(m, -half, half, i == 1, foot=0.25 + 0.2 * i)
                if i == 1:
                    dormer(m, 0)


def roof(m: Model) -> None:
    def plan(inset: float):
        r = CURVE - inset
        rounded = [(X1 - CURVE + r * math.sin(math.radians(a)), -CURVE + r * math.cos(math.radians(a))) for a in (0, 30, 60, 90)]
        return [(X0, -inset), *rounded, (X1 - inset, BACK + inset), (X0, BACK + inset)]

    m.prism(SLATE, plan(0.15), EAVES + 0.2, TOP, taper=plan(1.35), top=False)
    m.prism("roofing-felt", plan(1.4), TOP - 0.1, TOP + 0.02)
    if not m.far:
        m.prism(LEAD, plan(1.2), TOP - 0.05, TOP + 0.16, bottom=True)
    for x, z, w, d in ((X0 + 0.7, -4, 0.9, 2.6), (X0 + 0.7, -11, 0.9, 2.6), (-3.8, -7.5, 2.8, 0.9), (4.4, -7.5, 2.8, 0.9), (X1 - 2.0, -11.6, 0.9, 2.4)):
        chimney(m, BUFF, PALE, x, z, TOP - 0.6, TOP + 2.7, w, d, 5 if w > 1 else 1)


def porch(m: Model) -> None:
    """Blue ironwork over the doorway: four posts, a glazed roof and an arched name board."""
    out, w, high = 2.2, 1.9, 3.6
    with m.at(PORCH, PORCH_FOOT, 0):
        # The doorway between carved brackets.
        m.box(PALE, -1.5, 1.5, -0.4, FIRST - 0.2 - PORCH_FOOT, -0.4, 0.06, skip="kb")
        m.box(DOOR, -0.95, 0.95, 0.05, 2.75, 0.06, 0.1, skip="kb")
        m.glass("home", -0.75, -0.1, 1.0, 2.5, 0.11, 0)
        m.glass("home", 0.1, 0.75, 1.0, 2.5, 0.11, 0)
        if m.far:
            m.box(BLUE, -w, w, high, high + 0.3, 0, out, skip="k")
            m.panel(BLUE, [(-w, high + 0.3), (w, high + 0.3), (w * 0.6, high + 1.1), (0, high + 1.4), (-w * 0.6, high + 1.1)], [], out, out - 0.05)
            for x in (-w + 0.12, w - 0.12):
                m.box(BLUE, x - 0.06, x + 0.06, 0, high, out - 0.2, out - 0.08, skip="bt")
            return
        for side in (-1, 1):
            x = side * (w - 0.14)
            m.turned(BLUE, [(0.13, -0.3), (0.13, 0.5), (0.09, 0.56), (0.075, 0.7), (0.07, 2.6), (0.13, 2.68), (0.07, 2.76), (0.07, high)], 10 if m.near else 6, x, out - 0.16)
            for z in (0.16,):
                m.box(PALE, x - 0.16, x + 0.16, 2.5, high, 0, 0.55, skip="k", chamfer=0.06)
            m.bar(BLUE, (x, high, 0), (x, high, out), 0.1, 0.2)
            # Curved brackets.
            for zz, ahead in ((out - 0.16, -1),):
                m.rod(GOLD, [(x, high - 0.95 + 0.85 * math.sin(a), zz + ahead * (0.07 + 0.85 * (1 - math.cos(a)))) for a in (math.radians(15 * i) for i in range(7))], 0.03, 5, up=(1, 0, 0))
            m.rod(GOLD, [(x - side * (0.07 + 0.85 * (1 - math.cos(a))), high - 0.95 + 0.85 * math.sin(a), out - 0.16) for a in (math.radians(15 * i) for i in range(7))], 0.03, 5, up=(0, 0, 1))
        m.box(BLUE, -w, w, high - 0.12, high + 0.18, out - 0.22, out - 0.06, chamfer=0.03)
        m.add("glass-roof", [(-w, high + 0.2, out), (w, high + 0.2, out), (w, high + 0.75, 0.1), (-w, high + 0.75, 0.1)], [(0, 1, 2, 3), (3, 2, 1, 0)])
        for i in range(7 if m.near else 3):
            x = -w + 2 * w * i / (6 if m.near else 2)
            m.bar(BLUE, (x, high + 0.2, out), (x, high + 0.77, 0.08), 0.05, 0.07)
        # The name follows an arch.
        r = 2.35
        base = high + 1.18 - r
        ring = lambda q, a: (q * math.sin(a), base + q * math.cos(a))  # noqa: E731
        reach = math.radians(47)
        n = 14 if m.near else 7
        board = [ring(r + 0.24, -reach + 2 * reach * i / n) for i in range(n + 1)]
        below = [ring(r - 0.24, reach - 2 * reach * i / n) for i in range(n + 1)]
        # Clockwise along the top, so turned round.
        m.panel(BLUE, [*below, *board][::1] if area([*below, *board]) > 0 else [*below, *board][::-1], [], out + 0.02, out - 0.04)
        m.text(SIGN, "WESTGATE HOTEL", 0.29, 0, high + 1.18 - 0.14, out + 0.02, 0.03, bend=r - 0.14)
        m.panel(BLUE, [(-1.5, high + 0.18), (1.5, high + 0.18), (1.5, high + 0.32), (-1.5, high + 0.32)], [], out, out - 0.04)
        if m.near:
            for i in range(-4, 5):
                a = reach * i / 4.6
                x, y = ring(r - 0.24, a)
                m.bar(BLUE, (x * 0.72, high + 0.3, out - 0.01), (x, y, out - 0.01), 0.03)
                x, y = ring(r + 0.24, a)
                tip = 0.5 - 0.05 * abs(i)
                m.bar(GOLD, (x, y, out - 0.01), (x * 1.02, y + tip, out - 0.01), 0.025)
                for side in (-1, 1):
                    m.rod(BLUE, [(x + side * 0.13 * math.sin(math.radians(36 * k)), y + 0.02 + tip * 0.55 * k / 5, out - 0.01) for k in range(6)], 0.014, 3, up=(0, 0, 1))
        m.turned("light-lantern", [(0, high - 0.62), (0.13, high - 0.5), (0.13, high - 0.3), (0, high - 0.22)], 8, 0, out / 2)
        m.rod(BLUE, [(0, high - 0.22, out / 2), (0, high + 0.45, out / 2)], 0.015, 4, up=(0, 0, 1))


def area(points) -> float:
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(points, [*points[1:], points[0]]))


def hotel(m: Model) -> None:
    flat = X1 - CURVE
    wall(m, X0, flat, [-10.6, -8.0, -5.4, -2.6, 0.2, 3.0, 5.8], [(X0 + 0.2, -8.1, True, -1.3), (-8.1, PORCH - 1.55, False, -1.1), (PORCH + 1.55, 3.4, True, -0.4), (3.4, flat, False, 0.0)], [-10.6, -8.0, -5.4, PORCH, 0.2, 3.0, 5.8])
    curve(m)
    with m.at(X1, 0, 0, 90):
        # Stow Hill climbs along this face, so past the first shop it is a plain wall.
        m.box(STONE, 7.0, -BACK, 0, FIRST, -0.4, 0, skip="kbt")
        wall(m, CURVE, -BACK, [5.6, 8.2, 10.8, 13.4], [(CURVE, 7.0, False, 1.2)], [5.6, 8.2, 10.8, 13.4])
    with m.at(0, 0, BACK, 180):
        # Towards the yards behind, where the ground is higher.
        wall(m, X0, X1, [-10.4, -7.4, -4.4, -1.4, 1.6, 4.6, 7.6, 10.4], [], [-7.4, -1.4, 4.6])
        m.box(BUFF, X0, X1, -0.5, FIRST - 0.2, -0.3, 0, skip="kbt")
        for x in (4.6, 8.0):
            m.glass("store", x - 0.7, x + 0.7, 1.2, 2.9, 0.02, 0)
            if not m.far:
                m.frame(PALE, rect(x - 0.7, x + 0.7, 1.2, 2.9), 0.14, 0, 0.08)
    with m.at(X0, 0, 0, -90):
        m.box(STONE, BACK, 0, 0, TOP, -0.3, 0, skip="kb")
    # The balcony over the porch, and the pediment that marks the entrance.
    if not m.far:
        x = PORCH
        m.panel(PALE, [(x - 1.6, EAVES + 0.2), (x + 1.6, EAVES + 0.2), (x + 1.6, EAVES + 2.4), (x + 0.9, EAVES + 3.0), (x, EAVES + 4.0), (x - 0.9, EAVES + 3.0), (x - 1.6, EAVES + 2.4)], [rect(x - 0.5, x + 0.5, EAVES + 0.7, EAVES + 2.2)], 0.12, -0.6)
        m.glass("home", x - 0.5, x + 0.5, EAVES + 0.7, EAVES + 2.2, -0.05, EAVES)
        for px in (x - 1.45, x + 1.45):
            m.box(PALE, px - 0.2, px + 0.2, FIRST, EAVES, -0.05, 0.22, skip="kb")
    if m.near:
        m.box(PALE, PORCH - 0.95, PORCH + 0.95, SECOND + 0.35, SECOND + 0.5, 0, 0.75, skip="k", chamfer=0.04)
        for i in range(11):
            px = PORCH - 0.88 + i * 0.176
            m.box(BLUE, px - 0.012, px + 0.012, SECOND + 0.5, SECOND + 1.25, 0.68, 0.704, skip="bt")
        m.box(BLUE, PORCH - 0.92, PORCH + 0.92, SECOND + 1.25, SECOND + 1.3, 0.66, 0.73)
        for i, x in enumerate((X0 + 2.0, 5.7)):
            m.text("painted-metal #2b3140", ("GWENT BOOKS", "STATUE & SON")[i], 0.42, x, 3.62, 0.045, 0.04)
    porch(m)
    roof(m)
    m.prism("concrete-cast", [(X0, 0.02), (X1 - CURVE, 0.02), (X1 - 1.2, -1.2), (X1 + 0.02, -CURVE), (X1 + 0.02, BACK), (X0, BACK)], -2.2, 0.02, top=False)


def solid(m: Model) -> None:
    rounded = [(X1 - CURVE + CURVE * math.sin(math.radians(a)), -CURVE + CURVE * math.cos(math.radians(a))) for a in (0, 30, 60, 90)]
    plan = [(X0, 0.05), *[(x + 0.03, z + 0.05) for x, z in rounded], (X1 + 0.05, BACK), (X0, BACK)]
    m.prism("solid", plan, -2.2, EAVES + 0.2)
    m.prism("solid", plan, EAVES + 0.2, TOP, taper=[(min(x, X1 - 1.3), max(BACK + 1.3, min(z, -1.3))) for x, z in plan])
    for side in (-1, 1):
        x = PORCH + side * 1.76
        m.box("solid", x - 0.1, x + 0.1, PORCH_FOOT - 0.3, 3.6 + PORCH_FOOT, 1.94, 2.14, skip="b")
    m.box("solid", PORCH - 1.9, PORCH + 1.9, 3.6 + PORCH_FOOT, 4.1 + PORCH_FOOT, 0, 2.2, skip="k")


def build(_params: dict) -> None:
    build_levels(hotel, solid, seed=31)
