"""A painted end wall on Kingsway: the Usk at low water, the Transporter Bridge and the city's name in both languages.

An invented picture. The wall is at z = 0 behind it, x 0 is its middle and y 0 is the ground in front.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from parts import Model, build_levels, rect  # noqa: E402

HALF, FOOT, HIGH = 5.4, 1.2, 7.2
NIGHT, SKY, GLOW, SUN = "render #1f3a5c", "render #e58a4a", "render #f0b65e", "render #f6e2b0"
HILL, FAR_HILL, MUD = "render #2c4a4a", "render #7a5a6a", "render #6f5a4c"
WATER, WAVE, FOAM = "render #2f7f8f", "render #1f5f78", "render #cfe3dc"
STEEL, LETTER = "render #14202e", "render #f4efe0"


def band(m: Model, slot: str, z: float, low, high, steps: int) -> None:
    """A strip between two curves across the whole wall."""
    xs = [-HALF + 2 * HALF * i / steps for i in range(steps + 1)]
    clamp = lambda y: min(HIGH, max(FOOT, y))  # noqa: E731
    points = [(x, clamp(low(x)), z) for x in xs] + [(x, clamp(high(x)), z) for x in xs]
    n = steps + 1
    m.add(slot, points, [(i, i + 1, i + 1 + n, i + n) for i in range(steps)])


def picture(m: Model) -> None:
    steps = 36 if m.near else 16 if not m.far else 8
    flat = lambda y: (lambda _x: y)  # noqa: E731
    m.box(NIGHT, -HALF, HALF, FOOT, HIGH, -0.35, 0.02, skip="k")
    # An evening sky in bands that arch round the sun.
    for k, (slot, y) in enumerate(((SKY, 6.0), (GLOW, 5.3))):
        band(m, slot, 0.024 + 0.004 * k, flat(3.4), lambda x, y=y: y - 0.045 * (x - 1.7) ** 2, steps)
    around = 28 if m.near else 12
    m.panel(SUN, [(1.7 + 0.8 * math.cos(math.tau * i / around), 4.35 + 0.8 * math.sin(math.tau * i / around)) for i in range(around)], [], 0.033)
    band(m, FAR_HILL, 0.037, flat(3.2), lambda x: 4.15 + 0.32 * math.sin(0.7 * x + 1.0) + 0.12 * math.sin(1.9 * x), steps)
    band(m, HILL, 0.041, flat(3.0), lambda x: 3.68 + 0.25 * math.sin(0.9 * x - 1.2), steps)
    # The bridge.
    deck, foot, top = 5.75, 3.15, 6.55
    for tower in (-3.3, 3.0):
        for side in (-1, 1):
            m.bar(STEEL, (tower + side * 0.32, foot, 0.05), (tower + side * 0.07, top, 0.05), 0.09, 0.012)
        if not m.far:
            for i in range(6):
                y0, y1 = (foot + (top - foot) * k / 6 for k in (i, i + 1))
                w0, w1 = (0.32 - 0.25 * k / 6 for k in (i, i + 1))
                m.bar(STEEL, (tower - w0, y0, 0.05), (tower + w1, y1, 0.05), 0.035, 0.012)
                m.bar(STEEL, (tower + w0, y0, 0.05), (tower - w1, y1, 0.05), 0.035, 0.012)
        for x in (-5.2 if tower < 0 else 4.95, -1.2, 0.0, 1.0):
            m.bar(STEEL, (tower, top, 0.05), (x, deck, 0.05), 0.025, 0.01)
    m.bar(STEEL, (-HALF + 0.1, deck, 0.05), (HALF - 0.1, deck, 0.05), 0.07, 0.012)
    m.bar(STEEL, (-HALF + 0.1, deck - 0.26, 0.05), (HALF - 0.1, deck - 0.26, 0.05), 0.05, 0.012)
    if not m.far:
        for i in range(36):
            a, b = (-HALF + 0.1 + (2 * HALF - 0.2) * k / 36 for k in (i, i + 1))
            m.bar(STEEL, (a, deck - (0.26 if i % 2 else 0), 0.05), (b, deck - (0 if i % 2 else 0.26), 0.05), 0.03, 0.01)
    for dx in (-0.3, 0.3):
        m.bar(STEEL, (-0.9 + dx, 3.95, 0.05), (-0.9 + dx * 0.5, deck - 0.2, 0.05), 0.022, 0.01)
    m.panel(STEEL, rect(-1.35, -0.45, 3.72, 3.95), [], 0.056)
    # Mud banks and the river.
    band(m, MUD, 0.045, flat(2.6), lambda x: 2.98 + 0.05 * x * math.copysign(1, x) + 0.05 * math.sin(3 * x), steps)
    for k, (slot, y) in enumerate(((WATER, 2.95), (FOAM, 2.62), (WAVE, 2.55), (FOAM, 2.16), (WATER, 2.09), (FOAM, 1.72), (NIGHT, 1.65))):
        band(m, slot, 0.047 + 0.004 * k, flat(FOOT), lambda x, y=y, k=k: y + 0.1 * math.sin(1.7 * x + 1.4 * (k // 2)), steps)
    m.text(LETTER, "PORT CITY", 0.78, 0, 1.78, 0.078, 0.004)
    m.text(LETTER, "DINAS BORTHLADD", 0.32, 0, 1.33, 0.078, 0.004)


def solid(m: Model) -> None:
    m.box("solid", -HALF, HALF, FOOT, HIGH, -0.35, 0.05)


def build(_params: dict) -> None:
    build_levels(picture, solid, seed=1906)
