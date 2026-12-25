"""The old houses of Caerleon: rendered cottages, half-timbered inns, a stone priory and the inn on the quay.

`houses` in the parameters stand side by side along x and look along +z. A house's `y` is the height of the pavement at
its door, so that a row can climb a street. Sizes are in docs/reference/north.md. Every business is invented.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from fronts import Opening, chimney, front  # noqa: E402
from parts import Model, arch, build_levels, rect  # noqa: E402
from street import shopfront  # noqa: E402

SLATE = "slate-roof #4b5058"
OLD_SLATE = "slate-roof #5d5c5a"
WHITE = "render #cfcdc4"
RUBBLE = "rubble-stone #5e5350"
PALE = "bath-stone #bfae8c"
DIM = "render #8d877a"
BRICK = "red-brick-old #7d4534"
PRE = "painted-metal "
BLACK = PRE + "#1d2023"
GLOSS = PRE + "#d9d7cf"
GOLD = PRE + "#c09a45"
WOOD = PRE + "#7a5a3a"
LEAF = PRE + "#3f5a2c"
RED = PRE + "#a3252a"
PINK = PRE + "#b8456a"
YELLOW = PRE + "#c9a032"
GREEN = PRE + "#2f4636"
FOOT = 1.6
"""How far walls reach below the pavement."""


def basket(m: Model, x: float, y: float, z: float = 0.42) -> None:
    """Flowers hung from a bracket on a wall at z = 0."""
    if m.far:
        return
    m.box(BLACK, x - 0.015, x + 0.015, y + 0.52, y + 0.55, 0, z + 0.05, skip="k")
    m.turned(WOOD, [(0.06, y - 0.18), (0.2, y)], 6, x, z)
    count = 9 if m.near else 4
    for i in range(count):
        a, r = math.tau * i / count + m.random.uniform(-0.3, 0.3), 0.17 if i % 3 else 0.02
        size = m.random.uniform(0.13, 0.19)
        cx, cy, cz = x + r * math.cos(a), y + 0.02 + (0.1 if i % 3 == 0 else -0.04 * (i % 2)), z + r * math.sin(a)
        m.turned((RED, LEAF, PINK, RED, LEAF, YELLOW)[i % 6], [(0, cy - size * 0.6), (size, cy), (0, cy + size * 0.7)], 5 if m.near else 4, cx, cz)
    if m.near:
        for s in (-1, 1):
            m.bar(BLACK, (x + 0.17 * s, y, z), (x, y + 0.52, z), 0.012)


def door(m: Model, x: float, colour: str, trim: str, kind: str = "plain") -> Opening:
    """A door at the pavement, in a hole of the wall. `kind` is plain, hood or porch."""
    o = Opening(x, 0.12, 0.95, 2.05, glass="none", head="none")
    if m.far:
        m.box(colour, x - 0.45, x + 0.45, 0.1, 2.15, 0, 0.03, skip="kb")
    else:
        m.box(colour, x - 0.48, x + 0.48, 0.12, 2.17, -0.22, -0.13, skip="kb")
        if m.near:
            for y0, y1 in ((0.3, 1.0), (1.15, 1.95)):
                for s in (-1, 1):
                    m.box(colour, x + s * 0.21 - 0.14, x + s * 0.21 + 0.14, y0, y1, -0.13, -0.11, skip="k", chamfer=0.02)
            m.box(GOLD, x + 0.36, x + 0.41, 1.05, 1.1, -0.13, -0.08, skip="k")
            m.box(GOLD, x - 0.12, x + 0.12, 1.05, 1.1, -0.13, -0.115, skip="k")
    m.box("dressed-stone #8f8a80", x - 0.7, x + 0.7, -FOOT, 0.12, -0.2, 0.32, skip="kb")
    if kind == "hood":
        m.loft(SLATE, [rect(x - 0.85, x + 0.85, 2.42, 2.75), rect(x - 0.85, x + 0.85, 2.36, 2.42)], [0.0, 0.6])
        if m.near:
            for s in (-1, 1):
                m.bar(trim, (x + s * 0.72, 2.0, 0.03), (x + s * 0.72, 2.4, 0.45), 0.06)
    elif kind == "porch":
        for s in (-1, 1):
            m.box(trim, x + s * 0.95 - 0.07, x + s * 0.95 + 0.07, 0, 2.3, 1.2, 1.34, skip="b")
        m.box(trim, x - 1.05, x + 1.05, 2.3, 2.5, 0, 1.4, skip="k")
        m.loft(SLATE, [rect(x - 1.15, x + 1.15, 2.5, 3.2), rect(x - 1.15, x + 1.15, 2.5, 2.55)], [0.0, 1.5])
    return o


def hung_sign(m: Model, x: float, y: float, words: list[str], ground: str = BLACK, letters: str = GLOSS) -> None:
    """A board that hangs out over the pavement, with an eagle's gold disc."""
    if m.far:
        return
    m.box(BLACK, x - 0.025, x + 0.025, y + 1.02, y + 1.07, 0, 1.25, skip="k")
    m.box(ground, x - 0.035, x + 0.035, y, y + 0.95, 0.25, 1.1)
    for turn in (-90, 90):
        with m.at(x + math.copysign(0.036, turn), 0, 0.675, turn):
            for i, word in enumerate(words):
                m.text(letters, word, 0.12, 0, y + 0.3 - i * 0.18, 0, 0.012)
            ring = [(0.19 * math.cos(math.tau * i / 12), y + 0.68 + 0.19 * math.sin(math.tau * i / 12)) for i in range(12)]
            m.panel(GOLD, ring, [], 0.012)
            m.panel(ground, [(-0.13, y + 0.75), (0, y + 0.66), (0.13, y + 0.75), (0.05, y + 0.6), (0, y + 0.53), (-0.05, y + 0.6)], [], 0.02)


def timbers(m: Model, x0: float, x1: float, y0: float, y1: float, holes: list[Opening], paint: str, braces: bool) -> None:
    """Dark timbers on a pale wall, between its windows."""
    if m.far:
        for y in (y0, y1 - 0.12):
            m.box(paint, x0, x1, y, y + 0.16, 0, 0.05, skip="kb")
        return
    w = 0.085
    spans = [(o.x - o.width / 2 - 0.12, o.x + o.width / 2 + 0.12, o.y - 0.12, o.y + o.height + 0.12) for o in holes]

    def clear(a: float, b: float, y: float) -> list[tuple[float, float]]:
        pieces = [(a, b)]
        for h0, h1, v0, v1 in spans:
            if v0 < y < v1:
                pieces = [p for a, b in pieces for p in ((a, min(b, h0)), (max(a, h1), b)) if p[1] - p[0] > 0.12]
        return pieces

    middle = (y0 + y1) / 2
    for y in (y0 + w, middle, y1 - w):
        for a, b in clear(x0, x1, y):
            m.box(paint, a, b, y - w, y + w, 0, 0.05, skip="k")
    count = max(2, round((x1 - x0) / 1.0))
    posts = [x0 + w + (x1 - x0 - 2 * w) * i / count for i in range(count + 1)]
    posts = [x for x in posts if all(not h0 - 0.12 < x < h1 + 0.12 for h0, h1, *_ in spans)] + [x for h0, h1, *_ in spans for x in (h0 + 0.02, h1 - 0.02)]
    for x in posts:
        for a, b in ((y0 + 2 * w, middle - w), (middle + w, y1 - 2 * w)):
            m.box(paint, x - w * 0.8, x + w * 0.8, a, b, 0, 0.045, skip="kbt")
    if braces and m.near:
        for s, x in ((1, x0 + 0.15), (-1, x1 - 0.15)):
            m.sweep(paint, [(x + s * 0.95 * math.sin(math.pi / 2 * i / 6), y0 + 0.2 + 1.1 * math.cos(math.pi / 2 * i / 6), 0.02) for i in range(7)], rect(-0.07, 0.07, -0.02, 0.03), up=(0, 0, 1))


def roof(m: Model, slot: str, x0: float, x1: float, back: float, eaves: float, ridge: float, over: float = 0.28) -> None:
    """Slates over a house whose front is at 0 and whose rear is at `back`."""
    mid = back / 2
    drop = over * (ridge - eaves) / -mid
    for s in (-1, 1):
        z = over if s > 0 else back - over
        order = (0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)
        m.add(slot, [(x0, eaves - drop, z), (x1, eaves - drop, z), (x1, ridge, mid), (x0, ridge, mid)], [order])
        if not m.far:
            m.box(BLACK, x0, x1, eaves - drop - 0.16, eaves - drop - 0.02, *sorted((z - s * 0.16, z + s * 0.02)))
    if not m.far:
        m.box("clay-roof #6a5a52", x0, x1, ridge - 0.05, ridge + 0.1, mid - 0.14, mid + 0.14, skip="b")
        for x, side in ((x0, -1), (x1, 1)):
            # The edge of the roof at each gable.
            for s in (-1, 1):
                z = over if s > 0 else back - over
                a, b = (x, eaves - drop - 0.16, z), (x, ridge - 0.14, mid)
                face = [(a[0], a[1], a[2]), (b[0], b[1], b[2]), (b[0], b[1] + 0.14, b[2]), (a[0], a[1] + 0.16, a[2])]
                m.add(slot, face, [(0, 1, 2, 3) if side * s > 0 else (3, 2, 1, 0)])


def gable(m: Model, wall: str, x: float, side: int, back: float, eaves: float, ridge: float) -> None:
    with m.at(x, 0, back / 2, 90 * side):
        half = -back / 2
        m.panel(wall, [(-half, -FOOT), (half, -FOOT), (half, eaves), (0, ridge - 0.04), (-half, eaves)])


def house(m: Model, h: dict) -> None:
    x0, x1, back = h["x"][0], h["x"][1], -h.get("deep", 7.6)
    wide, floors = x1 - x0, h.get("floors", 2)
    eaves = h.get("eaves", 5.1 if floors == 2 else 7.4)
    ridge = eaves + h.get("rise", 2.9)
    wall, trim = h.get("wall", WHITE), PRE + h.get("trim", "#1d2023")
    paint = PRE + h.get("paint", "#d9d7cf")
    style = h.get("style", "cottage")
    dress = PALE if style == "priory" else trim
    slate = h.get("slate", SLATE)
    first = 2.75 if style != "priory" else 2.9
    bays = h.get("bays", 3)
    at = [x0 + wide * (i + 0.5) / bays for i in range(bays)]
    entry = h.get("door", 1)
    size = (0.95, 1.35) if style != "priory" else (1.3, 1.25)
    with m.at(0, h.get("y", 0), h.get("out", 0)):
        shop = h.get("shop")
        openings, upper = [], []
        for i, x in enumerate(at):
            if i in h.get("doors", [entry]):
                openings.append(door(m, x, PRE + h.get("leaf", "#7b2226"), trim, h.get("hood", "hood")))
            elif not (shop and shop[0] <= i <= shop[1]) and not (style == "priory" and i == h.get("oriel")):
                openings.append(Opening(x, 0.95, size[0] + 0.1, size[1], glass="home", lights=3 if style == "priory" else 1, floor=0.1, head="none"))
            for f in range(1, floors):
                if style == "priory" and i == h.get("oriel"):
                    continue
                sill = first + 0.72 + (f - 1) * 2.4
                o = Opening(x, sill, size[0], min(size[1], (eaves if f == floors - 1 else 99) - 0.38 - sill), glass="home", lights=3 if style == "priory" else 2 if style == "timber" else 1, floor=sill - 0.72, head="none")
                openings.append(o)
                upper.append(o)
        front(m, wall, dress, paint, rect(x0, x1, -FOOT, eaves), openings, deep=0.24, surround=0.17 if style == "priory" else 0.09)
        if not m.far or style != "priory":
            ways = [at[i] for i in h.get("doors", [entry])]
            for a, b in zip([x0, *(x + 0.57 for x in ways)], [*(x - 0.57 for x in ways), x1]):
                m.box(dress if style != "priory" else RUBBLE, a, b, -FOOT, 0.32, 0, 0.05, skip="kb")
        if shop:
            a, b = at[shop[0]] - wide / bays / 2 + 0.15, at[shop[1]] + wide / bays / 2 - 0.15
            shopfront(m, a, b, 2.9, PRE + h.get("shop_paint", "#24282b"), PRE + h.get("shop_trim", "#3a3f42"), fascia=0.55, door=h.get("shop_door"), out=0.12)
            if not m.far:
                m.text(GLOSS, h["name"], h.get("name_size", 0.2), (a + b) / 2, 2.49, 0.23, 0.02)
        elif "name" in h and not m.far:
            spot = h.get("name_at", [(x0 + x1) / 2, 2.62])
            m.text(PRE + h.get("letters", "#c09a45"), h["name"], h.get("name_size", 0.26), spot[0], spot[1], 0.02, 0.04)
        if style == "timber":
            timbers(m, x0, x1, first + 0.2, eaves, upper, trim, h.get("braces", False))
        if h.get("baskets"):
            for x in h["baskets"]:
                basket(m, x, 2.42)
        if "sign" in h:
            hung_sign(m, x0 + h["sign"][0], 3.0, h["sign"][1:])
        if h.get("oriel") is not None:
            oriel(m, at[h["oriel"]], eaves)
        # The rear, with a few plain windows.
        with m.at((x0 + x1) / 2, 0, back, 180):
            rear = [Opening((i - (bays - 1) / 2) * wide / bays, first * f + 0.95, 0.9, 1.1, glass="home", floor=first * f, head="none") for i in range(bays) for f in range(2) if (i + f) % 2]
            front(m, wall, dress, paint, rect(-wide / 2, wide / 2, -FOOT, eaves), rear, surround=0.08)
        for x, side in ((x0, -1), (x1, 1)):
            gable(m, wall, x, side, back, eaves, ridge)
        roof(m, slate, x0 - 0.12, x1 + 0.12, back, eaves, ridge)
        for share, pots in h.get("chimneys", [[0.04, 2], [0.96, 2]]):
            cx = x0 + 0.45 + (wide - 0.9) * share
            chimney(m, BRICK if style != "white" else WHITE, "dressed-stone #8f8a80", cx, back / 2, ridge - 0.9, ridge + 1.25, 0.85, 0.6, pots)
        if "painted" in h and not m.far:
            # Words on the right gable.
            with m.at(x1, 0, back / 2, 90):
                for i, words in enumerate(h["painted"]):
                    m.text(BLACK, words, 0.42 if i % 2 == 0 else 0.3, 0, 4.1 - i * 0.62, 0.01, 0.012)
        if h.get("wing"):
            wing(m, *h["wing"], wall, trim, paint, slate, back, style)
        if not m.far:
            m.box(BLACK, x1 - 0.16, x1 - 0.06, 0, eaves, 0, 0.1, skip="kbt")


def wing(m: Model, x0: float, x1: float, out: float, wall: str, trim: str, paint: str, slate: str, back: float, style: str) -> None:
    """A gable that looks at the street in front of the main roof."""
    mid, half, eaves, ridge = (x0 + x1) / 2, (x1 - x0) / 2, 4.9, 4.9 + (x1 - x0) * 0.52
    with m.at(mid, 0, out):
        low, high = Opening(0, 0.95, 1.5, 1.35, glass="home", lights=3, floor=0.1, head="none"), Opening(0, 3.5, 1.3, 1.2, glass="home", lights=3, floor=2.75, head="none")
        front(m, wall, trim, paint, [(-half, -FOOT), (half, -FOOT), (half, eaves), (0, ridge), (-half, eaves)], [low, high], surround=0.09)
        m.box(trim, -half, half, -FOOT, 0.32, 0, 0.05, skip="kb")
        if style == "timber":
            timbers(m, -half, half, 2.95, eaves, [high], trim, False)
            if not m.far:
                for x in (-half * 0.5, 0, half * 0.5):
                    m.box(trim, x - 0.07, x + 0.07, eaves, ridge - abs(x) * 1.04 - 0.1, 0, 0.045, skip="kbt")
        for s in (-1, 1):
            m.bar(trim, (s * (half + 0.2), eaves - 0.25, 0.14), (0, ridge + 0.02, 0.14), 0.08, 0.24)
    for s, x in ((-1, x0), (1, x1)):
        with m.at(x, 0, out / 2, 90 * s):
            m.panel(wall, rect(-out / 2, out / 2, -FOOT, eaves))
        order = (0, 1, 2, 3) if s < 0 else (3, 2, 1, 0)
        m.add(slate, [(mid + s * (half + 0.25), eaves - 0.26, back / 2), (mid + s * (half + 0.25), eaves - 0.26, out + 0.2), (mid, ridge, out + 0.2), (mid, ridge, back / 2)], [order])


def oriel(m: Model, x: float, eaves: float) -> None:
    """The priory's stone porch, with a tall window over a Tudor arch."""
    half, out, top = 1.55, 1.1, eaves + 0.9
    with m.at(x, 0, out):
        way = arch(0, 0, 2.0, 2.45, 0.7, 6 if m.near else 3)
        lights = [Opening(dx, 3.35, 0.68, 1.95, rise=0.3, glass="home", floor=2.6, head="none", bar=0.5) for dx in (-0.86, 0, 0.86)]
        if m.far:
            m.panel(PALE, rect(-half, half, -FOOT, top))
            m.box(BLACK, -0.9, 0.9, 0, 2.3, 0, 0.02, skip="kb")
            m.glass("home", -1.2, 1.2, 3.35, 5.2, 0.03, 2.6)
        else:
            m.panel(PALE, rect(-half, half, -FOOT, top), [way, *(o.outline(4) for o in lights)], 0, -0.3, inside="", rim=False)
            for o in lights:
                m.glass("home", o.x - 0.34, o.x + 0.34, o.y, o.y + o.height, -0.2, 2.6)
                if m.near:
                    for i in range(1, 4):
                        m.box(BLACK, o.x - 0.34 + 0.17 * i - 0.01, o.x - 0.34 + 0.17 * i + 0.01, o.y, o.y + o.height, -0.2, -0.17, skip="kbt")
            m.box(GREEN, -1.0, 1.0, 0, 2.5, -out - 0.1, -out + 0.06, skip="kb")
            m.box("dressed-stone #8f8a80", -1.0, 1.0, -FOOT, 0.1, -out, 0.3, skip="kb")
            m.box(PRE + "#b9c0c4", -0.85, 0.85, 2.58, 2.95, 0, 0.05, skip="k")
            m.text(BLACK, "THE PRIORY", 0.2, 0, 2.67, 0.05, 0.012)
            for y in (3.05, top - 0.75):
                m.box(PALE, -half - 0.08, half + 0.08, y, y + 0.16, 0, 0.12, skip="k")
        m.box(PALE, -half - 0.1, half + 0.1, top, top + 0.16, -out - 1.2, 0.1)
        m.box(PALE, -half, half, eaves - 0.3, top, -out - 1.1, -out, skip="fb")
        m.box(DIM, -1.0, 1.0, 2.5, 2.52, -out, -0.3, skip="tlrfk")
    for s in (-1, 1):
        with m.at(x + s * half, 0, out / 2, 90 * s):
            m.panel(PALE, rect(-out / 2, out / 2, -FOOT, top))
        with m.at(x + s * 1.0, 0, out / 2 - 0.15, -90 * s):
            m.panel(DIM, rect(-out / 2 + 0.15, out / 2 - 0.15, 0, 2.5))


# --- Things that stand beside the houses ---------------------------------------------------------------


def phone_box(m: Model, x: float, y: float, z: float) -> None:
    with m.at(x, y, z):
        red = PRE + "#a81c1f"
        m.box(red, -0.45, 0.45, -0.4, 0.2, -0.45, 0.45, skip="b")
        for turn in (0, 90, 180, 270):
            with m.at(0, 0, 0, turn):
                if m.far:
                    m.box(red, -0.45, 0.45, 0.2, 2.2, 0.4, 0.45, skip="kbt")
                    continue
                m.glass("home", -0.36, 0.36, 0.2, 2.0, 0.4, 0)
                for s in (-1, 1):
                    m.box(red, s * 0.41 - 0.05, s * 0.41 + 0.05, 0.2, 2.02, 0.34, 0.45, skip="b")
                if m.near:
                    for dx in (-0.2, 0.2):
                        m.box(red, dx - 0.012, dx + 0.012, 0.2, 2.0, 0.39, 0.42, skip="kbt")
                    for i in range(1, 8):
                        m.box(red, -0.36, 0.36, 0.2 + i * 0.225 - 0.012, 0.2 + i * 0.225 + 0.012, 0.39, 0.42, skip="klr")
                m.box(red, -0.45, 0.45, 2.0, 2.3, 0.34, 0.47, skip="b")
                m.box(GLOSS, -0.32, 0.32, 2.08, 2.2, 0.47, 0.48, skip="k")
                if m.near:
                    m.text(BLACK, "TELEPHONE", 0.075, 0, 2.105, 0.48, 0.004)
        m.turned(red, [(0.62, 2.3), (0.5, 2.42), (0.25, 2.5), (0, 2.53)], 4 if m.far else 8, 0, 0, 45 if m.far else 22.5)


def post_box(m: Model, x: float, y: float, z: float) -> None:
    red = PRE + "#a81c1f"
    with m.at(x, y, z):
        sides = 6 if m.far else 14
        m.turned(BLACK, [(0.24, -0.3), (0.24, 0.18)], sides)
        m.turned(red, [(0.21, 0.18), (0.21, 1.32), (0.26, 1.36), (0.26, 1.42), (0.18, 1.5), (0, 1.54)], sides)
        if not m.far:
            m.box(BLACK, -0.12, 0.12, 1.2, 1.24, 0.15, 0.222, skip="k")
            m.box(GLOSS, -0.08, 0.08, 0.95, 1.1, 0.15, 0.216, skip="k")


def table(m: Model, x: float, y: float, z: float, turn: float, colour: str = "#2f5a8c") -> None:
    paint = PRE + colour
    with m.at(x, y, z, turn):
        m.box(paint, -0.9, 0.9, 0.72, 0.77, -0.38, 0.38, skip="" if m.near else "b")
        for s in (-1, 1):
            m.box(paint, -0.9, 0.9, 0.43, 0.47, *sorted((s * 0.62, s * 0.87)))
            if m.far:
                continue
            m.box(paint, s * 0.62 - 0.03, s * 0.62 + 0.03, 0.34, 0.42, -0.85, 0.85)
            for t in (-1, 1):
                m.bar(paint, (s * 0.62, 0, t * 0.62), (s * 0.62, 0.72, t * 0.26), 0.07, 0.05)


def ruin(m: Model, x: float, y: float, z: float) -> None:
    """What is left of a round tower of the castle's quay, open at the back and hung with ivy."""
    radius, thick, high, count = 3.3, 0.95, 4.6, 8 if m.far else 18 if not m.near else 40
    rows: list[list[tuple[float, float, float]]] = [[], [], [], []]
    for i in range(count + 1):
        a = math.radians(-40 + 260 * i / count)
        c, s = math.cos(a), math.sin(a)
        # The walls break down towards the opening.
        t = high + (0 if m.far else m.random.uniform(-0.22, 0.2)) - max(0, abs(i / count - 0.5) - 0.33) * 14
        for row, (r, h) in zip(rows, ((radius + 0.12, -FOOT), (radius, t), (radius - thick, t - 0.15), (radius - thick, -FOOT))):
            row.append((c * r, h, s * r))
    n = count + 1
    with m.at(x, y, z):
        points = [p for row in rows for p in row]
        m.add("rubble-stone #7b7267", points, [(k * n + i + 1, k * n + i, (k + 1) * n + i, (k + 1) * n + i + 1) for k in range(3) for i in range(count)])
        m.add("rubble-stone #6b635a", [row[0] for row in rows] + [row[-1] for row in rows], [(3, 2, 1, 0), (4, 5, 6, 7)])
        if m.far:
            return
        for i in range(70 if m.near else 14):
            a = math.radians(70 + m.random.uniform(-30, 30))
            up = m.random.uniform(0, 1) ** 1.3 * 4.0
            size = m.random.uniform(0.2, 0.42) * (1.2 - up / 6)
            m.turned(LEAF if i % 3 else PRE + "#4c6a33", [(0, up - size * 0.7), (size, up), (0, up + size * 0.8)], 6, math.cos(a) * radius, math.sin(a) * radius)
        for i in range(12 if m.near else 5):
            a = math.radians(-20 + 220 * i / 11)
            m.turned(PRE + "#8a7f45" if i % 2 else LEAF, [(0.14, high - 0.3), (0.2, high + 0.1), (0, high + m.random.uniform(0.25, 0.55))], 5, math.cos(a) * (radius - 0.5), math.sin(a) * (radius - 0.5))


def terrace(m: Model, x0: float, x1: float, z0: float, z1: float, y: float, way: float) -> None:
    """A paved terrace on the quay, behind low walls. `way` is the gap at its right end, where people come in."""
    m.box("paving-slabs", x0, x1, y - 3.6, y, z0, z1, skip="b")
    for a, b, c, d in ((x0, x1, z1 - 0.4, z1 + 0.05), (x1 - 0.4, x1 + 0.05, z0 + way, z1 - 0.4), (x0 - 0.05, x0 + 0.4, z0, z1 - 0.4)):
        m.box("rubble-stone #7b7267", a, b, y - 3.6, y + 0.75, c, d, skip="b")
        m.box(PALE, a - 0.04, b + 0.04, y + 0.75, y + 0.85, c - 0.04, d + 0.04)


def village(m: Model, p: dict) -> None:
    for h in p["houses"]:
        house(m, h)
    for x, y, z in p.get("phones", []):
        phone_box(m, x, y, z)
    for x, y, z in p.get("posts", []):
        post_box(m, x, y, z)
    for spec in p.get("terraces", []):
        terrace(m, *spec)
    for spec in p.get("tables", []):
        table(m, *spec)
    for spec in p.get("ruins", []):
        ruin(m, *spec)
    for x, y, z, long in p.get("planters", []):
        if m.far:
            continue
        m.box(GREEN, x - long / 2, x + long / 2, y - 0.2, y + 0.45, z - 0.22, z + 0.22, skip="b")
        for i in range(round(long * (6 if m.near else 2.5))):
            size = m.random.uniform(0.13, 0.2)
            px = x - long / 2 + 0.1 + m.random.random() * (long - 0.2)
            m.turned((RED, LEAF, YELLOW, PINK)[i % 4], [(0, y + 0.38), (size, y + 0.48), (0, y + 0.48 + size)], 5, px, z + m.random.uniform(-0.12, 0.12))


def solid(m: Model, p: dict) -> None:
    for h in p["houses"]:
        x0, x1, back, y, out = h["x"][0], h["x"][1], -h.get("deep", 7.6), h.get("y", 0), h.get("out", 0)
        eaves = h.get("eaves", 5.1 if h.get("floors", 2) == 2 else 7.4)
        with m.at(0, y, out):
            m.box("solid", x0, x1, -FOOT, eaves, back, 0.06, skip="b")
            mid = back / 2
            m.prism("solid", [(x0, back - 0.2), (x1, back - 0.2), (x1, 0.2), (x0, 0.2)], eaves - 0.15, eaves + h.get("rise", 2.9), taper=[(x0, mid - 0.05), (x1, mid - 0.05), (x1, mid + 0.05), (x0, mid + 0.05)])
            wide = (x1 - x0) / h.get("bays", 3)
            for i in h.get("doors", [h.get("door", 1)]):
                x = x0 + wide * (i + 0.5)
                m.box("solid", x - 0.7, x + 0.7, -FOOT, 0.12, 0, 0.32, skip="b")
                if h.get("hood") == "porch":
                    for s in (-1, 1):
                        m.box("solid", x + s * 0.95 - 0.08, x + s * 0.95 + 0.08, 0, 2.4, 1.2, 1.34, skip="b")
            if h.get("wing"):
                a, b, o = h["wing"]
                m.box("solid", a, b, -FOOT, 6.2, 0, o, skip="b")
            if h.get("oriel") is not None:
                x = x0 + wide * (h["oriel"] + 0.5)
                for s in (-1, 1):
                    m.box("solid", *sorted((x + s * 1.0, x + s * 1.55)), -FOOT, 2.6, 0, 1.1, skip="b")
                m.box("solid", x - 1.55, x + 1.55, 2.6, eaves + 1, 0, 1.1)
    for x, y, z in p.get("phones", []):
        m.box("solid", x - 0.46, x + 0.46, y - 0.4, y + 2.5, z - 0.46, z + 0.46, skip="b")
    for x, y, z in p.get("posts", []):
        m.box("solid", x - 0.22, x + 0.22, y - 0.3, y + 1.5, z - 0.22, z + 0.22, skip="b")
    for spec in p.get("terraces", []):
        terrace(m, *spec)
    for x, y, z, turn, *_ in p.get("tables", []):
        with m.at(x, y, z, turn):
            m.box("solid", -0.9, 0.9, 0, 0.77, -0.8, 0.8, skip="b")
    for x, y, z in p.get("ruins", []):
        with m.at(x, y, z):
            for i in range(10):
                a, b = (math.radians(-40 + 26 * k) for k in (i, i + 1))
                m.prism("solid", [(3.35 * math.cos(a), 3.35 * math.sin(a)), (3.35 * math.cos(b), 3.35 * math.sin(b)), (2.35 * math.cos(b), 2.35 * math.sin(b)), (2.35 * math.cos(a), 2.35 * math.sin(a))], -FOOT, 4.4)
    for x, y, z, long in p.get("planters", []):
        m.box("solid", x - long / 2, x + long / 2, y - 0.2, y + 0.6, z - 0.22, z + 0.22, skip="b")


def build(params: dict) -> None:
    build_levels(lambda m: village(m, params), lambda m: solid(m, params), seed=1801)
