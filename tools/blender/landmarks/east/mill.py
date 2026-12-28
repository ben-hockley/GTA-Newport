"""The hot strip mill at Llanwern: 300 m of grey shed with a tan band below its roof, and five groups of dark stacks in a row.

x runs along the mill and y 0 is the ground. The tall nave has a lower aisle on its +z side, under the stacks of the furnaces.
Doors at both ends are open: a road leads through beside the line, past the furnaces, the stands and the glowing strip.
The real one is 1,261 x 240 m.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from shared import *  # noqa: E402, F403

GREY = "steel-cladding #9b9f9e"
PALE = "steel-cladding #b4b7b4"
TAN = "steel-cladding #c0aa82"
BASE = "brown-brick #4b4541"
ROOF = "steel-cladding #7f8584"
INSIDE = "steel-cladding #777c7b"
FRAME = "painted-metal #6f7c78"
STACK = "rust #3a3230"
HOT = "light-tube #ff7a2a"
WARM = "light-tube #ff9d4a"
MACHINE = "painted-metal #3f5a68"
YELLOW = "painted-metal #c7921c"

L = 150.0
BACK, MID, FRONT = -30.0, 14.0, 36.0
HIGH, LOW = 23.0, 15.0
DOOR = (-26.5, -15.5, 8.5)
"""Of the doors at both ends: from, to and height."""
STACKS = (-108, -72, -36, 0, 36)


def wall(m: Model, a: Point, b: Point, y1: float, out: Point3, solid: bool, inside: bool = True) -> None:
    """A clad wall between two (x, z) points: brick, grey sheets and the tan band."""
    if solid:
        for s in (1, -1):
            facing(m, "solid", [(a[0], FOOT, a[1]), (b[0], FOOT, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1])], (out[0] * s, 0, out[2] * s))
        return
    for y0, y, slot in ((FOOT, 3.0, BASE), (3.0, y1 - 2.4, GREY), (y1 - 2.4, y1, TAN)):
        facing(m, slot, [(a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y, b[1]), (a[0], y, a[1])], out)
    if inside:
        dx, dz = out[0] * 0.3, out[2] * 0.3
        facing(m, INSIDE, [(a[0] - dx, 0, a[1] - dz), (b[0] - dx, 0, b[1] - dz), (b[0] - dx, y1, b[1] - dz), (a[0] - dx, y1, a[1] - dz)], (-out[0], 0, -out[2]))


def shell(m: Model, solid: bool = False) -> None:
    wall(m, (-L, BACK), (L, BACK), HIGH, (0, 0, -1), solid)
    wall(m, (-L, FRONT), (L, FRONT), LOW, (0, 0, 1), solid)
    d0, d1, dh = DOOR
    for x, s in ((-L, -1), (L, 1)):
        for z0, z1, y0, y1 in ((BACK, d0, FOOT, HIGH), (d1, MID, FOOT, HIGH), (MID, FRONT, FOOT, LOW)):
            wall(m, (x, z0), (x, z1), y1, (s, 0, 0), solid)
        for side in (s, -s):
            facing(m, "solid" if solid else GREY, [(x, dh, d0), (x, dh, d1), (x, HIGH - 2.4, d1), (x, HIGH - 2.4, d0)], (side, 0, 0))
            facing(m, "solid" if solid else TAN, [(x, HIGH - 2.4, d0), (x, HIGH - 2.4, d1), (x, HIGH, d1), (x, HIGH, d0)], (side, 0, 0))
        if not solid:
            for z in (d0, d1):
                m.box(YELLOW, x - 0.3, x + 0.3, -0.3, dh + 0.3, z - 0.3, z + 0.3, skip="b")
            m.box(YELLOW, x - 0.3, x + 0.3, dh, dh + 0.5, d0 - 0.3, d1 + 0.3)
    # Above the aisle's roof the nave has a long band of dirty glass.
    if solid:
        facing(m, "solid", [(-L, LOW, MID), (L, LOW, MID), (L, HIGH, MID), (-L, HIGH, MID)], (0, 0, 1))
        facing(m, "solid", [(-L, LOW, MID), (L, LOW, MID), (L, HIGH, MID), (-L, HIGH, MID)], (0, 0, -1))
    else:
        for y0, y1, slot in ((LOW - 0.6, LOW + 1.6, GREY), (LOW + 1.6, LOW + 4.6, "glass-roof"), (LOW + 4.6, HIGH - 2.0, GREY), (HIGH - 2.0, HIGH, TAN)):
            for s in (1, -1):
                facing(m, slot, [(-L, y0, MID), (L, y0, MID), (L, y1, MID), (-L, y1, MID)], (0, 0, s))
    # Roofs, seen from above and from inside.
    for z0, z1, y0, y1 in ((BACK - 0.6, (BACK + MID) / 2, HIGH, HIGH + 2.0), ((BACK + MID) / 2, MID + 0.6, HIGH + 2.0, HIGH), (MID, FRONT + 0.6, LOW + 0.9, LOW)):
        for s in (1, -1):
            facing(m, "solid" if solid else ROOF if s > 0 else INSIDE, [(-L - 0.5, y0, z0), (L + 0.5, y0, z0), (L + 0.5, y1, z1), (-L - 0.5, y1, z1)], (0, s, 0))
    for x, s in ((-L, -1), (L, 1)):
        for side in (s, -s):
            facing(m, "solid" if solid else TAN, [(x, HIGH, BACK), (x, HIGH, MID), (x, HIGH + 2.0, (BACK + MID) / 2)], (side, 0, 0))
            facing(m, "solid" if solid else TAN, [(x, LOW, MID), (x, LOW, FRONT), (x, LOW + 0.9, MID)], (side, 0, 0))
    ridge = (BACK + MID) / 2
    if solid:
        m.box("solid", -L + 12, L - 12, HIGH + 1.5, HIGH + 4.2, ridge - 3.2, ridge + 3.2, skip="b")
        return
    # The long ventilator on the ridge, in lengths.
    count = 9 if not m.far else 3
    for i in range(count):
        x0 = -L + 12 + (2 * L - 24) * i / count
        m.box("steel-cladding #6a6f6e", x0, x0 + (2 * L - 24) / count - 3, HIGH + 1.5, HIGH + 4.2, ridge - 3.2, ridge + 3.2, skip="b")
    if m.far:
        return
    for i in range(30):
        # Flat ribs, rust and patches of new sheet on the long walls.
        x = -L + 10 * i + 5
        for z, high, turn in ((FRONT, LOW, 0), (BACK, HIGH, 180)):
            with m.at(x, 0, z, turn):
                m.box("steel-cladding #868b8a", -0.12, 0.12, 0, high, 0, 0.14, skip="kb")
                pick = m.random.random()
                if pick < 0.2:
                    m.box(PALE, -3.4, 1.6, 4 + 5 * m.random.random(), high - 2.5, 0, 0.05, skip="k")
                elif pick < 0.45:
                    w = m.random.uniform(0.3, 0.9)
                    facing(m, "rust", [(1.2, high - 2.4, 0.03), (1.2 + w, high - 2.4, 0.03), (1.2 + w * 0.6, high - 2.4 - m.random.uniform(3, 8), 0.03)], (0, 0, 1))
                elif pick < 0.62:
                    m.box("roller-shutter #5a6a72", 0.8, 5.6, 0, 5.2, 0, 0.1, skip="kb")
                    m.box(YELLOW, 0.5, 0.8, 0, 1.4, 0.1, 0.5, skip="b")
                elif pick < 0.75:
                    m.box("glass-roof", -3.6, 3.6, 5.6, 7.6, 0, 0.06, skip="k")
    if m.near:
        for z, high, turn in ((FRONT, LOW, 0), (BACK, HIGH, 180)):
            with m.at(0, 0, z, turn):
                ribs(m, GREY, -L, L, 3.0, high - 2.4, 0, 1.6, 0.06)
    # Signs. The firm is invented.
    for x, z, y, turn in ((-L, -4, 14, -90), (L, -2, 14, 90), (66, FRONT, 9.0, 0), (-40, BACK, 15, 180)):
        with m.at(x, 0, z, turn):
            m.box(WHITE, -8.2, 8.2, y, y + 3.6, 0.15, 0.3, skip="k")
            lettering(m, "painted-metal #1f3f7a", "LLAN-WERN", 1.9, 14.0, -0.2, y + 1.35, 0.3, 0.04)
            lettering(m, "painted-metal #a3271f", "DUR GWENT STEEL", 0.8, 14.0, -0.2, y + 0.38, 0.3, 0.04)


def stacks(m: Model, solid: bool = False) -> None:
    """The furnaces' chimneys: two rows of three in each group, on a frame above the aisle."""
    z = 25.0
    for x in STACKS:
        for dx in (-5.4, 0, 5.4):
            for dz in (-3.2, 3.2):
                if solid:
                    m.box("solid", x + dx - 1.1, x + dx + 1.1, LOW, 56, z + dz - 1.1, z + dz + 1.1, skip="b")
                    continue
                sides = 14 if m.near else 8 if not m.far else 5
                m.turned(STACK, [(1.7, LOW - 1), (1.7, 56)] if m.far else [(1.7, LOW - 1), (1.7, 21), (1.45, 24), (1.45, 53.5), (1.75, 53.7), (1.75, 56), (1.3, 56), (1.3, 54)], sides, x + dx, z + dz)
        if solid:
            m.box("solid", x - 7.8, x + 7.8, 35.9, 36.1, z - 5.6, z + 5.6)
            continue
        for y in (28.0, 36.0, 46.0):
            m.box(DARK, x - 7.4, x + 7.4, y - 0.35, y, z - 5.2, z + 5.2)
            # Floodlit platforms, which are what one sees from the city at night.
            for dx in (-6.6, 0.0, 6.6):
                m.box("light-sign #ffc070", x + dx - 0.6, x + dx + 0.6, y + 0.2, y + 0.75, z + 5.2, z + 5.35)
            if not m.far:
                for a, b in (((-7.4, -5.2), (7.4, -5.2)), ((7.4, -5.2), (7.4, 5.2)), ((7.4, 5.2), (-7.4, 5.2)), ((-7.4, 5.2), (-7.4, -5.2))):
                    handrail(m, (x + a[0], y, z + a[1]), (x + b[0], y, z + b[1]))
        if not m.far:
            for dx in (-7.4, 7.4):
                for dz in (-5.2, 5.2):
                    m.box(DARK, x + dx - 0.2, x + dx + 0.2, LOW - 1, 46, z + dz - 0.2, z + dz + 0.2, skip="b")
                m.bar(DARK, (x + dx, LOW, z - 5.2), (x + dx, 28, z + 5.2), 0.2, caps=False)
                m.bar(DARK, (x + dx, 28, z + 5.2), (x + dx, 46, z - 5.2), 0.2, caps=False)
            m.box("light-lantern #ff4030", x - 0.25, x + 0.25, 46.1, 46.6, z - 0.25, z + 0.25)
    if not solid:
        # The flue that ties them together.
        m.rod(STACK, [(-122, LOW + 2.6, z + 8.2), (52, LOW + 2.6, z + 8.2)], 1.3, 10 if m.near else 6, up=(0, 1, 0))


LINE_Z = 0.0


def line(m: Model) -> None:
    """The mill itself: slabs leave the furnaces white hot, run through the stands and end as coils."""
    y = 1.9
    z = LINE_Z
    # The furnaces, whose doors look on to the line.
    for x in (-100, -64, -28):
        m.box("blue-brick #5a4a44", x - 14, x + 14, 0, 8.4, MID - 3, FRONT - 4, skip="b")
        m.box(FRAME, x - 14.4, x + 14.4, 6.6, 7.2, MID - 3.4, MID - 3)
        for dx in (-8, 0, 8):
            facing(m, HOT, [(x + dx - 2.6, 1.6, MID - 3.02), (x + dx + 2.6, 1.6, MID - 3.02), (x + dx + 2.6, 3.4, MID - 3.02), (x + dx - 2.6, 3.4, MID - 3.02)], (0, 0, -1))
            if not m.far:
                m.box(FRAME, x + dx - 3.2, x + dx - 2.6, 0, 6.6, MID - 3.5, MID - 3, skip="b")
                m.box(FRAME, x + dx + 2.6, x + dx + 3.2, 0, 6.6, MID - 3.5, MID - 3, skip="b")
    # The roller table and the steel on it, cooler the further it goes.
    m.box(DARK, -132, 118, 0, 1.2, z - 2.4, z + 2.4, skip="b")
    if m.far:
        return
    for i in range(125 if m.near else 0):
        x = -131 + 2 * i
        m.box("painted-metal #8c8f8f", x - 0.22, x + 0.22, 1.2, 1.6, z - 1.9, z + 1.9, skip="b")
    for x0, x1, thick, slot in ((-126, -114, 0.26, WARM), (-92, -80, 0.26, WARM), (-58, -36, 0.14, HOT), (-20, 44, 0.05, HOT), (44, 88, 0.03, "rust #8a3a22")):
        m.box(slot, x0, x1, 1.62, 1.62 + thick, z - 0.95, z + 0.95, skip="b")
    # The stands: heavy frames with their rolls, close together at the end.
    for i, x in enumerate((-66, -30, -14, 8, 16, 24, 32, 40)):
        for dz in (-3.1, 3.1):
            m.box(MACHINE, x - 1.5, x + 1.5, 0, 7.2, z + dz - 0.7, z + dz + 0.7, skip="b", chamfer=0.15)
        m.box(MACHINE, x - 1.7, x + 1.7, 7.2, 8.4, z - 4.0, z + 4.0, chamfer=0.15)
        if m.near:
            for yy, r in ((1.25, 0.34), (2.1, 0.34), (0.45, 0.6), (3.05, 0.62)):
                with m.at(x, yy, 0):
                    ring = [(r * math.cos(math.tau * k / 12), r * math.sin(math.tau * k / 12)) for k in range(12)]
                    m.loft("painted-metal #a8abab", [ring, ring], [z - 2.5, z + 2.5])
            m.text(YELLOW, f"F{i - 1}" if i > 1 else f"R{i + 1}", 1.3, x, 5.2, z + 3.82, 0.03)
            m.box(YELLOW, x - 1.75, x + 1.75, 6.9, 7.1, z - 4.1, z + 4.1)
    # The cooling banks, a row of white pipes over the strip.
    for i in range(14):
        x = 48 + i * 2.8
        m.bar(FRAME, (x, 1.2, z - 2.6), (x, 5.0, z - 2.6), 0.2)
        m.bar(FRAME, (x, 1.2, z + 2.6), (x, 5.0, z + 2.6), 0.2)
        m.box("painted-metal #c4cac8", x - 0.4, x + 0.4, 4.6, 5.0, z - 2.7, z + 2.7)
    # The coilers and what came off them.
    for k, x in enumerate((100, 109)):
        m.box(MACHINE, x - 3, x + 3, 0, 5.4, z - 3.4, z + 3.4, skip="b", chamfer=0.3)
    for i in range(9):
        coil(m, 94 + i * 5.2, 9.4, 1.05, "rust #7a4030" if i % 3 else HOT)
        if i < 7:
            coil(m, 94 + i * 5.2, 5.6, 1.05, "painted-metal #6c6a69")


def coil(m: Model, x: float, z: float, r: float, slot: str, wide: float = 1.7, y: float = 0.0) -> None:
    """A coil of steel on its side, with its eye along z."""
    sides = 20 if m.near else 10 if not m.far else 6
    with m.at(x, y + r, z):
        outer = [(r * math.cos(math.tau * k / sides), r * math.sin(math.tau * k / sides)) for k in range(sides)]
        if m.far:
            m.loft(slot, [outer, outer], [-wide / 2, wide / 2])
            return
        inner = [(px * 0.36, py * 0.36) for px, py in outer]
        n = sides
        points = [(px, py, zz) for zz in (-wide / 2, wide / 2) for ring in (outer, inner) for px, py in ring]
        faces = []
        for k in range(n):
            j = (k + 1) % n
            faces += [(k, j, j + 2 * n, k + 2 * n), (j + n, k + n, k + 3 * n, j + 3 * n), (k + 2 * n, j + 2 * n, j + 3 * n, k + 3 * n), (j, k, k + n, j + n)]
        m.add(slot, points, faces)
        if m.near:
            for zz in (-wide * 0.28, wide * 0.28):
                m.rod(STEEL, [((r + 0.01) * math.cos(math.tau * k / sides), (r + 0.01) * math.sin(math.tau * k / sides), zz) for k in range(sides)], 0.02, 3, up=(0, 0, 1), closed=True)


def interior(m: Model) -> None:
    flat(m, CONCRETE, [(-L, BACK), (L, BACK), (L, FRONT), (-L, FRONT)], 0.03)
    d0, d1, _ = DOOR
    if m.far:
        return
    # The road through, between yellow lines.
    for z in (d0 + 0.4, d1 - 0.5):
        flat(m, YELLOW, [(-L, z), (L, z), (L, z + 0.15), (-L, z + 0.15)], 0.045)
    count = 16
    for i in range(count):
        x = -L + 5 + (2 * L - 10) * i / (count - 1)
        for z, top in ((BACK + 0.9, HIGH), (MID, HIGH), (FRONT - 0.7, LOW)):
            m.box(FRAME, x - 0.35, x + 0.35, 0, top, z - 0.45, z + 0.45, skip="bt")
        ridge = (BACK + MID) / 2
        for a, b in (((x, HIGH - 0.4, BACK + 0.6), (x, HIGH + 1.4, ridge)), ((x, HIGH + 1.4, ridge), (x, HIGH - 0.4, MID))):
            m.bar(FRAME, a, b, 0.3, 0.7, caps=False)
        if m.near:
            m.bar(FRAME, (x, HIGH - 2.2, BACK + 0.6), (x, HIGH - 2.2, MID), 0.2, 0.24, caps=False)
            for k in range(6):
                za, zb = BACK + 0.6 + (MID - BACK - 0.6) * k / 6, BACK + 0.6 + (MID - BACK - 0.6) * (k + 1) / 6
                m.bar(FRAME, (x, HIGH - 2.2, za), (x, HIGH - 0.4 + 1.8 * (1 - abs((za + zb) / 2 - ridge) / 22), (za + zb) / 2), 0.12, caps=False)
        if i % 2 == 0 and i:
            for z in (-21, -4):
                m.box("light-tube", x - 11, x - 9, 16.4, 16.55, z - 0.35, z + 0.35)
                m.box(STEEL, x - 11.1, x - 8.9, 16.55, 16.75, z - 0.45, z + 0.45)
                m.box(STEEL, x - 10.02, x - 9.98, 16.7, HIGH, z - 0.02, z + 0.02, skip="tb")
    # Crane rails and two cranes over the line.
    for z in (BACK + 1.6, MID - 0.8):
        m.box(FRAME, -L + 1, L - 1, 17.0, 17.9, z - 0.35, z + 0.35)
    for x in (-84, 74):
        for dx in (-1.6, 1.6):
            m.box(YELLOW, x + dx - 0.4, x + dx + 0.4, 17.9, 19.3, BACK + 1.0, MID - 0.3)
        m.box(YELLOW, x - 2, x + 2, 19.3, 20.3, -9, -5)
        m.rod(DARK, [(x, 19.0, -7), (x, 9.0, -7)], 0.09, 4, up=(0, 0, 1))
        m.box(YELLOW, x - 0.8, x + 0.8, 7.8, 9.0, -7.5, -6.5)
        m.text(DARK, "40 TONNES  SWL", 0.7, x, 18.2, MID - 0.28, 0.02)
    # Rows of coils along the wall behind the road.
    for i in range(20):
        coil(m, 20 + i * 2.5, BACK + 1.7 if i % 7 else BACK + 1.75, 0.95, ("painted-metal #6c6a69", "painted-metal #7a7774", "rust #7a4030")[i % 3], 1.5)


def shape(m: Model) -> None:
    shell(m)
    stacks(m)
    interior(m)
    line(m)
    outside(m)


CLIMB = 100.0
"""Where the stairs climb the front, along x."""


def outside(m: Model, solid: bool = False) -> None:
    """Stairs up to the roof of the aisle, on to that of the nave, and along to the stacks."""
    with m.at(CLIMB, 0, FRONT + 2.9):
        stairs(m, 0, 0, -0.1, LOW + 0.1, 0, solid)
    # Off the landing, which looks to -x, and on to the roof.
    catwalk(m, (CLIMB - 1.4, LOW + 0.1, FRONT + 1.5), (CLIMB - 3.4, LOW + 0.1, FRONT + 1.5), 2.8, solid)
    catwalk(m, (CLIMB - 4.2, LOW + 0.1, FRONT + 2.9), (CLIMB - 4.2, LOW + 0.3, FRONT - 1.6), 1.6, solid, left=True, right=False)
    # From the low roof to the high one.
    stairs(m, CLIMB - 20, MID + 3.4, LOW + 0.5, HIGH + 0.2, 0, solid)
    catwalk(m, (CLIMB - 20.7, HIGH + 0.2, MID + 3.4), (CLIMB - 20.7, HIGH + 0.25, MID - 0.8), 1.4, solid)


def solid(m: Model) -> None:
    shell(m, True)
    stacks(m, True)
    flat(m, "solid", [(-L, BACK), (L, BACK), (L, FRONT), (-L, FRONT)], 0.03)
    m.box("solid", -132, 118, 0, 1.6, -2.4, 2.4, skip="b")
    for x in (-66, -30, -14, 8, 16, 24, 32, 40):
        for dz in (-3.1, 3.1):
            m.box("solid", x - 1.5, x + 1.5, 0, 8.4, dz - 0.7, dz + 0.7, skip="b")
    for x in (-100, -64, -28):
        m.box("solid", x - 14, x + 14, 0, 8.4, MID - 3, FRONT - 4, skip="b")
    for x in (100, 109):
        m.box("solid", x - 3, x + 3, 0, 5.4, -3.4, 3.4, skip="b")
    m.box("solid", 93, 137, 0, 2.1, 8.5, 10.3, skip="b")
    m.box("solid", 93, 126.5, 0, 2.1, 4.7, 6.5, skip="b")
    m.box("solid", 19, 68.5, 0, 1.9, BACK + 0.3, BACK + 2.5, skip="b")
    for i in range(16):
        x = -L + 5 + (2 * L - 10) * i / 15
        for z, top in ((MID, HIGH), ):
            m.box("solid", x - 0.35, x + 0.35, 0, top, z - 0.45, z + 0.45, skip="bt")
    outside(m, True)


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=62)
