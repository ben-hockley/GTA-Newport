"""Caerleon's old bridge (1806 to 1812): three wide arches of red sandstone, with pointed cutwaters.

x runs along the road from its start in the village, z = 0 is the middle of the road and y 0 is the game's own zero.
`params.deck` holds the height of the road as [metres along, y]. The road draws its own plain parapets, and these
walls stand round them. Sizes are in docs/reference/north.md.
"""

import math
import sys
from collections.abc import Callable
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from parts import Model, build_levels, rect  # noqa: E402

STONE = "rubble-stone #a5927f"
DARK = "rubble-stone #8a7a6b"
RING = "dressed-stone #ab9784"
TINTS = ("rubble-stone #bda58d", "rubble-stone #8d7a6a", "rubble-stone #a08f80")
COPE = "dressed-stone #a89c8c"

START, END = 36.0, 157.0
ARCHES = ((43.5, 75.0), (80.0, 111.5), (116.5, 148.0))
BED = -13.0
SPRING = -2.9
INNER, OUTER = 5.06, 5.62
"""From the middle of the road to the two faces of a parapet."""
HIGH = 1.32
"""The top of the parapet over the road."""


def height(samples: list[list[float]], x: float) -> float:
    for (x0, y0), (x1, y1) in zip(samples, samples[1:]):
        if x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return samples[-1][1]


def curve(deck: list[list[float]], x0: float, x1: float, steps: int, grow: float = 0.0) -> list[tuple[float, float]]:
    """The line of an arch from left to right. `grow` moves it into the stone."""
    mid, half = (x0 + x1) / 2, (x1 - x0) / 2
    crown = min(height(deck, x) for x in (mid - 7, mid, mid + 7)) - 1.45
    return [(mid - (half + grow) * math.cos(math.pi * i / steps), SPRING + (crown - SPRING + grow) * math.sin(math.pi * i / steps)) for i in range(steps + 1)]


def blocks(m: Model, deck: list[list[float]], face: Callable[[list], list]) -> None:
    """Larger stones of other shades in the courses of the wall, which still tell it from concrete far away."""
    for row in range(26):
        y = SPRING - 0.2 + row * 0.42
        x = START + m.random.uniform(0.6, 2)
        while x < END - 2:
            wide = m.random.uniform(0.7, 1.9)
            ends = (x, x + wide)
            under = max((arch_top(deck, end) for end in ends), default=BED)
            if y > under and y + 0.4 < min(height(deck, end) for end in ends) - 0.36 or min(height(deck, end) for end in ends) - 0.08 < y and y + 0.4 < min(height(deck, end) for end in ends) + HIGH - 0.2:
                m.add(m.random.choice(TINTS), [(px, py, 0.025) for px, py in face([(x, y), (x + wide, y), (x + wide, y + 0.39), (x, y + 0.39)])], [(0, 1, 2, 3)])
            x += wide + m.random.uniform(0.02, 1.8)


def arch_top(deck: list[list[float]], x: float) -> float:
    """The top of the ring of stones over a place, or the river's bed where a pier stands."""
    for x0, x1 in ARCHES:
        if x0 - 0.9 < x < x1 + 0.9:
            line = curve(deck, x0, x1, 40, 0.95)
            return height([list(point) for point in line], x)
    return BED


def side(m: Model, deck: list[list[float]], s: int) -> None:
    """The wall that faces up or down the river."""
    steps = 8 if m.far else 14 if not m.near else 28
    line = [(START, BED)]
    for x0, x1 in ARCHES:
        line += [(x0, BED), *curve(deck, x0, x1, steps), (x1, BED)]
    line.append((END, BED))
    count = 6 if m.far else 24
    tops = [(START + (END - START) * i / count, height(deck, START + (END - START) * i / count)) for i in range(count + 1)]
    outline = line + [(x, y + HIGH - 0.14) for x, y in reversed(tops)]

    def face(points: list) -> list:
        return points if s > 0 else [(-x, y) for x, y in reversed(points)]

    with m.at(0, 0, s * OUTER, 0 if s > 0 else 180):
        m.panel(STONE, face(outline))
        if not m.far:
            for x0, x1 in ARCHES:
                stones = 41 if m.near else 13
                low, high = curve(deck, x0, x1, stones), curve(deck, x0, x1, stones, 0.85)
                points = [(x, y, 0.07) for x, y in face(low)] + [(x, y, 0.07) for x, y in face(high)] + [(x, y, 0.0) for x, y in face(low)] + [(x, y, 0.0) for x, y in face(high)]
                n = stones + 1
                for i in range(stones):
                    m.add(TINTS[i * 7 % 3] if m.near else RING, points, [(i, i + 1, n + i + 1, n + i)])
                m.add(RING, points, [(2 * n + i, 2 * n + i + 1, i + 1, i) for i in range(stones)] + [(n + i, n + i + 1, 3 * n + i + 1, 3 * n + i) for i in range(stones)])
            if m.near:
                blocks(m, deck, face)
        # A course at the level of the road, then the coping.
        for (x0, y0), (x1, y1) in zip(tops, tops[1:]):
            m.panel(RING, face([(x0, y0 - 0.32), (x1, y1 - 0.32), (x1, y1 - 0.1), (x0, y0 - 0.1)]), [], 0.12, 0, inside="")
    for (x0, y0), (x1, y1) in zip(tops, tops[1:]):
        a, b = s * (INNER - 0.05), s * (OUTER + 0.08)
        m.bar(COPE, (x0, y0 + HIGH - 0.07, (a + b) / 2), (x1, y1 + HIGH - 0.07, (a + b) / 2), abs(b - a), 0.18, caps=False)
        # The inside, along the pavement.
        quad = [(x0, y0 - 0.3, s * INNER), (x1, y1 - 0.3, s * INNER), (x1, y1 + HIGH - 0.1, s * INNER), (x0, y0 + HIGH - 0.1, s * INNER)]
        m.add(STONE, quad, [(3, 2, 1, 0) if s > 0 else (0, 1, 2, 3)])
    for x in (START, END):
        y = height(deck, x)
        m.box(STONE, x - 0.45, x + 0.45, y - 2.5, y + 1.6, *sorted((s * (INNER - 0.12), s * (OUTER + 0.16))), skip="b")
        m.prism(COPE, rect(x - 0.52, x + 0.52, *sorted((s * (INNER - 0.18), s * (OUTER + 0.22)))), y + 1.6, y + 2.0, taper=rect(x - 0.1, x + 0.1, *sorted((s * (INNER + 0.2), s * (OUTER - 0.18)))))


def bridge(m: Model, deck: list[list[float]]) -> None:
    steps = 8 if m.far else 14 if not m.near else 28
    for s in (-1, 1):
        side(m, deck, s)
    for x0, x1 in ARCHES:
        # The underside, and the faces of the piers below it.
        line = [(x0, BED), *curve(deck, x0, x1, steps), (x1, BED)]
        points = [(x, y, z) for x, y in line for z in (-OUTER, OUTER)]
        m.add(DARK, points, [(2 * i + 2, 2 * i + 3, 2 * i + 1, 2 * i) for i in range(len(line) - 1)])
    for (_, a), (b, _) in zip(ARCHES, ARCHES[1:]):
        for s in (-1, 1):
            z, tip = s * (OUTER - 0.05), s * (OUTER + 2.0)
            middle = (a + b) / 2
            plan = [(a, z), (b, z), (b, z + s * 0.3), (middle, tip), (a, z + s * 0.3)]
            m.prism(DARK, plan, BED, SPRING + 0.2)
            m.prism(STONE, plan, SPRING + 0.2, SPRING + 1.4)
            # The cap leans back into the pier.
            m.prism(STONE, plan, SPRING + 1.4, SPRING + 3.6, taper=[(a + 0.9, z), (b - 0.9, z), (b - 0.9, z + s * 0.03), (middle, z + s * 0.08), (a + 0.9, z + s * 0.03)])


def solid(m: Model, deck: list[list[float]]) -> None:
    for s in (-1, 1):
        count = 12
        for i in range(count):
            x0, x1 = START + (END - START) * i / count, START + (END - START) * (i + 1) / count
            z0, z1 = sorted((s * (INNER - 0.05), s * (OUTER + 0.08)))
            y0, y1 = height(deck, x0), height(deck, x1)
            m.add("solid", [(x, y + d, z) for z in (z0, z1) for x, y, d in ((x0, y0, -1), (x1, y1, -1), (x1, y1, HIGH), (x0, y0, HIGH))], [(4, 5, 6, 7), (1, 0, 3, 2), (3, 7, 6, 2), (0, 1, 5, 4), (0, 4, 7, 3), (1, 2, 6, 5)])
        for x in (START, END):
            y = height(deck, x)
            m.box("solid", x - 0.5, x + 0.5, y - 2.5, y + 2, *sorted((s * (INNER - 0.15), s * (OUTER + 0.2))), skip="b")
    for x0, x1 in ARCHES:
        line = [(x0, BED), *curve(deck, x0, x1, 10), (x1, BED)]
        m.add("solid", [(x, y, z) for x, y in line for z in (-OUTER, OUTER)], [(2 * i + 2, 2 * i + 3, 2 * i + 1, 2 * i) for i in range(len(line) - 1)])
    for (_, a), (b, _) in zip(ARCHES, ARCHES[1:]):
        m.prism("solid", [(a, -OUTER), ((a + b) / 2, -OUTER - 2), (b, -OUTER), (b, OUTER), ((a + b) / 2, OUTER + 2), (a, OUTER)], BED, SPRING + 1.5)


def build(params: dict) -> None:
    deck = params["deck"]
    build_levels(lambda m: bridge(m, deck), lambda m: solid(m, deck), seed=1806)
