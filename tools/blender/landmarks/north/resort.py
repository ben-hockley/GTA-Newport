"""The hotel on the hill at Celtic Manor (1999): three long wings of pale stone that meet in the middle.

The model stands as on the map: x is east, z is south, and y 0 is the level of the hilltop. The hub is at the
origin. Sizes are in docs/reference/north.md.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from parts import Model, arch, build_levels, rect  # noqa: E402

STONE = "bath-stone-rough #b2aa97"
PIER = "rubble-stone #8f877a"
CREAM = "render #d6cfba"
SILL = "bath-stone #c4baa0"
SLATE = "slate-roof #4a5058"
LEAD = "painted-metal #5d6469"
WHITE = "painted-metal #d4d2c8"
FRAME = "painted-metal #e0ddd2"
IRON = "painted-metal #24282b"
AWNING = "painted-metal #a23a3c"
SOFFIT = "render #c9c1ab"
DARK = "painted-metal #2b2623"
TUBE = "light-tube"
LANTERN = "light-lantern"
CLOTH = "painted-metal #ffffff"
GREEN = "painted-metal #00b140"
RED = "painted-metal #c8102e"
PAVING = "paving-slabs"

HALF = 8.5
"""Half the width of a wing."""
LENGTH = 58.0
WINGS = (20.0, 140.0, 260.0)
"""Where each wing points, in degrees clockwise from north. The second one looks down at the motorway."""
FOOT = -3.0
ARCADE = 5.0
STOREY = 3.1
FLOORS = 4
EAVES = ARCADE + FLOORS * STOREY + 0.5
BREAK = EAVES + 3.3
"""Where the steep part of the roof ends."""
RIDGE = BREAK + 3.4
FACE = 13.0
"""From the hub to the flat front in each corner between two wings."""
WIDE = (FACE - HALF / math.sin(math.radians(60))) * math.tan(math.radians(60))
"""Half the width of that front."""
START = FACE * 0.5 + WIDE * math.sin(math.radians(60))
"""Where the side of a wing comes out of it."""
END = 4.4
"""Length of the stone tower at the end of each side."""
ENTRANCE, GOLF, CITY = 80.0, 320.0, 200.0
"""Where the three fronts look."""


def turn_of(bearing: float) -> float:
    """The frame whose x runs along a bearing."""
    return 90 - bearing


def window(m: Model, x: float, y: float, width: float, height: float, floor: float, lights: int = 2) -> None:
    """The pane and what frames it. The wall behind has a hole for it, unless it is far away."""
    a, b = x - width / 2, x + width / 2
    m.glass("home", a, b, y, y + height, 0.03 if m.far else -0.2, floor)
    if m.far:
        return
    m.box(SILL, a - 0.16, b + 0.16, y - 0.16, y, -0.05, 0.1, skip="k")
    m.box(SILL, a - 0.2, b + 0.2, y + height, y + height + 0.26, -0.05, 0.05, skip="k")
    for i in range(lights + 1) if m.near else (1,):
        px = min(b - 0.04, max(a + 0.04, a + width * i / lights))
        m.box(FRAME, px - 0.04, px + 0.04, y, y + height, -0.2, -0.12, skip="kbt")
    if m.near:
        m.box(FRAME, a, b, y, y + 0.08, -0.2, -0.12, skip="klrb")
        m.box(FRAME, a, b, y + height - 0.08, y + height, -0.2, -0.12, skip="klrt")
        m.box(FRAME, a, b, y + height * 0.7, y + height * 0.7 + 0.05, -0.2, -0.13, skip="klr")


def balcony(m: Model, x: float, y: float, width: float) -> None:
    half, out = width / 2, 1.0
    m.box(SILL, x - half, x + half, y - 0.2, y, -0.05, out, skip="k")
    if m.far:
        m.box(IRON, x - half, x + half, y + 0.9, y + 1.02, out - 0.1, out, skip="kblr")
        return
    m.box(IRON, x - half, x + half, y + 1.0, y + 1.06, out - 0.06, out)
    for side in (-1, 1):
        m.box(IRON, *sorted((x + side * half, x + side * (half - 0.05))), y + 1.0, y + 1.06, 0, out, skip="k")
    if m.near:
        count = round(width / 0.24)
        for i in range(count + 1):
            px = x - half + 0.02 + (width - 0.04) * i / count
            m.box(IRON, px - 0.011, px + 0.011, y, y + 1.0, out - 0.045, out - 0.023, skip="bt")
        for side in (-1, 1):
            for i in range(1, 5):
                px = x + side * (half - 0.02)
                m.box(IRON, px - 0.011, px + 0.011, y, y + 1.0, out * i / 5 - 0.011, out * i / 5 + 0.011, skip="bt")
    else:
        for px in (x - half + 0.03, x, x + half - 0.03):
            m.box(IRON, px - 0.03, px + 0.03, y, y + 1.0, out - 0.06, out, skip="bt")


def awning(m: Model, x: float, top: float, width: float) -> None:
    """A round red blind."""
    half, reach, drop = width / 2, 0.95, 0.85
    steps = 1 if m.far else 5 if m.near else 3
    path = [(reach * math.sin(math.pi / 2 * i / steps), top - drop * (1 - math.cos(math.pi / 2 * i / steps))) for i in range(steps + 1)]
    points = [(x + s * half, y, z) for z, y in path for s in (-1, 1)]
    faces = [(2 * i + 2, 2 * i + 3, 2 * i + 1, 2 * i) for i in range(steps)]
    if not m.far:
        faces += [tuple(reversed(face)) for face in faces]
    m.add(AWNING, points, faces)
    for s in (0, 1):
        side = [(px, y, z) for px, y, z in points[s::2]] + [(x + (2 * s - 1) * half, top - drop, 0)]
        order = tuple(range(len(side)))
        m.add(AWNING, side, [order, order[::-1]])


def arcade(m: Model, x0: float, x1: float, count: int, wall: str = CREAM) -> list:
    """Round-headed openings along the foot. Gives back their outlines."""
    step = (x1 - x0) / count
    return [arch(x0 + step * (i + 0.5), 0.35, min(2.5, step * 0.66), 3.75, min(2.5, step * 0.66) / 2, 5 if m.near else 3) for i in range(count)]


def dormer(m: Model, x: float) -> None:
    """A small white window in the steep roof, whose foot is at z 0."""
    y0, y1 = EAVES + 0.75, EAVES + 2.35
    if m.far:
        m.box(WHITE, x - 0.72, x + 0.72, y0 - 0.1, y1 + 0.2, -1.2, -0.12, skip="kb")
        m.glass("home", x - 0.5, x + 0.5, y0 + 0.1, y1, -0.09, EAVES)
        return
    with m.at(0, 0, -0.12):
        m.panel(WHITE, rect(x - 0.72, x + 0.72, y0 - 0.12, y1 + 0.16), [rect(x - 0.5, x + 0.5, y0 + 0.1, y1)], 0, -1.3, inside="")
        m.glass("home", x - 0.5, x + 0.5, y0 + 0.1, y1, -0.1, EAVES)
        m.box(LEAD, x - 0.84, x + 0.84, y1 + 0.16, y1 + 0.3, -1.4, 0.12, skip="k" if m.near else "kblr")
        if m.near:
            m.box(FRAME, x - 0.03, x + 0.03, y0 + 0.1, y1, -0.1, -0.03, skip="kbt")


def bands(m: Model, x0: float, x1: float, skip: str = "k") -> None:
    m.box(SILL, x0, x1, ARCADE - 0.35, ARCADE, -0.1, 0.22, skip=skip)
    m.box(SILL, x0, x1, EAVES - 0.45, EAVES, -0.1, 0.45, skip=skip)
    if not m.far:
        m.box(SILL, x0, x1, EAVES - 0.75, EAVES - 0.45, -0.1, 0.2, skip=skip)
        m.box(LEAD, x0, x1, EAVES, EAVES + 0.14, 0.2, 0.52, skip=skip)


def side(m: Model, x0: float, x1: float, tower: int) -> None:
    """One side of a wing, seen from the front. `tower` is the end at which the stone tower stands: -1 or 1."""
    a, b = (x0 + END, x1) if tower < 0 else (x0, x1 - END)
    count = round((b - a) / 3.7)
    step = (b - a) / count
    doors = arcade(m, a, b, count)
    m.panel(CREAM, rect(a, b, FOOT, ARCADE), () if m.far else doors, 0, -0.45, reveal=CREAM, inside="", rim=False)
    size = (1.95, 1.62)
    holes = [rect(a + step * (i + 0.5) - size[0] / 2, a + step * (i + 0.5) + size[0] / 2, ARCADE + STOREY * f + 0.85, ARCADE + STOREY * f + 0.85 + size[1]) for f in range(FLOORS) for i in range(count)]
    m.panel(STONE, rect(a, b, ARCADE, EAVES), () if m.far else holes, 0, -0.22, reveal=SILL, inside="", rim=False)
    bands(m, a, b, "klr")
    for i in range(count):
        x = a + step * (i + 0.5)
        half = min(2.5, step * 0.66) / 2
        m.glass("office", x - half, x + half, 0.35, 4.1 if not m.far else 3.7, 0.03 if m.far else -0.42, 0)
        if not m.far:
            m.box(DARK, x - half, x + half, 2.72, 2.84, -0.42, -0.3, skip="klr")
            m.box(DARK, x - 0.05, x + 0.05, 0.35, 4.05, -0.42, -0.3, skip="kbt")
        if m.near:
            m.frame(SILL, doors[i], 0.26, -0.02, 0.07, sill=False)
        for f in range(FLOORS):
            y = ARCADE + STOREY * f
            window(m, x, y + 0.85, *size, y)
            # Every other room has a balcony, one floor up from its neighbour's, and most of those a blind.
            if f in (1, 2, 3) and (i + f) % 2 == 0:
                balcony(m, x, y + 0.32, 2.7)
                if f < 3 or i % 4 == 1:
                    awning(m, x, y + 2.75, 2.3)
        with m.at(0, 0, -0.1):
            for dx in (-step / 4, step / 4):
                dormer(m, x + dx)
        if m.near and i:
            m.box(LEAD, a + step * i - 0.06, a + step * i + 0.06, 0, EAVES - 0.5, 0, 0.12, skip="kbt")
    # The tower stands a little forward.
    t0, t1 = (x0, x0 + END) if tower < 0 else (x1 - END, x1)
    with m.at(0, 0, 0.7):
        tower_front(m, t0, t1)
        for x, turn in ((t0, -90), (t1, 90)):
            with m.at(x, 0, -0.35, turn):
                m.box(PIER, -0.35, 0.35, FOOT, EAVES + 1.2, -0.1, 0, skip="kblrt")


def tower_front(m: Model, t0: float, t1: float) -> None:
    mid = (t0 + t1) / 2
    holes = [arch(mid, 0.35, 2.2, 3.75, 1.1, 5 if m.near else 3), *(rect(mid - 0.75, mid + 0.75, ARCADE + STOREY * f + 0.85, ARCADE + STOREY * f + 2.5) for f in range(FLOORS))]
    m.panel(PIER, rect(t0, t1, FOOT, EAVES + 1.2), () if m.far else holes, 0, -0.3, reveal=SILL, inside="", rim=False)
    m.glass("office", mid - 1.1, mid + 1.1, 0.35, 4.1 if not m.far else 3.7, 0.03 if m.far else -0.28, 0)
    for f in range(FLOORS):
        y = ARCADE + STOREY * f
        window(m, mid, y + 0.85, 1.5, 1.65, y)
    m.box(SILL, t0 - 0.12, t1 + 0.12, EAVES + 1.2, EAVES + 1.5, -1.2, 0.14, skip="k")
    m.box(SILL, t0 - 0.05, t1 + 0.05, ARCADE - 0.35, ARCADE, -0.1, 0.12, skip="k")
    if m.near:
        # Corner stones.
        for x, s in ((t0, 1), (t1, -1)):
            for i in range(round((EAVES + 1) / 0.6)):
                m.box(SILL, *sorted((x - s * 0.04, x + s * (0.62 if i % 2 else 0.4))), i * 0.6 + 0.02, i * 0.6 + 0.58, -0.05, 0.05, skip="k")


def end(m: Model, sign: bool) -> None:
    """The narrow front at the end of a wing. Its middle is at x 0."""
    wide = HALF + 0.7
    m.panel(CREAM, rect(-wide, wide, FOOT, ARCADE), () if m.far else arcade(m, -wide + 0.8, wide - 0.8, 5), 0, -0.45, reveal=CREAM, inside="", rim=False)
    xs = (-6.2, -2.1, 2.1, 6.2)
    m.panel(PIER, rect(-wide, wide, ARCADE, EAVES), () if m.far else [rect(x - 0.95, x + 0.95, ARCADE + STOREY * f + 0.85, ARCADE + STOREY * f + 2.47) for f in range(FLOORS) for x in xs], 0, -0.22, reveal=SILL, inside="", rim=False)
    bands(m, -wide, wide)
    step = (2 * wide - 1.6) / 5
    for i in range(5):
        x = -wide + 0.8 + step * (i + 0.5)
        half = min(2.5, step * 0.66) / 2
        m.glass("office", x - half, x + half, 0.35, 4.1 if not m.far else 3.7, 0.03 if m.far else -0.42, 0)
        if not m.far:
            m.box(DARK, x - 0.05, x + 0.05, 0.35, 4.05, -0.42, -0.3, skip="kbt")
    for f in range(FLOORS):
        y = ARCADE + STOREY * f
        for i, x in enumerate(xs):
            window(m, x, y + 0.85, 1.9, 1.62, y)
            if 0 < i < 3 and f:
                balcony(m, x, y + 0.32, 2.7)
                if f < 3:
                    awning(m, x, y + 2.75, 2.3)
    with m.at(0, 0, -0.1):
        for x in (-4.2, -1.4, 1.4, 4.2):
            dormer(m, x)
    if sign:
        # A lower block in front with a terrace on its roof, and the name along its top.
        w, out, top = 7.6, 7.0, ARCADE + 0.4
        with m.at(0, 0, out):
            m.panel(STONE, rect(-w, w, FOOT - 1.5, top + 1.5), () if m.far else arcade(m, -w + 0.4, w - 0.4, 5), 0, -0.45, reveal=CREAM, inside="", rim=False)
            gap = (2 * w - 0.8) / 5
            for i in range(5):
                x = -w + 0.4 + gap * (i + 0.5)
                half = gap * 0.33
                m.glass("office", x - half, x + half, 0.35, 4.1 if not m.far else 3.7, 0.03 if m.far else -0.42, 0)
                if m.near:
                    m.frame(SILL, arch(x, 0.35, 2 * half, 3.75, half, 5), 0.24, -0.02, 0.07, sill=False)
            m.box(SILL, -w - 0.15, w + 0.15, top + 1.5, top + 1.72, -0.4, 0.18)
            m.box(SILL, -w, w, top - 0.3, top - 0.05, -0.1, 0.12, skip="k")
            m.text(DARK, "GAELIC MANOR", 1.0, 0, top + 0.22, 0.0, 0.12)
        for s, turn in ((-1, -90), (1, 90)):
            with m.at(s * w, 0, out / 2, turn):
                m.panel(STONE, rect(-out / 2, out / 2, FOOT - 1.5, top + 1.5))
                m.box(SILL, -out / 2, out / 2, top + 1.5, top + 1.72, -0.4, 0.15, skip="lr")
                m.glass("office", -1.4, 1.4, 0.4, 3.6, 0.03, 0)
        m.box(PAVING, -w, w, top + 0.2, top + 0.4, 0, out - 0.35, skip="bklr")
        m.panel(STONE, rect(-w, w, top, top + 1.5), [], out - 0.4, None)


def corner(m: Model, looks: float) -> None:
    """The flat front where two wings meet, with cream balconies under a gable."""
    with m.at(0, 0, 0, turn_of(looks) + 90):
        with m.at(0, 0, FACE):
            top = EAVES + 0.6
            m.panel(STONE, rect(-WIDE, WIDE, FOOT, top))
            m.box(PIER, -WIDE, -WIDE + 1.7, FOOT, top + 1.6, -0.6, 0.5, skip="kb")
            m.box(PIER, WIDE - 1.7, WIDE, FOOT, top + 1.6, -0.6, 0.5, skip="kb")
            half = WIDE - 1.7
            for f in range(FLOORS):
                y = ARCADE + STOREY * f
                m.glass("office", -half + 0.1, half - 0.1, y + 0.2, y + 2.6, 0.05, y)
                m.box(CREAM, -half, half, y - 0.35, y + 0.95, 0.9, 1.15)
                m.box(CREAM, -half, half, y - 0.35, y - 0.1, 0, 0.95, skip="k")
                if not m.far:
                    m.box(SILL, -half - 0.05, half + 0.05, y + 0.95, y + 1.07, 0.84, 1.22)
                    for i in range(5):
                        x = -half + 2 * half * i / 4
                        m.box(DARK, x - 0.05, x + 0.05, y, y + 2.7, 0.03, 0.12, skip="kbt")
            # A shallow classical gable over them.
            m.box(CREAM, -half - 0.5, half + 0.5, top, top + 0.8, -3, 1.4, skip="k")
            m.panel(CREAM, [(-half - 0.5, top + 0.8), (half + 0.5, top + 0.8), (0, top + 2.9)], [], 1.25, None)
            for s in (-1, 1):
                points = [(s * (half + 0.9), top + 0.72, 1.6), (0, top + 3.1, 1.6), (0, top + 3.1, -8), (s * (half + 0.9), top + 0.72, -8)]
                low = [(x, y - 0.24, z) for x, y, z in points]
                order = (0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)
                m.add(SLATE, points, [order])
                m.add(SILL, [points[0], points[1], low[1], low[0]], [(0, 1, 2, 3) if s > 0 else (0, 3, 2, 1)])
            if looks != ENTRANCE:
                m.glass("office", -half + 0.2, half - 0.2, 0.2, 3.9, 0.05, 0)
                if not m.far:
                    for i in range(7):
                        x = -half + 0.2 + (2 * half - 0.4) * i / 6
                        m.box(DARK, x - 0.05, x + 0.05, 0.1, 3.9, 0.03, 0.14, skip="kbt")
                    m.box(DARK, -half + 0.2, half - 0.2, 2.5, 2.62, 0.03, 0.14, skip="klr")
                m.box(CREAM, -half - 0.3, half + 0.3, 4.1, 4.5, 0, 2.4, skip="k")


def entrance(m: Model) -> None:
    """The covered way in front of the doors, where cars set down."""
    with m.at(0, 0, 0, turn_of(ENTRANCE) + 90):
        with m.at(0, 0, FACE):
            half = WIDE - 1.7
            m.glass("office", -half + 0.2, half - 0.2, 0.05, 3.9, 0.05, 0)
            if not m.far:
                for i in range(7):
                    x = -half + 0.2 + (2 * half - 0.4) * i / 6
                    m.box(DARK, x - 0.06, x + 0.06, 0, 3.9, 0.03, 0.18, skip="kbt")
                m.box(DARK, -half + 0.2, half - 0.2, 2.6, 2.75, 0.03, 0.18, skip="klr")
                if m.near:
                    for x in (-0.12, 0.12):
                        m.box(LEAD, x - 0.025, x + 0.025, 0.9, 1.5, 0.18, 0.25)
            z0, z1, w, low, high = 0.5, 14.0, 8.2, 4.1, 4.9
            m.box(CREAM, -w, w, low, high, z0, z1, skip="tb")
            m.box(SOFFIT, -w, w, low, low + 0.01, z0, z1, skip="tklrf")
            m.box(SILL, -w - 0.2, w + 0.2, high - 0.12, high + 0.1, z0, z1 + 0.2, skip="k")
            plan = [(-w - 0.3, z0), (w + 0.3, z0), (w + 0.3, z1 + 0.3), (-w - 0.3, z1 + 0.3)]
            m.prism(SLATE, plan, high + 0.1, high + 3.0, top=False, taper=[(-2.0, z0), (2.0, z0), (2.0, z1 - 6), (-2.0, z1 - 6)])
            m.box(LEAD, -2.05, 2.05, high + 2.9, high + 3.05, z0, z1 - 5.9, skip="bk")
            for x in (-w + 0.7, -2.9, 2.9, w - 0.7):
                for z in (5.0, z1 - 0.7) if abs(x) > 5 else (z1 - 0.7,):
                    m.box(PIER, x - 0.62, x + 0.62, -0.6, 1.1, z - 0.62, z + 0.62, skip="b")
                    if m.far:
                        m.box(CREAM, x - 0.36, x + 0.36, 1.1, low, z - 0.36, z + 0.36, skip="bt")
                    else:
                        m.box(SILL, x - 0.68, x + 0.68, 1.1, 1.22, z - 0.68, z + 0.68, skip="b")
                        m.turned(CREAM, [(0.42, 1.22), (0.42, 1.34), (0.35, 1.45), (0.36, 2.3), (0.31, low - 0.4), (0.42, low - 0.26), (0.46, low)], 14 if m.near else 8, x, z)
            m.panel(CREAM, [(-3.4, high), (3.4, high), (0, high + 2.1)], [], z1 + 0.35, z1 - 4)
            m.text(DARK, "CROESO · WELCOME", 0.34, 0, high - 0.55, z1 + 0.0, 0.05)
            if not m.far:
                for x in (-5.4, -1.8, 1.8, 5.4):
                    for z in (3.6, 7.6, 11.4):
                        m.box(TUBE, x - 0.28, x + 0.28, low - 0.05, low - 0.01, z - 0.28, z + 0.28, skip="t")
            for x in (-w + 0.7, w - 0.7):
                m.box(LANTERN, x - 0.14, x + 0.14, 2.6, 3.0, z1 + 0.02, z1 + 0.26)
            # Steps are not needed: the doors are level with the drive.
            m.box(PAVING, -w, w, -0.5, 0.06, 0.0, 4.6, skip="bk")
            planters(m, w, z1)


def planters(m: Model, w: float, z1: float) -> None:
    for x in (-w - 1.2, w + 1.2):
        m.box(PIER, x - 0.7, x + 0.7, -0.5, 0.75, z1 - 1.4, z1, skip="b")
        if not m.far:
            m.turned("grass-rough", [(0.72, 0.7), (0.85, 1.2), (0.6, 1.75), (0, 2.1)], 9 if m.near else 6, x, z1 - 0.7)


def roof(m: Model) -> None:
    """A steep slope, then a shallow one up to the ridge. The wings run into each other over the hub."""
    lean = 1.25
    for bearing in WINGS:
        with m.at(0, 0, 0, turn_of(bearing)):
            foot = [(0, HALF + 0.1), (LENGTH + 0.1, HALF + 0.1), (LENGTH + 0.1, -HALF - 0.1), (0, -HALF - 0.1)]
            top = [(0, HALF - lean), (LENGTH - lean, HALF - lean), (LENGTH - lean, -HALF + lean), (0, -HALF + lean)]
            m.prism(SLATE, foot, EAVES, BREAK, top=False, taper=top)
            deep = HALF - lean + 0.15
            hip = LENGTH - lean - deep * 0.9
            a, b, c, d = (0, BREAK, deep), (LENGTH - lean + 0.15, BREAK, deep), (LENGTH - lean + 0.15, BREAK, -deep), (0, BREAK, -deep)
            m.add(SLATE, [a, b, (hip, RIDGE, 0), (0, RIDGE, 0)], [(0, 1, 2, 3)])
            m.add(SLATE, [c, d, (0, RIDGE, 0), (hip, RIDGE, 0)], [(0, 1, 2, 3)])
            m.add(SLATE, [b, c, (hip, RIDGE, 0)], [(0, 1, 2)])
            if not m.far:
                for s in (-1, 1):
                    m.box(LEAD, 0, LENGTH - lean + 0.2, BREAK - 0.08, BREAK + 0.08, *sorted((s * deep, s * (deep + 0.14))))
                m.box(LEAD, 6, hip, RIDGE - 0.06, RIDGE + 0.1, -0.14, 0.14, skip="b")
                m.box(LEAD, LENGTH - lean, LENGTH - lean + 0.25, BREAK - 0.08, BREAK + 0.08, -deep, deep)
    # The glass cap over the hall.
    sides = 8
    m.turned(CREAM, [(6.4, RIDGE - 2.6), (6.4, RIDGE + 1.0)], sides, start=22.5)
    m.turned(SILL, [(6.4, RIDGE + 1.0), (6.7, RIDGE + 1.0), (6.7, RIDGE + 1.25), (6.0, RIDGE + 1.25)], sides, start=22.5)
    m.turned("glass-roof", [(6.0, RIDGE + 1.25), (2.0, RIDGE + 3.9), (0, RIDGE + 4.6)], sides, start=22.5)
    m.turned("light-lantern", [(5.4, RIDGE + 1.3), (0, RIDGE + 1.32)], sides, start=22.5)
    if not m.far:
        for i in range(sides):
            a = math.radians(22.5 + 45 * i)
            m.bar(WHITE, (6.0 * math.cos(a), RIDGE + 1.3, -6.0 * math.sin(a)), (0, RIDGE + 4.65, 0), 0.14)
    m.turned(WHITE, [(0.12, RIDGE + 4.5), (0.05, RIDGE + 7.0), (0, RIDGE + 7.1)], 6)


DRAGON = [
    [(0.28, 0.32), (0.6, 0.32), (0.8, 0.38), (0.72, 0.52), (0.3, 0.52)],
    [(0.26, 0.46), (0.38, 0.5), (0.38, 0.86), (0.28, 0.86), (0.17, 0.78)],
    [(0.42, 0.5), (0.66, 0.44), (0.78, 0.86), (0.66, 0.89), (0.47, 0.68)],
    [(0.72, 0.42), (0.86, 0.52), (0.885, 0.82), (0.81, 0.66)],
    [(0.16, 0.12), (0.32, 0.12), (0.38, 0.36), (0.29, 0.4)],
    [(0.41, 0.12), (0.57, 0.12), (0.62, 0.34), (0.5, 0.36)],
    [(0.66, 0.12), (0.82, 0.12), (0.8, 0.38), (0.7, 0.38)],
    [(0.15, 0.47), (0.26, 0.42), (0.2, 0.68), (0.12, 0.66)],
]
"""The dragon without its details: body, head, wing, tail, legs and raised claw. For flags too far away to show more. Shares of the cloth's length and height."""


def flagpole(m: Model, x: float, z: float, high: float, turn: float) -> None:
    """A flag of Wales on its pole. The cloth is 3 by 5, as the real one is, and its picture is made by tools/landmarks/flag.ts."""
    with m.at(x, 0, z, turn):
        m.turned(WHITE, [(0.11, -0.5), (0.09, high * 0.6), (0.05, high), (0.1, high + 0.08), (0, high + 0.22)], 4 if m.far else 8)
        w, h, top = 3.0, 1.8, high - 0.2

        def cloth(u: float, v: float, off: float = 0) -> tuple[float, float, float]:
            """A point of the cloth: u runs away from the pole and v up. The free end swings the most, and hangs a little."""
            if m.far:
                return (0.08 + w * u, top - h * (1 - v) - 0.14 * u, off)
            return (0.08 + w * u, top - h * (1 - v) - 0.14 * u * u, 0.32 * u**0.8 * math.sin(u * 7.5 + 1.3 * v))

        if m.far:
            for slot, v0, v1 in ((CLOTH, 0.5, 1), (GREEN, 0, 0.5)):
                points = [cloth(0, v0), cloth(1, v0), cloth(1, v1), cloth(0, v1)]
                m.add(slot, points, [(0, 1, 2, 3), (3, 2, 1, 0)])
            for side in (-1, 1):
                for shape in DRAGON:
                    order = tuple(range(len(shape)))
                    m.add(RED, [cloth(u, v, side * 0.05) for u, v in shape], [order if side > 0 else order[::-1]])
            return
        across, up = (13, 3) if m.near else (8, 2)
        grid = [(i / across, j / up) for i in range(across + 1) for j in range(up + 1)]
        faces = [(i * (up + 1) + j, (i + 1) * (up + 1) + j, (i + 1) * (up + 1) + j + 1, i * (up + 1) + j + 1) for i in range(across) for j in range(up)]
        # The same picture shows through on the back, so the dragon looks at the pole from both sides.
        for side in (faces, [face[::-1] for face in faces]):
            m.add("mural", [cloth(u, v) for u, v in grid], side, [[(grid[i][0], 1 - grid[i][1]) for i in face] for face in side])


TERRACE = (13.5, 31.0, 17.0, 0.0)
"""The terrace over the city: where it starts and ends, half its width and its height."""


def balustrade(m: Model, x0: float, x1: float, y: float, z: float) -> None:
    m.box(SILL, x0, x1, y + 0.86, y + 1.0, z - 0.17, z + 0.17)
    m.box(SILL, x0, x1, y - 0.1, y + 0.14, z - 0.16, z + 0.16, skip="b")
    if m.near:
        count = max(1, round((x1 - x0) / 0.3))
        for i in range(count):
            m.turned(SILL, [(0.06, y + 0.14), (0.1, y + 0.32), (0.045, y + 0.6), (0.075, y + 0.86)], 4, x0 + (x1 - x0) * (i + 0.5) / count, z)
    else:
        m.box(SILL, x0, x1, y + 0.1, y + 0.9, z - 0.05, z + 0.05, skip="btlr")
    count = max(1, round((x1 - x0) / 4.2))
    for i in range(count + 1):
        x = x0 + (x1 - x0) * i / count
        m.box(PIER, x - 0.3, x + 0.3, y - 2.0, y + 1.12, z - 0.3, z + 0.3, skip="b")
        if not m.far:
            m.box(SILL, x - 0.38, x + 0.38, y + 1.12, y + 1.26, z - 0.38, z + 0.38)
        if m.near and i % 2 == 0:
            m.turned(SILL, [(0.12, y + 1.26), (0.24, y + 1.4), (0.17, y + 1.62), (0, y + 1.72)], 8, x, z)


def parasol(m: Model, x: float, z: float) -> None:
    if m.far:
        m.turned(CREAM, [(1.6, 2.2), (0, 2.95)], 6, x, z)
        return
    sides = 8
    m.turned("timber-weathered", [(0.03, 0), (0.03, 2.9)], 5, x, z)
    m.turned(CREAM, [(1.62, 2.1), (1.65, 2.25), (0, 2.95)], sides, x, z)
    m.turned("render #a8a08c", [(0, 2.85), (1.62, 2.14)], sides, x, z)
    m.turned("timber-weathered", [(0, 0.7), (0.55, 0.7), (0.55, 0.75), (0, 0.75)], sides, x, z)
    m.turned(IRON, [(0.28, 0), (0.05, 0.1), (0.04, 0.7)], 6, x, z)
    if m.near:
        for i in range(4):
            a = math.tau * (i + 0.5) / 4
            with m.at(x + 1.05 * math.cos(a), 0, z - 1.05 * math.sin(a), math.degrees(a) - 90):
                m.box("timber-weathered", -0.24, 0.24, 0.42, 0.46, -0.22, 0.22)
                m.box("timber-weathered", -0.24, 0.24, 0.5, 0.9, -0.26, -0.22)
                for px, pz in ((-0.21, -0.2), (0.21, -0.2), (-0.21, 0.19), (0.21, 0.19)):
                    m.box(IRON, px - 0.02, px + 0.02, 0, 0.42, pz - 0.02, pz + 0.02, skip="bt")


def terrace(m: Model) -> None:
    z0, z1, w, y = TERRACE
    with m.at(0, 0, 0, turn_of(CITY) + 90):
        balustrade(m, -w, -2.2, y, z1)
        balustrade(m, 2.2, w, y, z1)
        m.box(PAVING, -w - 0.4, w + 0.4, -0.6, y + 0.08, z0, z1 + 0.4, skip="bk")
        for x, z in ((-12, 26), (-7.5, 22), (-11.5, 18.5), (7.5, 26), (12, 22), (7.8, 18)):
            parasol(m, x, z)


def hotel(m: Model) -> None:
    for number, bearing in enumerate(WINGS):
        with m.at(0, 0, 0, turn_of(bearing)):
            with m.at(0, 0, HALF):
                side(m, START, LENGTH, 1)
            with m.at(0, 0, -HALF, 180):
                side(m, -LENGTH, -START, -1)
            with m.at(LENGTH, 0, 0, 90):
                end(m, number == 1)
    for looks in (ENTRANCE, GOLF, CITY):
        corner(m, looks)
    entrance(m)
    roof(m)
    terrace(m)
    with m.at(0, 0, 0, turn_of(ENTRANCE) + 90):
        for i, x in enumerate((-19, -14, 14, 19)):
            flagpole(m, x, 30.5, 9.5, -20 + 6 * i)


def solid(m: Model) -> None:
    for bearing in WINGS:
        with m.at(0, 0, 0, turn_of(bearing)):
            m.box("solid", 0, LENGTH, FOOT, EAVES, -HALF, HALF, skip="b")
            m.box("solid", LENGTH - END, LENGTH, FOOT, EAVES, -HALF - 0.7, HALF + 0.7, skip="b")
            m.box("solid", 0, LENGTH - 1.2, EAVES, BREAK, -HALF + 1, HALF - 1, skip="b")
            plan = [(0, HALF - 1.2), (LENGTH - 1.2, HALF - 1.2), (LENGTH - 1.2, -HALF + 1.2), (0, -HALF + 1.2)]
            m.prism("solid", plan, BREAK - 0.1, RIDGE, taper=[(0, 0.2), (LENGTH - 8, 0.2), (LENGTH - 8, -0.2), (0, -0.2)])
            if bearing == WINGS[1]:
                m.box("solid", LENGTH, LENGTH + 7.0, FOOT - 1.5, ARCADE + 0.8, -7.6, 7.6, skip="b")
                m.box("solid", LENGTH + 6.6, LENGTH + 7.0, ARCADE, ARCADE + 1.9, -7.6, 7.6, skip="b")
    for looks in (ENTRANCE, GOLF, CITY):
        with m.at(0, 0, 0, turn_of(looks) + 90):
            m.box("solid", -WIDE, WIDE, FOOT, EAVES + 1.4, 0, FACE + 0.4, skip="b")
    with m.at(0, 0, 0, turn_of(ENTRANCE) + 90):
        with m.at(0, 0, FACE):
            m.box("solid", -8.4, 8.4, 4.1, 5.2, 0.4, 14.2)
            m.box("solid", -8.2, 8.2, -0.5, 0.06, 0, 4.6, skip="b")
            for x, z in ((-7.5, 5.0), (7.5, 5.0), (-7.5, 13.3), (-2.9, 13.3), (2.9, 13.3), (7.5, 13.3)):
                m.box("solid", x - 0.62, x + 0.62, -0.6, 4.1, z - 0.62, z + 0.62, skip="b")
            for x in (-9.4, 9.4):
                m.box("solid", x - 0.7, x + 0.7, -0.5, 1.4, 12.6, 14, skip="b")
        for x in (-19, -14, 14, 19):
            m.box("solid", x - 0.1, x + 0.1, -0.5, 9.4, 30.4, 30.6, skip="b")
    z0, z1, w, y = TERRACE
    with m.at(0, 0, 0, turn_of(CITY) + 90):
        m.box("solid", -w - 0.4, w + 0.4, -0.6, y + 0.08, z0, z1 + 0.4, skip="b")
        for a, b in ((-w, -2.2), (2.2, w)):
            m.box("solid", a - 0.3, b + 0.3, y - 0.5, y + 1.1, z1 - 0.2, z1 + 0.2, skip="b")
        for x, z in ((-12, 26), (-7.5, 22), (-11.5, 18.5), (7.5, 26), (12, 22), (7.8, 18)):
            m.box("solid", x - 0.5, x + 0.5, y, y + 0.75, z - 0.5, z + 0.5, skip="b")


def build(_params: dict) -> None:
    build_levels(hotel, solid, seed=1999)
