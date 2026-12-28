"""What stands round St Woolos: `what` picks the lychgate, a group of graves, the mound with the Chartists' stone, a lookout
over the river, a flight of steps down the hill or a bank of earth that bikes jump from.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from hill import DARK, Model, bench, build_levels, gable_roof, math, rect  # noqa: E402

STONE = "rubble-stone #756657"
SLAB = "bath-stone-weathered #8f897c"
OAK = "painted-metal #38291d"
SLATE = "slate-roof #4b4a4c"
STEP = "concrete-cast #9a9384"


def lychgate(m: Model, _params) -> None:
    """An oak roof on low walls, with arched braces over the way in."""
    for s in (-1, 1):
        a, b = sorted((s * 2.0, s * 2.7))
        m.box(STONE, a, b, -1.2, 1.1, -2.0, 2.0, skip="b")
        m.box(SLAB, a - 0.06, b + 0.06, 1.1, 1.24, -2.06, 2.06)
        x = s * 2.35
        for z in (-1.8, 0, 1.8):
            m.box(OAK, x - 0.13, x + 0.13, 1.2, 3.3, z - 0.13, z + 0.13, skip="b")
        m.box(OAK, x - 0.13, x + 0.13, 3.15, 3.4, -2.2, 2.2)
        a, b = sorted((s * 2.7, s * 7.5))
        m.box(STONE, a, b, -1.2, 1.3, -0.25, 0.25, skip="b")
        m.box(SLAB, a, b, 1.3, 1.42, -0.32, 0.32)
    for z in (-1.8, 1.8):
        m.box(OAK, -2.4, 2.4, 3.3, 3.55, z - 0.12, z + 0.12)
        m.bar(OAK, (0, 3.5, z), (0, 5.3, z), 0.2)
        if not m.far:
            n = 8 if m.near else 4
            arc = [(-2.25 + 4.5 * i / n, 1.9 + 1.4 * math.sin(math.pi * i / n) ** 0.6, z) for i in range(n + 1)]
            m.sweep(OAK, arc, rect(-0.1, 0.1, -0.1, 0.1), up=(0, 0, 1))
            for s in (-1, 1):
                m.bar(OAK, (s * 1.4, 3.5, z), (0, 4.6, z), 0.13)
    with m.at(turn=90):
        gable_roof(m, SLATE, -2.6, 2.6, -2.6, 2.6, 3.35, 5.4, 0.35, None)
    if m.near:
        m.box("light-lantern", -0.13, 0.13, 2.9, 3.25, -0.13, 0.13)


def lychgate_solid(m: Model, _params) -> None:
    for s in (-1, 1):
        m.box("solid", *sorted((s * 2.0, s * 2.7)), -1.2, 3.4, -2.0, 2.0)
        m.box("solid", *sorted((s * 2.7, s * 7.5)), -1.2, 1.42, -0.3, 0.3)
    m.loft("solid", [[(-2.95, 3.2), (2.95, 3.2), (0, 5.6)]] * 2, [-2.9, 2.9])


def plots(params):
    """x, z, kind and lean of each stone in the group."""
    seed = params.get("seed", 1)
    result = []
    for j in range(3):
        for i in range(5):
            k = (i * 7 + j * 11 + seed * 5) % 13
            if k in (3, 8):
                continue
            result.append(((i - 2) * 2.0 + 0.5 * math.sin(k * 2.1), (j - 1) * 2.7 + 0.35 * math.sin(k), k, 3.5 * math.sin(k * 1.7 + seed)))
    return result


def graves(m: Model, params) -> None:
    for x, z, k, lean in plots(params):
        tone = ("#8f897c", "#77736b", "#9a9080", "#6b6a66")[k % 4]
        slot = f"bath-stone-weathered {tone}"
        with m.at(x, 0, z, 2.5 * math.sin(k * 3.1)):
            if k in (1, 6):
                # A table tomb.
                m.box(slot, -0.5, 0.5, -0.4, 0.8, -1.0, 1.0, skip="b")
                m.box(slot, -0.62, 0.62, 0.8, 0.95, -1.12, 1.12)
                m.box(slot, -0.62, 0.62, -0.4, 0.14, -1.12, 1.12, skip="b")
                continue
            if k == 11:
                m.box(slot, -0.45, 0.45, -0.4, 0.3, -0.45, 0.45, skip="b")
                m.box(slot, -0.3, 0.3, 0.3, 0.6, -0.3, 0.3, skip="b")
                m.box(slot, -0.1, 0.1, 0.6, 2.1, -0.09, 0.09, skip="b")
                m.box(slot, -0.42, 0.42, 1.45, 1.65, -0.08, 0.08)
                continue
            w, h = 0.36 + 0.04 * (k % 4), 0.9 + 0.12 * (k % 5)
            n = 5 if m.near else 2
            if m.far:
                head = [(w, h + 0.2), (-w, h + 0.2)]
            elif k % 3 == 0:
                head = [(w * math.cos(math.pi * i / n), h + 0.3 * math.sin(math.pi * i / n)) for i in range(n + 1)]
            elif k % 3 == 1:
                head = [(w, h), (0, h + 0.38), (-w, h)]
            else:
                head = [(w, h), (w * 0.72, h + 0.06), (w * 0.4, h + 0.26), (-w * 0.4, h + 0.26), (-w * 0.72, h + 0.06), (-w, h)]
            outline = [(-w, -0.4), (w, -0.4), *head]
            shift = math.tan(math.radians(lean)) * h
            rings = [[(px, py) for px, py in outline]] * 2
            m.loft(slot, rings, [-0.07 + shift * 0.02, 0.07 + shift * 0.02])


def graves_solid(m: Model, params) -> None:
    for x, z, k, _lean in plots(params):
        if k in (1, 6):
            m.box("solid", x - 0.6, x + 0.6, -0.4, 0.95, z - 1.1, z + 1.1)
        else:
            m.box("solid", x - 0.4, x + 0.4, -0.4, 1.25, z - 0.1, z + 0.1)


def mound(m: Model, _params) -> None:
    """A grassy bank behind a stone wall, with a tomb on top and the slate for the Chartists of 1839 on its nose."""
    n = 12 if m.near else 8 if not m.far else 6
    m.turned("grass", [(3.6, 0.95), (3.0, 1.5), (2.0, 2.0), (0.8, 2.2), (0, 2.2)], n, 0, -2.75)
    m.turned(STONE, [(3.75, -1.0), (3.6, 1.0), (3.3, 1.02)], n, 0, -2.75)
    m.box(SLAB, -0.9, 0.9, 1.9, 2.6, -3.5, -2.0, skip="b")
    m.box(SLAB, -1.05, 1.05, 2.6, 2.76, -3.65, -1.85)
    face = [(-1.0, -1.0, 1.32), (1.0, -1.0, 1.32), (1.0, 1.5, 1.05), (-1.0, 1.5, 1.05)]
    m.add(STONE, [*face, (-1.0, -1.0, 0), (1.0, -1.0, 0), (1.0, 1.7, 0), (-1.0, 1.7, 0)], [(0, 1, 2, 3), (1, 5, 6, 2), (4, 0, 3, 7), (3, 2, 6, 7)])
    slate = "painted-metal #3b4147"
    from mathutils import Matrix

    with m.tilted(Matrix.Translation((0, 0.8, 1.14)) @ Matrix.Rotation(math.radians(-6), 4, "X")):
        m.box(slate, -0.78, 0.78, -0.5, 0.55, -0.02, 0.05, skip="k")
        if m.near:
            pale = "painted-metal #d6d8d6"
            for i, words in enumerate(("ON NOVEMBER 4TH 1839", "MORE THAN TWENTY CHARTISTS", "DIED AT THE WASTEGATE HOTEL.", "TEN WERE BURIED", "IN THIS CHURCHYARD")):
                m.text(pale, words, 0.07, 0, 0.36 - 0.17 * i, 0.05, 0.006)


def mound_solid(m: Model, _params) -> None:
    m.turned("solid", [(3.7, -1.0), (3.6, 1.0), (2.0, 2.0), (0, 2.2)], 8, 0, -2.75)
    m.box("solid", -1.05, 1.05, 1.9, 2.76, -3.65, -1.85)
    m.box("solid", -1.0, 1.0, -1, 1.5, -1, 1.25)


def lookout(m: Model, _params) -> None:
    """A paved bay behind a low wall, with a seat and a board that names what one sees."""
    n = 12 if m.near else 6
    ring = [(4.6 * math.cos(math.pi * i / n), 4.6 * math.sin(math.pi * i / n)) for i in range(n + 1)]
    m.prism("paving-slabs", [*ring, (-4.6, -3.0), (4.6, -3.0)], -2.8, 0.06)
    path = [(4.6, 0.0, -3.0), *((x, 0.0, z) for x, z in ring), (-4.6, 0.0, -3.0)]
    m.sweep(STONE, path, rect(-0.22, 0.22, -2.8, 0.75))
    m.sweep(SLAB, [(x, 0.75, z) for x, _, z in path], rect(-0.3, 0.3, 0, 0.13))
    bench(m, "painted-metal #6e2430", -1.8, 0.06, 0.2)
    bench(m, "painted-metal #6e2430", 1.8, 0.06, 0.2)
    for s in (-1, 1):
        # Posts under the middle of the board, with an arm along its slope.
        a, b = sorted((s * 0.72, s * 0.8))
        m.box(DARK, a, b, 0, 1.15, 3.32, 3.42, skip="b")
        m.bar(DARK, (s * 0.76, 0.97, 3.72), (s * 0.76, 1.31, 3.03), 0.07)
    board = [(-1.0, 1.0, 3.75), (1.0, 1.0, 3.75), (1.0, 1.35, 3.0), (-1.0, 1.35, 3.0)]
    m.add("painted-metal #1d5049", board, [(3, 2, 1, 0), (0, 1, 2, 3)])
    if m.near:
        inner = [(-0.92, 1.045, 3.71), (0.92, 1.045, 3.71), (0.92, 1.36, 3.04), (-0.92, 1.36, 3.04)]
        m.add("painted-metal #cfd3c4", inner, [(3, 0, 1, 2)])
        for i, x in enumerate((-0.65, -0.2, 0.3, 0.7)):
            h = (0.16, 0.05, 0.2, 0.09)[i]
            m.add("painted-metal #39566b", [(x - 0.1, 1.12, 3.56), (x + 0.1, 1.12, 3.56), (x + 0.1, 1.12 + h * 0.47, 3.56 - h), (x - 0.1, 1.12 + h * 0.47, 3.56 - h)], [(0, 1, 2, 3)])


def lookout_solid(m: Model, _params) -> None:
    ring = [(4.6 * math.cos(math.pi * i / 8), 4.6 * math.sin(math.pi * i / 8)) for i in range(9)]
    m.prism("solid", [*ring, (-4.6, -3.0), (4.6, -3.0)], -2.8, 0.06)
    path = [(4.6, -3.0), *ring, (-4.6, -3.0)]
    for (ax, az), (bx, bz) in zip(path, path[1:]):
        m.sweep("solid", [(ax, 0, az), (bx, 0, bz)], rect(-0.25, 0.25, -1, 0.88))
    m.box("solid", -1, 1, 0, 1.2, 3.1, 3.7)


def flights(params):
    """Pieces as (y0, z0, y1, z1): sloping flights and level landings, down towards +z."""
    y, z, result = 0.0, 0.0, []
    if first := params.get("landing"):
        result.append((0.0, 0.0, 0.0, first, 0))
        z = first
    for risers, tread in params["flights"]:
        y1, z1 = y - 0.165 * risers, z + tread * risers
        result += [(y, z, y1, z1, risers), (y1, z1, y1, z1 + 1.8, 0)]
        y, z = y1, z1 + 1.8
    return result


def steps(m: Model, params) -> None:
    half, deep = params.get("width", 3.0) / 2, params.get("deep", 2.2)
    for y0, z0, y1, z1, risers in flights(params):
        if risers and not m.far:
            count = risers if m.near else risers // 2
            for i in range(count):
                a, b = z0 + (z1 - z0) * i / count, z0 + (z1 - z0) * (i + 1) / count
                y = y0 + (y1 - y0) * (i + 1) / count
                m.box(STEP, -half, half, y - (0.4 if m.near else 0.8), y, a - 0.02, b, skip="kb")
        if not risers or m.far:
            ring = [(z0, y0 - deep), (z1, y1 - deep), (z1, y1), (z0, y0)]
            with m.at(turn=-90):
                m.loft(STEP, [ring, ring], [-half, half])
        for s in (-1, 1):
            x = s * (half + 0.15)
            ring = [(z0, y0 - deep), (z1, y1 - deep), (z1, y1 + 0.3), (z0, y0 + 0.3)]
            with m.at(turn=-90):
                m.loft(STONE, [ring, ring], [-x - 0.15, -x + 0.15])
            m.bar("painted-metal #1d5049", (x, y0 + 1.15, z0), (x, y1 + 1.15, z1), 0.06)
            if not m.far:
                m.bar("painted-metal #1d5049", (x, y0 + 0.75, z0), (x, y1 + 0.75, z1), 0.04)
            if not m.far:
                count = max(1, round((z1 - z0) / 1.7))
                for i in range(count):
                    t = i / count
                    m.box("painted-metal #1d5049", x - 0.03, x + 0.03, y0 + (y1 - y0) * t + 0.25, y0 + (y1 - y0) * t + 1.15, z0 + (z1 - z0) * t - 0.03, z0 + (z1 - z0) * t + 0.03, skip="b")


def slope(m: Model, x0, x1, y0, z0, y1, z1, foot) -> None:
    m.add("solid", [(x, y, z) for x in (x0, x1) for y, z in ((y0, z0), (y1, z1), (y1 - foot, z1), (y0 - foot, z0))], [(0, 1, 2, 3), (7, 6, 5, 4), (4, 5, 1, 0), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)])


def steps_solid(m: Model, params) -> None:
    half, deep = params.get("width", 3.0) / 2, params.get("deep", 2.2)
    for y0, z0, y1, z1, _ in flights(params):
        slope(m, -half, half, y0, z0, y1, z1, deep)
        for s in (-1, 1):
            a, b = sorted((s * half, s * (half + 0.3)))
            slope(m, a, b, y0 + 1.1, z0, y1 + 1.1, z1, deep + 1.1)


BANK = [(-7.5, -0.35), (-5.0, 0.12), (-2.5, 0.75), (-0.6, 1.4), (0.5, 1.75), (1.0, 1.75), (2.6, -0.5)]
"""How a jump rises along z."""


def jump(m: Model, _params) -> None:
    half = 2.6
    lanes = 6 if m.near else 2 if not m.far else 1
    across = [-half + 2 * half * i / lanes for i in range(lanes + 1)]
    for (z0, y0), (z1, y1) in zip(BANK, BANK[1:]):
        for i, (a, b) in enumerate(zip(across, across[1:])):
            # Wheels have worn two lines through the turf.
            slot = "painted-metal #5e4a35" if not m.near or i in (1, 2, 3, 4) else "grass"
            m.add(slot, [(a, y0, z0), (a, y1, z1), (b, y1, z1), (b, y0, z0)], [(0, 1, 2, 3)])
        for s in (-1, 1):
            quad = [(s * half, y0, z0), (s * half, y1, z1), (s * (half + 1.5 * max(0, y1)), -1.4, z1), (s * (half + 1.5 * max(0, y0)), -1.4, z0)]
            m.add("grass", quad, [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)])
    z, y = BANK[-1]
    m.add("grass", [(-half, y, z), (half, y, z), (half, -1.4, z), (-half, -1.4, z)], [(3, 2, 1, 0)])


def jump_solid(m: Model, _params) -> None:
    jump(m, _params)


KINDS = {
    "lychgate": (lychgate, lychgate_solid),
    "graves": (graves, graves_solid),
    "mound": (mound, mound_solid),
    "lookout": (lookout, lookout_solid),
    "steps": (steps, steps_solid),
    "jump": (jump, jump_solid),
}


def build(params: dict) -> None:
    shape, solid = KINDS[params["what"]]
    build_levels(lambda m: shape(m, params), lambda m: solid(m, params), seed=449)
