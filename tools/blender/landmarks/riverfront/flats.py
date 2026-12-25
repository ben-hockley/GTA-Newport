"""Flats by the river on the east bank: five floors of brick and pale render with balconies, a timber top floor and a roof that lifts
towards the water. The river side looks towards +z. y 0 is the ground."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from common import Model, Opening, build_levels, front, slab, spread  # noqa: E402

BRICK = "red-brick #7b5748"
RENDER = "render #d9d5ca"
WOOD = "timber-painted #7d6b58"
PAINT = "painted-metal #3a3f44"
RAIL = "painted-metal #b9bec1"
ZINC = "painted-metal #7f8a8f"
FOOT = -1.6
HALF, DEEP, FLOOR, FLOORS = 15.0, -14.0, 2.9, 5
TOP = FLOOR * FLOORS


def wall(m: Model, x0: float, x1: float, z: float, slot: str, balcony: bool, bottom: float = FOOT, top: float = TOP) -> None:
    mid, w = (x0 + x1) / 2, x1 - x0
    holes = []
    for k in range(FLOORS):
        y = k * FLOOR
        if y < bottom - 1 or y + 2 > top:
            continue
        if balcony:
            holes.append(Opening(mid, y + 0.12, min(3.2, w - 1), 2.25, "home", y, lights=1, bar=None, head="none"))
        else:
            holes += [Opening(mid + dx, y + 0.95, 1.15, 1.4, "home", y, bar=None, head="none") for dx in ((-w / 4, w / 4) if w > 4.5 else (0,))]
    with m.at(0, 0, z):
        front(m, slot, PAINT, PAINT, [(x0, bottom), (x1, bottom), (x1, top), (x0, top)], holes, 0.2, 0, rim=True)
        if balcony:
            for k in range(1, FLOORS):
                y = k * FLOOR
                b0, b1 = mid - w / 2 + 0.35, mid + w / 2 - 0.35
                m.box(ZINC, b0, b1, y - 0.14, y + 0.04, 0, 1.55, skip="k")
                m.box(RAIL, b0, b1, y + 1.06, y + 1.12, 1.48, 1.54)
                if not m.far:
                    m.add("glass-clear", [(b0, y + 0.1, 1.51), (b1, y + 0.1, 1.51), (b1, y + 1.04, 1.51), (b0, y + 1.04, 1.51)], [(0, 1, 2, 3), (3, 2, 1, 0)])
                    for x in (b0, b1):
                        m.box(RAIL, *sorted((x, x + (0.05 if x < mid else -0.05))), y + 1.06, y + 1.12, 0, 1.5)
                        m.box(RAIL, *sorted((x, x + (0.05 if x < mid else -0.05))), y, y + 1.1, 1.46, 1.52)
                        if m.near:
                            for i in range(9):
                                m.box(RAIL, x - 0.01, x + 0.01, y, y + 1.06, 0.12 + i * 0.15, 0.135 + i * 0.15, skip="tb")


def shape(m: Model) -> None:
    bays = ((-15, -9.6, 0.0, BRICK, False), (-9.6, -4.4, 0.7, RENDER, True), (-4.4, 0.4, 0.0, BRICK, True), (0.4, 5.2, 0.7, RENDER, True), (5.2, 9.8, 0.0, BRICK, True), (9.8, 15, 0.7, WOOD, True))
    for x0, x1, z, slot, balcony in bays:
        wall(m, x0, x1, z, slot, balcony)
        if z:
            for x, turn in ((x0, -90), (x1, 90)):
                with m.at(x, 0, z / 2, turn):
                    m.box(slot, -z / 2, z / 2, FOOT, TOP, -0.05, 0.0, skip="kbt")
    with m.at(0, 0, DEEP, 180):
        for i, x in enumerate(spread(6, 2 * HALF)):
            wall(m, x - 2.5, x + 2.5, 0, RENDER if i in (2, 3) else BRICK, False)
        m.box(PAINT, -1.4, 1.4, 0, 2.5, 0.02, 0.12, skip="k")
        m.box(ZINC, -2.2, 2.2, 2.6, 2.75, 0, 1.6, skip="k")
    for x, turn in ((HALF, 90), (-HALF, -90)):
        with m.at(x, 0, DEEP / 2, turn):
            for i, z in enumerate(spread(3, -DEEP)):
                wall(m, z + DEEP / 6, z - DEEP / 6, 0, WOOD if i == 1 else BRICK, False)
    # The roof is a thin wing over a strip of glass.
    m.box(PAINT, -HALF + 1.2, HALF - 1.2, TOP, TOP + 0.9, DEEP + 1.2, -1.0, skip="b")
    e = 1.1
    plan = [(-HALF - e, DEEP - e), (HALF + e, DEEP - e), (HALF + e, 2.2), (-HALF - e, 2.2)]
    slab(m, ZINC, plan, [TOP + 0.35, TOP + 0.35, TOP + 1.75, TOP + 1.75], 0.24)
    if not m.far:
        for x in spread(5, 2 * HALF - 2):
            m.box(PAINT, x - 0.07, x + 0.07, TOP - 0.2, TOP + 1.65, 1.3, 1.44)


def solid(m: Model) -> None:
    m.box("solid", -HALF, HALF, FOOT, TOP + 0.4, DEEP, 0.6, skip="b")


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=57)
