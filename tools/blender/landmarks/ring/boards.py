"""The signs of the ring road: gantries over the motorway and boards beside it and the A48. All words are in Welsh first.

`params["kind"]` is `gantry` or `post`. The model looks to +z, at those who come towards it. A gantry's `front` and `back` are lists
of boards, and a post has one `board`. A board has `at` (its middle, metres to the right), `wide`, `high`, a `colour` and `rows`.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from shared import BLACK, INK, STEEL, ZINC, Model, build_levels, math, rect, write  # noqa: E402

GREY = "painted-metal #7d8385"
PAINT = {"blue": "#0b4a9e", "green": "#00573a", "brown": "#5f3a1c", "white": "#e8e9e6", "black": "#17191a", "yellow": "#e2b41c"}
YELLOW = "light-sign #f1c83a"
RED = "light-sign #c8281e"

HALF = 18.6
"""From the middle of the motorway to the middle of a gantry's leg."""
BEAM = 6.5
"""Height of the lower chord above the road."""


def ring(m: Model, slot: str, x: float, y: float, z: float, radius: float, inner: float, count: int) -> None:
    outer = [(x + radius * math.cos(math.tau * i / count), y + radius * math.sin(math.tau * i / count)) for i in range(count)]
    hole = [(x + inner * math.cos(math.tau * i / count), y + inner * math.sin(math.tau * i / count)) for i in range(count)]
    points = [(px, py, z) for px, py in [*outer, *hole]]
    m.add(slot, points, [(i, (i + 1) % count, count + (i + 1) % count, count + i) for i in range(count)])


def arrow(m: Model, slot: str, x: float, y: float, z: float, size: float, turn: float) -> None:
    """Points up at 0 degrees, to the right at 90."""
    c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
    place = lambda px, py: (x + (px * c + py * s) * size, y + (py * c - px * s) * size, z)  # noqa: E731
    m.add(slot, [place(*p) for p in ((-0.09, -0.5), (0.09, -0.5), (0.09, 0.02), (-0.09, 0.02))], [(0, 1, 2, 3)])
    m.add(slot, [place(*p) for p in ((-0.36, 0.02), (0.36, 0.02), (0, 0.52))], [(0, 1, 2)])


def board(m: Model, x: float, y: float, z: float, spec: dict) -> None:
    """`y` is its lower edge."""
    w, h = spec["wide"] / 2, spec["high"]
    colour = f"painted-metal {PAINT[spec['colour']]}"
    ink = "painted-metal #17191a" if spec["colour"] in ("white", "yellow") else INK
    m.box(GREY, x - w, x + w, y, y + h, z - 0.1, z - 0.02)
    if m.far:
        m.panel(colour, rect(x - w, x + w, y, y + h), front=z)
        return
    if m.near:
        # The rails that hold its sheets.
        for up in (0.22, 0.78):
            m.box(STEEL, x - w, x + w, y + h * up - 0.03, y + h * up + 0.03, z - 0.16, z - 0.1, skip="k")
    # Further apart from afar, where a hair's breadth is too little for the depth buffer to tell them apart.
    gap = 0.012 if m.near else 0.045
    m.panel(ink, rect(x - w, x + w, y, y + h), front=z)
    m.panel(colour, rect(x - w + 0.07, x + w - 0.07, y + 0.07, y + h - 0.07), front=z + gap)
    front = z + 2 * gap
    top = y + h - spec.get("above", 0.3)
    for row in spec["rows"]:
        size = row["size"]
        base = top - size
        at = x + row.get("x", 0)
        align = row.get("align", "middle")
        if row.get("arrow") is not None:
            arrow(m, ink, at, base + size / 2, front, size * 1.25, row["arrow"])
        elif row.get("bars"):
            for i in range(row["bars"]):
                left = at - 0.42 + i * 0.42 if row["bars"] == 3 else at - 0.21 + i * 0.42 if row["bars"] == 2 else at
                m.add(ink, [(left - 0.24, base, front), (left - 0.08, base, front), (left + 0.24, base + size, front), (left + 0.08, base + size, front)], [(0, 1, 2, 3)])
        elif row.get("plate"):
            # The number of a junction, or of another road in its own colour.
            wide = row["plate"]
            slot = BLACK if row.get("on", "black") == "black" else f"painted-metal {PAINT[row['on']]}"
            m.panel(slot, rect(at - wide / 2, at + wide / 2, base - size * 0.28, base + size * 1.28), front=front)
            write(m, INK, row["text"], size, at, base, front + gap, 0.0, smooth=0)
        else:
            write(m, YELLOW if row.get("yellow") else ink, row["text"], size, at if align == "middle" else x + (w - 0.3) * (-1 if align == "left" else 1), base, front, 0.0, align=align, room=2 * (w - 0.25 - abs(row.get("x", 0))), smooth=1 if m.near and size > 0.35 else 0)
        if not row.get("same"):
            top = base - row.get("gap", size * 0.55)


def signal(m: Model, x: float, y: float, z: float, words: str) -> None:
    """A lane's own dot matrix: a speed in a red ring, a white arrow or a red cross."""
    m.box(BLACK, x - 0.8, x + 0.8, y, y + 1.6, z - 0.35, z)
    if m.far:
        return
    front = z + (0.012 if m.near else 0.05)
    middle = y + 0.8
    if words == "x":
        for turn in (45, 135):
            c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
            m.add("light-tube #ff3324", [(x + px * c - py * s, middle + px * s + py * c, front) for px, py in ((-0.7, -0.08), (0.7, -0.08), (0.7, 0.08), (-0.7, 0.08))], [(0, 1, 2, 3)])
    elif words == "down":
        arrow(m, "light-sign #e8f1ea", x, middle, front, 1.15, 180)
    else:
        ring(m, RED, x, middle, front, 0.68, 0.57, 20 if m.near else 12)
        write(m, "light-sign #f3f4ee", words, 0.48, x, middle - 0.24, front, 0.0, smooth=0)
    if m.near:
        for sx in (-0.7, 0.7):
            for sy in (0.12, 1.48):
                m.box("painted-metal #4b3a14", x + sx - 0.05, x + sx + 0.05, y + sy - 0.05, y + sy + 0.05, z, z + 0.02, skip="k")


def gantry(m: Model, params: dict, solid: bool = False) -> None:
    metal = "solid" if solid else ZINC
    foot = "solid" if solid else "concrete-cast #8b8880"
    high = 1.7
    for x in (-HALF, HALF):
        for z in (-0.65, 0.65):
            m.box(metal, x - 0.16, x + 0.16, -0.6, BEAM + high, z - 0.16, z + 0.16, skip="b")
        m.box(foot, x - 0.6, x + 0.6, -1.6, 0.35, -1.1, 1.1, skip="b")
        if not solid and not m.far:
            y = 0.6
            while y < BEAM - 0.5:
                m.bar(ZINC, (x, y, -0.65), (x, y + 1.4, 0.65), 0.09, caps=False)
                m.bar(ZINC, (x, y + 1.4, 0.65), (x, y + 1.4, -0.65), 0.09, caps=False)
                y += 1.45
    if solid:
        m.box("solid", -HALF, HALF, BEAM, BEAM + high, -0.75, 0.75)
        return
    # A lattice beam with a walkway in it.
    for y in (BEAM, BEAM + high):
        for z in (-0.65, 0.65):
            m.box(ZINC, -HALF, HALF, y - 0.09, y + 0.09, z - 0.09, z + 0.09, skip="lr")
    m.box(STEEL, -HALF, HALF, BEAM - 0.02, BEAM + 0.03, -0.6, 0.6, skip="lr")
    if not m.far:
        bays = 24 if m.near else 12
        for i in range(bays):
            a, b = -HALF + 2 * HALF * i / bays, -HALF + 2 * HALF * (i + 1) / bays
            for z in (-0.65, 0.65):
                low, up = (BEAM, BEAM + high) if i % 2 else (BEAM + high, BEAM)
                m.bar(ZINC, (a, low, z), (b, up, z), 0.08, caps=False)
            m.bar(ZINC, (a, BEAM + high, -0.65), (b, BEAM + high, 0.65), 0.06, caps=False)
    for side, turn in (("front", 0), ("back", 180)):
        with m.at(turn=turn):
            for spec in params.get(side, []):
                board(m, spec["at"], BEAM - 0.45, 0.95, spec)
                if m.near:
                    for k in (-0.3, 0.3):
                        m.box(STEEL, spec["at"] + k * spec["wide"] - 0.05, spec["at"] + k * spec["wide"] + 0.05, BEAM - 0.3, BEAM + high + 0.2, 0.7, 0.86)
            for x, words in params.get(f"{side}Signals", []):
                signal(m, x, BEAM - 0.75, 1.05, words)


def post(m: Model, params: dict, solid: bool = False) -> None:
    spec = params["board"]
    wide, low = spec["wide"], params.get("low", 1.5)
    top = low + spec["high"]
    legs = (0,) if wide < 1.5 else (-wide * 0.33, wide * 0.33)
    for x in legs:
        r = 0.05 if wide < 1.5 else 0.09
        m.box("solid" if solid else GREY, x - r, x + r, -1.2, top - 0.1, -0.24, -0.1, skip="b")
    if solid:
        m.box("solid", -wide / 2, wide / 2, low, top, -0.1, 0.02)
        return
    board(m, 0, low, 0, {**spec, "at": 0})


def build(params: dict) -> None:
    shape = gantry if params["kind"] == "gantry" else post
    build_levels(lambda m: shape(m, params), lambda m: shape(m, params, solid=True))
