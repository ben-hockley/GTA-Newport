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
from street import segment  # noqa: E402
from street import shopfront as shop  # noqa: E402

STONE = "rubble-stone #6a6660"
PALE = "bath-stone #cdbf9f"
SHOP = "render #cfc6ae"
PAINT = "painted-metal #dcd9cd"
BLUE = "painted-metal #2a4189"
GOLD = "painted-metal #a98a45"
SLATE = "slate-roof"
LEAD = "painted-metal #62686b"
BUFF = "yellow-brick"
DOOR = "timber-painted #4a2f22"
SIGN = "light-sign"
IRON = "painted-metal #7a5a42"
"""The lacework under the porch, brown with age."""
SCROLL = "painted-metal #5578ad"
BLACK = "painted-metal #202326"

X0, X1, BACK = -12.0, 12.0, -15.0
CURVE = 4.0
FACETS = 3
FIRST, SECOND, THIRD, EAVES, TOP = 4.4, 8.0, 11.3, 14.2, 17.5
PORCH = -2.6
PORCH_FOOT = -0.82
"""Height of the pavement at the door."""
BAY = 1.8
"""Half the width of the stone bay over the entrance."""
AHEAD = 0.35
"""How far that bay stands out."""


def pavement(x: float) -> float:
    """Height of the pavement along Commercial Street."""
    return -1.35 + (x - X0) * 0.0675


def storeys(xs, narrow: bool = False) -> list[Opening]:
    width = 1.05 if narrow else 1.2
    result = []
    for x in xs:
        result += [
            Opening(x, FIRST + 0.75, width, 2.1, "home", FIRST, head="pediment", lights=1 if narrow else 2, bar=0.72),
            Opening(x, SECOND + 0.75, width, 1.85, "home", SECOND, head="hood"),
            Opening(x, THIRD + 0.7, width, 1.5, "home", THIRD, head="key"),
        ]
    return result


def shopfront(m: Model, x0: float, x1: float, door: bool, last: bool = False, foot: float = 0) -> None:
    """A deep fascia, large panes and a pale pilaster on the left, or on both sides of the `last` one in a row.

    `foot` is the height of the pavement, which climbs along the front.
    """
    m.box(SHOP, x0, x1, foot - 0.4, foot + 0.55, -0.4, 0.06, skip="kblr")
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


def bands(m: Model, x0: float, x1: float, skip: str = "k", eaves: str = BLACK) -> None:
    for slot, y, high, out in ((PALE, FIRST - 0.22, 0.34, 0.3), (PALE, SECOND - 0.1, 0.2, 0.12), (PALE, THIRD - 0.1, 0.2, 0.12), (PALE, EAVES - 0.62, 0.22, 0.14), (eaves, EAVES - 0.1, 0.38, 0.55)):
        m.box(slot, x0, x1, y, y + high, -0.1, out, skip=skip)
    if m.near:
        count = round((x1 - x0) / 0.5)
        for i in range(count):
            x = x0 + (x1 - x0) * (i + 0.5) / count
            m.box(eaves, x - 0.07, x + 0.07, EAVES - 0.42, EAVES - 0.1, 0, 0.42, skip="kt", chamfer=0.05)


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
        # Carved panels under the tall windows.
        for x in xs:
            m.box(PALE, x - 0.74, x + 0.74, FIRST + 0.1, FIRST + 0.6, -0.05, 0.05, skip="kb")
            m.box(PALE, x - 0.5, x + 0.5, FIRST + 0.22, FIRST + 0.48, 0.04, 0.09, skip="k", chamfer=0.03)
            m.box(PALE, x - 0.5, x + 0.5, SECOND + 0.2, SECOND + 0.52, -0.05, 0.05, skip="k", chamfer=0.03)


def curve(m: Model) -> None:
    """The rounded corner, as three flat faces."""
    angle = 90 / FACETS
    half = CURVE * math.tan(math.radians(angle / 2))
    for i in range(FACETS):
        with m.at(X1 - CURVE, 0, -CURVE, angle * (i + 0.5)):
            with m.at(0, 0, CURVE):
                front(m, PALE, PALE, PAINT, rect(-half, half, FIRST, EAVES), storeys([0], narrow=True))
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


OUT, WIDE, HIGH = 2.5, 2.0, 4.2
"""How far the porch reaches, half its width, and the height of its beams over the pavement."""
STEPS, RISE = 4, 0.17
DECK = 0.84
"""Height of the hall over the pavement."""


def shops(m: Model) -> None:
    """The shops on Commercial Street, each in its own colours."""
    top = FIRST - 0.22
    left, right = PORCH - BAY - 0.05, PORCH + BAY + 0.05
    for x0, x1, paint, trim, name, door in (
        (X0 + 0.15, -8.2, "painted-metal #23305c", GOLD, "GWENT BOOKS", 0.8),
        (-8.2, left, "painted-metal #7a2f35", PAINT, "THE COPPER URN", 0.2),
        (right, 3.6, "painted-metal #2f4a3f", GOLD, "STATUE & SON", 0.75),
        (3.6, X1 - CURVE, SHOP, PALE, "DOCK STREET RECORDS", 0.3),
    ):
        shop(m, x0, x1, top, paint, trim, name, foot=pavement, door=door, letters="painted-metal #1f2226" if paint == SHOP else SIGN)
        if m.near and name == "THE COPPER URN":
            # A striped blind.
            stripes = 12
            for i in range(stripes):
                a, b = (x0 + 0.2 + (x1 - x0 - 0.4) * k / stripes for k in (i, i + 1))
                slot = PAINT if i % 2 else paint
                points = [(a, 3.35, 0.15), (b, 3.35, 0.15), (b, 2.62, 1.25), (a, 2.62, 1.25), (b, 2.42, 1.25), (a, 2.42, 1.25)]
                m.add(slot, points, [(3, 2, 1, 0), (0, 1, 2, 3), (5, 4, 2, 3), (3, 2, 4, 5)])
            for x in (x0 + 0.22, x1 - 0.22):
                m.bar(BLACK, (x, 2.62, 1.23), (x, 2.55, 0.12), 0.03)


def entrance_bay(m: Model) -> None:
    """All stone from the porch to a gable above the eaves: an oriel with an iron balcony, then two round-headed windows."""
    with m.at(PORCH, 0, AHEAD):
        if m.far:
            m.box(PALE, -BAY, BAY, FIRST, EAVES + 2.4, -AHEAD, 0, skip="kb")
            for y, high in ((FIRST + 1.0, 1.9), (SECOND + 0.4, 2.2), (THIRD + 0.7, 1.4)):
                m.glass("home", -0.6, 0.6, y, y + high, 0.03, y)
            return
        front(
            m, PALE, PALE, PAINT, rect(-BAY, BAY, FIRST, EAVES),
            [
                Opening(0, FIRST + 1.0, 1.3, 1.9, "home", FIRST, head="none", lights=2, bar=0.72),
                Opening(0, SECOND + 0.36, 1.15, 2.2, "home", SECOND, head="pediment", lights=2, bar=0.78),
                Opening(-0.62, THIRD + 0.6, 0.78, 1.65, "home", THIRD, rise=0.39, head="none"),
                Opening(0.62, THIRD + 0.6, 0.78, 1.65, "home", THIRD, rise=0.39, head="none"),
            ],
            surround=0.13, rim=True,
        )
        bands(m, -BAY - 0.05, BAY + 0.05, eaves=PALE)
        for side in (-1, 1):
            m.box(PALE, side * 1.52 - 0.2, side * 1.52 + 0.2, FIRST + 0.1, EAVES - 0.1, -0.05, 0.14, skip="kb")
        # The gable, with an arched attic window.
        y = EAVES + 0.28
        window = Opening(0, y + 0.4, 0.95, 1.6, "home", EAVES, rise=0.47)
        steps = 6 if m.near else 3
        m.panel(PALE, [(-1.75, y), (1.75, y), (1.75, y + 1.5), (1.35, y + 1.75), (1.2, y + 2.5), *segment(0, y + 2.5, 2.4, 0.75, 8 if m.near else 4)[1:-1], (-1.2, y + 2.5), (-1.35, y + 1.75), (-1.75, y + 1.5)], [window.outline(steps)], 0.05, -1.4, inside="")
        with m.at(0, 0, 0.05):
            m.glass("home", -0.48, 0.48, y + 0.4, y + 2.0, -0.2, EAVES)
            m.frame(PALE, window.outline(steps), 0.13, 0, 0.07)
        for x, foot in ((-1.55, y + 1.5), (1.55, y + 1.5), (0, y + 3.2)):
            m.turned(PALE, [(0.16, foot), (0.1, foot + 0.15), (0.2, foot + 0.35), (0.06, foot + 0.6), (0, foot + 0.95)], 8 if m.near else 5, x, -0.1)
        # A stone bowl carries the balcony.
        bowl = [(0.12, SECOND - 0.95), (0.2, SECOND - 0.75), (0.45, SECOND - 0.55), (0.78, SECOND - 0.25), (0.86, SECOND - 0.05), (1.02, SECOND + 0.05), (1.02, SECOND + 0.24), (0, SECOND + 0.24)]
        m.turned(PALE, bowl, 16 if m.near else 8, 0, 0)
        if not m.near:
            return
        ring = [(0.94 * math.sin(math.radians(a)), 0.94 * math.cos(math.radians(a))) for a in range(-90, 91, 12)]
        for high, thick in ((0.32, 0.018), (1.12, 0.028), (0.95, 0.014)):
            m.rod(BLACK, [(x, SECOND + high, z) for x, z in ring], thick, 4)
        for i, (x, z) in enumerate(ring[1:-1]):
            m.rod(BLACK, [(x, SECOND + 0.24, z), (x, SECOND + 1.12, z)], 0.013, 4, up=(0, 0, 1))
            if i % 2:
                # Scrolls in every other gap.
                out = 1 / 0.94
                m.rod(BLACK, [(x * out * (1 + 0.09 * math.sin(math.radians(k))), SECOND + 0.63 - 0.2 * math.cos(math.radians(k)), z * out * (1 + 0.09 * math.sin(math.radians(k)))) for k in range(0, 181, 30)], 0.012, 3, up=(0, 0, 1))


def lace(m: Model, reach: float) -> None:
    """Pierced iron between two posts: an arch, with rings that shrink from its feet to its middle. x runs from -reach to reach."""
    top, foot = HIGH - 0.12, HIGH - 1.25
    curve = [(reach * math.cos(math.radians(a)), foot + (top - 0.16 - foot) * math.sin(math.radians(a))) for a in range(0, 181, 12 if m.near else 30)]
    m.rod(IRON, [(x, y, 0) for x, y in curve], 0.035, 5 if m.near else 3, up=(0, 0, 1))
    if not m.near:
        return
    m.rod(IRON, [(x * 0.94, y - 0.09, 0) for x, y in curve], 0.018, 4, up=(0, 0, 1))
    m.box(IRON, -reach, reach, top - 0.05, top, -0.03, 0.03)
    for side in (-1, 1):
        x = reach - 0.02
        while x > reach * 0.25:
            under = foot + (top - 0.16 - foot) * math.sqrt(max(0.0, 1 - (x / reach) ** 2))
            size = min(0.17, (top - 0.05 - under) / 2)
            if size < 0.045:
                break
            x -= size
            y = top - 0.05 - size
            while y - size > foot + (top - 0.16 - foot) * math.sqrt(max(0.0, 1 - (x / reach) ** 2)) - size * 0.7:
                m.rod(IRON, [(side * x + size * 0.92 * math.cos(math.radians(k)), y + size * 0.92 * math.sin(math.radians(k)), 0) for k in range(0, 360, 45)], 0.016, 3, up=(0, 0, 1), closed=True)
                y -= size * 2
            x -= size


def doorway(m: Model) -> None:
    """Steps up into a hall that lies back from the street, between two great scrolled brackets under a stone hood."""
    lintel = 3.2
    high = FIRST - 0.2 - PORCH_FOOT
    m.box(PALE, -BAY - 0.06, BAY + 0.06, lintel, high, -0.4, 0.06, skip="k")
    for side in (-1, 1):
        m.box(PALE, *sorted((side * 1.25, side * (BAY + 0.06))), -0.4, lintel, -0.4, 0.06, skip="kbt")
    if m.far:
        m.box(DOOR, -1.25, 1.25, 0, lintel, -0.4, -0.2, skip="kb")
        return
    for i in range(STEPS):
        m.box("dressed-stone", -1.3, 1.3, -0.4, RISE * (i + 1), 0, 0.3 * (STEPS - i) + 0.02, skip="kb")
    deep = -1.5
    m.box("dressed-stone", -1.25, 1.25, DECK - 0.1, DECK, deep, 0.06, skip="kblr")
    for side in (-1, 1):
        # Panelling, with plaster above it.
        for slot, y0, y1, thick in ((DOOR, DECK, DECK + 1.1, 0.05), (SHOP, DECK + 1.1, lintel, 0.02)):
            m.box(slot, *sorted((side * 1.3, side * (1.25 - thick))), y0, y1, deep, -0.38, skip="kb")
    m.box(SHOP, -1.25, 1.25, lintel - 0.02, lintel + 0.05, deep, -0.38, skip="klrt")
    m.box(DOOR, -1.25, 1.25, DECK, lintel, deep - 0.1, deep, skip="kb")
    for side in (-1, 1):
        x = side * 0.42
        m.glass("home", x - 0.28, x + 0.28, DECK + 0.95, DECK + 1.95, deep + 0.02, DECK)
        m.glass("home", side * 1.0 - 0.13, side * 1.0 + 0.13, DECK + 0.95, DECK + 1.95, deep + 0.02, DECK)
        if m.near:
            m.box(GOLD, side * 0.09 - 0.02, side * 0.09 + 0.02, DECK + 0.85, DECK + 1.25, deep, deep + 0.07, skip="k")
            m.frame(DOOR, rect(x - 0.28, x + 0.28, DECK + 0.95, DECK + 1.95), 0.05, deep, deep + 0.05)
            m.box(DOOR, x - 0.24, x + 0.24, DECK + 0.2, DECK + 0.75, deep, deep + 0.04, skip="k", chamfer=0.03)
    m.glass("home", -1.05, 1.05, DECK + 2.05, lintel - 0.06, deep + 0.02, DECK)
    m.turned("light-lantern", [(0, lintel - 0.55), (0.15, lintel - 0.42), (0.15, lintel - 0.2), (0, lintel - 0.08)], 8, 0, -0.75)
    # The brackets, drawn from the side: x is the distance out from the wall, turned round.
    outline = [(0.0, 3.3), (-1.12, 3.3), (-1.18, 3.1), (-1.08, 2.88), (-0.8, 2.72), (-0.58, 2.45), (-0.5, 2.1), (-0.54, 1.85), (-0.42, 1.64), (-0.3, 1.56), (-0.3, 0.1), (-0.36, 0.1), (-0.36, -0.4), (0.0, -0.4)]
    for side in (-1, 1):
        with m.at(side * 1.6, 0, 0.06, 90):
            m.panel(PALE, outline, [], 0.21, -0.21)
            if m.near:
                for z in (0.21, -0.25):
                    for x, y, size in ((-0.92, 3.02, 0.2), (-0.38, 1.84, 0.13)):
                        m.rod(PALE, [(x, y, z), (x, y, z + 0.04)], size, 10)
                        m.rod(PALE, [(x, y, z - 0.03), (x, y, z + 0.07)], size * 0.4, 8)
        if m.near:
            # Leaves up the front of each.
            for k in range(4):
                y = 1.95 + k * 0.2
                m.box(PALE, side * 1.6 - 0.15 + 0.02 * k, side * 1.6 + 0.15 - 0.02 * k, y, y + 0.16, 0.3, 0.64 + (0.1 * k if k > 1 else 0), skip="k", chamfer=0.04)
    m.box(PALE, -2.05, 2.05, 3.3, 3.5, 0, 1.2, skip="k", chamfer=0.04)
    m.box(PALE, -2.16, 2.16, 3.5, 3.72, 0, 1.36, skip="k", chamfer=0.05)
    if m.near:
        for i in range(15):
            x = -1.96 + 3.92 * i / 14
            m.box(PALE, x - 0.06, x + 0.06, 3.38, 3.5, 1.18, 1.28, skip="kt")


def porch(m: Model) -> None:
    """Blue ironwork over the steps: posts with brown iron lace between them, a glazed roof and a half-round sign with scrolls."""
    out, w, high = OUT, WIDE, HIGH
    with m.at(PORCH, PORCH_FOOT, 0):
        doorway(m)
        base, rise, wide = high + 0.42, 1.2, 3.3
        dome = [(-wide / 2, base), (wide / 2, base), *segment(0, base, wide, rise, 16 if m.near else 6)[1:-1]]
        if m.far:
            m.box(BLUE, -w, w, high - 0.1, high + 0.4, 0, out, skip="k")
            m.panel(BLUE, dome, [], out - 0.1, out - 0.15)
            for x in (-w + 0.14, w - 0.14):
                m.box(BLUE, x - 0.07, x + 0.07, 0, high, out - 0.23, out - 0.09, skip="bt")
            return
        spring = high - 1.25
        for side in (-1, 1):
            x = side * (w - 0.14)
            m.turned(BLUE, [(0.15, -0.3), (0.15, 0.45), (0.1, 0.52), (0.085, 0.7), (0.075, spring - 0.3)], 10 if m.near else 6, x, out - 0.16)
            m.turned(IRON, [(0.075, spring - 0.3), (0.13, spring - 0.24), (0.09, spring - 0.15), (0.2, spring + 0.02), (0.2, spring + 0.07), (0, spring + 0.07)], 10 if m.near else 6, x, out - 0.16)
            m.box(BLUE, x - 0.07, x + 0.07, spring + 0.05, high, out - 0.23, out - 0.09, skip="bt")
            m.bar(BLUE, (x, high, 0), (x, high, out), 0.14, 0.24)
            with m.at(x, 0, out / 2 - 0.05, 90):
                lace(m, out / 2 - 0.16)
        with m.at(0, 0, out - 0.16):
            lace(m, w - 0.2)
        # Beams and mouldings on three sides.
        for y, high_, extra in ((high - 0.12, 0.26, 0.0), (high + 0.14, 0.1, 0.08), (high + 0.24, 0.1, 0.16)):
            m.box(BLUE, -w - extra, w + extra, y, y + high_, out - 0.24, out - 0.04 + extra, chamfer=0.02)
            for side in (-1, 1):
                m.box(BLUE, *sorted((side * (w - 0.2), side * (w + extra))), y, y + high_, 0.05, out - 0.2, skip="k")
        m.add("glass-roof", [(-w, high + 0.36, out - 0.2), (w, high + 0.36, out - 0.2), (w, high + 0.8, 0.4), (-w, high + 0.8, 0.4)], [(0, 1, 2, 3), (3, 2, 1, 0)])
        for i in range(7 if m.near else 3):
            x = -w + 2 * w * i / (6 if m.near else 2)
            m.bar(BLUE, (x, high + 0.36, out - 0.2), (x, high + 0.82, 0.38), 0.05, 0.07)
        # The sign: a half-round plate with the name in two rows.
        m.panel(BLUE, dome, [], out - 0.06, out - 0.12)
        radius = (wide * wide / 4 + rise * rise) / (2 * rise)
        centre = base + rise - radius
        reach = math.asin(wide / 2 / radius)

        def arc(r: float, share: float) -> tuple[float, float]:
            return (r * math.sin(reach * share), centre + r * math.cos(reach * share))

        n = 16 if m.near else 6
        face = out - 0.06
        m.rod(IRON, [(*arc(radius, 1 - 2 * i / n), face) for i in range(n + 1)], 0.04, 5 if m.near else 3, up=(0, 0, 1))
        m.box(IRON, -wide / 2, wide / 2, base - 0.03, base + 0.04, face - 0.04, face + 0.04)
        inner = radius - 0.52
        half = math.acos((base - centre) / inner)
        m.rod(IRON, [(inner * math.sin(half * (1 - 2 * i / n)), centre + inner * math.cos(half * (1 - 2 * i / n)), face) for i in range(n + 1)], 0.022, 4 if m.near else 3, up=(0, 0, 1))
        low = radius - 0.43
        m.text(SIGN, "WASTEGATE", 0.32, 0, centre + low, face, 0.035, bend=low)
        m.text(SIGN, "HOTEL", 0.29, 0, base + 0.13, face, 0.035)
        if not m.near:
            m.rod(SCROLL, [(*arc(radius + 0.28 + 0.35 * (1 - abs(1 - 2 * i / n)), 1 - 2 * i / n), face) for i in range(n + 1)], 0.03, 3, up=(0, 0, 1))
            return
        # Scrolls climb both sides to a tall spike.
        for side in (-1, 1):
            for k in range(6):
                share = side * (0.95 - k * 0.165)
                size = 0.11 + 0.028 * k
                a = reach * share
                for turn, scale in ((1, 1.0), (-1, 0.62)):
                    middle = radius + 0.03 + size * scale + (size * 1.5 if turn < 0 else 0)
                    cx, cy = middle * math.sin(a), centre + middle * math.cos(a)
                    # A spiral of one and a half turns.
                    path = []
                    for q in range(0, 541, 45):
                        r = size * scale * (1 - q / 760)
                        angle = -a - math.pi / 2 + side * turn * math.radians(q)
                        path.append((cx + r * math.cos(angle), cy + r * math.sin(angle), face))
                    m.rod(SCROLL, path, 0.03, 4, up=(0, 0, 1))
        top = base + rise
        m.rod(SCROLL, [(0, top, face), (0, top + 1.35, face)], 0.03, 5, up=(0, 0, 1))
        m.turned(SCROLL, [(0.03, top + 0.95), (0.1, top + 1.05), (0.03, top + 1.15), (0.02, top + 1.35), (0, top + 1.6)], 6, 0, face)
        for side in (-1, 1):
            m.rod(SCROLL, [(side * 0.26 * math.sin(math.radians(k)), top + 0.12 + 0.8 * k / 180, face) for k in range(0, 181, 20)], 0.02, 4, up=(0, 0, 1))
        m.turned("light-lantern", [(0, high - 0.62), (0.13, high - 0.5), (0.13, high - 0.3), (0, high - 0.22)], 8, 0, out * 0.68)
        m.rod(BLUE, [(0, high - 0.22, out * 0.68), (0, high + 0.5, out * 0.68)], 0.015, 4, up=(0, 0, 1))


def hotel(m: Model) -> None:
    flat = X1 - CURVE
    wall(m, X0, flat, [-10.6, -8.0, -5.4, 0.2, 3.0, 5.8], [], [-10.6, -8.0, -5.4, 0.2, 3.0, 5.8])
    shops(m)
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
    entrance_bay(m)
    porch(m)
    roof(m)
    m.prism("concrete-cast", [(X0, -0.3), (X1 - CURVE, -0.3), (X1 - 1.2, -1.2), (X1 + 0.02, -CURVE), (X1 + 0.02, BACK), (X0, BACK)], -2.2, 0.02, top=False)


def solid(m: Model) -> None:
    rounded = [(X1 - CURVE + CURVE * math.sin(math.radians(a)), -CURVE + CURVE * math.cos(math.radians(a))) for a in (0, 30, 60, 90)]
    plan = [(X0, 0.05), *[(x + 0.03, z + 0.05) for x, z in rounded], (X1 + 0.05, BACK), (X0, BACK)]
    m.prism("solid", plan, -2.2, EAVES + 0.2)
    m.prism("solid", plan, EAVES + 0.2, TOP, taper=[(min(x, X1 - 1.3), max(BACK + 1.3, min(z, -1.3))) for x, z in plan])
    for side in (-1, 1):
        x = PORCH + side * (WIDE - 0.14)
        m.box("solid", x - 0.1, x + 0.1, PORCH_FOOT - 0.3, HIGH + PORCH_FOOT, OUT - 0.26, OUT - 0.06, skip="b")
        x = PORCH + side * 1.6
        m.box("solid", x - 0.25, x + 0.25, PORCH_FOOT - 0.3, 3.3 + PORCH_FOOT, 0, 0.45, skip="kb")
    m.box("solid", PORCH - WIDE, PORCH + WIDE, HIGH + PORCH_FOOT, HIGH + 0.5 + PORCH_FOOT, 0, OUT, skip="k")
    for i in range(STEPS):
        m.box("solid", PORCH - 1.3, PORCH + 1.3, PORCH_FOOT - 0.4, PORCH_FOOT + RISE * (i + 1), 0, 0.3 * (STEPS - i) + 0.02, skip="kb")


def build(_params: dict) -> None:
    build_levels(hotel, solid, seed=31)
