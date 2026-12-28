"""Rodney Parade: the parts that the stands and the pitch share.

All of its models have their zero in the middle of the pitch, whose grass is at y 0. The long sides of the pitch run along z,
the town and the river are towards -x and z- is the north end. `src/world/landmarks/rodney-parade/seats.ts` knows the rows too.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from common import DARK, Model, build_levels, grid, math, rect, slab, spread  # noqa: E402
from stair_solid import solid_steps  # noqa: E402

HALF_X, HALF_Z = 32.0, 48.0
"""From the middle to the touchline and to the try line."""
GOAL = 6.5
"""Depth of the ground behind the try line."""
EDGE_X, EDGE_Z = 36.0, 58.0
"""Where the grass ends."""
FOOT = -1.6

AMBER = "painted-metal #d99a1f"
BLACK = "painted-metal #26272a"
RED = "painted-metal #a3271f"
YELLOW = "painted-metal #d8b72a"
CONCRETE = "concrete-cast #8b8982"
STEP = "concrete-cast #9b9991"
GREY = "steel-cladding #a9adaf"
STEEL = "painted-metal #7d8386"
RAIL = "painted-metal #c9cbca"
BRICK = "red-brick #7e4a3b"
SEATS = (AMBER, BLACK, AMBER, RED, BLACK, AMBER)

BOARDS = (
    ("#1f3f7a", "TREADAGAIN TILES"), ("#d8d4c8", "USK VALLEY MILK"), ("#a3271f", "PILL PIES"), ("#23603f", "GWENT GLAZING"),
    ("#26272a", "MAYDAY MOTORS"), ("#d99a1f", "CROESO"), ("#5b2a6b", "RINGLAND RADIO"), ("#d8d4c8", "STEELTOWN STOUT"),
)
"""Invented firms."""


def seats(m: Model, x0: float, z: float, y: float, out: float, length: float, gaps, row: int) -> None:
    """A row of tip-up seats along z that look towards `out`, 1 or -1 along x. `gaps` are the gangways."""
    z0, z1 = z - length / 2, z + length / 2
    each = 0.52 if m.near else 2.08 if not m.far else 13.0
    count = round((z1 - z0) / each)
    for i in range(count):
        a = z0 + i * each
        if any(g0 < a + each and a < g1 for g0, g1 in gaps):
            continue
        # The colours are scattered, as at the ground.
        pick = SEATS[(i * 7 + row * 5 + (i * i + row) // 3) % len(SEATS)]
        b = a + each - (0.06 if m.near else 0.1)
        back = x0 - out * 0.16
        if m.near:
            m.add(pick, [(back, y + 0.36, a), (back, y + 0.36, b), (back - out * 0.09, y + 0.82, b), (back - out * 0.09, y + 0.82, a), (back + out * 0.34, y + 0.44, b), (back + out * 0.34, y + 0.44, a)],
                  [f if out > 0 else f[::-1] for f in ((1, 0, 3, 2), (0, 1, 4, 5)[::-1], (0, 1, 2, 3))])
        else:
            m.add(pick, [(back + out * 0.3, y + 0.42, a), (back + out * 0.3, y + 0.42, b), (back - out * 0.08, y + 0.8, b), (back - out * 0.08, y + 0.8, a)], [(0, 1, 2, 3)[::-1] if out > 0 else (0, 1, 2, 3)])


def tier(m: Model, x: float, y: float, out: float, z: float, length: float, rows: int, deep: float, rise: float, gaps=(), seated: bool = True, first: int = 0, lead: bool = False) -> None:
    """Steps that climb away from the pitch. `x` is their front edge and `out` points to the pitch. In the `gaps` between seats are
    steps half as high, with `lead` also in front of the first row."""
    z0, z1 = z - length / 2, z + length / 2
    if m.far:
        top = y + rise * rows
        a, b = x, x - out * deep * rows
        faces = [(0, 1, 2, 3)[::-1] if out > 0 else (0, 1, 2, 3)]
        m.add(CONCRETE, [(a, y, z0), (a, y, z1), (b, top, z1), (b, top, z0)], faces)
    for i in range(rows):
        a, b = x - out * deep * i, x - out * deep * (i + 1)
        h = y + rise * (i + 1)
        if not m.far:
            m.box(STEP if not seated else CONCRETE, *sorted((a, b)), h - rise - 0.02, h, z0, z1, skip="b" + ("l" if out > 0 else "r"))
        if seated and (not m.far or i % 3 == 1):
            seats(m, (a + b) / 2, z, h, out, length, gaps, i + first)
        if m.near:
            for g0, g1 in gaps:
                m.box(YELLOW, *sorted((a - out * 0.02, a - out * 0.1)), h, h + 0.012, g0, g1, skip="b")
                if i or lead:
                    m.box(STEP, *sorted((a, a + out * deep / 2)), h - rise, h - rise / 2, g0, g1, skip="b")


def tier_solid(m: Model, x: float, y: float, out: float, z: float, length: float, rows: int, deep: float, rise: float, gaps=(), lead: bool = False) -> None:
    """The collider of a `tier`."""
    ends = [z - length / 2, *(g for gap in gaps for g in gap), z + length / 2]
    back = x - out * deep * rows
    for i, (z0, z1) in enumerate(zip(ends, ends[1:])):
        middle, half = (z0 + z1) / 2, (0, (z1 - z0) / 2)
        solid_steps(m, (x, y, middle), (back, y + rise * rows, middle), rows, half)
        if i % 2 == 1:
            for k in range(0 if lead else 1, rows):
                a = x - out * deep * k
                m.box("solid", *sorted((a, a + out * deep / 2)), y + rise * k, y + rise * (k + 0.5), z0, z1, skip="b")


def rail(m: Model, a, b, high: float = 1.05, bars: int = 3, every: float = 1.8, slot: str = RAIL) -> None:
    """A tubular rail between two points."""
    if m.far:
        return
    for k in range(bars):
        h = high * (k + 1) / bars
        m.bar(slot, (a[0], a[1] + h, a[2]), (b[0], b[1] + h, b[2]), 0.05, caps=False)
    count = max(1, round(math.dist(a, b) / every))
    for i in range(count + 1):
        x, y, z = (p + (q - p) * i / count for p, q in zip(a, b))
        m.box(slot, x - 0.03, x + 0.03, y, y + high, z - 0.03, z + 0.03, skip="b")


def hoardings(m: Model, a, b, first: int, y: float = 0.0) -> None:
    """Advertising boards from a to b, two (x, z) points. They look to the left of the way from a to b."""
    dx, dz = b[0] - a[0], b[1] - a[1]
    long = math.hypot(dx, dz)
    count = max(1, round(long / 6.2))
    with m.at((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, math.degrees(math.atan2(-dz, dx))):
        for i, x in enumerate(spread(count, long)):
            colour, words = BOARDS[(i * 3 + first) % len(BOARDS)]
            w = long / count / 2
            m.box(f"painted-metal {colour}", x - w + 0.03, x + w - 0.03, 0.04, 0.94, -0.06, 0.02, skip="b")
            if m.near:
                m.text("painted-metal #e8e4d8" if colour not in ("#d8d4c8", "#d99a1f") else "painted-metal #1d1e20", words, 0.42, x, 0.3, 0.02, 0.012)


def floodlight(m: Model, x: float, y: float, z: float, high: float, out: float, legs: float = 1.5) -> None:
    """A lamp head on a tripod. `out` points to the pitch along x."""
    top = y + high
    if legs:
        for dx, dz in ((-legs, -legs), (-legs, legs), (legs * 0.7, 0)):
            m.bar(STEEL, (x + dx, y - 0.4, z + dz), (x, y + high * 0.72, z), 0.12, caps=False)
    m.box(STEEL, x - 0.13, x + 0.13, y - (0.4 if legs else 0), top, z - 0.13, z + 0.13, skip="b")
    m.box(STEEL, x - 0.1, x + 0.1, top - 0.1, top + 0.05, z - 1.9, z + 1.9)
    m.box(STEEL, x - 0.1, x + 0.1, top + 0.8, top + 0.92, z - 1.9, z + 1.9)
    for k in range(2):
        for i in range(4 if not m.far else 1):
            zz = z - 1.5 + i if not m.far else z
            w = 0.36 if not m.far else 1.8
            yy = top + 0.28 + k * 0.88
            m.box(DARK, *sorted((x + out * 0.05, x + out * 0.42)), yy - 0.3, yy + 0.3, zz - w, zz + w)
            f = x + out * 0.44
            quad = [(f, yy - 0.26, zz - w + 0.04), (f, yy - 0.26, zz + w - 0.04), (f, yy + 0.26, zz + w - 0.04), (f, yy + 0.26, zz - w + 0.04)]
            m.add(LAMP, quad, [(3, 2, 1, 0) if out > 0 else (0, 1, 2, 3)])


LAMP = "painted-metal #cfd4d6"
"""The glass of the floodlights. The game lights them on match nights."""

__all__ = [name for name in globals() if name.isupper()] + ["Model", "build_levels", "floodlight", "grid", "hoardings", "math", "rail", "rect", "seats", "slab", "spread", "solid_steps", "tier", "tier_solid"]
