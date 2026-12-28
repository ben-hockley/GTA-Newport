"""What the models round Newport station share: colours, and the railway's line to build along.

All of them use the game's axes: x to the east, z to the south and y the height in the world. Their zero is at ORIGIN.
`params["line"]` is the railway's middle, [x, z, y of the ballast] every 4 m, in the world. `data/districts/station/platforms.json`
holds the same list, and a test compares them. A place along it is (s, n): metres along, eastwards, and metres to the south.
"""

import math
import sys
from contextlib import contextmanager
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from parts import Model, build_levels, rect  # noqa: E402
from street import cornice, light, pierced, rounded  # noqa: E402, F401

ORIGIN = (-150.0, -100.0)
STEP = 4.0

GREEN = "painted-metal #3a5f57"
CREAM = "painted-metal #cdc6ae"
WHITE = "painted-metal #c9ccca"
DARK = "painted-metal #262c33"
STEEL = "painted-metal #6d7478"
YELLOW = "painted-metal #d2a11d"
LIME = "painted-metal #a9a632"
ORANGE = "painted-metal #c9501c"
NAVY = "painted-metal #1f2f63"
FACE = "red-brick-old #5d453d"
BRICK = "red-brick #6f4a3d"
COPING = "concrete-cast #b1aca0"
SURFACE = "concrete-cast #74726c"
TACTILE = "concrete-cast #a87f45"
CONCRETE = "concrete-cast #8f8c84"
BALLAST = "gravel"
STONE = "bath-stone #b3a47e"
RUBBLE = "rubble-stone #6f6152"
SLATE = "slate-roof"
LANTERN = "light-lantern"
TUBE = "light-tube"
SIGN = "light-sign"

TOP = 1.1
"""The platforms' height above the ballast. The rails' heads are at 0.28."""
P4 = (-12.0, -7.4)
ISLAND = (-1.0, 6.0)
P1 = (12.4, 17.4)
WEST, EAST = 44.0, 184.0
"""Where the platforms begin and end."""


class Line:
    def __init__(self, points):
        self.points = [(x - ORIGIN[0], z - ORIGIN[1], y) for x, z, y in points]

    def middle(self, s: float):
        k = min(len(self.points) - 2, max(0, int(s // STEP)))
        t = s / STEP - k
        a, b = self.points[k], self.points[k + 1]
        return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))

    def ahead(self, s: float) -> tuple[float, float]:
        a, b = self.middle(s - 2), self.middle(s + 2)
        long = math.hypot(b[0] - a[0], b[1] - a[1])
        return (b[0] - a[0]) / long, (b[1] - a[1]) / long

    def at(self, s: float, n: float = 0, up: float = 0):
        x, z, y = self.middle(s)
        tx, tz = self.ahead(s)
        return x - tz * n, y + up, z + tx * n

    def path(self, s0: float, s1: float, n: float = 0, up: float = 0, step: float = STEP):
        count = max(1, round((s1 - s0) / step))
        return [self.at(s0 + (s1 - s0) * i / count, n, up) for i in range(count + 1)]

    @contextmanager
    def frame(self, m: Model, s: float, n: float = 0, up: float = 0, turn: float = 0):
        """Inside, x runs along the railway to the east and z to the south. `turn` 180 looks north."""
        x, y, z = self.at(s, n, up)
        tx, tz = self.ahead(s)
        with m.at(x, y, z, math.degrees(math.atan2(-tz, tx)) + turn):
            yield


def words(m: Model, slot: str, text: str, height: float, x: float, y: float, z: float) -> None:
    """Flat letters with few corners, for signs that one reads from some metres away."""
    level, m.level = m.level, 1
    m.text(slot, text, height, x, y, z, 0.012)
    m.level = level


def fence(m: Model, slot: str, path, high: float = 1.25, every: float = 0.16, posts: float = 2.5, post: str | None = None) -> None:
    """Upright bars along a path of points at the foot."""
    for up in (0.12, high - 0.08):
        m.sweep(slot, [(x, y + up, z) for x, y, z in path], [(-0.025, -0.025), (0.025, -0.025), (0.025, 0.025), (-0.025, 0.025)], caps=False)
    gap = every if m.near else 0.8 if not m.far else posts
    for a, b in zip(path, path[1:]):
        long = math.dist(a, b)
        turn = math.degrees(math.atan2(-(b[2] - a[2]), b[0] - a[0]))
        count = max(1, round(long / gap))
        for i in range(count):
            t = (i + 0.5) / count
            with m.at(*(a[k] + (b[k] - a[k]) * t for k in range(3)), turn):
                m.box(slot, -0.011, 0.011, 0.1, high, -0.011, 0.011, skip="tblr" if not m.near else "tb")
        if not m.far:
            for i in range(max(1, round(long / posts))):
                t = i / max(1, round(long / posts))
                with m.at(*(a[k] + (b[k] - a[k]) * t for k in range(3)), turn):
                    m.box(post or slot, -0.05, 0.05, -0.1, high + 0.12, -0.05, 0.05, skip="b")


def barrier(m: Model, path, high: float = 1.25) -> None:
    """The solid that stands for a fence."""
    m.sweep("solid", path, [(-0.06, -0.3), (0.06, -0.3), (0.06, high), (-0.06, high)])


def flight(m: Model, slot: str, side: str, run: float, rise: float, width: float, solid: bool, rail: str | None = WHITE, under: float = 0.35) -> None:
    """Stairs that start at the origin and climb towards +x, `width` wide about z = 0."""
    if solid:
        m.add("solid", [(0, 0, -width / 2), (0, 0, width / 2), (run, rise, width / 2), (run, rise, -width / 2)], [(0, 1, 2, 3)])
        for z in (-width / 2, width / 2):
            m.sweep("solid", [(0, 0, z), (run, rise, z)], [(-0.05, -0.4), (0.05, -0.4), (0.05, 1.1), (-0.05, 1.1)])
        return
    count = max(1, round(rise / 0.168))
    if m.far:
        count = max(1, count // 6)
    for i in range(count):
        x0, y1 = run * i / count, rise * (i + 1) / count
        m.box(slot, x0, run * (i + 1) / count + 0.02, y1 - rise / count, y1, -width / 2, width / 2, skip="bkfr")
    steep = (run, rise)
    for z in (-width / 2, width / 2):
        m.sweep(side, [(0, 0, z), (steep[0], steep[1], z)], [(-0.05, -under), (0.05, -under), (0.05, 0.22), (-0.05, 0.22)])
        if rail and not m.far:
            m.sweep(rail, [(0, 1.0, z), (run, rise + 1.0, z)], [(-0.03, -0.03), (0.03, -0.03), (0.03, 0.03), (-0.03, 0.03)])
            for i in range(max(2, round(run / (0.9 if m.near else 2.4))) + 1):
                t = i / max(2, round(run / (0.9 if m.near else 2.4)))
                m.box(rail, run * t - 0.02, run * t + 0.02, rise * t, rise * t + 1.0, z - 0.02, z + 0.02, skip="tb")
    m.add(side, [(0, -under, -width / 2), (0, -under, width / 2), (run, rise - under, width / 2), (run, rise - under, -width / 2)], [(3, 2, 1, 0)])

