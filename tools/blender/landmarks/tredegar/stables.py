"""The stables of Tredegar House (1670s), grander than most houses: ten bays of stone windows with an oval one above each, brick
pilasters with acorns that hold nothing up, a clock in a big pediment, and an arch to drive through. The orangery stands behind.

The front looks towards +z. y 0 is the ground.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from manor import BRICK, CREAM, GOLD, LEAD, SLATE, STONE, Model, build_levels, broken_pediment, hipped, light, math, pierced, quoins, rect, side, solid_box  # noqa: E402

FOOT = -1.6
HALF = 20.5
DEEP = 9.6
TOP = 7.0
WAY = 2.1
"""Half the width of the arch."""
PAV = 4.4
OUT = 0.7
ORANGERY = (-19.5, -4.0, -15.6)
"""From, to and the back of the orangery."""
OPAQUE = "painted-metal #3b4a3f"


def oval(x: float, y: float, rx: float, ry: float, steps: int) -> list[tuple[float, float]]:
    return [(x + rx * math.cos(math.tau * i / steps), y + ry * math.sin(math.tau * i / steps)) for i in range(steps)]


def bay_windows(m: Model, xs: list[float], h: float, extra: list | None = None) -> None:
    """A wall about 0 with a tall window and an oval one in each bay."""
    n = 14 if m.near else 7
    tall = [rect(x - 0.75, x + 0.75, 1.0, 3.5) for x in xs]
    round_ = [oval(x, 5.1, 0.62, 0.44, n) for x in xs]
    pierced(m, BRICK, STONE, rect(-h, h, FOOT, TOP), [*tall, *round_, *(extra or [])], 0.26)
    for hole in tall:
        light(m, "home", hole, CREAM, 0.24, 0.2, bars=(0.5,), rails=(0.66,))
        if not m.far:
            m.frame(STONE, hole, 0.18, 0, 0.06)
            m.box(STONE, hole[0][0], hole[1][0], 2.6, 2.74, -0.2, 0.02, skip="klr")
            x = (hole[0][0] + hole[1][0]) / 2
            m.box(STONE, x - 0.07, x + 0.07, 1.0, 3.5, -0.2, 0.02, skip="kbt")
            m.box(STONE, x - 1.05, x + 1.05, 3.7, 3.86, 0, 0.2, skip="k")
    for x, hole in zip(xs, round_):
        if m.far:
            continue
        light(m, "store", hole, CREAM, 0.2, 4.4)
        m.frame(STONE, hole, 0.14, 0, 0.06)


def pilaster(m: Model, x: float) -> None:
    """Three quarters of the wall's height, with an acorn on top instead of a beam."""
    m.box(STONE, x - 0.42, x + 0.42, FOOT, 1.0, 0, 0.42, skip="kb")
    m.box(BRICK, x - 0.28, x + 0.28, 1.0, 4.3, 0, 0.26, skip="kbt")
    m.box(STONE, x - 0.4, x + 0.4, 4.3, 4.62, 0, 0.4, skip="k")
    if m.near:
        for s in (-1, 1):
            m.turned(STONE, [(0, 4.28), (0.13, 4.33), (0.13, 4.5), (0, 4.55)], 8, x + s * 0.36, 0.36)
    if not m.far:
        m.turned(STONE, [(0.13, 4.62), (0.1, 4.72), (0.22, 4.86), (0.2, 5.02), (0.08, 5.2), (0, 5.3)], 9 if m.near else 5, x, 0.2)


def shape(m: Model) -> None:
    steps = 7 if m.near else 4
    way = [(-WAY, FOOT), (WAY, FOOT), *((WAY * math.cos(math.pi * i / (2 * steps)), 2.4 + WAY * math.sin(math.pi * i / (2 * steps))) for i in range(2 * steps + 1))]
    inner = HALF - PAV
    # The long front between the pavilions.
    xs = [s * (WAY + 2.45 + i * 3.35) for i in range(4) for s in (-1, 1)]
    n = 14 if m.near else 7
    tall = [rect(x - 0.75, x + 0.75, 1.0, 3.5) for x in xs]
    ovals = [oval(x, 5.1, 0.62, 0.44, n) for x in xs]
    # The way through stays open at every distance.
    m.panel(BRICK, [(-inner, FOOT), (-WAY, FOOT), *reversed(way[2:]), (WAY, FOOT), (inner, FOOT), (inner, TOP), (-inner, TOP)], [] if m.far else [*tall, *ovals], 0, -0.26, reveal=STONE, inside="", rim=False)
    for hole in tall:
        light(m, "home", hole, CREAM, 0.24, 0.2, rails=(0.66,))
        if not m.far:
            x = (hole[0][0] + hole[1][0]) / 2
            m.frame(STONE, hole, 0.18, 0, 0.06)
            m.box(STONE, x - 0.75, x + 0.75, 2.6, 2.74, -0.2, 0.02, skip="klr")
            m.box(STONE, x - 0.07, x + 0.07, 1.0, 3.5, -0.2, 0.02, skip="kbt")
            m.box(STONE, x - 1.05, x + 1.05, 3.7, 3.86, 0, 0.2, skip="k")
    for hole in ovals if not m.far else ():
        light(m, "store", hole, CREAM, 0.2, 4.4)
        m.frame(STONE, hole, 0.14, 0, 0.06)
    for x in [s * (WAY + 0.85 + i * 3.35) for i in range(5) for s in (-1, 1)]:
        if abs(x) > WAY + 1.5 or m.far:
            pilaster(m, x)
    for s in (-1, 1):
        with m.at(s * (HALF - PAV / 2), 0, OUT):
            bay_windows(m, [0.0], PAV / 2)
            if not m.far:
                quoins(m, STONE, -PAV / 2, FOOT, TOP - 0.5, 1)
                quoins(m, STONE, PAV / 2, FOOT, TOP - 0.5, -1)
        with side(m, *((((-inner, OUT), (-inner, 0)) if s < 0 else ((inner, 0), (inner, OUT))))) as long:
            m.panel(BRICK, rect(-long / 2, long / 2, FOOT, TOP))
    # Ends and back.
    for a, b in (((HALF, OUT), (HALF, -DEEP)), ((-HALF, -DEEP), (-HALF, OUT))):
        with side(m, a, b) as long:
            bay_windows(m, [-2.4, 2.4], long / 2)
    with m.at(0, 0, -DEEP, 180):
        m.panel(BRICK, [(-HALF, FOOT), (-WAY, FOOT), *reversed(way[2:]), (WAY, FOOT), (HALF, FOOT), (HALF, TOP), (-HALF, TOP)], [])
        for x in (-17.2, -13.6, -10.0, -6.4):
            light(m, "home", rect(x - 0.7, x + 0.7, 1.0, 3.3), CREAM, -0.05, 0.2, bars=(0.5,), rails=(0.6,))
            if not m.far:
                m.frame(STONE, rect(x - 0.7, x + 0.7, 1.0, 3.3), 0.18, 0, 0.09)
        for x in (-15.4, -8.2):
            m.box(OPAQUE, x - 0.55, x + 0.55, FOOT, 2.3, 0, 0.06, skip="kb")
    # The way through.
    for s in (-1, 1):
        a, b = ((-WAY, 0), (-WAY, -DEEP)) if s < 0 else ((WAY, -DEEP), (WAY, 0))
        with side(m, a, b) as long:
            m.panel(BRICK, rect(-long / 2, long / 2, FOOT, 2.4))
    top = way[2:]
    points = [(x, y, z) for z in (0.0, -DEEP) for x, y in top]
    k = len(top)
    m.add(STONE, points, [(i, i + 1, i + 1 + k, i + k) for i in range(k - 1)])
    # Its stone arch, columns and trophies.
    if not m.far:
        m.frame(STONE, way, 0.42, 0, 0.16, sill=False)
    for s in (-1, 1):
        m.box(STONE, *sorted((s * (WAY + 0.42), s * (WAY + 1.1))), FOOT, 1.2, 0, 0.8, skip="kb")
        m.turned(STONE, [(0.27, 1.2), (0.23, 1.4), (0.2, 4.2), (0.34, 4.6), (0.34, 4.7)], 12 if m.near else 6, s * (WAY + 0.76), 0.42)
    m.box(STONE, -WAY - 1.2, WAY + 1.2, 4.7, 5.2, 0, 0.8, skip="k")
    broken_pediment(m, STONE, 0, 5.2, 2 * WAY + 2.6, 0.9, 0.05, 0.75)
    if m.near:
        m.turned(STONE, [(0.24, 5.3), (0.3, 5.5), (0.14, 5.7), (0.2, 5.95), (0, 6.2)], 10, 0, 0.5)
    # Cornice, and the tall gable with the clock.
    m.box(CREAM, -HALF - 0.4, HALF + 0.4, TOP - 0.35, TOP + 0.05, -DEEP - 0.4, OUT + 0.4, skip="")
    m.loft(BRICK, [[(-4.6, TOP), (4.6, TOP), (0, TOP + 3.1)]] * 2, [-3.2, 0.12])
    for s in (-1, 1):
        m.bar(CREAM, (s * 5.0, TOP + 0.02, 0.0), (0, TOP + 3.3, 0.0), 0.75, 0.26)
    with m.at(0, TOP + 1.2, 0.13):
        n = 20 if m.near else 10
        m.panel(STONE, oval(0, 0, 1.0, 1.0, n), [], 0.06, 0)
        m.panel(LEAD, oval(0, 0, 0.84, 0.84, n), [], 0.09, 0.0)
        if m.near:
            for i in range(12):
                a = math.tau * i / 12
                m.box(GOLD, 0.68 * math.cos(a) - 0.04, 0.68 * math.cos(a) + 0.04, 0.68 * math.sin(a) - 0.04, 0.68 * math.sin(a) + 0.04, 0.09, 0.11, skip="k")
            m.bar(GOLD, (0, 0, 0.12), (0.22, 0.34, 0.12), 0.05, 0.02)
            m.bar(GOLD, (0, 0, 0.12), (-0.1, 0.62, 0.12), 0.04, 0.02)
    # Steep slate roofs.
    hipped(m, SLATE, -HALF, HALF, -DEEP, 0, TOP + 0.05, 12.6, 0.4)
    for s in (-1, 1):
        a, b = sorted((s * HALF, s * inner))
        hipped(m, SLATE, a, b, -DEEP, OUT, TOP + 0.04, 11.4, 0.4)
    for x in (-13.2, -9.8, -6.4, 6.4, 9.8, 13.2):
        with m.at(x, 8.4, -1.35):
            m.loft(LEAD, [[(-0.6, -0.4), (0.6, -0.4), (0.6, 1.0), (0, 1.35), (-0.6, 1.0)]] * 2, [-2.4, 0])
            m.glass("home", -0.42, 0.42, 0.1, 0.98, 0.03, -0.7)
            if m.near:
                m.box(CREAM, -0.03, 0.03, 0.1, 0.98, 0.02, 0.07, skip="k")
                m.box(CREAM, -0.42, 0.42, 0.5, 0.56, 0.02, 0.07, skip="k")
    orangery(m)


def orangery(m: Model) -> None:
    """One floor with sashes from knee to ceiling, a door below a shaped gable, and fruit trees inside in winter."""
    x0, x1, back = ORANGERY
    mid, half, top = (x0 + x1) / 2, (x1 - x0) / 2, 5.4
    with m.at(mid, 0, back, 180):
        tall = [rect(x - 0.95, x + 0.95, 0.75, 4.5) for x in (-5.9, -3.3, 3.3, 5.9)]
        door = rect(-1.0, 1.0, 0.05, 3.4)
        pierced(m, BRICK, BRICK, rect(-half, half, FOOT, top), [*tall, door], 0.2)
        for hole in tall:
            light(m, "home", hole, CREAM, 0.16, 0.1, bars=(0.25, 0.5, 0.75), rails=(0.2, 0.4, 0.6, 0.8))
        light(m, "home", door, CREAM, 0.16, 0.1, bars=(0.5,), rails=(0.3, 0.55, 0.78))
        curve = [(-3.0, top), (3.0, top), (3.0, top + 0.6), (2.3, top + 0.8), (1.9, top + 1.7), (1.1, top + 2.1), (0, top + 2.9), (-1.1, top + 2.1), (-1.9, top + 1.7), (-2.3, top + 0.8), (-3.0, top + 0.6)]
        m.panel(BRICK, curve, [], 0.02, -0.35)
        if not m.far:
            for a, b in zip(curve[2:], curve[3:]):
                m.bar(STONE, (a[0], a[1], -0.16), (b[0], b[1], -0.16), 0.5, 0.12)
        m.box(STONE, -half - 0.15, half + 0.15, top - 0.15, top + 0.08, -0.1, 0.2, skip="k")
    for a, b in (((x0, back), (x0, -DEEP)), ((x1, -DEEP), (x1, back))):
        with side(m, a, b) as long:
            m.panel(BRICK, rect(-long / 2, long / 2, FOOT, top))
            light(m, "home", rect(-0.95, 0.95, 0.75, 4.5), CREAM, -0.06, 0.1, bars=(0.33, 0.67), rails=(0.25, 0.5, 0.75))
    m.add(SLATE, [(x0 - 0.2, top, back - 0.2), (x1 + 0.2, top, back - 0.2), (x1 + 0.2, top + 2.2, -DEEP), (x0 - 0.2, top + 2.2, -DEEP)], [(3, 2, 1, 0), (0, 1, 2, 3)])
    for x in (x0, x1):
        m.add(BRICK, [(x, top, back), (x, top, -DEEP), (x, top + 2.15, -DEEP)], [(0, 1, 2), (2, 1, 0)])


def solid(m: Model) -> None:
    for s in (-1, 1):
        a, b = sorted((s * (WAY + 0.02), s * HALF))
        solid_box(m, a, b, FOOT, 10.0, -DEEP, 0.1)
        a, b = sorted((s * (HALF - PAV), s * HALF))
        solid_box(m, a, b, FOOT, TOP, 0, OUT)
        a, b = sorted((s * (WAY + 0.42), s * (WAY + 1.1)))
        solid_box(m, a, b, FOOT, 4.7, 0, 0.8)
    m.box("solid", -WAY, WAY, 4.45, 10.0, -DEEP, 0.1)
    x0, x1, back = ORANGERY
    solid_box(m, x0, x1, FOOT, 6.6, back, -DEEP)


def build(params: dict) -> None:
    build_levels(shape, solid, seed=51)
