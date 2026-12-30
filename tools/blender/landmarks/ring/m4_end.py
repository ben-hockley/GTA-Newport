"""Where the motorway leaves the map: a tunnel under a green hill. Traffic goes and comes in its dark, where nobody sees it.

Beyond the end of the road the tunnel bends away and is shut: a red cross over every lane, a sign and a row of concrete blocks.
`params`: `road`, `end` ("from" or "to": which end of the road leaves the map), `origin` as [x, z], `name` in Welsh and English.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from boards import board, signal  # noqa: E402
from portal import portal  # noqa: E402
from shared import DARK, Model, Road, build_levels, math, ribbon, steps  # noqa: E402

GRASS = "grass-rough"
LINING = "concrete-cast #6f6d67"
PANEL = "painted-metal #b9b7ab"
FLOOR = "concrete-cast #3b3b3b"
TUBE = "light-tube #ffdcae"
GLOW = "light-sign #ffdcae"
BLOCK = "concrete-cast #a5a197"
AMBER = "light-tube #ff9d1c"

WALL, PIER, HEIGHT = 17.8, 2.4, 6.0
INSIDE, BEYOND, BEND = 48.0, 46.0, 9.0
"""Metres of tunnel on the map and off it, and how far it bends to the side there."""
TOP = 9.2
DEEP = -16.0


class Way:
    """The road, with s = 0 where it leaves the map. It bends beyond, and falls no further than the road did."""

    def __init__(self, params: dict):
        self.road = Road(params["road"], tuple(params["origin"]))
        self.out = params["end"] == "to"
        self.y = self.at(0, 0)[1]

    def heading(self) -> tuple[float, float]:
        (_, (tx, tz)) = self.road.at(self.road.length if self.out else 0)
        return (tx, tz) if self.out else (-tx, -tz)

    def at(self, s: float, right: float, up: float = 0) -> tuple[float, float, float]:
        """`right` as seen by someone who leaves the map."""
        if s <= 0:
            return self.road.beside(self.road.length + s if self.out else -s, right if self.out else -right, up)
        (x, y, z), (tx, tz) = self.road.at(self.road.length if self.out else 0)[0], self.heading()
        right += BEND * (s / BEYOND) ** 2
        return (x + tx * s - tz * right, y + up, z + tz * s + tx * right)


def tube(m: Model, way: Way, solid: bool = False) -> None:
    along = [*steps(-INSIDE + 0.4, 0, 8 if not m.far else 24), *steps(0, BEYOND, 8 if not m.far else 16)[1:]]
    slot = lambda name: "solid" if solid else name  # noqa: E731
    outline = [(-WALL, -0.5), (-WALL, HEIGHT * 0.8), (-WALL + 2.2, HEIGHT), (-PIER, HEIGHT), (-PIER, -0.5)]
    for side in (-1, 1):
        rows = [[way.at(s, -side * right, up) for right, up in outline] for s in along]
        ribbon(m, slot(LINING), rows if side > 0 else [row[::-1] for row in rows], closed=False)
        if not solid:
            for face, inwards in ((WALL, -1), (PIER, 1)):
                at = side * (face + inwards * 0.06)
                rows = [[way.at(s, at, up) for up in (0.6, 3.2)] for s in along]
                ribbon(m, PANEL, rows if side * inwards < 0 else [row[::-1] for row in rows], closed=False)
    # The floor starts where the road stops.
    rows = [[way.at(s, right, 0.12 if s > 0 else -0.03) for right in (-WALL - 0.3, WALL + 0.3)] for s in [-2.5, 1.5, *steps(8, BEYOND, 8)]]
    ribbon(m, slot(FLOOR), rows, closed=False)
    # What closes it.
    end = [way.at(BEYOND - 0.1, right, up) for right, up in ((WALL, -0.5), (-WALL, -0.5), (-WALL, HEIGHT), (WALL, HEIGHT))]
    m.add(slot(DARK), end, [(3, 2, 1, 0), (0, 1, 2, 3)] if solid else [(3, 2, 1, 0)])
    # Portal walls stand in front of the lining's rough edge.


def shut(m: Model, way: Way, solid: bool = False) -> None:
    at = 25.0
    for i in range(13):
        right = -WALL + 1.6 + i * (2 * WALL - 3.2) / 12
        if abs(right) < PIER + 0.4:
            continue
        x, y, z = way.at(at + (i % 2) * 0.5, right)
        tx, tz = way.heading()
        with m.at(x, y, z, math.degrees(math.atan2(-tx, -tz))):
            m.box("solid" if solid else BLOCK, -1.2, 1.2, -0.1, 0.95 if not solid else 2.5, -0.35, 0.35, skip="b", chamfer=0 if solid else 0.08)
            if not solid and not m.far:
                m.box(AMBER, -0.1, 0.1, 0.95, 1.2, -0.1, 0.1, skip="b")
    if solid or m.far:
        return
    tx, tz = way.heading()
    for side in (-1, 1):
        x, y, z = way.at(at - 1.5, side * 10)
        with m.at(x, y, z, math.degrees(math.atan2(-tx, -tz))):
            for lane in (-3.8, 0, 3.8):
                signal(m, lane, 4.25, 0, "x")
            board(m, 0, 1.2, -0.6, {"wide": 5.2, "high": 1.9, "colour": "yellow", "above": 0.25, "rows": [
                {"text": "FFORDD AR GAU", "size": 0.42}, {"text": "ROAD CLOSED", "size": 0.42},
            ]})


def lights(m: Model, way: Way) -> None:
    if m.far:
        return
    tx, tz = way.heading()
    for side in (-1, 1):
        for i, s in enumerate(steps(-INSIDE + 3, 18, 5.5)):
            for right in (6.5, 13.0):
                x, y, z = way.at(s, side * right)
                lamp = right == 6.5 and i % 3 == 0
                with m.at(x, y, z, math.degrees(math.atan2(tx, tz))):
                    m.box(TUBE if lamp else GLOW, -0.13, 0.13, HEIGHT - 0.12, HEIGHT - 0.03, -0.35 if lamp else -0.8, 0.35 if lamp else 0.8, skip="t")


def hill(m: Model, way: Way, solid: bool = False) -> None:
    """Earth over the tunnel. It goes down into the real ground on both sides."""
    across = [(-54, DEEP), (-44, -8.0), (-33, 1.5), (-26, 6.2), (-20, TOP - 0.7), (-9, TOP), (9, TOP), (20, TOP - 0.7), (26, 6.2), (33, 1.5), (44, -8.0), (54, DEEP)]
    along = [-INSIDE + 0.6, *steps(-INSIDE + 6, BEYOND - 6, 9 if not m.far else 26), BEYOND, BEYOND + 8, BEYOND + 24]
    drop = {BEYOND: 1.0, BEYOND + 8: 5.0, BEYOND + 24: 24.0}
    rows = []
    for k, s in enumerate(along):
        row = []
        for i, (right, up) in enumerate(across):
            bump = 0.35 * math.sin(k * 1.7 + i * 2.3) if 0 < k < len(along) - 3 and 0 < i < len(across) - 1 else 0
            row.append(way.at(s, right, max(DEEP - 8, up + bump - drop.get(s, 0))))
        rows.append(row[::-1])
    ribbon(m, "solid" if solid else GRASS, rows, closed=False)


def front(m: Model, way: Way, words: tuple[str, str], solid: bool = False) -> None:
    x, y, z = way.at(-INSIDE, 0)
    before = way.at(-INSIDE + 2, 0)
    with m.at(x, y, z, math.degrees(math.atan2(x - before[0], z - before[2]))):
        portal(m, WALL, PIER, HEIGHT - 0.1, TOP + 1.0, 33, words, deep=0.9, solid=solid)
        # The hill's own edge, on each side of the front.
        if not solid:
            for lane in (-14.2, -10.6, -7.0):
                signal(m, lane, 6.05, 0.55, "50")


def build(params: dict) -> None:
    way = Way(params)
    words = tuple(params["name"])

    def shape(m: Model) -> None:
        tube(m, way)
        shut(m, way)
        lights(m, way)
        hill(m, way)
        front(m, way, words)

    def solid(m: Model) -> None:
        tube(m, way, solid=True)
        shut(m, way, solid=True)
        hill(m, way, solid=True)
        front(m, way, words, solid=True)

    build_levels(shape, solid)
