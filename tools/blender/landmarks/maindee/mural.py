"""A mural on the end of the shops at Maindee Square: the hill and its terraces, the Transporter Bridge and a rising sun, all
in triangles, with the name of the place in letters that can be read from across the junction.

It hangs on a wall at z = 0 and looks towards +z. y 0 is its lower edge.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from shared import Model, build_levels, math  # noqa: E402

WIDE, HIGH = 8.6, 6.0
SKY = ("#f0b64a", "#e98b45", "#dd6a4c", "#c95262")
HILL = ("#0f766e", "#12998a", "#2b5d7d")
NAVY = "painted-metal #1d2b45"
CREAM = "painted-metal #efe6cf"
SUN = "painted-metal #f7dc84"
HOUSES = ("#c4513f", "#e7d9b6", "#5d9fb0", "#d98c3f", "#8b4a63")


def flat(m: Model, colour: str, points, z: float) -> None:
    m.add(colour if " " in colour else f"painted-metal {colour}", [(x, y, z) for x, y in points], [tuple(range(len(points)))])


def shape(m: Model) -> None:
    half = WIDE / 2
    m.box(NAVY, -half - 0.12, half + 0.12, -0.12, HIGH + 0.12, 0, 0.03, skip="k")
    # The sky: rows of triangles, warm near the sun.
    size = WIDE / 6
    rows = 4
    high = (HIGH - 1.3) / rows
    for r in range(rows):
        y = 1.3 + r * high
        for k in range(6):
            x = -half + k * size
            flat(m, SKY[(r + k) % 4], [(x, y), (x + size, y), (x + size / 2, y + high)], 0.05)
            if m.far:
                continue
            flat(m, SKY[(r * 2 + k + 1) % 4], [(x + size / 2, y + high), (x + size, y), (x + size, y + high)], 0.05)
            flat(m, SKY[(r + k + 2) % 4], [(x, y), (x + size / 2, y + high), (x, y + high)], 0.05)
    steps = 24 if m.near else 10
    flat(m, SUN, [(1.7 + 1.15 * math.cos(math.tau * i / steps), 4.1 + 1.15 * math.sin(math.tau * i / steps)) for i in range(steps)], 0.07)
    # The Transporter Bridge.
    for x in (-3.4, -0.5):
        flat(m, NAVY, [(x - 0.26, 1.9), (x - 0.14, 1.9), (x + 0.03, 5.5), (x - 0.03, 5.5)], 0.09)
        flat(m, NAVY, [(x + 0.14, 1.9), (x + 0.26, 1.9), (x + 0.03, 5.5), (x - 0.03, 5.5)], 0.09)
    flat(m, NAVY, [(-4.2, 4.55), (0.3, 4.55), (0.3, 4.75), (-4.2, 4.75)], 0.09)
    if not m.far:
        for a, b in (((-4.2, 4.7), (-3.4, 5.5)), ((-3.4, 5.5), (-2.0, 4.7)), ((-0.5, 5.5), (-1.9, 4.7)), ((-0.5, 5.5), (0.3, 4.7))):
            m.bar(NAVY, (*a, 0.09), (*b, 0.09), 0.05, 0.02)
        for x in (-2.35, -1.85):
            m.bar(NAVY, (x, 4.55, 0.09), (x, 2.9, 0.09), 0.03, 0.02)
        flat(m, "#c4513f", [(-2.5, 2.6), (-1.7, 2.6), (-1.7, 2.9), (-2.5, 2.9)], 0.1)
    # The hill, and houses that climb it.
    flat(m, HILL[2], [(-half, 1.3), (half, 1.3), (half, 2.9), (1.6, 2.1), (-half, 1.75)], 0.11)
    flat(m, HILL[1], [(-1.0, 1.3), (half, 1.3), (half, 2.5)], 0.12)
    count = 9 if not m.far else 4
    for i in range(count):
        x = -half + 0.25 + (WIDE - 0.5) * i / count
        w = (WIDE - 0.5) / count
        y = 1.3 + max(0, x + 0.6) * 0.2
        flat(m, HOUSES[i % 5], [(x + 0.03, 1.3), (x + w - 0.03, 1.3), (x + w - 0.03, y + 0.55), (x + w / 2, y + 0.95), (x + 0.03, y + 0.55)], 0.14)
        if m.near:
            for dx in (0.24, 0.6):
                flat(m, NAVY, [(x + w * dx, y + 0.12), (x + w * dx + 0.16, y + 0.12), (x + w * dx + 0.16, y + 0.42), (x + w * dx, y + 0.42)], 0.15)
    # Its name.
    flat(m, HILL[0], [(-half, 0), (half, 0), (half, 1.3), (-half, 1.3)], 0.13)
    m.text(CREAM, "MAINDEE", 1.05, 0, 0.27, 0.13, 0.03)


def solid(m: Model) -> None:
    m.box("solid", -WIDE / 2, WIDE / 2, 0, HIGH, 0, 0.1, skip="k")


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=7)
