"""George Street Bridge (Mott, Hay and Anderson, 1964): the first cable-stayed bridge in Britain. Two pairs of bare concrete
towers, with three sets of four cables on each side of each tower.

x runs along the road from George Street, z to the right of it and y is the height in the game's world. The road, its
pavements and a plain parapet come from `src/world/roads/`. This adds everything beside and below them. `params["deck"]`
holds the road's height every 5 m, and a test compares it with `data/terrain/profiles.json`.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from shared import Model, build_levels, math  # noqa: E402

TOWER = "concrete-cast #8a7d6c"
STAIN = "concrete-cast #6b6055"
PANEL = "concrete-cast #857a6b"
GIRDER = "painted-metal #4b4843"
RAIL = "painted-metal #aab0b1"
CABLE = "painted-metal #d3d5d2"
DARK = "painted-metal #2a2b2b"
BLOCK = "concrete-cast #7c756a"
PLATE = "painted-metal #4f9088"
LETTERS = "painted-metal #e6e4da"
WARNING = "light-tube #ff4a36"

EDGE = 10.05
"""From the middle of the road to the outside of its parapet."""
TOWERS = (67.0, 207.0)
LINE = 11.75
"""From the middle of the road to the middle of a tower. Its cables hang in the same plane."""
WIDE, LONG = 2.1, 3.0
TOP = 38.0
BED = -12.0
STAYS = ((0.945, 56.0), (0.72, 37.0), (0.49, 19.0))
"""How high up the tower a set of cables starts, as a share, and how far along the river's side it ends."""
BACK = ((46.0, 32.0, 18.0), (35.0, 25.0, 15.0))
"""How far the same sets reach on land, behind the west and the east towers."""
FROM, TO = 60.0, 219.0
"""Where the deck leaves the ground."""


class Deck:
    def __init__(self, samples):
        self.samples = samples

    def __call__(self, x: float) -> float:
        for (x0, y0), (x1, y1) in zip(self.samples, self.samples[1:]):
            if x <= x1:
                return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
        return self.samples[-1][1]


def strip(m: Model, slot: str, deck: Deck, x0: float, x1: float, step: float, side: int, z0: float, z1: float, low: float, high: float) -> None:
    """A long block beside the road that follows its curve."""
    z0, z1 = sorted((side * z0, side * z1))
    count = max(1, round((x1 - x0) / step))
    points, faces = [], []
    for k in range(count + 1):
        x = x0 + (x1 - x0) * k / count
        y = deck(x)
        points += [(x, y + low, z0), (x, y + low, z1), (x, y + high, z1), (x, y + high, z0)]
        if k:
            a, b = 4 * (k - 1), 4 * k
            faces += [(a + 1, b + 1, b + 2, a + 2), (b, a, a + 3, b + 3), (a, b, b + 1, a + 1), (a + 2, b + 2, b + 3, a + 3)]
    n = len(points)
    faces += [(0, 1, 2, 3), (n - 1, n - 2, n - 3, n - 4)]
    m.add(slot, points, faces)


def tower(m: Model, deck: Deck, x: float, z: float, solid: bool = False) -> None:
    w, d = LONG / 2, WIDE / 2
    if solid:
        m.box("solid", x - w, x + w, BED, TOP, z - d, z + d, skip="b")
        return
    # Slightly narrower towards the top, on a footing in the bank.
    c = 0.14

    def plan(grow: float, cut: float = c):
        a, b = w + grow, d + grow
        return [(x + px, z + pz) for px, pz in ((-a, -b + cut), (-a + cut, -b), (a - cut, -b), (a, -b + cut), (a, b - cut), (a - cut, b), (-a + cut, b), (-a, b - cut))]

    m.prism(TOWER, plan(0.12), BED, TOP, taper=plan(-0.16))
    m.prism(STAIN, plan(0.55), BED, deck(x) - 3.4, taper=plan(0.35))
    m.prism(STAIN, plan(-0.1), TOP, TOP + 0.22)
    if m.far:
        return
    if m.near:
        # Lifts of the formwork, and the stains below them.
        y = deck(x) + 2.4
        while y < TOP - 1:
            m.prism(STAIN, plan(0.105 - 0.27 * (y - BED) / (TOP - BED) + 0.02), y, y + 0.045)
            y += 2.4
    low = deck(x)
    for share, _ in STAYS:
        y = low + (TOP - low) * share
        for s in (-1, 1):
            # Steel saddles where the cables pass through.
            m.box(DARK, *sorted((x + s * (w - 0.3), x + s * (w + 0.03))), y - 0.95, y + 0.75, z - 0.48, z + 0.48)
    m.box(WARNING, x - 0.16, x + 0.16, TOP + 0.22, TOP + 0.6, z - 0.16, z + 0.16, skip="b")


def cables(m: Model, deck: Deck, i: int, side: int) -> None:
    x, z = TOWERS[i], side * LINE
    out = 1 if i == 0 else -1
    low = deck(x)
    radius, sides = (0.085, 6) if m.near else (0.1, 4) if not m.far else (0.2, 3)
    for k, (share, reach) in enumerate(STAYS):
        top = low + (TOP - low) * share
        for way, far in ((out, reach), (-out, BACK[i][k])):
            foot = x + way * far
            land = way != out
            y = deck(foot) + (0.9 if land else -0.1)
            for j in range(4 if not m.far else 2):
                off = (j - 1.5) * 0.24 if not m.far else (j - 0.5) * 0.5
                a = (x + way * (LONG / 2 - 0.1), top + (j - 1.5) * 0.28, z + (off * 0.7 if m.near else 0))
                b = (foot + way * off * 1.6, y, z + (off * 0.7 if m.near else 0))
                m.rod(CABLE, [a, b], radius, sides)
            if land:
                anchor(m, deck, foot, z, -way)
            else:
                bracket(m, deck, foot, side)


def anchor(m: Model, deck: Deck, x: float, z: float, way: int) -> None:
    """A sloping concrete block in the ground, whose high side looks at the tower."""
    y = deck(x)
    a, b = x - way * 1.9, x + way * 1.5
    plan = [(a, z - 0.95), (b, z - 0.95), (b, z + 0.95), (a, z + 0.95)]
    m.prism(BLOCK, plan, y - 2.4, [y + 0.75, y + 1.35, y + 1.35, y + 0.75])
    if m.near:
        for s in (-1, 1):
            m.bar(DARK, (a, y + 0.8, z + s * 0.62), (b, y + 1.4, z + s * 0.62), 0.12, 0.08)


def bracket(m: Model, deck: Deck, x: float, side: int) -> None:
    """The end of a cross beam, which carries the deck on the cables."""
    y = deck(x)
    m.box(GIRDER, x - 1.1, x + 1.1, y - 1.5, y - 0.35, *sorted((side * (EDGE - 0.6), side * (LINE + 0.75))))
    m.box(PANEL, x - 1.3, x + 1.3, y - 0.36, y - 0.08, *sorted((side * (EDGE - 0.1), side * (LINE + 0.9))))


def deck_sides(m: Model, deck: Deck) -> None:
    step = 5.0 if m.near else 10.0 if not m.far else 25.0
    for side in (-1, 1):
        # A concrete edge above a dark steel girder.
        strip(m, PANEL, deck, FROM - 6, TO + 6, step, side, EDGE - 0.02, EDGE + 0.32, -0.55, 0.22)
        strip(m, GIRDER, deck, FROM, TO, step, side, EDGE - 1.4, EDGE - 0.15, -2.15, -0.5)
        strip(m, RAIL, deck, 30, 236, step, side, EDGE - 0.24, EDGE - 0.1, 1.42, 1.52)
        if m.far:
            continue
        strip(m, RAIL, deck, 30, 236, step, side, EDGE + 0.02, EDGE + 0.07, 0.3, 1.22)
        every = 2.5 if m.near else 7.5
        for i in range(round((236 - 30) / every) + 1):
            x = 30 + i * every
            y = deck(x)
            m.box(RAIL, x - 0.04, x + 0.04, y + 0.2, y + 1.45, *sorted((side * (EDGE - 0.2), side * (EDGE + 0.12))), skip="b")
        if m.near:
            for i in range(int((TO - FROM) / 3)):
                x = FROM + 1.5 + i * 3
                y = deck(x)
                m.box(DARK, x - 0.05, x + 0.05, y - 2.1, y - 0.55, *sorted((side * (EDGE - 0.16), side * (EDGE - 0.02))), skip="tb")
    # The box under the middle.
    for side in (-1, 1):
        strip(m, GIRDER, deck, FROM, TO, step, side, 0.0, 6.4, -2.6, -1.35)
    if not m.far:
        count = 32 if m.near else 16
        for i in range(count):
            x = FROM + (TO - FROM) * (i + 0.5) / count
            y = deck(x)
            m.box(GIRDER, x - 0.12, x + 0.12, y - 1.95, y - 1.3, -EDGE + 0.6, EDGE - 0.6)


def tablet(m: Model, deck: Deck) -> None:
    """The green plaque from the opening, on the north-west tower. It faces the pavement."""
    if m.far:
        return
    x, z = TOWERS[0], -LINE + WIDE / 2
    y = deck(x) + 1.75
    m.box(PLATE, x - 0.85, x + 0.85, y, y + 0.75, z, z + 0.14, skip="k")
    if m.near:
        m.text(LETTERS, "GEORGE STREET BRIDGE", 0.095, x, y + 0.5, z + 0.14, 0.012)
        m.text(LETTERS, "OPENED 9TH APRIL 1964", 0.07, x, y + 0.32, z + 0.14, 0.012)


def shape(m: Model, deck: Deck) -> None:
    deck_sides(m, deck)
    for i, x in enumerate(TOWERS):
        for side in (-1, 1):
            tower(m, deck, x, side * LINE)
            cables(m, deck, i, side)
        # The beam that joins a pair, below the road.
        y = deck(x)
        m.box(STAIN, x - 1.2, x + 1.2, y - 4.4, y - 2.1, -LINE, LINE)
    tablet(m, deck)


def solid(m: Model, deck: Deck) -> None:
    for i, x in enumerate(TOWERS):
        for side in (-1, 1):
            tower(m, deck, x, side * LINE, solid=True)
            for far in BACK[i]:
                at = x + (far if i else -far)
                m.box("solid", at - 1.8, at + 1.8, deck(at) - 2.4, deck(at) + 1.3, side * LINE - 0.95, side * LINE + 0.95, skip="b")
            for _, reach in STAYS:
                at = x + (-reach if i else reach)
                m.box("solid", at - 1.3, at + 1.3, deck(at) - 1.5, deck(at) - 0.08, *sorted((side * (EDGE + 0.05), side * (LINE + 0.9))))


def build(params: dict) -> None:
    deck = Deck(params["deck"])
    build_levels(lambda m: shape(m, deck), lambda m: solid(m, deck), seed=46)
