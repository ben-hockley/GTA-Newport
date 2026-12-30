"""The front of a road tunnel with two openings. `half` is from the middle of the road to the outer wall, and `pier` is half of
the wall between the openings. y is 0 at the road, and the front looks to +z."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from shared import DARK, INK, Model, Point, math, write  # noqa: E402

FACE = "concrete-ribbed #a39f94"
STONE = "bath-stone-rough #8f8676"
BAND = "concrete-cast #c0bcb1"
SPRING = 3.0


def opening(half: float, pier: float, side: int, high: float, count: int, grow: float = 0) -> list[Point]:
    """An arch over one carriageway, anticlockwise from the front."""
    a, b = sorted((side * (pier - grow), side * (half + grow)))
    middle, wide = (a + b) / 2, (b - a) / 2
    # Fuller than half an ellipse, for high vehicles in the outer lane.
    curve = [(middle + wide * math.copysign(abs(math.cos(t)) ** 0.7, math.cos(t)), SPRING + (high + grow - SPRING) * math.sin(t) ** 0.8) for t in (math.pi * i / count for i in range(count + 1))]
    return [(a, -0.6), (b, -0.6), *curve]


def portal(m: Model, half: float, pier: float, high: float, top: float, wing: float, words: tuple[str, str], deep: float = 0.9, solid: bool = False) -> None:
    """`top` is the height of its parapet, and `wing` how far it reaches to each side, where it is lower."""
    count = 24 if m.near and not solid else 12
    outline = [(-wing, -2.5), (wing, -2.5), (wing, top - 3.6), (half + 1.6, top), (-half - 1.6, top), (-wing, top - 3.6)]
    holes = [opening(half, pier, side, high, count) for side in (-1, 1)]
    # The panel starts below its holes, which end below the road.
    m.panel("solid" if solid else FACE, outline, holes, front=0, back=-deep, reveal="solid" if solid else BAND)
    if solid:
        return
    cap = [(-wing - 0.1, top - 3.6), (-half - 1.6, top), (half + 1.6, top), (wing + 0.1, top - 3.6)]
    for (ax, ay), (bx, by) in zip(cap, cap[1:]):
        m.add(BAND, [(ax, ay - 0.1, 0.16), (bx, by - 0.1, 0.16), (bx, by + 0.3, 0.16), (ax, ay + 0.3, 0.16), (ax, ay - 0.1, -deep - 0.1), (bx, by - 0.1, -deep - 0.1), (bx, by + 0.3, -deep - 0.1), (ax, ay + 0.3, -deep - 0.1)],
              [(0, 1, 2, 3), (3, 2, 6, 7), (5, 4, 7, 6), (1, 0, 4, 5)])
    if m.far:
        return
    for side in (-1, 1):
        inner, outer = opening(half, pier, side, high, count), opening(half, pier, side, high, count, 0.55)
        # A ring of stone round each arch.
        n = len(inner)
        points = [(x, y, z) for loop, z in ((inner, 0.12), (outer, 0.12), (outer, 0.0), (inner, 0.0)) for x, y in loop]
        faces = []
        for i in range(1, n):
            j = (i + 1) % n
            faces += [(i, i + n, j + n, j), (i + n, i + 2 * n, j + 2 * n, j + n), (i + 3 * n, i, j, j + 3 * n)]
        m.add(STONE, points, faces)
        # Broad buttresses at the ends.
        m.box(STONE, *sorted((side * (half + 1.0), side * (half + 2.4))), -2.5, top - 0.6, 0.0, 0.5, skip="bk", chamfer=0.05)
    y = (high + top) / 2
    m.box(DARK, -5.2, 5.2, y - 0.64, y + 0.74, 0.0, 0.1, skip="k")
    write(m, INK, words[0], 0.46, 0, y + 0.13, 0.115 if m.near else 0.15, 0.0, room=9.6)
    write(m, INK, words[1], 0.46, 0, y - 0.5, 0.115 if m.near else 0.15, 0.0, room=9.6)
