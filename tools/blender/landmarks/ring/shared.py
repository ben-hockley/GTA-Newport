"""What the models of the ring road share. As in `parts.py`, y is up. Models that follow a road use the map's own axes: x to the
east and z to the south, in metres from an origin that they stand at, and y is the height in the game's world. They face 180."""

import json
import math
import sys
from collections.abc import Callable, Sequence
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from letters import width, write  # noqa: E402
from parts import Model, Point, Point3, build_levels, rect  # noqa: E402

ROOT = Path(__file__).parents[4]
ZINC = "painted-metal #9aa0a2"
STEEL = "painted-metal #6b7072"
DARK = "painted-metal #26292b"
BLACK = "painted-metal #141516"
CONCRETE = "concrete-cast #8f8c84"
WHITE = "painted-metal #dfe2e1"
INK = "light-sign #e9edf0"


class Road:
    """The middle of one of the map's roads, as `data/terrain/profiles.json` has it."""

    def __init__(self, name: str, origin: Point = (0, 0)):
        lines = json.loads((ROOT / "data/terrain/profiles.json").read_text())["lines"]
        samples = next(line["samples"] for line in lines if line["id"] == name)
        self.points = [(x - origin[0], y, z - origin[1]) for x, z, y, _ in samples]
        self.along = [0.0]
        for a, b in zip(self.points, self.points[1:]):
            self.along.append(self.along[-1] + math.hypot(b[0] - a[0], b[2] - a[2]))
        self.length = self.along[-1]

    def at(self, s: float) -> tuple[Point3, Point]:
        """A place and the direction there. Goes straight on beyond both ends."""
        i = 0
        while i < len(self.points) - 2 and self.along[i + 1] < s:
            i += 1
        a, b = self.points[i], self.points[i + 1]
        size = self.along[i + 1] - self.along[i]
        t = (s - self.along[i]) / size
        way = ((b[0] - a[0]) / size, (b[2] - a[2]) / size)
        return tuple(p + (q - p) * t for p, q in zip(a, b)), way

    def beside(self, s: float, right: float, up: float = 0) -> Point3:
        """`right` is in metres from the middle, looking along the road."""
        (x, y, z), _ = self.at(s)
        # The mean of what lies before and after, so that lines beside the road have no steps at its corners.
        (_, (ax, az)), (_, (bx, bz)) = self.at(s - 2.5), self.at(s + 2.5)
        size = math.hypot(ax + bx, az + bz)
        return (x - (az + bz) / size * right, y + up, z + (ax + bx) / size * right)


def steps(start: float, end: float, about: float) -> list[float]:
    count = max(1, round((end - start) / about))
    return [start + (end - start) * i / count for i in range(count + 1)]


def ribbon(m: Model, slot: str, sections: Sequence[Sequence[Point3]], closed: bool = True, caps: bool = True) -> None:
    """Joins outlines that stand one behind the other. Each runs anticlockwise for someone who looks back along the way."""
    n = len(sections[0])
    points = [p for section in sections for p in section]
    faces = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(sections) - 1) for i in range(n if closed else n - 1)]
    if closed and caps:
        faces += [tuple(range(n - 1, -1, -1)), tuple(range(len(points) - n, len(points)))]
    m.add(slot, points, faces)


__all__ = [name for name in globals() if name.isupper()] + [
    "Callable", "Model", "Point", "Point3", "Road", "Sequence", "build_levels", "json", "math", "rect", "ribbon", "steps", "width", "write",
]
