"""Newport Bridge (1927): five steel arches on pierced stone piers, with iron parapets and lamps.

x runs along the road from Old Green, z to the right of it and y is the height in the game's world.
The road, its pavements and a plain parapet come from `src/world/roads/`. This covers that parapet in
iron, and adds everything below and beside it. `params["deck"]` holds the road's height every 10 m,
and a test compares it with `data/terrain/profiles.json`.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from parts import Model, arch, build_levels  # noqa: E402

STONE = "dressed-stone #7d7264"
ROCK = "rubble-stone #6f675b"
CAP = "dressed-stone #8a7f70"
OCHRE = "painted-metal #b98f45"
CREAM = "painted-metal #cfc4a8"
RED = "painted-metal #9c4f49"
BACK = "painted-metal #6d3a36"
BROWN = "painted-metal #5d4640"
IRON = "painted-metal #23282a"
LIGHT = "light-lantern"

PIERS = (50.0, 76.0, 102.0, 128.0, 154.0, 180.0)
THICK = 3.2
EDGE = 9.95
"""From the middle of the road to the inside of the parapet."""
BED = -13.0
SPRING = -2.1
SOFFIT = 1.1


class Deck:
    def __init__(self, samples):
        self.samples = samples

    def __call__(self, x: float) -> float:
        for (x0, y0), (x1, y1) in zip(self.samples, self.samples[1:]):
            if x <= x1:
                return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
        return self.samples[-1][1]


def spans():
    for a, b in zip(PIERS, PIERS[1:]):
        yield a + THICK / 2, b - THICK / 2


def rib(m: Model, deck: Deck, x0: float, x1: float, z: float, outer: int, bare: bool = False) -> None:
    """One arch with the posts that carry the deck. `outer` is its visible side, or 0 inside."""
    mid, half = (x0 + x1) / 2, (x1 - x0) / 2
    crown = min(deck(x) for x in (mid - 4, mid, mid + 4)) - SOFFIT - 0.28
    steps = 6 if m.far else 10 if outer == 0 or not m.near else 20

    def y(x: float) -> float:
        t = (x - mid) / half
        return SPRING + (crown - SPRING) * (1 - t * t)

    path = [(x0 + (x1 - x0) * i / steps, y(x0 + (x1 - x0) * i / steps), z) for i in range(steps + 1)]
    wide = 0.19 if outer else 0.12
    m.sweep(OCHRE, path, [(-wide, -0.28), (wide, -0.28), (wide, 0.28), (-wide, 0.28)], caps=False)
    if m.near and outer:
        for side in (-0.24, 0.24):
            m.sweep(OCHRE, [(x, h + side, z) for x, h, z in path], [(-wide - 0.07, -0.04), (wide + 0.07, -0.04), (wide + 0.07, 0.04), (-wide - 0.07, 0.04)], caps=False)
    if m.far or bare:
        return
    gap = 1.05 if outer and m.near else 2.1
    x = x0 + 0.5
    while x < x1 - 0.3:
        top = deck(x) - SOFFIT + (0.55 if outer else 0.05)
        if top - y(x) > 0.5:
            w = 0.075
            m.box(CREAM if outer else OCHRE, x - w, x + w, y(x) + 0.2, top, z - w, z + w, skip="bt")
            if outer and m.near and top - y(x) > 0.9:
                # Brackets make the heads of the openings round.
                for s in (-1, 1):
                    m.bar(CREAM, (x + s * 0.04, top - 0.42, z), (x + s * gap / 2, top - 0.04, z), 0.07, caps=False)
        x += gap


def fascia(m: Model, deck: Deck, x0: float, x1: float, side: int) -> None:
    """The edge of the deck and the iron parapet, in straight pieces between two piers."""
    step = (x1 - x0) / (2 if m.far else max(1, round((x1 - x0) / 4.0)))
    e = side * EDGE
    x = x0
    while x < x1 - 0.01:
        a, b = x, min(x + step, x1)
        ya, yb = deck(a), deck(b)

        def strip(slot, z0, z1, low, high, inset=0.0):
            """A long block that follows the slope of the road."""
            z0, z1 = sorted((side * z0, side * z1))
            p, q = a + inset, b - inset
            yp, yq = ya + (yb - ya) * (p - a) / (b - a), ya + (yb - ya) * (q - a) / (b - a)
            points = [(p, yp + low, z0), (q, yq + low, z0), (q, yq + high, z0), (p, yp + high, z0), (p, yp + low, z1), (q, yq + low, z1), (q, yq + high, z1), (p, yp + high, z1)]
            faces = [(4, 5, 6, 7), (1, 0, 3, 2), (0, 1, 5, 4), (3, 7, 6, 2)]
            if inset:
                faces += [(1, 2, 6, 5), (3, 0, 4, 7)]
            m.add(slot, points, faces)

        strip(BROWN, EDGE - 0.75, EDGE + 0.4, -SOFFIT - 0.02, -0.3)
        strip(BROWN, EDGE + 0.2, EDGE + 0.55, -0.3, -0.08)
        # Covers the plain parapet, which is 0.3 m thick.
        strip(BACK if m.near else CREAM, EDGE - 0.03, EDGE + 0.33, -0.1, 1.27)
        strip(RED, EDGE - 0.1, EDGE + 0.4, 1.26, 1.4)
        if not m.far:
            strip(RED, EDGE - 0.07, EDGE + 0.37, 0.04, 0.22)
        if m.near:
            strip(RED, EDGE - 0.07, EDGE + 0.37, 1.1, 1.27)
            slope = (yb - ya) / (b - a)
            for z0, z1, face in ((EDGE + 0.33, EDGE + 0.38, 1), (EDGE - 0.08, EDGE - 0.03, -1)):
                z0, z1 = sorted((side * z0, side * z1))
                looks = "k" if face * side > 0 else "f"
                # A wide red post at each end of a piece, and cream lancets between.
                m.box(RED, a - 0.28 if a > x0 else a, a + 0.28, ya + 0.2, ya + 1.12, z0, z1, skip="bt" + looks)
                count = round((b - a - 0.7) / 0.27)
                gap = (b - a - 0.7) / count
                z = z1 if looks == "k" else z0
                for i in range(count):
                    at = a + 0.35 + gap * i
                    foot = ya + slope * (at - a) + 0.2
                    middle = at + gap / 2
                    # The bar and the two halves of the arches beside it, as one flat shape with its sides.
                    outline = [(at - 0.035, foot), (at + 0.035, foot), (at + 0.035, foot + 0.58), (at + gap / 2, foot + 0.84), (at + gap / 2, foot + 0.92), (at - gap / 2, foot + 0.92), (at - gap / 2, foot + 0.84), (at - 0.035, foot + 0.58)]
                    if i == 0:
                        continue
                    points = [(px, py, z) for px, py in outline]
                    m.add(CREAM, points, [tuple(range(8)) if looks == "k" else tuple(range(7, -1, -1))])
                    m.box(CREAM, middle - 0.05, middle + 0.05, foot + 0.05, foot + 0.15, z0, z1, skip="btlr" + looks)
        x += step


def lamp(m: Model, x: float, y: float, z: float, arms: int, height: float) -> None:
    """A dark iron standard, with a lantern on top and, on piers, one on each side."""
    if m.far:
        m.box(IRON, x - 0.12, x + 0.12, y, y + height, z - 0.12, z + 0.12, skip="b")
        m.box(LIGHT, x - 0.2, x + 0.2, y + height, y + height + 0.55, z - 0.2, z + 0.2)
        return
    segments = 10 if m.near else 6
    m.turned(IRON, [(0.42, y), (0.42, y + 0.12), (0.3, y + 0.2), (0.24, y + 0.62), (0.3, y + 0.7), (0.13, y + 0.85), (0.1, y + height * 0.55), (0.15, y + height * 0.57), (0.085, y + height * 0.62), (0.06, y + height)], segments, x, z)

    def lantern(lx: float, ly: float) -> None:
        sides = 6
        m.turned(IRON, [(0.0, ly - 0.16), (0.07, ly - 0.1), (0.16, ly)], sides, lx, z)
        m.turned(LIGHT, [(0.15, ly), (0.25, ly + 0.42)], sides, lx, z)
        m.turned(IRON, [(0.29, ly + 0.42), (0.27, ly + 0.47), (0.1, ly + 0.64), (0.04, ly + 0.7), (0.05, ly + 0.76), (0, ly + 0.84)], sides, lx, z)
        if m.near:
            for i in range(sides):
                a = math.tau * i / sides
                m.bar(IRON, (lx + 0.155 * math.cos(a), ly, z - 0.155 * math.sin(a)), (lx + 0.255 * math.cos(a), ly + 0.42, z - 0.255 * math.sin(a)), 0.025, caps=False)

    lantern(x, y + height + 0.12)
    if arms:
        for s in (-1, 1):
            curve = [(x + s * 0.72 * math.sin(t), y + height - 0.75 + 0.3 * (1 - math.cos(t)) - 0.1 * math.sin(2 * t), z) for t in (0, 0.5, 1.0, math.pi / 2)]
            m.rod(IRON, curve, 0.035, 5)
            lantern(x + s * 0.72, y + height - 0.32)


def pier(m: Model, deck: Deck, x: float, abutment: int, solid: bool) -> None:
    """`abutment` is -1 at the start of the bridge, 1 at its end and 0 in the river."""
    half = THICK / 2
    y = deck(x)
    reach = 11.2
    # The part under the deck, with an arch along the river. Its wide faces look along the road.
    if abutment:
        far_side = x + abutment * 7
        m.box(STONE, min(x - half, far_side), max(x + half, far_side), BED, y - SOFFIT + 0.02, -reach, reach, skip="b")
    else:
        opening = arch(0, BED + 0.01, 9.0, -3.3 - BED, 3.4, 4 if m.far else 9)
        with m.at(x, 0, 0, 90):
            m.panel(STONE, [(-reach, BED), (reach, BED), (reach, SPRING + 0.5), (-reach, SPRING + 0.5)], [opening], half, -half, reveal=STONE)
            if m.near and not solid:
                for z in (half, -half):
                    with m.at(0, 0, z, 0 if z > 0 else 180):
                        m.frame(CAP, opening, 0.45, -0.2, 0.06, sill=False)
        m.box(STONE, x - half + 0.25, x + half - 0.25, SPRING + 0.4, y - SOFFIT + 0.02, -EDGE, EDGE, skip="b")
    for side in (-1, 1):
        z = side * reach
        if not abutment:
            # A round cutwater of rough stone, with a sloping cap.
            m.turned(ROCK, [(half + 0.35, BED), (half + 0.12, SPRING), (half + 0.2, SPRING + 0.1), (half + 0.2, SPRING + 0.35), (0.9, SPRING + 1.5)], 8 if m.far else 16, x, z)
        # The shaft beside the road, with cut corners.
        w, d, c = 1.25, 1.15, 0.32

        def plan(grow: float):
            return [(x + sx * (w + grow - (c if first else 0)), z + sz * (d + grow - (0 if first else c))) for sx, sz, first in ((-1, 1, False), (-1, 1, True), (1, 1, True), (1, 1, False), (1, -1, False), (1, -1, True), (-1, -1, True), (-1, -1, False))]

        top = y + 1.95
        m.prism(STONE, plan(0), SPRING if not abutment else BED, top)
        if solid:
            continue
        m.prism(CAP, plan(0.12), y - 0.45, y - 0.12, bottom=True)
        m.prism(CAP, plan(0.14), y + 1.38, y + 1.62, bottom=True)
        m.prism(CAP, plan(0.04), top, top + 0.42, taper=plan(-0.55))
        if m.near:
            # Joints between the courses.
            level = SPRING + 1.6
            while level < y - 0.6:
                m.prism(ROCK, plan(0.015), level, level + 0.05)
                level += 0.62
        lamp(m, x, top + 0.4, z, 1, 2.3)


def bridge(m: Model, deck: Deck, solid: bool = False) -> None:
    for i, x in enumerate(PIERS):
        pier(m, deck, x, -1 if i == 0 else 1 if i == len(PIERS) - 1 else 0, solid)
    for x0, x1 in spans():
        if solid:
            # The parapet's own collider belongs to the road. Arches are out of reach but for boats.
            for z in (-9.5, 0, 9.5):
                rib(m, deck, x0, x1, z, 0, bare=True)
            continue
        for z in (-9.5, -6.35, -3.2, 0, 3.2, 6.35, 9.5):
            if m.far and abs(z) not in (9.5, 3.2):
                continue
            rib(m, deck, x0, x1, z, 0 if abs(z) < 9 else (1 if z > 0 else -1))
        for side in (-1, 1):
            fascia(m, deck, x0 - THICK / 2 + 1.25, x1 + THICK / 2 - 1.25, side)
            mid = (x0 + x1) / 2
            lamp(m, mid, deck(mid) + 1.38, side * (EDGE + 0.15), 0, 2.1)


def build(params: dict) -> None:
    deck = Deck(params["deck"])
    build_levels(lambda m: bridge(m, deck), lambda m: bridge(m, deck, solid=True), seed=27)
