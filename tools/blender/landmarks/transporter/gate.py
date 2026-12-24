"""One leaf of the blue gates on the gondola and the landings. It hangs at x 0 and reaches 4.1 m along +x."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from frame import BLUE, SKY_BLUE, WHITE, Model, build_levels, net, strut  # noqa: E402

LENGTH, HEIGHT = 4.1, 1.25


def gate(m: Model) -> None:
    for y in (0.12, 0.66, HEIGHT):
        m.box(BLUE, 0.02, LENGTH, y - 0.035, y + 0.035, -0.035, 0.035)
    for i in range(4):
        x = 0.05 + (LENGTH - 0.1) * i / 3
        m.box(BLUE, x - 0.045, x + 0.045, 0.08, HEIGHT + 0.03, -0.045, 0.045)
        if i < 3 and m.near:
            q = 0.05 + (LENGTH - 0.1) * (i + 1) / 3
            strut(m, SKY_BLUE, (x, 0.14, 0), (q, HEIGHT - 0.02, 0), 0.05, 0.03)
            strut(m, SKY_BLUE, (x, HEIGHT - 0.02, 0), (q, 0.14, 0), 0.05, 0.03)
    net(m, "lattice-mesh", [(0.05, 0.12, 0), (LENGTH, 0.12, 0), (LENGTH, HEIGHT, 0), (0.05, HEIGHT, 0)])
    # A red and white board, so that drivers see it.
    for i in range(6):
        x = 1.15 + i * 0.3
        for side in (-1, 1):
            m.box("painted-metal #c8322b" if i % 2 == 0 else WHITE, x, x + 0.3, 0.78, 1.02, *sorted((side * 0.04, side * 0.06)))
    m.box("light-sign #ff3a28", LENGTH / 2 - 0.07, LENGTH / 2 + 0.07, HEIGHT, HEIGHT + 0.17, -0.05, 0.05)


def solid(m: Model) -> None:
    m.box("solid", 0, LENGTH, 0, HEIGHT, -0.05, 0.05)


def build(_params: dict) -> None:
    build_levels(gate, solid, levels=2, seed=1906)
