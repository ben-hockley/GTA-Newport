"""Newport Market: the Dock Street front with its tower (1889) and the iron and glass hall behind it.

y 0 is the floor and z 0 the Dock Street front, which looks towards +z. Behind it the hall runs back to the
doors on the High Street side at z = -46.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from fronts import Opening, chimney, front, quoins, window  # noqa: E402
from parts import Model, arch, build_levels, rect  # noqa: E402
from stair_solid import solid_steps  # noqa: E402

STONE = "rubble-stone #8d6656"
PALE = "bath-stone #bfb196"
BRICK = "red-brick #7d4b3b"
WHITE = "painted-metal #d5d3c8"
CREAM = "painted-metal #d8cfb2"
BLUE = "painted-metal #1f3a7d"
LEAD = "painted-metal #666c70"
SLATE = "slate-roof"
DARK = "painted-metal #23272b"
GREEN = "painted-metal #1f4a38"
RED = "painted-metal #93261f"
FLOOR = "paving-slabs"
TILES = "painted-metal #c9c4b4"
CLEAR = "glass-clear"
SIGN = "light-sign"

HALF = 15.0
RANGE = 8.0
"""Depth of the building on Dock Street."""
END = -46.0
TOWER = 3.5
DOOR, DOOR_HIGH, DOOR_RISE = 4.4, 4.7, 2.0
GROUND, FIRST, SECOND, EAVES, ATTIC = 0.0, 4.5, 7.9, 10.9, 12.5

NAVE = 10.0
SPRING, RISE = 8.4, 5.4
RADIUS = (NAVE**2 + RISE**2) / (2 * RISE)
MIDDLE = SPRING + RISE - RADIUS
LEAN = math.asin(NAVE / RADIUS)
BAY = (abs(END) - RANGE - 1.0) / 8
GALLERY = 4.2
STAIR_X0, STAIR_X1 = 8.1, 9.7


def bay(i: float) -> float:
    return -RANGE - 0.5 - i * BAY


def on_barrel(t: float, out: float = 0) -> tuple[float, float]:
    """A point on the roof's curve. t is -1 at the left springing and 1 at the right."""
    a = LEAN * t
    return ((RADIUS + out) * math.sin(a), MIDDLE + (RADIUS + out) * math.cos(a))


# --- Dock Street ----------------------------------------------------------------------------------------


def wing(m: Model) -> None:
    """The right half of the front between the tower and the pavilion, then the pavilion."""
    pavilion = 10.9
    shops, upper = [], []
    for i in range(3):
        x = TOWER + 1.27 + i * 2.44
        shops.append(Opening(x, 0.7, 1.75, 2.75, "shop", 0, lights=2, bar=0.72, head="none"))
        upper += [Opening(x, 5.4, 1.5, 1.95, "office", FIRST, lights=2, bar=0.62, head="hood"), Opening(x, 8.55, 1.5, 1.6, "office", SECOND, lights=2, bar=0.6, head="none")]
    front(m, STONE, PALE, WHITE, rect(TOWER, pavilion, GROUND, EAVES), shops + upper)
    with m.at(0, 0, 0.35):
        x = (pavilion + HALF) / 2
        front(m, STONE, PALE, WHITE, rect(pavilion, HALF, GROUND, EAVES), [Opening(x, 0.7, 2.3, 2.75, "shop", 0, lights=3, bar=0.72, head="none"), Opening(x, 5.4, 2.2, 1.95, "office", FIRST, lights=3, bar=0.62, head="pediment"), Opening(x, 8.55, 1.9, 1.6, "office", SECOND, lights=3, bar=0.6, head="none")])
        quoins(m, PALE, pavilion, 0, EAVES, 1)
        quoins(m, PALE, HALF, 0, EAVES, -1)
    m.box(STONE, pavilion, HALF, 0, EAVES, -0.3, 0.35, skip="fkbtr")
    for y, high, out in ((0, 0.55, 0.12), (3.75, 0.4, 0.16), (7.75, 0.2, 0.1), (EAVES - 0.35, 0.4, 0.24)):
        m.box(PALE, TOWER, pavilion, y, y + high, -0.1, out, skip="kb" if y == 0 else "k")
        m.box(PALE, pavilion - 0.06, HALF + 0.08, y, y + high, -0.1, out + 0.35, skip="kb" if y == 0 else "k")
    # The white attic with its row of windows, and the slates above.
    m.box(WHITE, TOWER, pavilion, EAVES, ATTIC, -0.9, -0.35, skip="kblr")
    count = 9
    for i in range(count):
        x = TOWER + 0.35 + i * 0.76
        m.glass("office", x, x + 0.62, EAVES + 0.45, ATTIC - 0.2, -0.33, EAVES - 0.3)
        if m.near:
            m.box(WHITE, x - 0.09, x - 0.05, EAVES, ATTIC, -0.35, -0.26, skip="kbt")
    ridge = 15.4
    m.add(SLATE, [(TOWER, ATTIC, -0.1), (pavilion, ATTIC, -0.1), (pavilion, ridge, -RANGE / 2), (TOWER, ridge, -RANGE / 2), (TOWER, EAVES - 0.4, -RANGE - 0.1), (pavilion, EAVES - 0.4, -RANGE - 0.1)], [(0, 1, 2, 3), (5, 4, 3, 2)])
    m.box(LEAD, TOWER, pavilion, ATTIC - 0.1, ATTIC + 0.08, -0.4, 0.0, skip="klr")
    if m.near:
        m.box(LEAD, TOWER, pavilion, ridge - 0.05, ridge + 0.1, -RANGE / 2 - 0.12, -RANGE / 2 + 0.12, skip="blr")
    # The pavilion's steep roof with a stone dormer.
    top = 17.6
    foot = [(pavilion - 0.1, 0.55), (HALF + 0.15, 0.55), (HALF + 0.15, -RANGE), (pavilion - 0.1, -RANGE)]
    crown = [(pavilion + 1.0, -1.1), (HALF - 0.9, -1.1), (HALF - 0.9, -RANGE + 1.6), (pavilion + 1.0, -RANGE + 1.6)]
    m.prism(SLATE, foot, EAVES, top, taper=crown)
    m.box(LEAD, pavilion + 0.9, HALF - 0.8, top - 0.05, top + 0.16, -RANGE + 1.5, -1.0, skip="b", chamfer=0.05)
    if not m.far:
        x = (pavilion + HALF) / 2
        with m.at(0, 0, 0.42):
            m.panel(PALE, [(x - 0.85, EAVES), (x + 0.85, EAVES), (x + 0.85, 13.0), (x, 14.3), (x - 0.85, 13.0)], [rect(x - 0.45, x + 0.45, EAVES + 0.55, 12.7)], 0, -1.7, inside="")
            m.glass("office", x - 0.45, x + 0.45, EAVES + 0.55, 12.7, -0.16, EAVES)
        for px in (pavilion + 1.0, HALF - 0.9):
            m.turned(LEAD, [(0.1, top + 0.1), (0.04, top + 0.5), (0.12, top + 0.65), (0, top + 1.2)], 6, px, -1.1)
    for x, z in ((TOWER + 2.5, -RANGE / 2), (pavilion - 1.6, -RANGE / 2), (HALF - 0.6, -RANGE + 1.0)):
        chimney(m, BRICK, PALE, x, z, 13.4 if x < pavilion else EAVES, 18.6, 1.5, 0.75, 4)
    # Between the shops.
    if m.near:
        for i in range(4):
            x = TOWER + 0.05 + i * 2.44
            m.box(PALE, max(TOWER, x - 0.14), min(pavilion, x + 0.14), 0.55, 3.75, -0.02, 0.1, skip="kbt")


def tower(m: Model) -> None:
    t, deep = TOWER, 7.0
    top = 25.0
    way = arch(0, 0, DOOR, DOOR_HIGH, DOOR_RISE, 10 if m.near else 5)
    fronts = [Opening(x, 5.75, 1.15, 1.7, "office", FIRST, head="hood") for x in (-1.45, 1.45)] + [Opening(x, 8.6, 1.15, 1.7, "office", SECOND, head="none") for x in (-1.45, 1.45)]
    fronts += [Opening(x, 12.6, 1.05, 2.0, "store", 12, bar=0.5, head="hood") for x in (-1.3, 1.3)]
    fronts += [Opening(x, 18.6, 1.0, 3.6, "store", 18, rise=0.5, bar=0.55, head="key") for x in (-1.2, 1.2)]
    with m.at(0, 0, 0.6):
        if m.far:
            m.panel(STONE, rect(-t, t, 0, top), [way])
            for o in fronts:
                m.glass(o.glass, o.x - o.width / 2, o.x + o.width / 2, o.y, o.y + o.height, 0.03, o.floor)
        else:
            m.panel(STONE, rect(-t, t, 0, top), [way, *(o.outline() for o in fronts)], 0, -0.24, reveal=PALE, inside="", rim=False)
            for o in fronts:
                window(m, PALE, WHITE, o, 0.24, 0.16, 6 if m.near else 3)
            m.frame(PALE, way, 0.45, -0.02, 0.1, sill=False)
            if m.near:
                m.frame(PALE, arch(0, 0, DOOR + 0.9, DOOR_HIGH + 0.45, DOOR_RISE + 0.45, 10), 0.14, 0, 0.18, sill=False)
        for side in (-1, 1):
            quoins(m, PALE, side * t, 0, top, -side)
        if not m.far:
            m.box(BLUE, -2.75, 2.75, DOOR_HIGH + 0.38, DOOR_HIGH + 1.06, 0.1, 0.2, skip="k")
            m.text(SIGN, "NEWPORT MARKET", 0.42, 0, DOOR_HIGH + 0.51, 0.2, 0.04)
    # The tower stands a little forward of the wings.
    for side in (-1, 1):
        x0, x1 = sorted((side * t, side * (t - 0.3)))
        m.box(STONE, x0, x1, 0, 9.0, -0.2, 0.6, skip="fkbt")
    # The other three sides, above the roofs around them.
    for turn, x, z, width in ((90, t, 0.6 - deep / 2, deep), (-90, -t, 0.6 - deep / 2, deep), (180, 0, 0.6 - deep, 2 * t)):
        with m.at(x, 0, z, turn):
            holes = [Opening(px, 18.6, 1.0, 3.6, "store", 18, rise=0.5, bar=0.55, head="key") for px in (-1.2, 1.2)]
            front(m, STONE, PALE, WHITE, rect(-width / 2, width / 2, 9.0, top), holes)
            for side in (-1, 1):
                quoins(m, PALE, side * width / 2, 11, top, -side)
    for y, high, out in ((3.75 + 1.5, 0.25, 0.14), (11.2, 0.3, 0.16), (17.4, 0.4, 0.2), (top - 1.6, 0.25, 0.14), (top - 0.3, 0.5, 0.34)):
        m.box(PALE, -t - out, t + out, y, y + high, 0.6 - deep - out, 0.6 + out, skip="b" if y > 11 else "bk", chamfer=0.04)
    # Corner blocks, then the lead roof.
    for x in (-1, 1):
        for z in (0.6 - 0.55, 0.6 - deep + 0.55):
            m.box(STONE, x * (t - 0.5) - 0.62, x * (t - 0.5) + 0.62, top, top + 2.2, z - 0.62, z + 0.62, skip="b")
            m.box(PALE, x * (t - 0.5) - 0.74, x * (t - 0.5) + 0.74, top + 2.2, top + 2.5, z - 0.74, z + 0.74, chamfer=0.06)
    mid = 0.6 - deep / 2
    square = lambda r: [(-r, mid + r), (r, mid + r), (r, mid - r), (-r, mid - r)]  # noqa: E731
    m.prism(LEAD, square(2.95), top + 0.1, top + 4.4, taper=square(2.0))
    m.prism(LEAD, square(2.12), top + 4.4, top + 4.75)
    m.prism(LEAD, square(1.95), top + 4.75, top + 8.2, taper=square(1.25))
    m.prism(WHITE, square(1.36), top + 8.2, top + 8.45)
    m.prism(DARK if m.near else WHITE, square(0.95), top + 8.45, top + 9.75, top=False)
    if m.near:
        for i in range(5):
            m.prism(WHITE, square(1.2 - 0.0 * i), top + 8.5 + i * 0.26, top + 8.62 + i * 0.26, bottom=True, taper=square(1.02))
    m.prism(LEAD, square(1.6), top + 9.75, top + 10.3, taper=square(1.15), bottom=True)
    m.prism(LEAD, square(1.15), top + 10.3, top + 12.9, taper=square(0.06))
    m.rod(WHITE, [(0, top + 12.7, mid), (0, top + 17.2, mid)], 0.05, 6 if m.near else 4, up=(0, 0, 1))
    if m.far:
        return
    for turn in (0, 90, 180, 270):
        with m.at(0, 0, mid, turn):
            # A window low down, round lights over it and a small gable above.
            m.panel(PALE, [(-0.8, top + 0.4), (0.8, top + 0.4), (0.8, top + 2.3), (0, top + 3.6), (-0.8, top + 2.3)], [rect(-0.5, 0.5, top + 0.7, top + 2.1)], 2.98, 1.9, inside="")
            m.glass("store", -0.5, 0.5, top + 0.7, top + 2.1, 2.84, top)
            m.panel(LEAD, [(-0.5, top + 5.0), (0.5, top + 5.0), (0.5, top + 6.1), (0, top + 7.1), (-0.5, top + 6.1)], [rect(-0.25, 0.25, top + 5.25, top + 6.0)], 2.0, 1.3, inside="")
            m.glass("store", -0.25, 0.25, top + 5.25, top + 6.0, 1.9, top + 5)
            if m.near:
                for x in (-1.35, -0.45, 0.45, 1.35):
                    with m.tilted(m_turn(x * 0.95, top + 4.57, 2.12)):
                        m.turned(WHITE, [(0.24, 0), (0.24, 0.06), (0.16, 0.06), (0.16, 0.02), (0, 0.02)], 12)


def m_turn(x: float, y: float, z: float):
    """Lays something turned on its side, facing the viewer."""
    from mathutils import Matrix

    return Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(90), 4, "X")


def passage(m: Model) -> None:
    """Under the tower, from Dock Street to the hall."""
    half = DOOR / 2
    way = arch(0, 0, DOOR, DOOR_HIGH, DOOR_RISE, 10 if m.near else 5)
    points = way[1:] + way[:1]
    n = len(points)
    ring = [(x, y, z) for z in (0.4, -RANGE) for x, y in points]
    m.add(TILES, ring, [(i, i + 1, i + 1 + n, i + n) for i in range(n - 1)])
    m.box(BLUE, -half, -half + 0.05, 0.0, 1.2, -RANGE, 0.36, skip="lkb")
    m.box(BLUE, half - 0.05, half, 0.0, 1.2, -RANGE, 0.36, skip="rkb")
    if m.near:
        for z in (-1.6, -5.4):
            m.box("light-tube", -0.7, 0.7, DOOR_HIGH - 0.35, DOOR_HIGH - 0.27, z - 0.08, z + 0.08)


# --- The hall -------------------------------------------------------------------------------------------


def shell(m: Model) -> None:
    length = (END + 0.4, -RANGE)
    steps = 4 if m.near else 2 if not m.far else 1
    # Lead and boards, with glass along the top and low on both sides.
    for t0, t1, clear in ((-1, -0.9, False), (-0.9, -0.5, True), (-0.5, -0.17, False), (-0.17, 0.17, True), (0.17, 0.5, False), (0.5, 0.9, True), (0.9, 1, False)):
        way = [t0 + (t1 - t0) * i / steps for i in range(steps + 1)]
        outer, inner = [on_barrel(t, 0.12) for t in way], [on_barrel(t) for t in way]
        n = steps + 1
        rows = lambda line: [(x, y, z) for z in length for x, y in line]  # noqa: E731
        up = [(i, i + n, i + n + 1, i + 1) for i in range(steps)]
        if m.far:
            m.add(LEAD if not clear else "glass-roof", rows(outer), up)
            continue
        m.add(CLEAR if clear else LEAD, rows(outer), up)
        if not clear:
            m.add(CREAM, rows(inner), [f[::-1] for f in up])
        elif m.near:
            # Glazing bars.
            count = 72 if t0 < -0.5 or t0 > 0.4 else 48
            for i in range(count + 1):
                z = length[0] + (length[1] - length[0]) * i / count
                a, b = on_barrel(t0, 0.13), on_barrel(t1, 0.13)
                c = on_barrel((t0 + t1) / 2, 0.13)
                m.sweep(WHITE, [(a[0], a[1], z), (c[0], c[1], z), (b[0], b[1], z)], [(-0.025, -0.05), (0.025, -0.05), (0.025, 0.03), (-0.025, 0.03)], up=(0, 1, 0), caps=False)
    for side in (-1, 1):
        with m.at(mirror=side < 0):
            aisle(m)


def aisle(m: Model) -> None:
    """The right-hand side: outer wall, gallery and its roof."""
    z0, z1 = END, -RANGE
    low, wall_top = SPRING - 1.6, 6.5
    with m.at(HALF, 0, (z0 + z1) / 2, 90):
        half = (z1 - z0) / 2
        openings = [Opening(-half + 0.5 + BAY * (i + 0.5) + 0.25, 4.7, 2.6, 1.25, "store", GALLERY, rise=0, lights=3, bar=None, head="none") for i in range(8)]
        front(m, BRICK, PALE, WHITE, rect(-half, half, 0, wall_top), openings, surround=0.12)
        m.box(PALE, -half, half, 3.9, 4.1, -0.05, 0.08, skip="k")
        m.box(PALE, -half, half, wall_top - 0.2, wall_top + 0.1, -0.3, 0.18, skip="")
        if not m.far:
            for i in range(6):
                x = -half + 0.5 + BAY * i
                m.box(BRICK, max(-half, x - 0.35), min(half, x + 0.35), 0, wall_top - 0.2, 0, 0.22, skip="kbt")
    if not m.far:
        m.box(CREAM, HALF - 0.3, HALF - 0.28, 0, wall_top, z0, z1, skip="rtbfk")
    # The lean-to roof, slates outside and boards inside.
    a, b = (HALF + 0.2, wall_top + 0.1), (NAVE - 0.1, SPRING - 0.1)
    m.add(SLATE, [(a[0], a[1], z1), (a[0], a[1], z0), (b[0], b[1], z0), (b[0], b[1], z1)], [(0, 1, 2, 3)])
    m.box(LEAD, NAVE - 0.25, NAVE + 0.15, SPRING - 0.25, SPRING + 0.2, z0 + 0.4, z1, skip="fk")
    if m.far:
        return
    m.add(CREAM, [(a[0], a[1] - 0.12, z1), (a[0], a[1] - 0.12, z0), (b[0], b[1] - 0.12, z0), (b[0], b[1] - 0.12, z1)], [(3, 2, 1, 0)])
    # Shops under the gallery.
    x = NAVE + 0.6
    names = SHOPS_RIGHT if m._frames[-1].determinant() > 0 else SHOPS_LEFT
    for i in range(8):
        zz = bay(i)
        colour, name = names[i]
        with m.at(x, 0, zz - BAY / 2, -90):
            w = BAY / 2 - 0.12
            m.box(colour, -w, w, 0, 0.75, -0.1, 0, skip="kb")
            m.glass("shop", -w, w, 0.75, 2.5, -0.05, 0)
            m.box(colour, -w, w, 2.5, 3.2, -0.1, 0.12, skip="k")
            m.box(TILES, -w - 0.12, w + 0.12, 3.2, GALLERY - 0.3, -0.1, 0.0, skip="k")
            for s in (-1, 1):
                m.box(CREAM, *sorted((s * w, s * (w + 0.12))), 0, 3.2, -0.1, 0.05, skip="kb")
            if m.near:
                for px in (-w / 3, w / 3):
                    m.box(colour, px - 0.04, px + 0.04, 0.75, 2.5, -0.06, 0.0, skip="kbt")
        if m.near:
            # Lettering is never mirrored.
            sign(m, name, x, zz - BAY / 2)
    # The gallery's floor and its railing.
    m.box(BLUE, NAVE - 0.35, HALF - 0.3, GALLERY - 0.3, GALLERY, z0 + 0.4, z1, skip="tfkr")
    m.box("painted-metal #56636f", NAVE - 0.35, HALF - 0.3, GALLERY - 0.01, GALLERY, z0 + 0.4, z1, skip="bfklr")
    m.box(BLUE, NAVE - 0.42, NAVE - 0.3, GALLERY - 0.42, GALLERY + 0.06, z0 + 0.4, z1, skip="fk")
    railing(m, [(NAVE - 0.36, GALLERY, z0 + 0.45), (NAVE - 0.36, GALLERY, STAIR_END - 1.5)])
    railing(m, [(NAVE - 0.36, GALLERY, STAIR_END), (NAVE - 0.36, GALLERY, z1 - 0.05)])
    stairs(m)


STAIR_START = -12.0
STAIR_END = -20.4
STAIR_STEPS = 24
STAIR_OPEN = 0.68
"""The part of the stairs with room above them for a railing on the side of the shops."""
"""Along z. The stairs climb away from Dock Street and land on a small platform beside the gallery."""

SHOPS_RIGHT = [(RED, "SGLODION"), (GREEN, "GWENT VEG"), (BLUE, "USK FISH"), (RED, "BARA BRITH"), (GREEN, "BUTTONS"), ("painted-metal #6a4a86", "TWICE READ"), (BLUE, "KEYS CUT"), (RED, "CAFFI CLOC")]
SHOPS_LEFT = [(GREEN, "PETAL"), (BLUE, "TICK TOCK"), ("painted-metal #b0762a", "THE CHEESE"), (RED, "MEAT & SONS"), (BLUE, "WOOL"), (GREEN, "PET CORNER"), (RED, "RECORDS"), ("painted-metal #6a4a86", "SWEETS")]


def sign(m: Model, words: str, x: float, z: float) -> None:
    frame = m._frames[-1]
    mirrored = frame.determinant() < 0
    m._frames.append(m._frames[0])
    with m.at((-x if mirrored else x) , 0, z, 90 if mirrored else -90):
        m.text(SIGN, words, 0.34, 0, 2.68, 0.125, 0.02)
    m._frames.pop()


def railing(m: Model, path) -> None:
    for up, r in ((1.08, 0.035), (0.14, 0.022)):
        m.rod(CREAM, [(x, y + up, z) for x, y, z in path], r, 5 if m.near else 3, up=(0, 1, 0) if path[0][2] != path[-1][2] else (0, 1, 0))
    for a, b in zip(path, path[1:]):
        length = math.dist(a, b)
        posts = max(1, round(length / 1.6))
        for i in range(posts + 1):
            p = [a[k] + (b[k] - a[k]) * i / posts for k in range(3)]
            m.bar(CREAM, (p[0], p[1], p[2]), (p[0], p[1] + 1.08, p[2]), 0.05, caps=False)
        if m.near:
            bars = round(length / 0.2)
            for i in range(bars):
                p = [a[k] + (b[k] - a[k]) * (i + 0.5) / bars for k in range(3)]
                m.sweep(CREAM, [(p[0], p[1] + 0.14, p[2]), (p[0], p[1] + 1.06, p[2])], [(-0.012, -0.01), (0.014, 0), (-0.012, 0.01)], up=(0, 0, 1), caps=False)


def stairs(m: Model) -> None:
    x0, x1 = STAIR_X0, STAIR_X1
    rise, go = GALLERY / STAIR_STEPS, (STAIR_END - STAIR_START) / STAIR_STEPS
    for i in range(STAIR_STEPS):
        if m.near:
            z = STAIR_START + i * go
            m.box("concrete-cast", x0, x1, max(0, i * rise - 0.05), (i + 1) * rise, z + go, z, skip="kb")
    if not m.near:
        m.add("concrete-cast", [(x0, 0, STAIR_START), (x1, 0, STAIR_START), (x1, GALLERY, STAIR_END), (x0, GALLERY, STAIR_END)], [(0, 1, 2, 3)])
    line = lambda x, y: [(x, y, STAIR_START), (x, GALLERY + y, STAIR_END)]  # noqa: E731
    for x in (x0, x1):
        m.sweep(BLUE, line(x, -0.1), [(-0.04, -0.22), (0.04, -0.22), (0.04, 0.24), (-0.04, 0.24)])
    m.box(BLUE, x0, x1 + 0.05, GALLERY - 0.3, GALLERY, STAIR_END - 1.5, STAIR_END, chamfer=0.02)
    railing(m, line(x0, 0.05))
    railing(m, [(x1, 0.05, STAIR_START), (x1, GALLERY * STAIR_OPEN + 0.05, STAIR_START + (STAIR_END - STAIR_START) * STAIR_OPEN)])
    railing(m, [(x0, GALLERY, STAIR_END), (x0, GALLERY, STAIR_END - 1.5)])
    railing(m, [(x0, GALLERY, STAIR_END - 1.5), (x1, GALLERY, STAIR_END - 1.5)])


def frames(m: Model) -> None:
    """Blue columns and lattice arches."""
    if m.far:
        return
    cells = 20
    for k in range(6):
        z = bay(k) - (0.25 if k == 0 else -0.25 if k == 8 else 0)
        for side in (-1, 1):
            m.box(BLUE, side * NAVE - 0.17, side * NAVE + 0.17, 0, SPRING, z - 0.17, z + 0.17, skip="bt", chamfer=0.03)
            m.box(BLUE, side * NAVE - 0.28, side * NAVE + 0.28, 0, 0.4, z - 0.28, z + 0.28, skip="b")
            m.box(BLUE, side * NAVE - 0.3, side * NAVE + 0.3, SPRING - 0.35, SPRING, z - 0.3, z + 0.3)
        way = [-1 + 2 * i / cells for i in range(cells + 1)]
        for out in ((-0.06, -0.72) if m.near else (-0.3,)):
            line = [(*on_barrel(t, out), z) for t in (way if m.near else way[::2])]
            m.sweep(BLUE, line, [(-0.13, -0.05), (0.13, -0.05), (0.13, 0.05), (-0.13, 0.05)], caps=False)
        if m.near:
            for i in range(cells):
                a, b = (on_barrel(way[i + j], o) for j, o in ((0, -0.72), (1, -0.08)))
                c, d = (on_barrel(way[i + j], o) for j, o in ((0, -0.08), (1, -0.72)))
                p, q = ((a, b) if i % 2 else (c, d))
                m.bar(BLUE, (*p, z), (*q, z), 0.07, 0.05, caps=False)
    for t in (-0.5, 0.5, -0.17, 0.17):
        x, y = on_barrel(t, -0.12)
        m.box(BLUE, x - 0.07, x + 0.07, y - 0.12, y + 0.05, END + 0.4, -RANGE, skip="fk")


COLOURS = ("#2f49b8", "#7a3fb0", "#c23f86", "#d8a63a", "#3f9cc4", "#5a57c8")


def end_wall(m: Model) -> None:
    """Towards High Street: three doorways and a great window of coloured glass over them."""
    n = 18 if m.near else 10
    gable = [(-HALF, 0), (HALF, 0), (HALF, 6.6), (NAVE, SPRING + 0.3)] + [on_barrel(1 - 2 * i / n, 0.5) for i in range(n + 1)] + [(-NAVE, SPRING + 0.3), (-HALF, 6.6)]
    fan = [(-8.2, 5.4), (8.2, 5.4)] + [(8.2 * math.cos(math.pi * i / n), 7.4 + 5.0 * math.sin(math.pi * i / n)) for i in range(n + 1)]
    doors = [arch(x, 0, 3.0, 3.6, 0.9, 5) for x in (-5.2, 0, 5.2)]
    with m.at(0, 0, END, 180):
        m.panel(BRICK, gable, [fan, *doors], 0, -0.4, reveal=PALE, inside=CREAM)
        if not m.far:
            for hole in (*doors, fan):
                m.frame(PALE, hole, 0.22, -0.02, 0.08, sill=hole is fan)
            m.text(SIGN, "NEWPORT MARKET · MARCHNAD CASNEWYDD", 0.42, 0, 4.42, 0.02, 0.05)
        # Panes in rays, like a rising sun.
        rays, rings = (14, 4) if m.near else (10, 2)
        z = -0.2
        inner = 1.3
        edge = lambda a: ray_length(a)  # noqa: E731
        for i in range(rays):
            a0, a1 = math.pi * i / rays, math.pi * (i + 1) / rays
            for k in range(rings):
                f0, f1 = k / rings, (k + 1) / rings
                corner = lambda a, f: ((inner + (edge(a) - inner) * f) * math.cos(a), 5.4 + (inner + (edge(a) - inner) * f) * math.sin(a), z)  # noqa: E731, B023
                colour = COLOURS[(i * 2 + k * 3 + (i * k) % 2) % len(COLOURS)]
                m.add(f"glass-stained {colour}", [corner(a0, f0), corner(a0, f1), corner(a1, f1), corner(a1, f0)], [(0, 1, 2, 3)])
            if not m.far and i:
                r = edge(a0) + 0.1
                m.bar(BLUE, (inner * math.cos(a0), 5.4 + inner * math.sin(a0), z), (r * math.cos(a0), 5.4 + r * math.sin(a0), z), 0.09, 0.12, caps=False)
        half = [(inner * math.cos(math.pi * i / rays), 5.4 + inner * math.sin(math.pi * i / rays), z) for i in range(rays + 1)]
        m.add("glass-stained #d8a63a", half, [tuple(range(rays + 1))])
        if m.near:
            for f in (0.25, 0.5, 0.75):
                m.rod(BLUE, [((inner + (edge(a) - inner) * f) * math.cos(a), 5.4 + (inner + (edge(a) - inner) * f) * math.sin(a), z) for a in (math.pi * i / rays for i in range(rays + 1))], 0.035, 4, up=(0, 0, 1))
    # Over the Dock Street building.
    with m.at(0, 0, -RANGE - 0.05, 180):
        m.panel(CREAM, [(-HALF + 0.3, 0), (HALF - 0.3, 0), (HALF - 0.3, 6.5), (NAVE, SPRING)] + [on_barrel(1 - 2 * i / n) for i in range(1, n)] + [(-NAVE, SPRING), (-HALF + 0.3, 6.5)], [arch(0, 0, DOOR, DOOR_HIGH, DOOR_RISE, 10 if m.near else 5)])
    if not m.far:
        with m.at(0, 0, -RANGE - 0.05, 180):
            m.frame(BLUE, arch(0, 0, DOOR, DOOR_HIGH, DOOR_RISE, 10 if m.near else 5), 0.3, 0, 0.1, sill=False)
            with m.tilted(m_turn(0, 7.6, 0)):
                m.turned(BLUE, [(0.95, 0), (0.95, 0.16), (0.82, 0.16)], 24)
                m.turned("light-tube", [(0.82, 0.12), (0, 0.12)], 24)
            m.box(DARK, -0.03, 0.03, 7.55, 8.25, 0.13, 0.15, skip="k")
            m.box(DARK, -0.03, 0.42, 7.57, 7.63, 0.13, 0.15, skip="k")


def ray_length(a: float) -> float:
    """From (0, 5.4) to the edge of the great window."""
    c, s = math.cos(a), math.sin(a)
    # Upright sides of 2 m, then an ellipse 8.2 by 5.0 about (0, 7.4).
    low, high = 0.0, 20.0
    for _ in range(40):
        r = (low + high) / 2
        x, y = r * c, r * s
        inside = abs(x) <= 8.2 if y <= 2 else (x / 8.2) ** 2 + ((y - 2) / 5.0) ** 2 <= 1
        low, high = (r, high) if inside else (low, r)
    return low


STALLS = [
    ("painted-metal #2c6b4a", "FRUIT"), ("painted-metal #a4352b", "HATS"), ("painted-metal #c08a2e", "SPICES"), ("painted-metal #2d5a94", "TEA"),
    ("painted-metal #7d3f6d", "CLOTH"), ("painted-metal #2c6b4a", "PLANTS"), ("painted-metal #a4352b", "TOYS"), ("painted-metal #2d5a94", "CAKES"),
]
GOODS = ("#b5532a", "#c79a2c", "#6e8a35", "#8a2f2a", "#5b7fa0", "#b9ae90", "#704a86")


def stall_places() -> list[tuple[float, float]]:
    return [(side * 4.3, bay(i) - 0.4) for i in (1.6, 3.2, 4.8, 6.4) for side in (-1, 1)]


def stalls(m: Model) -> None:
    if m.far:
        return
    for (x, z), (colour, name) in zip(stall_places(), STALLS):
        with m.at(x, 0, z):
            w, d = 1.7, 1.35
            for sx in (-w, w):
                for sz in (-d, d):
                    m.box(CREAM, sx - 0.05, sx + 0.05, 0, 2.55, sz - 0.05, sz + 0.05, skip="bt")
            m.box("timber-painted", -w + 0.06, w - 0.06, 0, 0.82, -d + 0.1, d - 0.1, skip="b")
            m.box(colour, -w, w, 0.82, 0.9, -d, d)
            # A pitched awning in two colours.
            strips = 8 if m.near else 1
            for i in range(strips):
                x0, x1 = -w - 0.25 + (2 * w + 0.5) * i / strips, -w - 0.25 + (2 * w + 0.5) * (i + 1) / strips
                slot = colour if i % 2 == 0 else CREAM
                roof = [(x0, 2.45, d + 0.35), (x1, 2.45, d + 0.35), (x1, 3.15, 0), (x0, 3.15, 0), (x1, 2.45, -d - 0.35), (x0, 2.45, -d - 0.35)]
                m.add(slot, roof, [(0, 1, 2, 3), (3, 2, 4, 5), (3, 2, 1, 0), (5, 4, 2, 3)])
                for z1 in (d + 0.35, -d - 0.35):
                    m.box(slot, x0, x1, 2.2, 2.45, z1 - 0.01, z1 + 0.01, skip="lrt")
            for face in (0, 180):
                with m.at(turn=face):
                    m.box(colour, -w, w, 0.12, 0.72, d - 0.1, d - 0.06, skip="k")
                    if m.near:
                        m.text(SIGN, name, 0.3, 0, 0.3, d - 0.058, 0.012)
                    count = 6 if m.near else 3
                    for i in range(count):
                        x0 = -w + 0.12 + i * (2 * w - 0.24) / count
                        x1 = x0 + (2 * w - 0.24) / count - 0.06
                        h = 0.1 + 0.16 * m.random.random()
                        good = "painted-metal " + m.random.choice(GOODS)
                        m.box("timber-weathered", x0, x1, 0.9, 1.0, 0.45, d - 0.08, skip="b")
                        if not m.near:
                            m.box(good, x0 + 0.03, x1 - 0.03, 1.0, 1.0 + h, 0.5, d - 0.13, skip="b")
                            continue
                        for _ in range(6):
                            px, pz = m.random.uniform(x0 + 0.08, x1 - 0.08), m.random.uniform(0.52, d - 0.16)
                            r = 0.05 + 0.03 * m.random.random()
                            m.turned(good, [(r * 0.8, 0.98), (r, 1.0 + r * 0.8), (r * 0.62, 1.0 + r * 1.6), (0, 1.0 + 1.85 * r)], 5, px, pz)
            for sx in (-0.8, 0.8):
                m.turned("light-lantern" if m.near else "light-tube", [(0.13, 2.4), (0.1, 2.5), (0, 2.55)], 8 if m.near else 4, sx, 0)
                m.rod(DARK, [(sx, 2.5, 0), (sx, 3.1, 0)], 0.01, 3, up=(0, 0, 1))


def lights(m: Model) -> None:
    """Pendant lamps over the hall."""
    if not m.near:
        return
    for k in range(1, 8, 2):
        z = bay(k)
        x, y = 0, 7.4
        m.rod(DARK, [(x, y + 0.4, z), (x, SPRING + RISE - 0.8, z)], 0.012, 3, up=(0, 0, 1))
        m.turned(DARK, [(0.42, y), (0.36, y + 0.12), (0.12, y + 0.32), (0.06, y + 0.5), (0, y + 0.5)], 12, x, z)
        m.turned("light-lantern", [(0, y - 0.02), (0.36, y + 0.03)], 10, x, z)


def market(m: Model) -> None:
    for side in (1, -1):
        with m.at(mirror=side < 0):
            wing(m)
    tower(m)
    passage(m)
    # Ends of the Dock Street building, and its rear above the hall's aisles.
    for side in (-1, 1):
        with m.at(side * HALF, 0, -RANGE / 2 + 0.17, side * 90):
            half = RANGE / 2 + 0.17
            front(m, STONE, PALE, WHITE, rect(-half, half, 0, EAVES), [Opening(x, y, 1.3, 1.8, "office", y - 0.8, lights=2, bar=0.6, head="none") for x in (-1.9, 1.9) for y in (1.0, 5.4, 8.5)])
            for y, high, out in ((0, 0.55, 0.12), (3.75, 0.4, 0.16), (EAVES - 0.35, 0.4, 0.24)):
                m.box(PALE, -half, half, y, y + high, -0.1, out, skip="k")
    m.box(STONE, -HALF, HALF, 6.0, EAVES, -RANGE - 0.04, -1, skip="flrtb")
    shell(m)
    frames(m)
    end_wall(m)
    m.box(FLOOR, -HALF + 0.2, HALF - 0.2, -0.02, 0.0, END + 0.02, -RANGE, skip="blrfk")
    m.box(FLOOR, -DOOR / 2, DOOR / 2, -0.02, 0.0, -RANGE, 0.6, skip="blrfk")
    m.box("concrete-cast", -HALF - 0.05, HALF + 0.05, -1.4, 0.0, END - 0.05, 0.0, skip="tb")
    m.box("concrete-cast", -HALF - 0.05, HALF + 0.05, -1.4, 0.0, -0.1, 0.62, skip="bk")
    # The yard lies a little lower than the floor.
    m.add("concrete-cast", [(-2.6, -0.62, 2.7), (2.6, -0.62, 2.7), (2.3, 0, 0.6), (-2.3, 0, 0.6), (-2.6, -0.9, 0.6), (2.6, -0.9, 0.6)], [(0, 1, 2, 3), (4, 0, 3), (1, 5, 2)])
    stalls(m)
    lights(m)


def solid(m: Model) -> None:
    half = DOOR / 2
    s = "solid"
    m.box(s, -HALF - 0.1, HALF + 0.1, -1.4, 0.0, END - 0.1, 0.65, skip="b")
    # Ramps up to the floor at the doors, so that nobody has to jump over the edge.
    m.add(s, [(-2.6, -0.62, 2.7), (2.6, -0.62, 2.7), (2.3, 0, 0.6), (-2.3, 0, 0.6), (-2.6, -0.9, 0.6), (2.6, -0.9, 0.6)], [(0, 1, 2, 3), (4, 0, 3), (1, 5, 2)])
    m.add(s, [(-7, -0.35, END - 1.4), (7, -0.35, END - 1.4), (7, 0, END), (-7, 0, END)], [(3, 2, 1, 0)])
    for side in (-1, 1):
        with m.at(mirror=side < 0):
            m.box(s, half, HALF, 0, EAVES, -RANGE, 0.36, skip="b")
            m.prism(s, [(TOWER, 0.3), (HALF, 0.3), (HALF, -RANGE), (TOWER, -RANGE)], EAVES, 15.4, taper=[(TOWER, -3), (HALF - 1, -3), (HALF - 1, -RANGE + 3), (TOWER, -RANGE + 3)])
            m.box(s, HALF - 0.3, HALF + 0.1, 0, 6.6, END, -RANGE, skip="bfk")
            # The shops, the gallery's floor and its railing.
            m.box(s, NAVE + 0.55, HALF - 0.3, 0, GALLERY, END + 0.4, -RANGE, skip="bfkr")
            m.box(s, NAVE - 0.36, NAVE + 0.55, GALLERY - 0.3, GALLERY, END + 0.4, -RANGE, skip="fk")
            for z0, z1 in ((END + 0.4, STAIR_END - 1.5), (STAIR_END, -RANGE)):
                m.box(s, NAVE - 0.4, NAVE - 0.32, GALLERY, GALLERY + 1.1, z0, z1, skip="b")
            x0, x1 = STAIR_X0, STAIR_X1 - 0.05
            m.add(s, [(x0, 0, STAIR_START), (x1, 0, STAIR_START), (x1, GALLERY, STAIR_END), (x0, GALLERY, STAIR_END), (x0, 0, STAIR_END), (x1, 0, STAIR_END)], [(0, 3, 4), (1, 5, 2)])
            solid_steps(m, ((x0 + x1) / 2, 0, STAIR_START), ((x0 + x1) / 2, GALLERY, STAIR_END), STAIR_STEPS, ((x1 - x0) / 2, 0))
            m.box(s, x0, x1, 0, GALLERY, STAIR_END - 1.5, STAIR_END, skip="bf")
            m.add(s, [(x0, 0, STAIR_START), (x0, GALLERY, STAIR_END), (x0, GALLERY + 1.1, STAIR_END), (x0, 1.1, STAIR_START)], [(0, 1, 2, 3), (3, 2, 1, 0)])
            # Without this one, people fall into the slot between the stairs and the shops.
            z, y = STAIR_START + (STAIR_END - STAIR_START) * STAIR_OPEN, GALLERY * STAIR_OPEN
            m.add(s, [(x1, 0, STAIR_START), (x1, y, z), (x1, y + 1.1, z), (x1, 1.1, STAIR_START)], [(0, 1, 2, 3), (3, 2, 1, 0)])
            m.box(s, x0 - 0.04, x0 + 0.04, GALLERY, GALLERY + 1.1, STAIR_END - 1.5, STAIR_END, skip="b")
            m.box(s, x0, x1, GALLERY, GALLERY + 1.1, STAIR_END - 1.54, STAIR_END - 1.46, skip="b")
            # Roofs: the lean-to and half of the barrel, as thick plates.
            m.add(s, [(HALF + 0.2, 6.6, -RANGE), (HALF + 0.2, 6.6, END), (NAVE, SPRING, END), (NAVE, SPRING, -RANGE)], [(0, 1, 2, 3), (3, 2, 1, 0)])
            way = [on_barrel(1 - i / 4) for i in range(5)]
            for a, b in zip(way, way[1:]):
                m.add(s, [(*a, -RANGE), (*a, END), (*b, END), (*b, -RANGE)], [(0, 1, 2, 3), (3, 2, 1, 0)])
            for k in range(6):
                z = bay(k)
                m.box(s, NAVE - 0.24, NAVE + 0.24, 0, GALLERY - 0.3, z - 0.24, z + 0.24, skip="bt")
                m.box(s, NAVE - 0.2, NAVE + 0.2, GALLERY, SPRING, z - 0.2, z + 0.2, skip="bt")
    # Over the archway, then the tower.
    way = arch(0, 0, DOOR, DOOR_HIGH, DOOR_RISE, 4)
    for a, b in zip(way[2:], way[3:]):
        m.loft(s, [[b, a, (a[0], EAVES), (b[0], EAVES)]] * 2, [-RANGE, 0.6])
    m.box(s, half, TOWER, 0, EAVES, 0.3, 0.6, skip="bk")
    m.box(s, -TOWER, -half, 0, EAVES, 0.3, 0.6, skip="bk")
    m.box(s, -TOWER, TOWER, EAVES, 25.3, -6.4, 0.6, skip="b")
    middle = -2.9
    square = lambda r: [(-r, middle + r), (r, middle + r), (r, middle - r), (-r, middle - r)]  # noqa: E731
    m.prism(s, square(2.95), 25.3, 38, taper=square(0.4))
    gable = [(-HALF, 0), (HALF, 0), (HALF, 6.6), (NAVE, SPRING + 0.3)] + [on_barrel(1 - i / 4, 0.4) for i in range(9)] + [(-NAVE, SPRING + 0.3), (-HALF, 6.6)]
    with m.at(0, 0, END, 180):
        m.panel(s, gable, [arch(x, 0, 3.0, 3.6, 0.9, 2) for x in (-5.2, 0, 5.2)], 0, -0.4)
    for x, z in stall_places():
        m.box(s, x - 1.75, x + 1.75, 0, 1.0, z - 1.4, z + 1.4, skip="b")
        m.prism(s, [(x - 1.95, z + 1.7), (x + 1.95, z + 1.7), (x + 1.95, z - 1.7), (x - 1.95, z - 1.7)], 2.25, 3.15, bottom=True, taper=[(x - 1.95, z + 0.1), (x + 1.95, z + 0.1), (x + 1.95, z - 0.1), (x - 1.95, z - 0.1)])


def build(_params: dict) -> None:
    build_levels(market, solid, seed=30)
