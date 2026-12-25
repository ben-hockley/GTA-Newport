"""Newport City Footbridge (Grimshaw and Atkins, 2006): two leaning masts on the west bank, like the arms of a dock crane, hold
a white deck 146 m long.

x runs along the deck from the west bank, z to its right, and y 0 is the quay at its west end. Each mast has two legs, which
stand on the quay on either side of the deck and meet at the top.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from common import DARK, Model, build_levels, math  # noqa: E402

STEEL = "painted-metal #dcdedd"
CABLE = "steel-floodlit #aeb6ba"
MAST = "steel-floodlit"
"""White steel. Floodlights at the foot of the masts pick it out at night."""
DECKING = "concrete-cast #a5a39c"
BASE = "concrete-cast #8d8b85"
PIN = "painted-metal #8f9496"
LIGHT = "light-tube"
GLIM = "light-sign #fff1d6"

LONG = 146.0
RISE, FALL = 3.3, -0.92
HALF = 2.45
FEET = 6.2
"""From the middle of the deck to the foot of a leg."""
START = 3.0
"""Where the feet stand."""
FRONT = (START + 57.5, 55.5)
BACK = (START - 17.0, 67.0)
ANCHOR = -42.0
STAYS = [(30, 3.6), (44, 4.4), (58, 5.6), (72, 6.6), (86, 5.8), (100, 4.6), (114, 3.6)]
"""Where cables hold the deck, and how far its arms reach there."""


def deck(x: float) -> float:
    t = min(1.0, max(0.0, x / LONG))
    return 4 * RISE * t * (1 - t) + FALL * t


def leg(m: Model, side: int, tip: tuple[float, float], thick: float) -> None:
    """One tapered tube, thickest below its middle."""
    a, b = (START, 0.9, side * FEET), (tip[0], tip[1], side * 0.55)
    steps = 12 if m.near else 7 if not m.far else 3
    path = [tuple(p + (q - p) * i / steps for p, q in zip(a, b)) for i in range(steps + 1)]
    sides = 16 if m.near else 10 if not m.far else 5
    section = [(math.cos(math.tau * i / sides) * thick / 2, math.sin(math.tau * i / sides) * thick / 2) for i in range(sides)]
    m.sweep(MAST, path, section, scale=lambda t: 0.42 + 0.58 * math.sin(math.pi * min(1, 0.12 + t * 0.86)) ** 0.8)


def cable(m: Model, a, b, radius: float) -> None:
    m.rod(CABLE, [a, b], radius * (1.3 if m.near else 2.0 if not m.far else 3.2), 5 if m.near else 3)


def masts(m: Model) -> None:
    for tip, thick in ((FRONT, 2.4), (BACK, 1.8)):
        for side in (-1, 1):
            leg(m, side, tip, thick)
        # The head that the two legs share, with a ring for the cables.
        x, y = tip
        m.rod(STEEL, [(x, y, -1.0), (x, y, 1.0)], 0.62, 12 if m.near else 6)
        if not m.far:
            m.rod(PIN, [(x, y, -1.25), (x, y, 1.25)], 0.26, 8)
    for side in (-1, 1):
        cable(m, (*FRONT, side * 0.7), (*BACK, side * 0.7), 0.075)
        cable(m, (*BACK, side * 0.85), (ANCHOR, 0.7, side * 1.7), 0.09)
        # Footings, with a hinge for each pair of legs.
        m.prism(BASE, [(START - 2.3, side * FEET - 1.7), (START + 2.3, side * FEET - 1.7), (START + 2.3, side * FEET + 1.7), (START - 2.3, side * FEET + 1.7)], -2.2, 0.35,
                taper=[(START - 1.9, side * FEET - 1.3), (START + 1.9, side * FEET - 1.3), (START + 1.9, side * FEET + 1.3), (START - 1.9, side * FEET + 1.3)])
        if not m.far:
            m.rod(PIN, [(START, 0.95, side * FEET - 0.95), (START, 0.95, side * FEET + 0.95)], 0.5, 12 if m.near else 7)
            for z in (-0.8, 0.8):
                m.box(PIN, START - 0.75, START + 0.75, 0.35, 1.0, side * FEET + z - 0.09, side * FEET + z + 0.09, skip="b")
    # The block at the end of the cables.
    m.prism(BASE, [(ANCHOR - 2.6, -3), (ANCHOR + 1.8, -3), (ANCHOR + 1.8, 3), (ANCHOR - 2.6, 3)], -1.8, [0.5, 0.95, 0.95, 0.5])
    if m.near:
        for side in (-1, 1):
            m.rod(PIN, [(ANCHOR - 0.4, 0.5, side * 1.7), (ANCHOR + 1.2, 2.9, side * 1.7)], 0.17, 8)


def cross(m: Model, slot: str, section, steps: int, x0: float = 0.0, x1: float = LONG) -> None:
    """Draws a (z, y) outline, clockwise as seen looking east, along the curve of the deck."""
    n = len(section)
    points, faces = [], []
    for k in range(steps + 1):
        x = x0 + (x1 - x0) * k / steps
        points += [(x, deck(x) + y, z) for z, y in section]
        if k:
            faces += [((k - 1) * n + i, k * n + i, k * n + (i + 1) % n, (k - 1) * n + (i + 1) % n) for i in range(n)]
    faces += [tuple(range(n)), tuple(range(len(points) - 1, len(points) - n - 1, -1))]
    m.add(slot, points, faces)


def walkway(m: Model) -> None:
    steps = 48 if m.near else 24 if not m.far else 12
    # A slim wing, deepest in the middle.
    cross(m, STEEL, [(-HALF, -0.04), (HALF, -0.04), (HALF + 0.12, -0.2), (0.9, -0.95), (-0.9, -0.95), (-HALF - 0.12, -0.2)], steps)
    cross(m, DECKING, [(-HALF + 0.12, 0.0), (HALF - 0.12, 0.0), (HALF - 0.12, -0.06), (-HALF + 0.12, -0.06)], steps)
    for x, reach in STAYS:
        y = deck(x)
        for side in (-1, 1):
            # An arm that sweeps up to where the cable ends.
            m.add(STEEL, [(x - 0.55, y - 0.85, side * 0.7), (x + 0.55, y - 0.85, side * 0.7), (x + 0.16, y + 0.35, side * reach), (x - 0.16, y + 0.35, side * reach), (x - 0.55, y - 0.35, side * 0.7), (x + 0.55, y - 0.35, side * 0.7), (x + 0.16, y + 0.6, side * reach), (x - 0.16, y + 0.6, side * reach)],
                  [f if side > 0 else f[::-1] for f in ((0, 1, 2, 3)[::-1], (4, 5, 6, 7)[::-1][::-1], (0, 4, 7, 3)[::-1], (1, 2, 6, 5)[::-1], (3, 7, 6, 2)[::-1])])
            cable(m, (*FRONT, side * 0.7), (x, y + 0.5, side * (reach - 0.05)), 0.045)
    rails(m)
    # Lamps low in the handrail.
    count = 18
    for i in range(count):
        x = LONG * (i + 0.5) / count
        z = (HALF - 0.05) * (1 if i % 2 else -1)
        m.box(LIGHT, x - 0.35, x + 0.35, deck(x) + 0.98, deck(x) + 1.04, z - 0.03, z + 0.03)
    if not m.far:
        for i in range(count * 2):
            x = LONG * (i + 0.5) / count / 2
            for side in (-1, 1):
                m.box(GLIM, x - 0.16, x + 0.16, deck(x) - 0.17, deck(x) - 0.09, *sorted((side * (HALF + 0.03), side * (HALF + 0.1))))


def rails(m: Model) -> None:
    every = 2.0 if m.near else 4.0
    count = round(LONG / every)
    for side in (-1, 1):
        if m.far:
            cross(m, STEEL, [(side * HALF - 0.04, 1.08), (side * HALF + 0.04, 1.08), (side * HALF + 0.04, 1.02), (side * HALF - 0.04, 1.02)], 12)
            continue
        for i in range(count + 1):
            x = LONG * i / count
            y = deck(x)
            # Posts bend outwards and back in over the walkway.
            shape = [(0.05, -0.15), (0.3, 0.45), (0.22, 0.95), (-0.12, 1.24)]
            for (a, b), (c, d) in zip(shape, shape[1:]):
                m.bar(STEEL, (x, y + b, side * (HALF + a)), (x, y + d, side * (HALF + c)), 0.05, 0.13, caps=False)
        steps = 48 if m.near else 24
        tops = [(-0.12, 1.26, 0.04)] + ([(0.24, h, 0.011) for h in (0.2, 0.36, 0.52, 0.68, 0.84, 1.0)] if m.near else [(0.24, 0.6, 0.03)])
        for out, h, r in tops:
            m.rod(STEEL if r > 0.02 else CABLE, [(LONG * k / steps, deck(LONG * k / steps) + h, side * (HALF + out)) for k in range(steps + 1)], r, 6 if r > 0.02 and m.near else 3)
    if m.near:
        for x in (0.6, LONG - 0.6):
            for z in (-1.25, 0, 1.25):
                m.turned(DARK, [(0.08, deck(x)), (0.08, deck(x) + 0.95), (0.0, deck(x) + 1.0)], 10, x, z)


def shape(m: Model) -> None:
    masts(m)
    walkway(m)
    for x0, x1 in ((-1.5, 1.2), (LONG - 1.2, LONG + 2.2)):
        y = deck((x0 + x1) / 2)
        m.box(BASE, x0, x1, -2.4, y - 0.03, -HALF - 0.6, HALF + 0.6, skip="b")


def solid(m: Model) -> None:
    cross(m, "solid", [(-HALF, 0.0), (HALF, 0.0), (HALF, -0.6), (-HALF, -0.6)], 48)
    for side in (-1, 1):
        cross(m, "solid", [(side * HALF - 0.08, 1.25), (side * HALF + 0.08, 1.25), (side * HALF + 0.08, -0.3), (side * HALF - 0.08, -0.3)], 24)
        for tip, thick in ((FRONT, 1.7), (BACK, 1.4)):
            m.bar("solid", (START, 0, side * FEET), (tip[0], tip[1], side * 0.55), thick)
        m.box("solid", START - 2.1, START + 2.1, -2.2, 0.35, side * FEET - 1.5, side * FEET + 1.5, skip="b")
    m.box("solid", ANCHOR - 2.6, ANCHOR + 1.8, -1.8, 0.85, -3, 3, skip="b")
    for x0, x1 in ((-1.5, 1.2), (LONG - 1.2, LONG + 2.2)):
        m.box("solid", x0, x1, -2.4, deck((x0 + x1) / 2) - 0.03, -HALF - 0.6, HALF + 0.6, skip="b")
    for x in (0.6, LONG - 0.6):
        for z in (-1.25, 0, 1.25):
            m.box("solid", x - 0.08, x + 0.08, deck(x), deck(x) + 1, z - 0.08, z + 0.08, skip="b")


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=43)
