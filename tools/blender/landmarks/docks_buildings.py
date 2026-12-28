"""The red brick buildings of Port City Docks, which are Alexandra Docks in the real city: transit sheds, the pump house and the gatehouse.

The sheds and the pump house follow the survey of the docks for the M4 relief road (Wessex Archaeology, 2015), a little
smaller than the real ones. `part` is "shed-3", "shed-5", "pump-house" or "gatehouse". Fronts look towards +z and y 0 is
the yard.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from letters import write  # noqa: E402
from parts import Model, arch, build_levels, rect  # noqa: E402

BRICK = "red-brick"
DARK = "red-brick #6a4a3e"
WHITE = "render #dcd7c9"
WORN = "render #c3bdac"
PALE = "render #b8b2a2"
SHEET = "corrugated-steel #8f9490"
LIGHT = "corrugated-steel #c4c7bf"
SLATE = "slate-roof"
DOOR = "painted-metal #2d4f5e"
FRAME = "painted-metal #cfcabb"
BLACK = "painted-metal #17191a"
CONCRETE = "concrete-cast"
BLUE = "painted-metal #1d4f8c"
GREEN = "painted-metal #2f4a3c"
YELLOW = "painted-metal #c79a1e"


def gable(half: float, eaves: float, ridge: float, foot: float = -0.6) -> list[tuple[float, float]]:
    return [(-half, foot), (half, foot), (half, eaves), (0, ridge), (-half, eaves)]


def pitched(m: Model, slot: str, half: float, eaves: float, ridge: float, z0: float, z1: float, over: float = 0.3) -> None:
    """A roof whose ridge runs from z0, the back, to z1."""
    slope = (ridge - eaves) / half
    low = eaves - slope * over + 0.12
    x = half + over
    top = ridge + 0.12
    m.add(slot, [(-x, low, z1), (0, top, z1), (0, top, z0), (-x, low, z0)], [(0, 1, 2, 3)])
    m.add(slot, [(x, low, z1), (x, low, z0), (0, top, z0), (0, top, z1)], [(0, 1, 2, 3)])
    if not m.far:
        for side in (-1, 1):
            m.bar(BLACK, (side * x, low - 0.02, z0), (side * x, low - 0.02, z1), 0.12, 0.12)


def roller(m: Model, x: float, width: float, high: float, slot: str = DOOR, z: float = 0.0) -> None:
    """A tall door of ribbed steel in a concrete frame."""
    half = width / 2
    m.box(slot, x - half, x + half, 0, high, z - 0.1, z + 0.06, skip="kb")
    if m.far:
        return
    m.box(CONCRETE, x - half - 0.35, x - half, 0, high + 0.4, z - 0.1, z + 0.2, skip="kb")
    m.box(CONCRETE, x + half, x + half + 0.35, 0, high + 0.4, z - 0.1, z + 0.2, skip="kb")
    m.box(CONCRETE, x - half, x + half, high, high + 0.4, z - 0.1, z + 0.2, skip="klr")
    if m.near:
        count = int(high / 0.3)
        for i in range(count):
            m.box(slot, x - half, x + half, 0.12 + i * 0.3, 0.2 + i * 0.3, z + 0.06, z + 0.1, skip="klr")
        for side in (-1, 1):
            # Posts that keep lorries off the frame.
            m.turned(YELLOW, [(0.14, 0), (0.14, 1.0), (0, 1.08)], 7, x + side * (half + 0.6), z + 0.7)


def side_bays(m: Model, half: float, z0: float, z1: float, eaves: float, doors: bool) -> None:
    """Both long walls: brick piers, a band of windows high up, and doors below."""
    length = z1 - z0
    count = round(length / 6)
    step = length / count
    for side in (-1, 1):
        with m.at(side * half, 0, (z0 + z1) / 2, 90 * side):
            m.panel(BRICK, rect(-length / 2, length / 2, -0.6, eaves))
            for i in range(count):
                x = -length / 2 + step * (i + 0.5)
                if doors and i % 3 == 1:
                    roller(m, x, 4.2, 4.4)
                else:
                    m.glass("store", x - 1.7, x + 1.7, eaves - 2.1, eaves - 0.9, 0.03, 0)
                    if m.near:
                        for k in range(4):
                            px = x - 1.7 + 3.4 * k / 3
                            m.box(FRAME, px - 0.03, px + 0.03, eaves - 2.1, eaves - 0.9, 0.03, 0.07, skip="kbt")
                        m.box(FRAME, x - 1.7, x + 1.7, eaves - 1.53, eaves - 1.47, 0.03, 0.07, skip="klr")
                        m.box(CONCRETE, x - 1.85, x + 1.85, eaves - 2.25, eaves - 2.1, 0, 0.14, skip="k")
            if not m.far:
                for i in range(count + 1):
                    x = -length / 2 + step * i
                    m.box(DARK, x - 0.3, x + 0.3, -0.6, eaves, 0, 0.16, skip="kbt")
                m.box(DARK, -length / 2, length / 2, eaves - 0.35, eaves - 0.1, 0, 0.14, skip="klr")


def worn(m: Model, words: str, height: float, x: float, y: float) -> None:
    """Large white capitals that have flaked off the bricks in places."""
    write(m, WORN, words, height, x, y, 0.0, 0.02)
    if m.far:
        return
    half = height * len(words) * 0.42
    for _ in range(round(half * height * (24 if m.near else 9))):
        # Most of it has gone from the feet of the letters.
        px, py = x + m.random.uniform(-half, half), y + height * m.random.random() ** 1.7
        w, h = m.random.uniform(0.05, 0.24), m.random.uniform(0.025, 0.09)
        m.panel(BRICK, [(px - w, py), (px - w * 0.2, py - h), (px + w, py + h * 0.2), (px + w * 0.3, py + h)], [], 0.045)


def shed_3(m: Model) -> None:
    half, eaves, ridge, z0 = 10.0, 6.6, 11.4, -58.0
    for z, turn in ((0, 0), (z0, 180)):
        with m.at(0, 0, z, turn):
            m.panel(BRICK, gable(half, eaves, ridge))
            roller(m, 0, 5.4, 5.0)
            for x in (-6.6, 6.6):
                m.glass("store", x - 1.1, x + 1.1, 3.2, 5.0, 0.03, 0)
                if not m.far:
                    m.frame(CONCRETE, rect(x - 1.1, x + 1.1, 3.2, 5.0), 0.14, 0, 0.08)
            if not m.far:
                for x in (-half + 0.3, half - 0.3):
                    m.box(DARK, x - 0.3, x + 0.3, -0.6, eaves, 0, 0.16, skip="kbt")
                # The coping of the gable.
                for side in (-1, 1):
                    m.bar(CONCRETE, (side * (half + 0.1), eaves + 0.12, 0), (0, ridge + 0.28, 0), 0.5, 0.16)
            # Painted on the wall itself, and worn.
            m.text(WORN, "No 3", 0.62, 0, 9.35, 0.0, 0.03)
            worn(m, "PORT CITY", 1.18, 0, 7.6)
            worn(m, "DOCKS", 1.18, 0, 5.95)
    side_bays(m, half, z0, 0, eaves, True)
    pitched(m, SHEET, half, eaves, ridge, z0, 0, 0.25)
    if not m.far:
        # Rooflights, and vents along the ridge.
        for i in range(9):
            z = -4 - i * 6.2
            for side in (-1, 1):
                y0, y1 = 8.0, 9.9
                a, b = (ridge - y0) / (ridge - eaves) * half, (ridge - y1) / (ridge - eaves) * half
                p = [(side * a, y0 + 0.16, z), (side * a, y0 + 0.16, z - 1.3), (side * b, y1 + 0.16, z - 1.3), (side * b, y1 + 0.16, z)]
                m.add("glass-roof", p, [(0, 1, 2, 3) if side > 0 else (3, 2, 1, 0)])
        for i in range(5):
            m.box(SHEET, -0.6, 0.6, ridge - 0.1, ridge + 0.75, -8 - i * 11, -6 - i * 11, skip="b")


def shed_5(m: Model) -> None:
    half, eaves, ridge, z0 = 10.5, 6.0, 11.0, -34.0
    for k, centre in enumerate((-half, half)):
        with m.at(centre, 0, 0):
            for z, turn in ((0, 0), (z0, 180)):
                with m.at(0, 0, z, turn):
                    m.panel(BRICK, gable(half, eaves, ridge))
                    for x in (-5.2, 5.2):
                        roller(m, x, 4.6, 4.7, GREEN)
                    wide = 1.7
                    m.glass("store", -wide, wide, 7.0, 8.6, 0.03, 0)
                    if not m.far:
                        m.frame(CONCRETE, rect(-wide, wide, 7.0, 8.6), 0.16, 0, 0.09)
                        for side in (-1, 1):
                            m.bar(CONCRETE, (side * half, eaves + 0.14, 0), (0, ridge + 0.28, 0), 0.5, 0.16)
                        for x in (-half + 0.3, 0, half - 0.3):
                            m.box(DARK, x - 0.3, x + 0.3, -0.6, eaves - 0.2, 0, 0.16, skip="kbt")
            pitched(m, LIGHT, half, eaves, ridge, z0, 0, 0)
    # A blue lozenge between the gables, with a white rim.
    with m.at(0, 7.0, 0.1):
        w, h = 5.6, 2.3
        m.panel(WHITE, [(-w - 0.2, 0), (0, -h - 0.14), (w + 0.2, 0), (0, h + 0.14)], [], 0.06, -0.1)
        m.panel(BLUE, [(-w, 0), (0, -h), (w, 0), (0, h)], [], 0.1, 0)
        m.text(WHITE, "No 5", 0.95, 0, 0.12, 0.1, 0.03)
        m.text(WHITE, "TRANSIT SHED", 0.52, 0, -0.72, 0.1, 0.03)
    for side in (-1, 1):
        with m.at(side * 2 * half, 0, z0 / 2, 90 * side):
            m.panel(BRICK, rect(z0 / 2, -z0 / 2, -0.6, eaves))
            for i in range(5):
                x = z0 / 2 + 3.4 + i * 6.8
                m.glass("store", x - 1.6, x + 1.6, 3.7, 5.0, 0.03, 0)
                if not m.far:
                    m.box(DARK, x + 3.1, x + 3.7, -0.6, eaves, 0, 0.16, skip="kbt")
                    m.box(CONCRETE, x - 1.75, x + 1.75, 3.55, 3.7, 0, 0.14, skip="k")


def pump_house(m: Model) -> None:
    """Long and low, with blind arches along the sides and white edges to its gables."""
    length, depth, eaves, ridge = 36.0, 11.0, 6.6, 10.6
    half = length / 2
    count = 8
    step = length / count
    for z, turn in ((0, 0), (-depth, 180)):
        with m.at(0, 0, z, turn):
            holes = [arch(-half + step * (i + 0.5), 0.55, 3.0, 4.9, 1.5, 5 if m.near else 3) for i in range(count)]
            if m.far:
                m.panel(BRICK, rect(-half, half, -0.6, eaves))
            else:
                m.panel(BRICK, rect(-half, half, -0.6, eaves), holes, 0, -0.28, reveal=DARK, inside="", rim=False)
                m.box(DARK, -half, half, -0.6, eaves - 0.1, -0.4, -0.27, skip="kblrt")
                m.box(WHITE, -half - 0.1, half + 0.1, eaves - 0.3, eaves, -0.1, 0.28, skip="k")
                if m.near:
                    for i in range(int(length / 0.5)):
                        x = -half + 0.25 + i * 0.5
                        m.box(DARK, x - 0.11, x + 0.11, eaves - 0.5, eaves - 0.3, 0, 0.18, skip="kt")
            for i in range(count):
                x = -half + step * (i + 0.5)
                if turn == 0 and i == 3:
                    # The way in.
                    m.box(GREEN, x - 1.2, x + 1.2, 0, 3.2, -0.3, -0.18, skip="kb")
                    m.glass("office", x - 1.2, x + 1.2, 3.25, 4.7, -0.24, 0)
                elif i in (1, 5, 6):
                    m.glass("office", x - 0.85, x + 0.85, 1.7, 4.3, 0.02 if m.far else -0.24, 0)
                    if m.near:
                        for k in range(1, 4):
                            m.box(FRAME, x - 0.85, x + 0.85, 1.7 + k * 0.65 - 0.02, 1.7 + k * 0.65 + 0.02, -0.24, -0.2, skip="klr")
                        for k in (-0.28, 0.28):
                            m.box(FRAME, x + k - 0.02, x + k + 0.02, 1.7, 4.3, -0.24, -0.2, skip="kbt")
            # Old paint that nobody has touched up.
            m.box(PALE, -half + step * 4 + 0.95, -half + step * 5 - 0.95, 2.6, 4.2, -0.3, -0.262 if not m.far else 0.01, skip="kbtlr")
    for side in (-1, 1):
        with m.at(side * half, 0, -depth / 2, 90 * side):
            m.panel(BRICK, gable(depth / 2, eaves, ridge))
            if not m.far:
                for s in (-1, 1):
                    m.bar(WHITE, (s * (depth / 2 + 0.2), eaves + 0.06, 0.05), (0, ridge + 0.22, 0.05), 0.4, 0.34)
                m.frame(WHITE, arch(0, 6.9, 1.4, 1.4, 0.7, 6), 0.16, -0.02, 0.06)
            m.panel(BLACK, arch(0, 6.9, 1.4, 1.4, 0.7, 6), [], 0.02)
            m.text(WHITE, "PUMP HOUSE", 0.62, 0, 5.3, 0, 0.03)
    with m.at(0, 0, -depth / 2, 90):
        pitched(m, SLATE, depth / 2, eaves, ridge, -half, half, 0.28)
    if not m.far:
        m.box("clay-roof", -half, half, ridge + 0.08, ridge + 0.26, -depth / 2 - 0.14, -depth / 2 + 0.14, skip="b")
    # The stump of its tall chimney, which came down long ago.
    with m.at(half - 5, 0, -depth - 3.2):
        m.prism(BRICK, [(-1.9, -1.9), (1.9, -1.9), (1.9, 1.9), (-1.9, 1.9)], -0.6, 5.4, taper=[(-1.6, -1.6), (1.6, -1.6), (1.6, 1.6), (-1.6, 1.6)])
        m.box(WHITE, -1.85, 1.85, 5.4, 5.75, -1.85, 1.85, skip="b")


def gatehouse(m: Model) -> None:
    """A brick lodge between the lanes, a canopy over both, and a board with the name of the dock."""
    m.box(BRICK, -1.5, 1.5, -0.4, 1.05, -3.4, 3.4, skip="bt")
    m.box(WHITE, -1.5, 1.5, 2.45, 2.9, -3.4, 3.4, skip="bt")
    for side in (-1, 1):
        with m.at(side * 1.5, 0, 0, 90 * side):
            m.glass("office", -3.3, 3.3, 1.05, 2.45, -0.06, 0)
            for i in range(6 if m.near else 0):
                x = -3.4 + i * 1.33
                m.box(WHITE, x, x + 0.12, 1.05, 2.45, -0.12, 0, skip="kbt")
    for z, turn in ((3.4, 0), (-3.4, 180)):
        with m.at(0, 0, z, turn):
            m.glass("office", -1.35, 1.35, 1.05, 2.45, -0.06, 0)
            for x in (-1.5, -0.06, 1.38):
                m.box(WHITE, x, x + 0.12, 1.05, 2.45, -0.12, 0, skip="kbt")
    # The canopy, high enough for lorries, on four posts.
    m.box(LIGHT, -9.6, 9.6, 5.3, 6.1, -3.6, 3.6)
    m.box(BLUE, -9.7, 9.7, 5.25, 6.2, 3.6, 3.72, skip="k")
    m.box(BLUE, -9.7, 9.7, 5.25, 6.2, -3.72, -3.6, skip="f")
    for x in (-9.3, -1.3, 1.3, 9.3):
        for z in (-3.0, 3.0):
            m.box(FRAME, x - 0.11, x + 0.11, -0.4, 5.3, z - 0.11, z + 0.11, skip="bt")
    for z, turn in ((3.72, 0), (-3.72, 180)):
        with m.at(0, 0, z, turn):
            m.text(WHITE, "PORT CITY DOCKS  ·  Y DOCIAU", 0.46, 0, 5.52, 0, 0.03)
    for x in (-4.9, 4.9):
        m.box("light-tube", x - 1.4, x + 1.4, 5.25, 5.3, -0.12, 0.12, skip="t")
    # Barriers, both up.
    for x, z in ((-1.9, 4.3), (1.9, -4.3)):
        m.box(YELLOW, x - 0.2, x + 0.2, -0.3, 1.0, z - 0.2, z + 0.2, skip="b")
        for i in range(0 if m.far else 5):
            m.box(WHITE if i % 2 else "painted-metal #b3261e", x - 0.05, x + 0.05, 0.95 + i * 0.85, 1.8 + i * 0.85, z - 0.04, z + 0.04, skip="" if i == 4 else "t")
    m.box(CONCRETE, -1.8, 1.8, -0.4, 0.14, -5.6, 5.6, skip="b", chamfer=0.05)


def solid(part: str, m: Model) -> None:
    if part == "shed-3":
        m.box("solid", -10, 10, -0.6, 6.6, -58, 0, skip="b")
        m.prism("solid", [(-10.2, 0.1), (10.2, 0.1), (10.2, -58.1), (-10.2, -58.1)], 6.6, 11.5, taper=[(-0.1, 0.1), (0.1, 0.1), (0.1, -58.1), (-0.1, -58.1)])
    elif part == "shed-5":
        m.box("solid", -21, 21, -0.6, 6.0, -34, 0, skip="b")
        for c in (-10.5, 10.5):
            m.prism("solid", [(c - 10.5, 0.1), (c + 10.5, 0.1), (c + 10.5, -34.1), (c - 10.5, -34.1)], 6.0, 11.1, taper=[(c - 0.1, 0.1), (c + 0.1, 0.1), (c + 0.1, -34.1), (c - 0.1, -34.1)])
    elif part == "pump-house":
        m.box("solid", -18, 18, -0.6, 6.6, -11, 0, skip="b")
        m.prism("solid", [(-18.1, 0.2), (18.1, 0.2), (18.1, -11.2), (-18.1, -11.2)], 6.6, 10.7, taper=[(-18.1, -5.4), (18.1, -5.4), (18.1, -5.6), (-18.1, -5.6)])
        m.box("solid", 11.1, 14.9, -0.6, 5.7, -16.1, -12.3, skip="b")
    else:
        m.box("solid", -1.8, 1.8, -0.4, 0.14, -5.6, 5.6, skip="b")
        m.box("solid", -1.5, 1.5, 0.14, 2.9, -3.4, 3.4, skip="b")
        m.box("solid", -9.6, 9.6, 5.25, 6.2, -3.7, 3.7)
        for x in (-9.3, 9.3):
            for z in (-3.0, 3.0):
                m.box("solid", x - 0.11, x + 0.11, -0.4, 5.3, z - 0.11, z + 0.11, skip="b")


PARTS = {"shed-3": shed_3, "shed-5": shed_5, "pump-house": pump_house, "gatehouse": gatehouse}


def build(params: dict) -> None:
    part = params["part"]
    build_levels(PARTS[part], lambda m: solid(part, m), seed=35)
