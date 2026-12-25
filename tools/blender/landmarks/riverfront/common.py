"""What the landmarks of the riverfront share. As in `parts.py`, x runs to the right, y up and z towards the viewer."""

import math
import sys
from collections.abc import Sequence
from contextlib import contextmanager
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from fronts import Opening, front, quoins  # noqa: E402
from parts import Model, Point, Point3, arch, build_levels, rect, scaled  # noqa: E402
from street import balustrade, cornice, light, pierced, segment, shopfront  # noqa: E402

FELT = "roofing-felt"
WHITE = "painted-metal #d5d7d6"
DARK = "painted-metal #25282b"


@contextmanager
def side(m: Model, a: Point, b: Point):
    """A frame for the wall that runs from a to b, two (x, z) points, from left to right as seen from outside. Yields its length.
    x is 0 at its middle."""
    dx, dz = b[0] - a[0], b[1] - a[1]
    with m.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, math.degrees(math.atan2(-dz, dx))):
        yield math.hypot(dx, dz)


def spread(count: int, width: float) -> list[float]:
    """The middles of so many equal parts of a width, about 0."""
    return [width * ((i + 0.5) / count - 0.5) for i in range(count)]


def grid(m: Model, slot: str, x0: float, x1: float, y0: float, y1: float, wide: float, high: float, z: float, bar: float = 0.05, out: float = 0.04) -> None:
    """Upright and level bars over a wall or a pane, at about the given spacing."""
    if m.far:
        return
    columns, rows = max(1, round((x1 - x0) / wide)), max(1, round((y1 - y0) / high))
    for i in range(columns + 1):
        x = x0 + (x1 - x0) * i / columns
        m.box(slot, x - bar / 2, x + bar / 2, y0, y1, z, z + out, skip="kbt")
    for i in range(rows + 1):
        y = y0 + (y1 - y0) * i / rows
        m.box(slot, x0, x1, y - bar / 2, y + bar / 2, z, z + out * 0.9, skip="klr")


def slab(m: Model, slot: str, plan: Sequence[Point], under: Sequence[float], thick: float) -> None:
    """A roof over a plan of (x, z) points with a height of its underside at each."""
    plan, under = list(plan), list(under)
    if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(plan, plan[1:] + plan[:1])) > 0:
        plan, under = plan[::-1], under[::-1]
    n = len(plan)
    points = [(x, y, z) for (x, z), y in zip(plan, under)] + [(x, y + thick, z) for (x, z), y in zip(plan, under)]
    m.add(slot, points, [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n)), *((i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n))])


__all__ = [
    "DARK", "FELT", "WHITE", "Model", "Opening", "Point", "Point3", "arch", "balustrade", "build_levels", "cornice", "front", "grid",
    "light", "math", "pierced", "quoins", "rect", "scaled", "segment", "shopfront", "side", "slab", "spread",
]
