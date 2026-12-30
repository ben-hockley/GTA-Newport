"""A timber noise fence beside the motorway, where houses back on to it: boards between steel posts on a concrete foot.

`params` as in `barrier.py`, and it stops at the same places.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from barrier import runs  # noqa: E402
from shared import CONCRETE, ROOT, STEEL, Model, Road, build_levels, json, math, ribbon, steps  # noqa: E402

OUT = 3.4
"""From the edge of the road to its middle."""
HIGH = 2.7
BOARDS = ("timber-weathered #7d6a4f", "timber-weathered #6f5f49")
RAIL = "timber-weathered #5f523f"


def shape(m: Model, params: dict, solid: bool = False) -> None:
    road = Road(params["road"], tuple(params["origin"]))
    for side in params["sides"]:
        for a, b in params["runs"][side]:
            a, b = a + 2, b - 2
            at = lambda s, out, up: road.beside(s, side * (params["half"] + OUT + out), up)  # noqa: E731

            def strip(slot: str, low: float, high: float, thick: float, spots: list[float]) -> None:
                rings = [[at(s, -thick, low), at(s, -thick, high), at(s, thick, high), at(s, thick, low)] for s in spots]
                ribbon(m, slot, rings if side > 0 else [ring[::-1] for ring in rings])

            if solid:
                strip("solid", -1.5, HIGH, 0.08, steps(a, b, 8))
                continue
            posts = steps(a, b, 3.0 if m.near else 6.0 if not m.far else 24.0)
            strip(CONCRETE, -1.6, 0.22, 0.07, posts)
            strip(RAIL, HIGH - 0.02, HIGH + 0.06, 0.09, posts)
            for i, (s, t) in enumerate(zip(posts, posts[1:])):
                strip(BOARDS[i * 7 % 5 % 2], 0.22, HIGH, 0.03, [s, t])
            if m.far:
                continue
            for s in posts:
                x, y, z = at(s, 0, 0)
                _, (tx, tz) = road.at(s)
                with m.at(x, y, z, math.degrees(math.atan2(-tz, tx))):
                    m.box(STEEL, -0.06, 0.06, -1.6, HIGH + 0.1, -0.1, 0.1, skip="b")
            if m.near:
                for up in (0.6, 1.45, 2.3):
                    strip(RAIL, up - 0.05, up + 0.05, 0.07, posts)


def build(params: dict) -> None:
    roads = json.loads((ROOT / "data/map/roads.json").read_text())["roads"]
    params["half"] = next(road["width"] for road in roads if road["id"] == params["road"]) / 2
    params["runs"] = {side: runs(params, side) for side in params["sides"]}
    build_levels(lambda m: shape(m, params), lambda m: shape(m, params, solid=True))
