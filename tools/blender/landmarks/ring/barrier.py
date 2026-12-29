"""Steel safety barriers along both sides of a stretch of road, with the motorway's marker posts behind them.

`params`: `road`, `from` and `to` in metres along it, `origin` as [x, z], and `sides`: -1 for the left and 1 for the right, looking
along the road. They stop where another road joins or passes, and on bridges, which have parapets of their own.
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from shared import ROOT, ZINC, Model, Road, build_levels, math, ribbon, steps  # noqa: E402

BEAM = "painted-metal #a3a8a9"
POST = "painted-metal #85898a"
MARKER = "painted-metal #e4e5e1"
RED = "painted-metal #b3261e"
OUT = 0.62
"""From the kerb to the face of the beam."""
CLEAR = 1.6
"""From the edge of another road."""
EVERY = 3.2
TALL = 1.15
"""How high it is to a car: more than it looks, so that none climbs over it at a graze."""


def runs(params: dict, side: int) -> list[tuple[float, float]]:
    """Where there is room for one: (from, to) along the road."""
    roads = json.loads((ROOT / "data/map/roads.json").read_text())["roads"]
    lines = {line["id"]: line["samples"] for line in json.loads((ROOT / "data/terrain/profiles.json").read_text())["lines"]}
    own = next(road for road in roads if road["id"] == params["road"])
    line = Road(params["road"])
    half = own["width"] / 2
    others = [(lines[road["id"]], road["width"] / 2 + max(road["pavement"].values())) for road in roads if road["id"] in lines and road["name"] != own["name"]]
    # The same road on the other side of a roundabout has a name of its own class, but not the same way.
    others += [(lines[road["id"]], road["width"] / 2) for road in roads if road["name"] == own["name"] and road["class"] != "motorway" and road is not own and not {road["from"], road["to"]} & {own["from"], own["to"]}]
    bridges = [(x, z) for x, z, _, support in lines[params["road"]] if support != "ground"]

    def free(s: float) -> bool:
        x, y, z = line.beside(s, side * (half + OUT))
        if any(math.hypot(x - bx, z - bz) < half + 5 for bx, bz in bridges):
            return False
        for samples, reach in others:
            for (ax, az, *_), (bx, bz, *_) in zip(samples, samples[1:]):
                dx, dz = bx - ax, bz - az
                if abs(ax - x) + abs(az - z) > 60:
                    continue
                t = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz or 1)))
                if math.hypot(x - ax - dx * t, z - az - dz * t) < reach + CLEAR:
                    return False
        return True

    found: list[list[float]] = []
    s = max(params["from"], 0)
    while s <= params["to"]:
        if free(s):
            if found and s - found[-1][1] < 1.01:
                found[-1][1] = s
            else:
                found.append([s, s])
        s += 1
    return [(a, b) for a, b in found if b - a > 14]


def beam(m: Model, slot: str, road: Road, half: float, side: int, a: float, b: float, about: float, first: bool, last: bool) -> None:
    # The W of its section, as (out from the road, up).
    if m.near:
        section = [(0.0, 0.42), (0.075, 0.47), (0.075, 0.53), (0.01, 0.57), (0.01, 0.61), (0.075, 0.65), (0.075, 0.71), (0.0, 0.76), (0.1, 0.76), (0.1, 0.42)]
    else:
        section = [(0.0, 0.42), (0.0, 0.76), (0.1, 0.76), (0.1, 0.42)]
    rings = []
    for s in steps(a, b, about):
        # Both ends go down into the ground.
        dip = max(0.0, 1 - (s - a) / 7) * 0.8 if first else 0.0
        dip = max(dip, max(0.0, 1 - (b - s) / 7) * 0.8 if last else 0.0)
        rings.append([road.beside(s, side * (half + OUT + out), up - dip) for out, up in section])
    ribbon(m, slot, rings if side > 0 else [ring[::-1] for ring in rings])


def shape(m: Model, params: dict, solid: bool = False) -> None:
    road = Road(params["road"], tuple(params["origin"]))
    half = params["half"]
    for side in params["sides"]:
        for a, b in params["runs"][side]:
            first, last = a > params["from"] + 0.5 or params["from"] == 0, b < params["to"] - 0.5 or params["to"] > road.length - 1
            if solid:
                ribbon(m, "solid", [ring if side > 0 else ring[::-1] for ring in ([road.beside(s, side * (half + OUT + out), up) for out, up in ((0, -0.3), (0, TALL), (0.16, TALL), (0.16, -0.3))] for s in steps(a + (3 if first else 0), b - (3 if last else 0), 8))])
                continue
            beam(m, BEAM, road, half, side, a, b, 4 if m.near else 8 if not m.far else 24, first, last)
            if m.far:
                continue
            for s in steps(a + 4, b - 4, EVERY if m.near else EVERY * 4):
                x, y, z = road.beside(s, side * (half + OUT + 0.17))
                m.box(POST, x - 0.05, x + 0.05, y - 0.5, y + 0.7, z - 0.05, z + 0.05, skip="b")
            if not params.get("markers"):
                continue
            for s in steps(a + 9, b - 9, 50):
                x, y, z = road.beside(s, side * (half + OUT + 0.55))
                m.box(MARKER, x - 0.06, x + 0.06, y - 0.4, y + 1.05, z - 0.06, z + 0.06, skip="b")
                m.box(RED, x - 0.065, x + 0.065, y + 0.82, y + 0.94, z - 0.065, z + 0.065, skip="bt")


def build(params: dict) -> None:
    roads = json.loads((ROOT / "data/map/roads.json").read_text())["roads"]
    params["half"] = next(road["width"] for road in roads if road["id"] == params["road"]) / 2
    params["runs"] = {side: runs(params, side) for side in params["sides"]}
    build_levels(lambda m: shape(m, params), lambda m: shape(m, params, solid=True))
