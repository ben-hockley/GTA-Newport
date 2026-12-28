"""The business park at Cleppa Park, beside the motorway. `params["place"]` says which:

- `inmos`: the microchip factory of 1982. Its roof hangs on rods from masts along a spine, so that nothing stands on the floors below.
- `office`: brick and blue glass of about 1990, under a hipped roof.
- `sign`: the board at the way in.

The front looks towards +z and y 0 is the ground.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from manor import Model, Opening, build_levels, front, hipped, light, math, rect, side, solid_box, spread  # noqa: E402

FOOT = -1.8
STEEL = "painted-metal #1f4f9a"
WHITE = "painted-metal #d3d6d5"
PANEL = "steel-cladding #b9bfc1"
GREY = "painted-metal #6d7478"
DARK = "painted-metal #26292c"

BAYS = 8
BAY = 11.2
HALF = BAYS * BAY / 2
SPINE = 3.6
REACH = 28.0
ROOF = 4.8
MAST = 15.5


def lattice(m: Model, x: float, z0: float, z1: float, y0: float, y1: float) -> None:
    """A flat truss that runs front to back over the roof."""
    for y in (y0, y1):
        m.bar(STEEL, (x, y, z0), (x, y, z1), 0.14 if not m.far else 0.2, caps=False)
    if m.far:
        return
    count = 8 if m.near else 5
    for i in range(count):
        a, b = z0 + (z1 - z0) * i / count, z0 + (z1 - z0) * (i + 1) / count
        m.bar(STEEL, (x, y0, a), (x, y1, (a + b) / 2), 0.07, caps=False)
        m.bar(STEEL, (x, y1, (a + b) / 2), (x, y0, b), 0.07, caps=False)


def inmos(m: Model) -> None:
    for s in (-1, 1):
        # A wing of clean rooms or offices at each side, behind panels that could be swapped for glass.
        with m.at(0, 0, 0, 0 if s > 0 else 180):
            with m.at(0, 0, REACH):
                for i, x in enumerate(spread(BAYS, 2 * HALF)):
                    a, b = x - BAY / 2, x + BAY / 2
                    glazed = (i % 4 != 3) if s > 0 else (i % 3 == 0)
                    if glazed:
                        m.box(PANEL, a, b, FOOT, 0.55, -0.2, 0, skip="kblr")
                        m.box(PANEL, a, b, 4.0, ROOF, -0.2, 0, skip="kblr")
                        m.glass("office", a, b, 0.55, 4.0, -0.06, 0.0)
                        if not m.far:
                            for k in range(8):
                                x1 = a + BAY * k / 7
                                m.box(WHITE, x1 - 0.04, x1 + 0.04, 0.55, 4.0, -0.06, 0.03, skip="kbt")
                            m.box(WHITE, a, b, 2.25, 2.32, -0.06, 0.03, skip="klr")
                    else:
                        m.panel(PANEL, rect(a, b, FOOT, ROOF))
                        if m.near:
                            for k in range(8):
                                x1 = a + BAY * k / 7
                                m.box(GREY, x1 - 0.02, x1 + 0.02, 0.0, ROOF, 0, 0.02, skip="kbt")
                        if s < 0 and not m.far:
                            m.box("roller-shutter #8d9294", x - 1.9, x + 1.9, 0.05, 3.6, 0, 0.06, skip="kb")
                    if not m.far:
                        m.box(STEEL, a - 0.12, a + 0.12, FOOT, ROOF + 0.4, 0.25, 0.49, skip="b")
                if not m.far:
                    m.box(STEEL, HALF - 0.12, HALF + 0.12, FOOT, ROOF + 0.4, 0.25, 0.49, skip="b")
            for a, b in (((HALF, REACH), (HALF, SPINE)), ((-HALF, SPINE), (-HALF, REACH))):
                with side(m, a, b) as long:
                    m.panel(PANEL, rect(-long / 2, long / 2, FOOT, ROOF))
                    light(m, "office", rect(-9, 9, 1.2, 3.4), WHITE, -0.05, 0.0, bars=[i / 12 for i in range(1, 12)])
            m.box(WHITE, -HALF - 0.15, HALF + 0.15, ROOF, ROOF + 0.3, SPINE - 0.5, REACH + 0.15, skip="b")
            m.add("roofing-felt #77797b", [(-HALF, ROOF + 0.31, REACH), (HALF, ROOF + 0.31, REACH), (HALF, ROOF + 0.31, SPINE), (-HALF, ROOF + 0.31, SPINE)], [(0, 1, 2, 3)])
            for i in range(BAYS + 1):
                x = -HALF + i * BAY
                lattice(m, x, SPINE - 0.4, REACH + 0.5, ROOF + 0.5, ROOF + 1.9)
                # The rods from the mast: to the middle of the truss and to its end.
                for z in (REACH * 0.5, REACH * 0.86):
                    m.bar(STEEL, (x, MAST - 0.6, SPINE - 1.0), (x, ROOF + 1.9, z), 0.09 if not m.far else 0.16, caps=False)
            if not m.far:
                for z in (REACH * 0.5, REACH * 0.86):
                    m.bar(STEEL, (-HALF, ROOF + 1.9, z), (HALF, ROOF + 1.9, z), 0.1, caps=False)
    # The spine: a street inside, with the plant for the clean air on its roof.
    for s in (-1, 1):
        with m.at(s * (HALF + 3.2), 0, 0, 90 * s):
            m.panel(PANEL, rect(-SPINE, SPINE, FOOT, 5.6), [], 0)
            light(m, "office", rect(-SPINE + 0.2, SPINE - 0.2, 0.1, 5.2), STEEL, -0.05, 0.0, bars=(0.2, 0.4, 0.6, 0.8), rails=(0.48,))
            m.box(STEEL, -SPINE - 0.6, SPINE + 0.6, 5.6, 5.95, -3.5, 1.4)
            m.box(WHITE, -2.4, 2.4, 2.7, 2.9, 0, 2.6, skip="k")
        for t in (-1, 1):
            a, b = (s * HALF, t * SPINE), (s * (HALF + 3.2), t * SPINE)
            with side(m, *((a, b) if s * t > 0 else (b, a))) as long:
                m.panel(PANEL, rect(-long / 2, long / 2, FOOT, 5.6))
    m.box(PANEL, -HALF, HALF, ROOF, 6.6, -SPINE, SPINE, skip="b")
    for i in range(BAYS + 1):
        x = -HALF + i * BAY
        # Each mast is a tower of four posts.
        for z in (-SPINE + 0.5, SPINE - 0.5):
            for dx in (-0.6, 0.6) if not m.far else (0.0,):
                m.box(STEEL, x + dx - 0.13, x + dx + 0.13, ROOF, MAST, z - 0.13, z + 0.13, skip="b")
        for y in (8.2, 11.4, 14.6) if not m.far else (14.6,):
            m.box(STEEL, x - 0.7, x + 0.7, y, y + 0.16, -SPINE + 0.4, SPINE - 0.4)
        if not m.far:
            for y0, y1 in ((8.3, 11.4), (11.5, 14.6)):
                for d in (-1, 1):
                    m.bar(STEEL, (x, y0, d * (SPINE - 0.5)), (x, y1, -d * (SPINE - 0.5)), 0.07, caps=False)
    for i in range(BAYS):
        x = -HALF + (i + 0.5) * BAY
        high = (1.9, 2.6, 2.2, 2.9)[i % 4]
        m.box(PANEL, x - 3.6, x + 3.0, 8.35, 8.35 + high, -2.2, 2.2, chamfer=0.1)
        if m.far:
            continue
        for z in (-1.3, 1.3):
            m.turned(WHITE, [(0.62, 8.35 + high), (0.62, 9.3 + high), (0.75, 9.4 + high), (0.75, 9.55 + high), (0, 9.5 + high)], 12 if m.near else 6, x - 1.6, z)
        with m.at(x + 1.4, 0, 0):
            m.box(GREY, -0.5, 0.5, 6.6, 8.4, -0.5, 0.5, skip="tb")
    for z in (-2.9, 2.9):
        path = [(-HALF, 7.4, z), (HALF, 7.4, z)]
        m.rod(WHITE, path, 0.42, 10 if m.near else 5)


def inmos_solid(m: Model) -> None:
    solid_box(m, -HALF, HALF, FOOT, ROOF + 0.3, -REACH, REACH)
    solid_box(m, -HALF - 3.2, HALF + 3.2, FOOT, 6.6, -SPINE, SPINE)
    for s in (-1, 1):
        for i in range(BAYS + 1):
            solid_box(m, -HALF + i * BAY - 0.14, -HALF + i * BAY + 0.14, FOOT, ROOF, *sorted((s * REACH, s * (REACH + 0.5))))


BRICK = "red-brick-modern #915c49"
BUFF = "yellow-brick #a89270"


def office(m: Model) -> None:
    half, deep, top = 17.0, 14.0, 7.2
    for z, turn in ((0.0, 0), (-deep, 180)):
        with m.at(0, 0, z, turn):
            for s in (-1, 1):
                with m.at(s * (half + 4.2) / 2):
                    h = (half - 4.2) / 2
                    front(m, BRICK, BUFF, STEEL, rect(-h, h, FOOT, top), [Opening(x, y, 2.3, 1.7, "office", y - 0.9, lights=2, bar=None, head="none") for x in spread(4, 2 * h) for y in (1.0, 4.4)], 0.2, 0)
                    for y in (0.55, 3.35, 6.6):
                        m.box(BUFF, -h, h, y, y + 0.28, -0.1, 0.05, skip="k")
            # Blue glass that bows out in the middle.
            n = 8 if m.near else 4
            curve = [(-4.2 + 8.4 * i / n, 2.6 * math.sin(math.pi * i / n) ** 0.7) for i in range(n + 1)]
            for a, b in zip(curve, curve[1:]):
                with side(m, a, b) as long:
                    m.panel(DARK, rect(-long / 2, long / 2, FOOT, 0.2))
                    m.glass("office", -long / 2, long / 2, 0.2, 8.4, 0, 0.1)
                    if not m.far:
                        m.box(STEEL, -long / 2 - 0.05, -long / 2 + 0.05, 0.2, 8.4, -0.05, 0.08, skip="kb")
                        for y in (2.5, 3.5, 5.9):
                            m.box(STEEL, -long / 2, long / 2, y, y + 0.1, -0.05, 0.06, skip="klr")
            m.prism(STEEL, [*((x, z + 0.15) for x, z in curve), (4.2, -3), (-4.2, -3)], 8.4, 8.8, bottom=True)
            m.box(WHITE, -1.7, 1.7, 2.6, 2.78, 2.0, 4.2)
            for x in (-1.55, 1.55):
                m.box(WHITE, x - 0.05, x + 0.05, FOOT, 2.6, 4.0, 4.1, skip="tb")
    for a, b in (((half, 0), (half, -deep)), ((-half, -deep), (-half, 0))):
        with side(m, a, b) as long:
            front(m, BRICK, BUFF, STEEL, rect(-long / 2, long / 2, FOOT, top), [Opening(x, y, 2.3, 1.7, "office", y - 0.9, lights=2, bar=None, head="none") for x in (-3.6, 3.6) for y in (1.0, 4.4)], 0.2, 0)
            m.box(BUFF, -long / 2, long / 2, 3.35, 3.63, -0.1, 0.05, skip="k")
    m.box(WHITE, -half - 0.7, half + 0.7, top, top + 0.25, -deep - 0.7, 0.7)
    hipped(m, "slate-roof #4c5560", -half, half, -deep, 0, top + 0.25, 11.6, 0.7)


def office_solid(m: Model) -> None:
    solid_box(m, -17, 17, FOOT, 9.0, -14, 0)
    for z0, z1 in ((0, 2.4), (-16.4, -14)):
        solid_box(m, -3.2, 3.2, FOOT, 8.6, z0, z1)


def sign(m: Model) -> None:
    m.box("rubble-stone", -3.2, 3.2, FOOT, 0.7, -0.4, 0.4, skip="b")
    m.box(STEEL, -3.0, 3.0, 0.7, 2.5, -0.12, 0.12)
    m.box(WHITE, -3.0, -2.7, 0.7, 3.4, -0.16, 0.16)
    if m.far:
        return
    for turn in (0, 180):
        with m.at(0, 0, 0, turn):
            shift = 0.15 if turn == 0 else -0.15
            m.text("light-sign", "PARC CLEPPA PARK", 0.4, shift, 1.75, 0.12, 0.03)
            m.text("light-sign", "Business park  Parc busnes", 0.2, shift, 1.25, 0.12, 0.02)
            m.text("light-sign", "Units 1 to 9  Unedau 1 i 9", 0.15, shift, 0.92, 0.12, 0.02)


def sign_solid(m: Model) -> None:
    solid_box(m, -3.2, 3.2, FOOT, 2.5, -0.35, 0.35)


def build(params: dict) -> None:
    shape, solid = {"inmos": (inmos, inmos_solid), "office": (office, office_solid), "sign": (sign, sign_solid)}[params["place"]]
    build_levels(shape, solid, seed=54)
