"""A length of the railings along the river: curved white steel by the promenade, or the older red ones across the water.

It runs along x with the river towards +z. y 0 is the top of the quay. `style` is steel or iron.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from common import Model, build_levels  # noqa: E402

WHITE = "painted-metal #c9ced0"
RED = "painted-metal #7d2323"
LONG = 7.25


def steel(m: Model) -> None:
    # The posts bend outwards at the foot and back over the walk at the top.
    line = [(0.0, -0.12), (0.14, 0.25), (0.19, 0.6), (0.13, 0.92), (-0.04, 1.2)]
    count = 5
    for i in range(count + 1):
        x = -LONG / 2 + LONG * i / count
        if i == count:
            continue
        if m.far:
            m.box(WHITE, x - 0.04, x + 0.04, 0, 1.15, 0, 0.14, skip="b")
            continue
        for (z0, y0), (z1, y1) in zip(line, line[1:]):
            deep = 0.13
            m.add(WHITE, [(x + sx * 0.03, y, z + dz) for y, z in ((y0, z0), (y1, z1)) for sx, dz in ((-1, -deep / 2), (1, -deep / 2), (1, deep / 2), (-1, deep / 2))],
                  [(0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)])
        if m.near:
            m.box(WHITE, x - 0.09, x + 0.09, -0.02, 0.025, -0.12, 0.14, skip="b")
    h = LONG / 2
    m.rod(WHITE, [(-h, 1.2, -0.05), (h, 1.2, -0.05)], 0.04 if not m.far else 0.05, 8 if m.near else 4)
    for y, z in ((0.92, 0.07), (0.7, 0.12), (0.48, 0.12), (0.26, 0.08)) if not m.far else ((0.75, 0.1),):
        m.rod(WHITE, [(-h, y, z), (h, y, z)], 0.017 if not m.far else 0.05, 5 if m.near else 3)


def iron(m: Model) -> None:
    count = 4
    h = LONG / 2
    for i in range(count):
        x = -h + LONG * i / count
        if m.near:
            m.turned(RED, [(0.09, -0.02), (0.09, 0.12), (0.05, 0.18), (0.045, 0.55), (0.065, 0.6), (0.045, 0.66), (0.042, 1.02), (0.08, 1.08), (0.075, 1.16), (0.04, 1.22), (0, 1.25)], 8, x, 0)
        else:
            m.box(RED, x - 0.05, x + 0.05, 0, 1.2, -0.05, 0.05, skip="b")
    for y in (0.22, 0.62, 1.04):
        if m.far and y == 0.62:
            continue
        m.rod(RED, [(-h, y, 0), (h, y, 0)], 0.028 if not m.far else 0.05, 6 if m.near else 3)


def solid(m: Model) -> None:
    m.box("solid", -LONG / 2, LONG / 2, 0, 1.2, -0.08, 0.16, skip="b")


def build(params: dict) -> None:
    build_levels(steel if params["style"] == "steel" else iron, solid, seed=54)
