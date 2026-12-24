"""Alacrity House on Kingsway: a round-fronted riverside warehouse of grey stone with yellow and red brick round its
openings, green doors behind iron balconies, and a low slate roof.

y 0 is the ground floor, and z 0 the middle of the building, where the round front meets the straight rear.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from parts import Model, arch, build_levels, rect  # noqa: E402
from street import light, pierced  # noqa: E402

STONE = "rubble-stone #6f6d6a"
REAR = "rubble-stone #64625f"
YELLOW = "yellow-brick #b39c6a"
RED = "red-brick #8a4a36"
GREEN = "painted-metal #5d7a5c"
IRON = "painted-metal #1f2123"
SLATE = "slate-roof #50545c"
PIPE = "painted-metal #26282a"
IVY = ("painted-metal #41542c", "painted-metal #52663a", "painted-metal #344624")
BOARD = "painted-metal #1c2433"
SIGN = "light-sign"

SIDES = 16
APOTHEM = 10.8
STEP = 360 / SIDES
WIDE = 2 * APOTHEM * math.tan(math.radians(STEP / 2))
RADIUS = APOTHEM / math.cos(math.radians(STEP / 2))
REACH = -5.6
"""The back wall."""
FOOT = -2.4
FLOORS = (0.0, 3.4, 6.8)
EAVES = 10.2
APEX = 13.1


def facets() -> list[float]:
    return [-90 + STEP * (i + 0.5) for i in range(SIDES // 2)]


def outline() -> list[tuple[float, float]]:
    ring = [(RADIUS * math.sin(math.radians(-90 + STEP * i)), RADIUS * math.cos(math.radians(-90 + STEP * i))) for i in range(SIDES // 2 + 1)]
    return [*ring, (RADIUS, REACH), (-RADIUS, REACH)]


def toothed(m: Model, x: float, y0: float, y1: float, side: int) -> None:
    """Bricks that bite into the stone by turns. `side` is where they reach to."""
    if m.far and y1 - y0 < 6:
        return
    course = 0.225
    rows = int((y1 - y0) / course)
    if not m.near:
        m.box(YELLOW, *sorted((x, x + side * 0.17)), y0, y1, 0, 0.025, skip="klrbt")
        return
    for row in range(rows):
        deep = 0.24 if row % 2 else 0.12
        m.box(YELLOW, *sorted((x, x + side * deep)), y0 + row * course, y0 + (row + 1) * course, 0, 0.025, skip="kbt")


def opening(m: Model, x: float, y: float, width: float, height: float, door: bool) -> list[tuple[float, float]]:
    hole = arch(x, y, width, height, 0.2, 4 if m.near else 2)
    light(m, "office", hole, GREEN, 0.26, y - (0.1 if door else 0.95), bars=(0.5,) if door else (), rails=(0.72,) if door else (0.5,))
    if m.far:
        return hole
    half = width / 2
    toothed(m, x - half, y, y + height - 0.2, -1)
    toothed(m, x + half, y, y + height - 0.2, 1)
    # A flat arch of red bricks.
    top = hole[2:]
    rise = [(px, py) for px, py in top]
    outer = [(x + (px - x) * 1.2, py + 0.26) for px, py in top]
    m.panel(RED, [*rise[::-1], *outer], [], 0.03) if m.near else m.box(RED, x - half * 1.15, x + half * 1.15, y + height - 0.02, y + height + 0.24, 0, 0.03, skip="kblr")
    if not door:
        m.box("concrete-cast #6f6c66", x - half - 0.1, x + half + 0.1, y - 0.13, y, -0.05, 0.08, skip="k")
        return hole
    # A shallow balcony.
    m.box(IRON, x - half - 0.22, x + half + 0.22, y - 0.12, y - 0.04, 0, 0.5, skip="k")
    a, b, z = x - half - 0.2, x + half + 0.2, 0.47
    for height_ in (0.12, 0.98):
        m.box(IRON, a, b, y + height_, y + height_ + 0.045, z - 0.02, z + 0.02)
        for end in (a, b - 0.03):
            m.box(IRON, end, end + 0.03, y + height_, y + height_ + 0.045, 0, z)
    if m.near:
        for i in range(17):
            at = a + (b - a) * i / 16
            m.box(IRON, at - 0.009, at + 0.009, y + 0.12, y + 0.98, z - 0.009, z + 0.009, skip="bt")
        for end in (a, b):
            for i in range(1, 4):
                m.box(IRON, end - 0.009, end + 0.009, y + 0.12, y + 0.98, z * i / 4 - 0.009, z * i / 4 + 0.009, skip="bt")
    return hole


def ivy(m: Model) -> None:
    """Ivy up one bay, as leaves that overlap."""
    if m.far:
        m.box(IVY[0], 0.6, 2.0, -0.2, 6.8, 0, 0.12, skip="kb")
        return
    for i in range(900 if m.near else 160):
        y = 8.0 * m.random.random() ** 1.15 - 0.5
        spread = 1.25 * (1 - max(0, y - 4) / 5.5)
        x = 1.35 + m.random.uniform(-1, 1) * spread
        size = m.random.uniform(0.09, 0.17) * (1 if m.near else 2.3)
        z, tip = 0.05 + m.random.random() * 0.1, m.random.uniform(0.02, 0.14)
        lean = m.random.uniform(-0.6, 0.6) * size
        m.add(IVY[i % 3], [(x - size, y, z), (x + lean, y - size, z + tip), (x + size, y + lean, z), (x, y + size, z + 0.02)], [(0, 1, 2, 3)])


def shape(m: Model) -> None:
    for i, turn in enumerate(facets()):
        a = math.radians(turn)
        with m.at(APOTHEM * math.sin(a), 0, APOTHEM * math.cos(a), turn):
            half = WIDE / 2
            doors = i % 2 == 1
            holes = [opening(m, 0, floor + (0.3 if doors else 1.0), 1.5 if doors else 1.15, 2.35 if doors else 1.5, doors) for floor in FLOORS]
            pierced(m, STONE, YELLOW, rect(-half, half, FOOT, EAVES), holes, 0.28)
            toothed(m, -half, FOOT, EAVES, 1)
            toothed(m, half, FOOT, EAVES, -1)
            if m.near:
                for y in (3.05, 6.45):
                    # Ends of the old tie bars.
                    m.turned(IRON, [(0, y - 0.13), (0.13, y - 0.13), (0.13, y + 0.13), (0, y + 0.13)], 8, half - 0.55, 0.0)
            if not m.far and i % 2 == 0:
                m.box(PIPE, half - 0.36, half - 0.26, FOOT, EAVES - 0.1, 0.02, 0.12, skip="kb")
            if i == 5:
                ivy(m)
            if i == 4 and not m.far:
                m.box(BOARD, -1.65, 1.65, 3.05, 4.05, 0.02, 0.1, skip="k")
                m.text(SIGN, "ALACRITY", 0.36, 0, 3.52, 0.1, 0.02)
                m.text(SIGN, "HOUSE", 0.24, 0, 3.17, 0.1, 0.02)
    # Straight sides and rear.
    for x, turn in ((-RADIUS, -90), (RADIUS, 90)):
        with m.at(x, 0, REACH / 2, turn):
            half = -REACH / 2
            holes = [opening(m, 0, floor + 1.0, 1.15, 1.5, False) for floor in FLOORS]
            pierced(m, REAR, YELLOW, rect(-half, half, FOOT, EAVES), holes, 0.28)
            toothed(m, -half if turn > 0 else half, FOOT, EAVES, 1 if turn > 0 else -1)
    with m.at(0, 0, REACH, 180):
        holes = [opening(m, x, floor + 1.0, 1.15, 1.5, False) for floor in FLOORS for x in (-7.5, -2.5, 2.5, 7.5) if floor > 0 or x > 0]
        pierced(m, REAR, YELLOW, rect(-RADIUS, RADIUS, FOOT, EAVES), holes, 0.28)
    # The roof: low slopes up to one point.
    ring = outline()
    eaves = [(x * 1.035, z * 1.035 if z > REACH else z - 0.35) for x, z in ring]
    m.prism(IRON, eaves, EAVES - 0.16, EAVES + 0.04, top=False, bottom=not m.far)
    n = len(eaves)
    m.add(SLATE, [*((x, EAVES + 0.04, z) for x, z in eaves), (0, APEX, -0.4)], [(i, (i + 1) % n, n) for i in range(n)])
    if not m.far:
        m.turned(IRON, [(0.09, APEX - 0.08), (0.05, APEX + 0.15), (0.11, APEX + 0.27), (0, APEX + 0.4)], 6, 0, -0.4)
    # A low wing behind.
    x0, x1, z0, high, ridge = 1.2, RADIUS - 0.3, REACH - 8.5, 3.3, 5.6
    m.prism(REAR, [(x0, REACH), (x1, REACH), (x1, z0), (x0, z0)], FOOT, high, top=False)
    middle = (x0 + x1) / 2
    m.add(SLATE, [(x0 - 0.3, high - 0.1, REACH), (middle, ridge, REACH), (x1 + 0.3, high - 0.1, REACH), (x0 - 0.3, high - 0.1, z0 - 0.3), (middle, ridge, z0 - 0.3), (x1 + 0.3, high - 0.1, z0 - 0.3)], [(0, 1, 4, 3), (1, 2, 5, 4)])
    m.add(REAR, [(x0, high, z0), (middle, ridge - 0.1, z0), (x1, high, z0)], [(0, 1, 2)])
    if not m.far:
        for z in (REACH - 2.4, REACH - 6):
            with m.at(x1, 0, z, 90):
                m.box(YELLOW, -0.8, 0.8, 0.8, 2.5, 0, 0.03, skip="kb")
                m.glass("office", -0.6, 0.6, 1.0, 2.3, 0.04, 0)


def solid(m: Model) -> None:
    m.prism("solid", outline(), FOOT, EAVES, top=False)
    ring = outline()
    n = len(ring)
    m.add("solid", [*((x, EAVES, z) for x, z in ring), (0, APEX, -0.4)], [(i, (i + 1) % n, n) for i in range(n)])
    m.box("solid", 1.2, RADIUS - 0.3, FOOT, 4.4, REACH - 8.5, REACH, skip="bf")


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=71)
