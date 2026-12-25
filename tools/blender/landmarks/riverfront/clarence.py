"""Clarence Place: an Edwardian row of shops in red brick and Bath stone, with gables, balustrades and a carved doorway in the middle.

The front looks towards +z. y 0 is the pavement.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from common import Model, Opening, balustrade, build_levels, cornice, front, math, segment, shopfront  # noqa: E402
from fronts import chimney  # noqa: E402

BRICK = "red-brick #7f5040"
STONE = "bath-stone #c4b594"
PAINT = "painted-metal #d9d5c8"
SLATE = "slate-roof"
FOOT = -1.2
SHOP, TOP, DEEP = 4.0, 11.4, -12.0

BAYS = (
    ("gable", 6.6, "CAFFI CLARENCE", "#23423a"), ("rail", 6.2, "EASTSIDE VINYL", "#6b2430"), ("door", 3.8, "", ""),
    ("rail", 6.2, "USKSIDE BARBERS", "#22406b"), ("gable", 6.6, "PONT PIZZA", "#8c2a1f"), ("rail", 6.2, "BARA BYW", "#cfa646"),
)
"""Kind, width, invented shop and its paint."""
WIDTH = sum(bay[1] for bay in BAYS)


def gable(m: Model, x0: float, x1: float) -> None:
    mid, w = (x0 + x1) / 2, x1 - x0
    steps = 10 if m.near else 5
    crest = segment(mid, TOP + 2.0, w * 0.56, 0.95, steps)
    m.panel(BRICK, [(x0, TOP), (x1, TOP), (x1, TOP + 0.9), (mid + w * 0.36, TOP + 1.2), (mid + w * 0.28, TOP + 2.0), *crest[1:-1], (mid - w * 0.28, TOP + 2.0), (mid - w * 0.36, TOP + 1.2), (x0, TOP + 0.9)], [], 0.0, -0.4)
    if m.far:
        return
    edge = [(x1, TOP + 0.9), (mid + w * 0.36, TOP + 1.2), (mid + w * 0.28, TOP + 2.0), *crest[1:-1], (mid - w * 0.28, TOP + 2.0), (mid - w * 0.36, TOP + 1.2), (x0, TOP + 0.9)]
    m.sweep(STONE, [(x, y + 0.06, -0.18) for x, y in edge], [(-0.3, -0.08), (0.3, -0.08), (0.3, 0.08), (-0.3, 0.08)])
    if m.near:
        m.rod(STONE, [(mid + 0.42 * math.cos(math.tau * i / 14), TOP + 1.75 + 0.42 * math.sin(math.tau * i / 14), 0.04) for i in range(14)], 0.1, 6, up=(0, 0, 1), closed=True)
    m.add("glass-office", [(mid + 0.36 * math.cos(math.tau * i / 10), TOP + 1.75 + 0.36 * math.sin(math.tau * i / 10), 0.03) for i in range(10)], [tuple(range(10))])


def shape(m: Model) -> None:
    x = -WIDTH / 2
    for kind, w, name, colour in BAYS:
        x0, x1, mid = x, x + w, x + w / 2
        x = x1
        if kind == "door":
            holes = [Opening(mid, 0.1, 1.5, 3.0, "none", 0, head="none"), Opening(mid, 4.9, 1.7, 2.2, "office", 4.3, lights=2, bar=0.6), Opening(mid, 8.2, 2.0, 2.3, "office", 7.6, rise=1.0, lights=1, head="key")]
            front(m, STONE, STONE, PAINT, [(x0, FOOT), (x1, FOOT), (x1, TOP), (x0, TOP)], holes, 0.35, 0.16)
            m.box("painted-metal #23423a", mid - 0.75, mid + 0.75, 0.1, 3.1, -0.4, -0.3, skip="k")
            crest = segment(mid, TOP + 1.0, w, 1.3, 10 if m.near else 5)
            m.panel(STONE, [(x0, TOP), (x1, TOP), (x1, TOP + 1.0), *crest[1:-1], (x0, TOP + 1.0)], [], 0.15, -0.4)
            if not m.far:
                m.box(STONE, x0 + 0.3, x1 - 0.3, 3.5, 3.9, 0, 0.5, skip="k")
                m.sweep(STONE, [(px, py + 0.1, -0.1) for px, py in crest], [(-0.45, -0.1), (0.45, -0.1), (0.45, 0.1), (-0.45, 0.1)])
                if m.near:
                    # A coat of arms, worn by the weather.
                    m.box(STONE, mid - 0.4, mid + 0.4, TOP + 0.5, TOP + 1.6, 0.1, 0.3, skip="k", chamfer=0.1)
                    for s in (-1, 1):
                        m.box(STONE, mid + s * 0.75 - 0.25, mid + s * 0.75 + 0.25, TOP + 0.5, TOP + 1.25, 0.1, 0.26, skip="k", chamfer=0.09)
                    m.text("painted-metal #6b6250", "1907", 0.34, mid, 7.5, 0.0, 0.03)
        else:
            count = 3
            holes = []
            for i in range(count):
                hx = x0 + 0.5 + (w - 1.0) * (i + 0.5) / count
                wide = 1.35 if i == 1 else 0.95
                holes += [Opening(hx, 4.95, wide, 2.3, "home", 4.3, head="key" if kind == "gable" else "none"), Opening(hx, 8.35, wide, 2.0, "home", 7.7, head="key" if i == 1 else "none")]
            front(m, BRICK, STONE, PAINT, [(x0, SHOP), (x1, SHOP), (x1, TOP), (x0, TOP)], holes, 0.26, 0.2)
            paint = f"painted-metal {colour}"
            shopfront(m, x0 + 0.35, x1 - 0.35, SHOP - 0.1, paint, paint, name, "painted-metal #e6dcc0" if colour != "#cfa646" else "painted-metal #2a2a26", door=0.5 if kind == "gable" else 0.16)
            m.box(STONE, x0, x1, SHOP - 0.1, SHOP + 0.35, -0.3, 0.12, skip="klr")
            if not m.far:
                m.box(STONE, x0, x1, 7.45, 7.7, -0.1, 0.07, skip="klr")
            if kind == "gable":
                gable(m, x0, x1)
            else:
                balustrade(m, STONE, x0, x1, TOP + 0.55, -0.2, 0.9, (x0 + 0.3, x1 - 0.3))
        # Stone piers between the shops, with urns on top.
        for px in (x0, x1) if x1 > WIDTH / 2 - 0.1 else (x0,):
            m.box(STONE, px - 0.33, px + 0.33, FOOT, TOP + (0.9 if not m.far else 0.4), -0.1, 0.2, skip="kb")
            if m.near:
                m.turned(STONE, [(0.2, TOP + 0.9), (0.1, TOP + 1.1), (0.28, TOP + 1.5), (0.2, TOP + 1.8), (0, TOP + 2.0)], 8, px, 0.0)
    h = WIDTH / 2
    cornice(m, STONE, -h, h, TOP - 0.05, 0.5, 0.5)
    # Roof, ends and a plain rear.
    m.add(SLATE, [(-h, TOP + 0.3, -0.5), (h, TOP + 0.3, -0.5), (h, TOP + 2.9, -5.6), (-h, TOP + 2.9, -5.6)], [(0, 1, 2, 3)])
    m.add(SLATE, [(h, TOP - 1.2, DEEP - 0.3), (-h, TOP - 1.2, DEEP - 0.3), (-h, TOP + 2.9, -5.6), (h, TOP + 2.9, -5.6)], [(0, 1, 2, 3)])
    for s in (-1, 1):
        ends = [(s * h, FOOT, 0), (s * h, FOOT, DEEP), (s * h, TOP - 1.1, DEEP), (s * h, TOP + 2.9, -5.6), (s * h, TOP + 0.4, 0)]
        m.add(BRICK, ends, [(0, 1, 2, 3, 4) if s > 0 else (4, 3, 2, 1, 0)])
    with m.at(0, 0, DEEP, 180):
        holes = [Opening(-h + 2 * h * (i + 0.5) / 12, y, 1.0, 1.7, "home", y - 0.9, head="none") for i in range(12) for y in (5.2, 8.0)]
        front(m, "red-brick #7e4a3b", STONE, PAINT, [(-h, FOOT), (h, FOOT), (h, TOP - 1.1), (-h, TOP - 1.1)], holes if not m.far else [], 0.18, 0)
    at = -h
    for i, bay in enumerate(BAYS):
        if i % 2 == 0:
            chimney(m, BRICK, STONE, at + 0.2, -5.6, TOP + 1.5, TOP + 4.4, 1.5, 0.8, 4)
        at += bay[1]


def solid(m: Model) -> None:
    h = WIDTH / 2
    m.box("solid", -h, h, FOOT, TOP + 0.4, DEEP, 0.1, skip="b")
    m.add("solid", [(-h, TOP + 0.4, 0), (h, TOP + 0.4, 0), (h, TOP + 2.9, -5.6), (-h, TOP + 2.9, -5.6)], [(0, 1, 2, 3)])
    m.add("solid", [(h, TOP + 0.4, DEEP), (-h, TOP + 0.4, DEEP), (-h, TOP + 2.9, -5.6), (h, TOP + 2.9, -5.6)], [(0, 1, 2, 3)])


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=52)
