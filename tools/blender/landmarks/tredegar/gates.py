"""Gates, lodges and the horse's monument in the grounds of Tredegar House. `params["place"]` says which:

- `edney`: the screen of 1714 to 1718 between the courts: gilded ironwork over the way in, with railings at both sides.
- `piers`: two brick piers with urns, for the gates of the walled gardens.
- `lodge`: one of the small lodges at the end of the avenue.
- `briggs`: the obelisk for Sir Briggs, who carried his master into the Charge of the Light Brigade and out again.
- `parterre`: beds of coloured sand, brick dust, coal dust and shells before the orangery.

The gates' leaves are props, so that a car can knock them down. The front looks towards +z and y 0 is the ground.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from manor import BRICK, CREAM, GOLD, IRON, SLATE, STONE, Model, Opening, build_levels, chimney, front, hipped, math, quoins, rect, side, solid_box, urn  # noqa: E402

FOOT = -1.8
WAY = 1.9
"""Half the width of an opening."""


def pier(m: Model, x: float, high: float, half: float = 0.45, slot: str = BRICK, top: float = 1.1) -> None:
    m.box(slot, x - half, x + half, FOOT, high, -half, half, skip="b")
    m.box(STONE, x - half - 0.07, x + half + 0.07, FOOT, 0.35, -half - 0.07, half + 0.07, skip="b")
    m.box(STONE, x - half - 0.12, x + half + 0.12, high, high + 0.16, -half - 0.12, half + 0.12)
    if not m.far:
        m.box(STONE, x - half - 0.05, x + half + 0.05, high - 0.5, high - 0.4, -half - 0.05, half + 0.05)
        m.box(STONE, x - half + 0.08, x + half - 0.08, high + 0.16, high + 0.34, -half + 0.08, half - 0.08, skip="b")
    urn(m, STONE, x, high + 0.3, 0, top)


def ring(m: Model, slot: str, x: float, y: float, r: float, thick: float, z: float = 0.0, start: float = 0.0, sweep: float = 1.0) -> None:
    n = 12 if m.near else 7
    m.rod(slot, [(x + r * math.cos(math.tau * (start + sweep * i / n)), y + r * math.sin(math.tau * (start + sweep * i / n)), z) for i in range(n + 1)], thick, 4, up=(0, 0, 1))


def scroll(m: Model, slot: str, x: float, y: float, r: float, s: int, thick: float = 0.016) -> None:
    n = 14 if m.near else 7
    m.rod(slot, [(x + s * r * (1 - 0.8 * i / n) * math.cos(9 * i / n), y + r * (1 - 0.8 * i / n) * math.sin(9 * i / n), 0) for i in range(n + 1)], thick, 4, up=(0, 0, 1))


def edney(m: Model) -> None:
    ends = 9.2
    for s in (-1, 1):
        pier(m, s * (WAY + 0.5), 4.1, 0.5, STONE, 1.35)
        pier(m, s * ends, 3.3, 0.42, BRICK, 1.0)
        a, b = sorted((s * (WAY + 1.0), s * (ends - 0.42)))
        m.box(BRICK, a, b, FOOT, 0.7, -0.2, 0.2, skip="blr")
        m.box(STONE, a, b, 0.7, 0.84, -0.26, 0.26, skip="lr")
        for y in (0.95, 2.35):
            m.box(IRON, a, b, y, y + 0.05, -0.025, 0.025, skip="lr")
        count = 34 if m.near else 14 if not m.far else 6
        for i in range(count + 1):
            x = a + (b - a) * i / count
            wide = 0.012 if m.near else 0.018 if not m.far else 0.05
            m.box(IRON, x - wide, x + wide, 0.84, 2.62, -0.012, 0.012, skip="tb")
            if m.near:
                m.turned(GOLD, [(0.012, 2.62), (0.032, 2.67), (0, 2.8)], 4, x, 0)
        if not m.far:
            for i in range(3):
                x = a + (b - a) * (i + 0.5) / 3
                # Panels with scrolls, gold leaves and a small crest.
                ring(m, GOLD, x, 1.65, 0.42, 0.02)
                ring(m, IRON, x, 1.65, 0.56, 0.02)
                for t in (-1, 1):
                    scroll(m, IRON, x + t * 0.3, 2.95, 0.26, t)
                    if m.near:
                        scroll(m, GOLD, x + t * 0.62, 2.72, 0.15, -t, 0.014)
                m.box(GOLD, x - 0.05, x + 0.05, 3.1, 3.42, -0.03, 0.03, chamfer=0.03)
    # The overthrow, high enough for a van.
    for y in (3.35, 3.55):
        m.box(IRON, -WAY - 0.05, WAY + 0.05, y, y + 0.06, -0.04, 0.04)
    n = 16 if m.near else 8
    arc = [(-WAY + 2 * WAY * i / n, 3.6 + 1.5 * math.sin(math.pi * i / n) ** 1.4, 0) for i in range(n + 1)]
    m.rod(IRON, arc, 0.035, 5, up=(0, 0, 1))
    if m.far:
        m.box(GOLD, -0.3, 0.3, 4.0, 5.0, -0.04, 0.04)
        return
    for s in (-1, 1):
        for x, y, r in ((0.55, 4.45, 0.34), (1.1, 4.12, 0.3), (1.52, 3.88, 0.18)):
            scroll(m, GOLD if r > 0.32 else IRON, s * x, y, r, s, 0.022)
        if m.near:
            for x, y in ((0.85, 3.86), (0.3, 3.86), (1.3, 4.45)):
                ring(m, GOLD, s * x, y, 0.13, 0.014)
        m.box(GOLD, *sorted((s * 0.32, s * 0.5)), 4.9, 5.1, -0.03, 0.03, chamfer=0.02)
    # The arms in the middle, under a crest.
    m.loft(GOLD, [[(0, 3.7), (0.24, 3.95), (0.26, 4.45), (-0.26, 4.45), (-0.24, 3.95)]] * 2, [-0.05, 0.05])
    m.loft("painted-metal #2f5a45", [[(0, 3.78), (0.18, 3.98), (0.2, 4.38), (-0.2, 4.38), (-0.18, 3.98)]] * 2, [-0.065, 0.065])
    m.turned(GOLD, [(0.05, 5.05), (0.16, 5.2), (0.05, 5.35), (0.1, 5.5), (0, 5.75)], 8 if m.near else 5)


def edney_solid(m: Model) -> None:
    for s in (-1, 1):
        solid_box(m, s * (WAY + 0.5) - 0.5, s * (WAY + 0.5) + 0.5, FOOT, 4.2, -0.5, 0.5)
        a, b = sorted((s * (WAY + 1.0), s * 9.62))
        solid_box(m, a, b, FOOT, 2.7, -0.15, 0.15)
    m.box("solid", -WAY, WAY, 3.35, 4.6, -0.05, 0.05)


def piers(m: Model) -> None:
    for s in (-1, 1):
        pier(m, s * (WAY + 0.5), 3.4, 0.48, BRICK, 1.15)


def piers_solid(m: Model) -> None:
    for s in (-1, 1):
        solid_box(m, s * (WAY + 0.5) - 0.48, s * (WAY + 0.5) + 0.48, FOOT, 3.6, -0.48, 0.48)


def lodge(m: Model) -> None:
    half, deep, top = 3.1, 6.2, 3.7
    corners = [(-half, 0), (half, 0), (half, -deep), (-half, -deep)]
    for k in range(4):
        with side(m, corners[k], corners[(k + 1) % 4]) as long:
            h = long / 2
            opening = Opening(0, 0.15 if k == 0 else 1.0, 1.1 if k == 0 else 1.4, 2.5 if k == 0 else 1.8, "home", 0.1, lights=1 if k == 0 else 2, bar=0.62, head="pediment")
            front(m, BRICK, STONE, CREAM, rect(-h, h, FOOT, top), [opening], 0.2, 0.18)
            m.box(STONE, -h - 0.08, h + 0.08, FOOT, 0.4, -0.1, 0.08, skip="kb") if k else None
            if not m.far:
                quoins(m, STONE, -h, 0.4, top, 1)
                quoins(m, STONE, h, 0.4, top, -1)
    m.box(CREAM, -half - 0.35, half + 0.35, top, top + 0.25, -deep - 0.35, 0.35)
    hipped(m, SLATE, -half, half, -deep, 0, top + 0.25, 6.6, 0.4)
    chimney(m, BRICK, STONE, 0, -deep / 2, 5.6, 8.0, 1.0, 0.8, 2)


def lodge_solid(m: Model) -> None:
    solid_box(m, -3.1, 3.1, FOOT, 5.0, -6.2, 0)


def briggs(m: Model) -> None:
    for i, (half, y0, y1) in enumerate(((1.5, FOOT, 0.2), (1.15, 0.2, 0.42), (0.8, 0.42, 1.75), (0.95, 1.75, 1.92))):
        m.box(STONE, -half, half, y0, y1, -half, half, skip="b", chamfer=0.03 if i else 0)
    m.prism(STONE, [(-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5)], 1.92, 4.6, taper=[(-0.3, -0.3), (0.3, -0.3), (0.3, 0.3), (-0.3, 0.3)], top=False)
    m.add(STONE, [(-0.3, 4.6, 0.3), (0.3, 4.6, 0.3), (0.3, 4.6, -0.3), (-0.3, 4.6, -0.3), (0, 5.0, 0)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)])
    if not m.far:
        m.box("painted-metal #6d6656", -0.62, 0.62, 0.62, 1.55, 0.8, 0.83, skip="k")
        for i, words in enumerate(("SIR BRIGGS", "BALACLAVA", "25 OCT 1854")):
            m.text(STONE, words, 0.13, 0, 1.3 - i * 0.24, 0.83, 0.015)


def briggs_solid(m: Model) -> None:
    solid_box(m, -1.5, 1.5, FOOT, 0.2, -1.5, 1.5)
    solid_box(m, -0.95, 0.95, FOOT, 1.9, -0.95, 0.95)
    solid_box(m, -0.45, 0.45, FOOT, 4.8, -0.45, 0.45)


COAL, DUST, LIME, SAND, SHELL = ("render #3b3835", "render #84503f", "render #a39a84", "render #a6804f", "render #b9b09a")


def disc(m: Model, slot: str, x: float, z: float, r0: float, r1: float, y: float, start: float = 0.0, sweep: float = 1.0) -> None:
    """A flat ring, or a part of one."""
    n = max(3, round((28 if m.near else 14 if not m.far else 8) * sweep))
    angle = lambda i: math.tau * (start + sweep * i / n)  # noqa: E731
    points = [(x + r * math.cos(angle(i)), y, z - r * math.sin(angle(i))) for i in range(n + 1) for r in (r0, r1)]
    m.add(slot, points, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n)])


def flat(m: Model, slot: str, x0: float, x1: float, z0: float, z1: float, y: float) -> None:
    m.add(slot, [(x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0)], [(0, 1, 2, 3)])


def parterre(m: Model) -> None:
    """Two square beds that mirror each other, with a path of shells between them."""
    y = 0.16
    for s in (-1, 1):
        with m.at(0, 0, s * 8.2, mirror=s < 0):
            m.box(LIME, -15.4, 15.4, -0.6, y, -6.6, 6.6, skip="b")
            flat(m, COAL, -14.9, 14.9, -6.1, 6.1, y + 0.012)
            for x in (-7.5, 7.5):
                flat(m, LIME, x - 7.0, x + 7.0, -5.7, 5.7, y + 0.024)
                for t in (-1, 1):
                    flat(m, DUST, x - 6.6, x + 6.6, *sorted((t * 5.35, t * 4.75)), y + 0.036)
                disc(m, SAND, x, 0, 0, 4.4, y + 0.036)
                disc(m, COAL, x, 0, 3.5, 3.95, y + 0.048)
                disc(m, DUST, x, 0, 1.3, 2.2, y + 0.048)
                disc(m, SHELL, x, 0, 0, 0.8, y + 0.048)
                if m.far:
                    continue
                for k in range(8):
                    # Leaves that swirl round the middle.
                    a = k / 8
                    cx, cz = x + 2.9 * math.cos(math.tau * a), 2.9 * math.sin(math.tau * a)
                    disc(m, SHELL if k % 2 else COAL, cx, cz, 0.22, 0.5, y + 0.06, a, 0.62)
                for tx in (-1, 1):
                    for tz in (-1, 1):
                        disc(m, COAL, x + tx * 5.2, tz * 3.4, 0.55, 0.95, y + 0.036, 0.1, 0.8)
                        disc(m, SAND, x + tx * 5.2, tz * 3.4, 0, 0.32, y + 0.036)
    m.box(SHELL, -15.4, 15.4, -0.6, y - 0.05, -1.6, 1.6, skip="b")


def parterre_solid(m: Model) -> None:
    # Its edge is a slope, so that wheels roll over it.
    m.prism("solid", [(-16.2, -15.6), (16.2, -15.6), (16.2, 15.6), (-16.2, 15.6)], -0.6, 0.16, taper=[(-15.4, -14.8), (15.4, -14.8), (15.4, 14.8), (-15.4, 14.8)])


def build(params: dict) -> None:
    shape, solid = {
        "edney": (edney, edney_solid), "piers": (piers, piers_solid), "lodge": (lodge, lodge_solid), "briggs": (briggs, briggs_solid), "parterre": (parterre, parterre_solid),
    }[params["place"]]
    build_levels(shape, solid, seed=52)
