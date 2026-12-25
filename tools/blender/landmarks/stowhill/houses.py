"""Old fronts of Stow Hill: `what` picks the white cottages (Nos 95 to 101), the tall cream house (No 103), the blue house
(No 108) or the stucco terrace of Victoria Place. `fall` is how much each house steps down to the next, to the right.

The fronts look towards +z. y 0 is the pavement at the left end.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from hill import DARK, Model, Opening, build_levels, cornice, front, gable_roof, hip_roof, rect, side  # noqa: E402

SLATE = "slate-roof #4c4d50"
SASH = "painted-metal #e6e5df"
STACK = "red-brick-old"
FOOT = -3.5


def sash(x: float, y: float, w: float, h: float, head: str = "none") -> Opening:
    return Opening(x, y, w, h, "home", y - 0.8, bar=0.5, head=head, lights=1)


def panes(m: Model, openings) -> None:
    """The thin bars of a Georgian sash: four panes by three."""
    if not m.near:
        return
    for o in openings:
        for k in (1, 2):
            x = o.x - o.width / 2 + o.width * k / 3
            m.box(SASH, x - 0.015, x + 0.015, o.y, o.y + o.height, -0.21, -0.16, skip="kbt")
        for k in (1, 3):
            y = o.y + o.height * k / 4
            m.box(SASH, o.x - o.width / 2, o.x + o.width / 2, y - 0.015, y + 0.015, -0.21, -0.16, skip="klr")


def door(m: Model, x: float, y: float, colour: str, w: float = 1.0, h: float = 2.2, light: bool = True) -> None:
    m.box(f"painted-metal {colour}", x - w / 2, x + w / 2, y, y + h, 0.0, 0.05, skip="kb")
    if m.far:
        return
    m.frame(SASH, rect(x - w / 2, x + w / 2, y, y + h + (0.4 if light else 0)), 0.1, 0, 0.12, sill=False)
    if light:
        m.glass("home", x - w / 2, x + w / 2, y + h, y + h + 0.4, 0.04, y)
    if m.near:
        for a in (-0.24, 0.24):
            for b0, b1 in ((0.25, 0.9), (1.1, 2.0)):
                m.box(f"painted-metal {colour}", x + a * w - 0.17 * w, x + a * w + 0.17 * w, y + b0, y + b1, 0.05, 0.075, skip="k")
        m.box("painted-metal #b8923a", x + 0.32 * w, x + 0.38 * w, y + 1.0, y + 1.08, 0.05, 0.12, skip="k")
        m.box("bath-stone", x - w / 2 - 0.15, x + w / 2 + 0.15, y - 0.4, y, 0, 0.45, skip="kb")


def chimney(m: Model, x: float, z: float, y: float, top: float, pots: int = 3) -> None:
    m.box(STACK, x - 0.35, x + 0.35, y, top, z - 0.8, z + 0.8, skip="b")
    m.box(STACK, x - 0.43, x + 0.43, top - 0.3, top - 0.08, z - 0.88, z + 0.88)
    if m.near:
        for k in range(pots):
            m.turned("clay-roof", [(0.15, top), (0.11, top + 0.6), (0.13, top + 0.62), (0, top + 0.62)], 7, x, z - 0.5 + k * 1.0 / max(1, pots - 1))


def body(m: Model, wall: str, x0: float, x1: float, back: float, y0: float, top: float) -> None:
    for a, b in (((x1, 0), (x1, back)), ((x1, back), (x0, back)), ((x0, back), (x0, 0))):
        with side(m, a, b) as wide:
            m.panel(wall, rect(-wide / 2, wide / 2, y0, top))


def cottages(m: Model, fall: float) -> None:
    wide, back = 4.9, -7.0
    for i in range(4):
        with m.at(wide * (i - 1.5), -fall * i, 0):
            h, wall = wide / 2, "render #d9d8d1"
            holes = [sash(-1.0, 1.0, 0.95, 1.35), sash(-1.0, 3.4, 0.95, 1.2)] + ([sash(1.2, 3.4, 0.95, 1.2)] if i % 2 else [])
            front(m, wall, "render #c9c8c0", SASH, rect(-h, h, FOOT, 5.3), holes, 0.22, 0)
            panes(m, holes)
            m.box(DARK, -h, h, FOOT, 0.35, 0, 0.05, skip="klrb")
            for o in holes:
                if not m.far:
                    m.box(DARK, o.x - 0.58, o.x + 0.58, o.y - 0.12, o.y, 0, 0.12, skip="k")
            door(m, 1.2, 0.05, "#17191b", light=i % 2 == 0)
            body(m, wall, -h, h, back, FOOT, 5.3)
            gable_roof(m, SLATE, -h, h, back, 0, 5.3, 8.2, 0.08, wall)
            chimney(m, -h + 0.4, back / 2, 6.5, 9.4)
            if m.near:
                m.box(DARK, -h, h, 5.2, 5.32, 0.05, 0.17, skip="k")
                m.box(DARK, h - 0.2, h - 0.12, 0, 5.2, 0, 0.1, skip="kb")


def tall(m: Model, _fall: float) -> None:
    """Three floors of cream stucco with black bands, a bay window of two floors and an arched door."""
    h, back, top = 4.4, -10.5, 10.6
    cream, black = "render #d8cfae", "painted-metal #1d1d1c"
    holes = [sash(2.2, 1.0, 1.0, 1.9), sash(2.2, 4.6, 1.0, 1.8), sash(2.2, 8.0, 1.7, 1.3), sash(-1.9, 8.0, 1.7, 1.3)]
    front(m, cream, cream, SASH, rect(-h, h, FOOT, top), holes, 0.24, 0)
    panes(m, holes[:2])
    for y, high in ((0.0, 0.5), (3.7, 0.24), (7.2, 0.24)):
        m.box(black, -h - 0.02, h + 0.02, y, y + high, 0, 0.08, skip="k")
    # The canted bay.
    plan = [(-3.6, 0), (-2.9, 1.0), (-0.9, 1.0), (-0.2, 0)]
    for a, b in zip(plan, plan[1:]):
        with side(m, a, b) as wide:
            w = wide / 2
            bays = [sash(0, 1.0, wide - 0.5, 2.0), sash(0, 4.6, wide - 0.5, 1.9)]
            front(m, cream, cream, SASH, rect(-w, w, FOOT, 7.2), bays, 0.16, 0)
            for y, high in ((0.0, 0.5), (3.7, 0.24)):
                m.box(black, -w - 0.03, w + 0.03, y, y + high, 0, 0.08, skip="k")
    m.prism("painted-metal #6f7478", plan, 7.2, 7.4)
    door(m, 0.7, 0.35, "#1b1c1c")
    if not m.far:
        for i in range(2):
            m.box("bath-stone", 0.0, 1.4, FOOT, 0.35 - 0.17 * i, 0, 0.4 + 0.3 * i, skip="kb")
    body(m, cream, -h, h, back, FOOT, top)
    hip_roof(m, SLATE, -h, h, back, 0, top, 12.6, 0.55, 0.16, "painted-metal #d4d0c0")
    chimney(m, -h + 0.5, back * 0.5, 10, 13.8, 4)
    chimney(m, h - 0.5, back * 0.5, 10, 13.8, 4)


def blue(m: Model, _fall: float) -> None:
    """Two floors, painted sky blue, with a dark blue bay on each side of the door."""
    h, back, top = 5.6, -9.5, 6.7
    sky, trim = "render #8fb4d9", "painted-metal #24489c"
    holes = [sash(x, 4.2, 1.05, 1.7) for x in (-3.4, 0, 3.4)]
    front(m, sky, "render #c8d6e2", SASH, rect(-h, h, FOOT, top), holes, 0.22, 0.12)
    panes(m, holes)
    m.box("render #d7dbe0", -h, h, 3.4, 3.65, 0, 0.1, skip="k")
    for s in (-3.4, 3.4):
        plan = [(s - 1.35, 0), (s - 0.85, 0.85), (s + 0.85, 0.85), (s + 1.35, 0)]
        for a, b in zip(plan, plan[1:]):
            with side(m, a, b) as wide:
                w = wide / 2
                front(m, trim, trim, trim, rect(-w, w, FOOT, 3.35), [sash(0, 1.0, wide - 0.3, 1.9)], 0.1, 0)
        m.prism(trim, [(x * 1.02 - s * 0.02, z * 1.1) for x, z in plan], 3.35, 3.55, bottom=True)
    door(m, 0, 0.1, "#9ba3a8", 1.05, 2.2)
    if not m.far:
        for x in (-0.85, 0.85):
            m.box("render #d7dbe0", x - 0.14, x + 0.14, 0, 2.95, 0, 0.18, skip="kb")
        m.box("render #d7dbe0", -1.1, 1.1, 2.95, 3.2, 0, 0.32, skip="k")
    body(m, sky, -h, h, back, FOOT, top)
    gable_roof(m, SLATE, -h, h, back, 0, top, 9.4, 0.2, sky)
    for x in (-h + 0.5, h - 0.5):
        chimney(m, x, back / 2, 7.6, 10.9)


def terrace(m: Model, fall: float) -> None:
    """Six stucco houses of 1844: rusticated ground floors, tall first-floor windows with iron balconies, and porches."""
    wide, back, count = 6.4, -10.5, 6
    tones = ("#d9d2bd", "#d6d3c8", "#cfc6ab", "#dbd6c6", "#d2cbb4", "#d8d5cb")
    for i in range(count):
        with m.at(wide * (i - (count - 1) / 2), -fall * i, 0):
            h, wall, top = wide / 2, f"render {tones[i]}", 10.8
            ahead = 0.35 if i in (0, count - 1) else 0.0
            with m.at(0, 0, ahead):
                holes = [sash(-1.35, 1.1, 1.15, 2.0), sash(-1.35, 4.7, 1.15, 2.4), sash(1.45, 4.7, 1.15, 2.4), sash(-1.35, 8.2, 1.1, 1.5), sash(1.45, 8.2, 1.1, 1.5)]
                front(m, wall, "render #c9c3b0", SASH, rect(-h, h, FOOT, top), holes, 0.26, 0.14)
                panes(m, holes)
                if m.near:
                    for k in range(8):
                        y = 0.45 + 0.42 * k
                        for x0, x1 in ((-h, -2.05), (-0.65, 0.75), (2.15, h)):
                            m.box("render #a8a290", x0, x1, y, y + 0.03, 0, 0.008, skip="klr")
                m.box(wall, -h, h, 3.9, 4.12, 0, 0.12, skip="klr")
                cornice(m, wall, -h, h, top - 0.45, 0.45, 0.42, teeth=m.near)
                m.box(wall, -h, h, top, top + 0.75, -0.3, 0.02, skip="b")
                # Porch on two columns, with the step below.
                door(m, 1.45, 0.3, ("#1f3a5c", "#5a1f22", "#24402f", "#1d1e20", "#6b5a2a", "#2b3e56")[i], 1.05, 2.3)
                m.box("bath-stone", 0.55, 2.35, FOOT, 0.3, 0, 1.3, skip="kb")
                m.box("bath-stone", 0.55, 2.35, FOOT, 0.13, 1.3, 1.62, skip="kb")
                m.box(wall, 0.5, 2.4, 3.1, 3.55, 0, 1.35, skip="k")
                for x in (0.72, 2.18):
                    if m.far:
                        m.box(wall, x - 0.11, x + 0.11, 0.3, 3.1, 1.0, 1.22, skip="kbt")
                    else:
                        m.turned(wall, [(0.17, 0.3), (0.17, 0.42), (0.13, 0.5), (0.11, 2.85), (0.18, 2.95), (0.18, 3.1)], 10 if m.near else 6, x, 1.12)
                # Iron along the first floor and round the area.
                if not m.far:
                    for x0, x1, y, z in ((-2.1, -0.6, 4.55, 0.42), (0.7, 2.2, 4.55, 0.42), (-h + 0.1, 0.45, 0.0, 1.5)):
                        high = 0.75 if y else 0.95
                        m.box(DARK, x0, x1, y + high, y + high + 0.05, z - 0.025, z + 0.025)
                        m.box(DARK, x0, x1, y - 0.04, y + 0.03, 0 if y else z - 0.025, z + 0.025)
                        for k in range(round((x1 - x0) / (0.14 if m.near else 0.42)) + 1):
                            x = min(x1, x0 + k * (0.14 if m.near else 0.42))
                            m.box(DARK, x - 0.01, x + 0.01, y, y + high + (0 if y else 0.1), z - 0.01, z + 0.01, skip="bt")
            body(m, wall, -h, h, back, FOOT, top + 0.5)
            gable_roof(m, SLATE, -h, h, back + 0.2, -0.3, top + 0.1, top + 2.3, 0.0, wall)
            chimney(m, -h + 0.3, back / 2, top + 0.5, top + 3.4, 4)
            for end, a, b in ((0, (-h, back), (-h, 0)), (count - 1, (h, 0), (h, back))):
                if i != end or m.far:
                    continue
                # The end of the row looks out too: a stair window and one on each floor.
                with side(m, a, b):
                    for x, y, w, tall in ((-2.6, 4.9, 1.0, 2.0), (-2.6, 8.3, 1.0, 1.5), (2.4, 6.2, 0.9, 2.6), (2.4, 1.2, 0.9, 1.6)):
                        m.glass("home", x - w / 2, x + w / 2, y, y + tall, 0.02, y - 1)
                        m.frame(SASH, rect(x - w / 2, x + w / 2, y, y + tall), 0.09, 0, 0.09)
                        m.box(SASH, x - w / 2, x + w / 2, y + tall / 2 - 0.03, y + tall / 2 + 0.03, 0.02, 0.07, skip="k")
                        m.box(SASH, x - 0.02, x + 0.02, y, y + tall, 0.02, 0.05, skip="k")
                    for y in (3.9, top - 0.45):
                        m.box(wall, back / 2, -back / 2, y, y + 0.22, 0, 0.1, skip="k")


KINDS = {
    # The builder, and the plan that is solid for each house: left, right, back, height and how far each steps down.
    "cottages": (cottages, 4, 4.9, 7.0, 7.0),
    "tall": (tall, 1, 8.8, 10.5, 11.5),
    "blue": (blue, 1, 11.2, 9.5, 8.0),
    "terrace": (terrace, 6, 6.4, 10.5, 12.0),
}


def build(params: dict) -> None:
    make, count, wide, deep, high = KINDS[params["what"]]
    fall = params.get("fall", 0.0)

    def solid(m: Model) -> None:
        for i in range(count):
            x = wide * (i - (count - 1) / 2)
            y = -fall * i
            m.box("solid", x - wide / 2, x + wide / 2, y + FOOT, y + high, -deep, 0.05)
            if make is terrace:
                ahead = 0.35 if i in (0, count - 1) else 0.0
                m.box("solid", x + 0.55, x + 2.35, y + FOOT, y + 0.3, 0, 1.3 + ahead)
                m.box("solid", x + 0.55, x + 2.35, y + FOOT, y + 0.13, 1.3, 1.62 + ahead)
                for dx in (0.72, 2.18):
                    m.box("solid", x + dx - 0.12, x + dx + 0.12, y, y + 3.1, 1.0 + ahead, 1.24 + ahead)
                m.box("solid", x - wide / 2 + 0.1, x + 0.45, y, y + 1.0, 1.47 + ahead, 1.53 + ahead)
        if make is tall:
            m.prism("solid", [(-3.6, 0), (-2.9, 1.0), (-0.9, 1.0), (-0.2, 0)], FOOT, 7.3)
        if make is blue:
            for s in (-3.4, 3.4):
                m.prism("solid", [(s - 1.35, 0), (s - 0.85, 0.85), (s + 0.85, 0.85), (s + 1.35, 0)], FOOT, 3.5)

    build_levels(lambda m: make(m, fall), solid, seed=448)


