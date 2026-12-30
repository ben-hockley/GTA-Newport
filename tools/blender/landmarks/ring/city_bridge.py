"""City Bridge (Yee Associates and Atkins, 2004): a road that hangs from two white steel arches, which lean towards each other.

The real span is 187 m, and 150 here, where the river is narrower. The arch is a box as wide all along, 3 m deep at its feet and
2 m at the top. x runs east along the road, whose surface and concrete parapets come from `src/world/roads/`.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from shared import DARK, WHITE, ZINC, Model, Point3, Road, build_levels, math, ribbon, steps, write  # noqa: E402

ARCH = "steel-floodlit #d6dadb"
SIDE = "painted-metal #c9cecf"
CABLE = "painted-metal #6d7375"
STONE = "concrete-cast #8d8a82"
JOINT = "painted-metal #8f9698"
LAMP = "light-tube #f4f7ff"
GOLD = "light-sign #d99a1c"
SABLE = "painted-metal #17181a"

ORIGIN = (400.0, 800.0)
HALF = 75.0
RISE = 29.5
FEET, TOP = 13.1, 8.7
"""From the middle of the road to the middle of an arch, at the height of its feet and at its top."""
BROAD = 1.8
EDGE = 11.5
"""From the middle of the road to the outside of its parapet."""
RAILS = 72.0
"""How far the rails go to each side. The parapets end 0.3 m further, where the road reaches the ground."""
BRACES = (-0.62, -0.38, -0.13, 0.13, 0.38, 0.62)
HANGERS = 17


class Bridge:
    def __init__(self):
        self.road = Road("city-bridge", ORIGIN)
        # The road runs west, and x runs east.
        self.start = next(s for s in self.road.along if self.road.at(s)[0][0] <= 0)

    def deck(self, x: float) -> float:
        return self.road.at(self.start - x)[0][1]

    def centre(self, t: float, side: int) -> Point3:
        """The middle of an arch. `t` goes from -1 to 1."""
        foot = self.deck(HALF * (1 if t > 0 else -1)) - 1.2
        share = 1 - t * t
        return (t * HALF, foot + (RISE + 1.2) * share, side * (FEET + (TOP - FEET) * share))

    def section(self, t: float, side: int, grow: float = 0) -> list[Point3]:
        x, y, z = self.centre(t, side)
        slope = -2 * t * (RISE + 1.2) / HALF
        size = math.hypot(1, slope)
        deep = 2.05 + 1.0 * abs(t) ** 1.5 + grow
        wide = BROAD + grow
        # Across the arch, leaning with it, and out from its curve.
        lean = math.atan2(FEET - TOP, RISE)
        out = (-slope / size, math.cos(lean) / size, -side * math.sin(lean) / size)
        flat = (0.0, math.sin(lean), side * math.cos(lean))
        corner = lambda a, b: (x + out[0] * b + flat[0] * a, y + out[1] * b + flat[1] * a, z + out[2] * b + flat[2] * a)  # noqa: E731
        w, d = wide / 2, deep / 2
        ring = [corner(-w, -d), corner(w, -d), corner(w, d), corner(-w, d)]
        return ring if side < 0 else ring[::-1]


def arches(m: Model, b: Bridge, solid: bool = False) -> None:
    count = 60 if m.near and not solid else 32 if not m.far else 16
    for side in (-1, 1):
        ribbon(m, "solid" if solid else ARCH, [b.section(-1.03 + 2.06 * i / count, side) for i in range(count + 1)])
        if m.near and not solid:
            # Seams between the lengths that were welded together.
            for i in range(1, 15):
                t = -1 + 2 * i / 15
                ribbon(m, JOINT, [b.section(t - 0.0009, side, 0.03), b.section(t + 0.0009, side, 0.03)])
    for t in BRACES:
        (x, y, z), slope = b.centre(t, 1), -2 * t * RISE / HALF
        size = math.hypot(1, slope)
        ax, ay = 1 / size, slope / size
        w, d = 0.75, 0.62
        ring = lambda at: [(x + ax * p * w - ay * q * d, y + ay * p * w + ax * q * d, at) for p, q in ((-1, -1), (1, -1), (1, 1), (-1, 1))]  # noqa: E731
        ribbon(m, "solid" if solid else ARCH, [ring(-z + 0.5), ring(z - 0.5)])


def hangers(m: Model, b: Bridge) -> None:
    for side in (-1, 1):
        for i in range(HANGERS):
            t = -0.8 + 1.6 * i / (HANGERS - 1)
            x, y, z = b.centre(t, side)
            foot = b.deck(x) + 0.35
            m.rod(CABLE, [(x, foot, side * (EDGE + 0.55)), (x, y - 0.9, z)], 0.075 if m.near else 0.1 if not m.far else 0.16, 6 if m.near else 3, up=(1, 0, 0))
            if m.near:
                m.turned(CABLE, [(0.16, foot - 0.3), (0.16, foot + 0.9), (0.09, foot + 1.1)], 8, x, side * (EDGE + 0.55))


def strip(m: Model, slot: str, b: Bridge, x0: float, x1: float, about: float, side: int, z0: float, z1: float, low: float, high: float) -> None:
    z0, z1 = sorted((side * z0, side * z1))
    ribbon(m, slot, [[(x, b.deck(x) + low, z1), (x, b.deck(x) + low, z0), (x, b.deck(x) + high, z0), (x, b.deck(x) + high, z1)][::-1] for x in steps(x0, x1, about)])


def deck(m: Model, b: Bridge) -> None:
    about = 5 if m.near else 10 if not m.far else 30
    for side in (-1, 1):
        # The girder that ties the feet of an arch together, with its wide flanges.
        strip(m, SIDE, b, -HALF, HALF, about, side, EDGE + 0.02, EDGE + 0.9, -2.3, 0.2)
        if m.far:
            continue
        strip(m, JOINT, b, -HALF, HALF, about, side, EDGE - 0.1, EDGE + 1.05, 0.2, 0.28)
        strip(m, JOINT, b, -HALF, HALF, about, side, EDGE - 0.1, EDGE + 1.05, -2.38, -2.3)
        # Rails above the parapet.
        for low in (1.42, 1.66) if m.near else (1.62,):
            strip(m, ZINC, b, -RAILS, RAILS, about, side, EDGE - 0.23, EDGE - 0.12, low, low + 0.08)
        if m.near:
            for x in steps(-RAILS, RAILS, 2.5):
                y = b.deck(x)
                # They start inside the concrete, whose top does not follow the road exactly.
                m.box(ZINC, x - 0.05, x + 0.05, y + 0.7, y + 1.7, *sorted((side * (EDGE - 0.22), side * (EDGE - 0.12))), skip="b")
            for x in steps(-HALF + 3, HALF - 3, 3):
                y = b.deck(x)
                m.box(JOINT, x - 0.04, x + 0.04, y - 2.3, y + 0.2, *sorted((side * (EDGE + 0.9), side * (EDGE + 1.02))), skip="tb")
    if m.far:
        return
    # Beams from girder to girder.
    for x in steps(-HALF + 5, HALF - 5, 5 if m.near else 10):
        y = b.deck(x)
        m.box(SIDE, x - 0.2, x + 0.2, y - 2.1, y - 1.05, -EDGE, EDGE, skip="t")


def abutment(m: Model, b: Bridge, end: int, solid: bool = False) -> None:
    x = end * HALF
    y = b.deck(x)
    slot = "solid" if solid else STONE
    m.box(slot, *sorted((x - end * 2.6, x + end * 2.2)), y - 13, y - 2.4 if not solid else y - 0.35, -15.2, 15.2, skip="b")
    for side in (-1, 1):
        # What an arch stands on, and the lights that shine up it.
        z = side * (FEET + 0.1)
        low, high = sorted((x - end * 3.2, x + end * 3.4))
        m.prism(slot, [(low, z - 1.75), (high, z - 1.75), (high, z + 1.75), (low, z + 1.75)], y - 13, y - 0.25, taper=[(low + 0.3, z - 1.45), (high - 0.3, z - 1.45), (high - 0.3, z + 1.45), (low + 0.3, z + 1.45)])
        if solid or m.far:
            continue
        for k in (-1, 1):
            at = x - end * 2.6
            m.box(DARK, at - 0.22, at + 0.22, y - 0.25, y + 0.1, z + k * 1.15 - 0.16, z + k * 1.15 + 0.16, skip="b")
            m.box(LAMP, at - 0.17, at + 0.17, y + 0.1, y + 0.13, z + k * 1.15 - 0.11, z + k * 1.15 + 0.11, skip="b")


def arms(m: Model, b: Bridge) -> None:
    """The city's arms, on the outer brace at each end, for those who drive in."""
    if m.far:
        return
    for end, turn in ((1, 90), (-1, -90)):
        x, y, _ = b.centre(end * BRACES[-1], 1)
        with m.at(x + end * 0.98, y, 0, turn):
            m.box(SABLE, -1.75, 1.75, -1.15, 1.15, -0.1, 0.04)
            m.box(WHITE, -1.82, 1.82, -1.22, 1.22, -0.14, 0.0)
            shield = [(0, -0.92), (0.42, -0.6), (0.66, -0.12), (0.7, 0.62), (-0.7, 0.62), (-0.66, -0.12), (-0.42, -0.6)]
            m.panel(GOLD, shield, front=0.07)
            m.panel(SABLE, [(-0.68, 0.22), (0, -0.44), (0.68, 0.22), (0.66, -0.12), (0, -0.78), (-0.66, -0.12)][::-1], front=0.085)
            # A crown of ships' sails above, and a wing on each side.
            for k in (-1, 0, 1):
                m.panel(GOLD, [(k * 0.42 - 0.17, 0.7), (k * 0.42 + 0.17, 0.7), (k * 0.42 + 0.1, 1.02), (k * 0.42 - 0.1, 1.02)], front=0.07)
            for s in (-1, 1):
                for k in range(4):
                    a, z = 0.3 + k * 0.36, 0.07 + k * 0.004
                    tip = (s * (0.84 + 0.74 * math.cos(a)), -0.5 + 1.25 * math.sin(a))
                    wing = [(s * 0.82, -0.62 + k * 0.14), tip, (s * 0.82, -0.4 + k * 0.2)]
                    m.panel(GOLD, wing if s > 0 else wing[::-1], front=z)


def plates(m: Model, b: Bridge) -> None:
    """The bridge's name in both languages, on the parapets for those who come in from each side."""
    if m.far:
        return
    for end, side, turn in ((1, 1, 90), (-1, -1, -90)):
        x = end * (HALF + 15)
        y = b.deck(x)
        with m.at(x, y, side * (EDGE + 1.7), turn):
            m.box("painted-metal #2b2f31", -1.5, 1.5, 0.55, 1.55, -0.08, 0, chamfer=0.02)
            for k in (-1.2, 1.2):
                m.box(ZINC, k - 0.05, k + 0.05, -1.4, 0.6, -0.18, -0.08, skip="b")
            if m.near:
                write(m, WHITE, "Pont y Ddinas", 0.24, 0, 1.12, 0.03, room=2.7)
                write(m, WHITE, "City Bridge", 0.24, 0, 0.74, 0.03, room=2.7)


def shape(m: Model, b: Bridge) -> None:
    arches(m, b)
    hangers(m, b)
    deck(m, b)
    for end in (-1, 1):
        abutment(m, b, end)
    arms(m, b)
    plates(m, b)


def solid(m: Model, b: Bridge) -> None:
    arches(m, b, solid=True)
    for side in (-1, 1):
        strip(m, "solid", b, -HALF, HALF, 10, side, EDGE + 0.02, EDGE + 1.0, -2.3, 0.28)
    for end in (-1, 1):
        abutment(m, b, end, solid=True)
        x, y = end * (HALF + 15), b.deck(end * (HALF + 15))
        z = end * (EDGE + 1.7)
        m.box("solid", *sorted((x, x - end * 0.15)), y - 1, y + 1.55, z - 1.5, z + 1.5, skip="b")


def build(params: dict) -> None:
    b = Bridge()
    build_levels(lambda m: shape(m, b), lambda m: solid(m, b), seed=47)
