"""What the landmarks of Maindee share: the shapes of the riverfront's, and a few more."""

import sys
from collections.abc import Sequence
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent / "riverfront"))

from common import Model, Opening, Point, build_levels, cornice, front, light, math, pierced, rect, side, spread  # noqa: E402
from street import finial, pointed, rounded, segment as segment_top  # noqa: E402

STONE = "bath-stone #b8a888"
SLATE = "slate-roof"
PAINT = "painted-metal #dcdad0"
IRON = "painted-metal #25282b"


def hipped(m: Model, slot: str, x0: float, x1: float, z0: float, z1: float, y0: float, y1: float, eaves: float = 0.4) -> None:
    """A roof that slopes on all four sides up to a ridge, or a point if it is square."""
    x0, x1, z0, z1 = x0 - eaves, x1 + eaves, z0 - eaves, z1 + eaves
    half = min(x1 - x0, z1 - z0) / 2
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    a, b = ((x0 + half, cz), (x1 - half, cz)) if x1 - x0 >= z1 - z0 else ((cx, z1 - half), (cx, z0 + half))
    p = [(x0, y0, z1), (x1, y0, z1), (x1, y0, z0), (x0, y0, z0), (a[0], y1, a[1]), (b[0], y1, b[1])]
    faces = [(0, 1, 5, 4), (1, 2, 5), (2, 3, 4, 5), (3, 0, 4)] if x1 - x0 >= z1 - z0 else [(0, 1, 4), (1, 2, 5, 4), (2, 3, 5), (3, 0, 4, 5)]
    if math.dist(a, b) < 0.01:
        p, faces = p[:5], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)]
    m.add(slot, p, faces)
    m.add(slot, p[:4], [(3, 2, 1, 0)])


def railings(m: Model, slot: str, a: Point, b: Point, foot: float, high: float = 1.3, every: float = 0.14, posts: float = 2.4) -> None:
    """Iron railings between two (x, z) points."""
    long = math.dist(a, b)

    def at(t: float) -> Point:
        return a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t

    for y in (foot + 0.12, foot + high - 0.12):
        m.bar(slot, (a[0], y, a[1]), (b[0], y, b[1]), 0.05, caps=False)
    count = max(1, round(long / (every if m.near else 0.6 if not m.far else posts)))
    for i in range(count + 1):
        x, z = at(i / count)
        m.box(slot, x - 0.011, x + 0.011, foot, foot + high, z - 0.011, z + 0.011, skip="tb")
    for i in range(round(long / posts) + 1):
        x, z = at(i / max(1, round(long / posts)))
        m.box(slot, x - 0.035, x + 0.035, foot - 0.4, foot + high + 0.06, z - 0.035, z + 0.035, skip="b")


def gable(m: Model, slot: str, x0: float, x1: float, y0: float, y1: float, holes: Sequence = (), deep: float = 0.3) -> None:
    """An end wall with a point in the middle, whose sides are `y0` high from the ground at -1.5."""
    pierced(m, slot, STONE, [(x0, -1.5), (x1, -1.5), (x1, y0), ((x0 + x1) / 2, y1), (x0, y0)], holes, deep)


__all__ = [
    "IRON", "PAINT", "SLATE", "STONE", "Model", "Opening", "Point", "build_levels", "cornice", "finial", "front", "gable", "hipped",
    "light", "math", "pierced", "pointed", "railings", "rect", "rounded", "segment_top", "side", "spread",
]
