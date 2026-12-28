"""The heavy end of Llanwern, as it stood until 2004. y 0 is the ground.

`part` is "furnace", a blast furnace in its frame with the gallery that fed it from -x; "stoves", four that heated its blast,
in a row along x; "chimney"; "jump", the stump of a conveyor that a car can climb, from +z towards -z; or "piles", ore and coke.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from shared import *  # noqa: E402, F403

RUST = "rust"
SHELL = "rust #5b3a2c"
FRAME = "rust #4a3630"
SKIN = "painted-metal #5d6a68"
GALLERY = "corrugated-rusty #7a5a48"
SHEET = "corrugated-rusty #6a5248"
YELLOW = "painted-metal #c7921c"

HALF = 11.0
FLOORS = (13.0, 25.0, 37.0, 49.0)
TOP = 60.0
STAIRS_Z = 6.0


def platform(m: Model, y: float, hole: float, solid: bool) -> None:
    """A square of grating round the furnace. The stairs arrive at +x."""
    h = HALF
    for x0, x1, z0, z1 in ((-h, h, -h, -hole), (-h, h, hole, h), (-h, -hole, -hole, hole), (hole, h, -hole, hole)):
        plan = [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]
        flat(m, "solid" if solid else GRATE, plan, y)
        facing(m, "solid" if solid else GRATE, [(x, y - 0.25, z) for x, z in plan], (0, -1, 0))
    gap = (STAIRS_Z - 2.2, STAIRS_Z + 0.7)
    edges = [((-h, -h), (h, -h)), ((-h, h), (h, h)), ((-h, -h), (-h, h)), ((h, -h), (h, gap[0])), ((h, gap[1]), (h, h))]
    for a, b in edges:
        if solid:
            for s in (1, -1):
                facing(m, "solid", [(a[0], y, a[1]), (b[0], y, b[1]), (b[0], y + 1.05, b[1]), (a[0], y + 1.05, a[1])], ((b[1] - a[1]) * s, 0, (a[0] - b[0]) * s))
        else:
            handrail(m, (a[0], y, a[1]), (b[0], y, b[1]))
            if not m.far:
                m.box(FRAME, min(a[0], b[0]) - 0.12, max(a[0], b[0]) + 0.12, y - 0.6, y, min(a[1], b[1]) - 0.12, max(a[1], b[1]) + 0.12)


def furnace(m: Model, solid: bool = False) -> None:
    sides = 24 if m.near else 14 if not m.far else 8
    body = [(8.0, 6), (8.0, 13), (7.0, 17), (7.4, 24), (5.4, 46), (4.4, 50), (4.4, 54), (2.4, 57), (2.4, 60)]
    if solid:
        m.turned("solid", [(8.0, -0.5), *body[1:]], 10)
    else:
        m.turned("blue-brick #54443c", [(8.6, -0.5), (8.6, 6), (8.0, 6)], sides)
        m.turned(SHELL, body, sides)
        if not m.far:
            for y, r in ((14.5, 7.75), (20, 7.3), (24, 7.5), (30, 6.9), (36, 6.35), (42, 5.8)):
                m.turned(FRAME, [(r, y - 0.2), (r + 0.18, y - 0.2), (r + 0.18, y + 0.2), (r, y + 0.2)], sides)
            # The bustle pipe that blew the hot air in, with its tuyeres.
            m.rod(SKIN, [(9.6 * math.cos(math.tau * i / 24), 10.5, 9.6 * math.sin(math.tau * i / 24)) for i in range(24)], 0.85, 8 if m.near else 5, closed=True)
            for i in range(16 if m.near else 0):
                a = math.tau * i / 16
                m.bar(SKIN, (9.4 * math.cos(a), 9.9, 9.4 * math.sin(a)), (7.9 * math.cos(a), 7.6, 7.9 * math.sin(a)), 0.34)
    # Four legs and their bracing.
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.box("solid" if solid else FRAME, sx * HALF - 0.55, sx * HALF + 0.55, -1, TOP, sz * HALF - 0.55, sz * HALF + 0.55, skip="b")
    if not solid:
        levels = (0.0, *FLOORS, TOP)
        for y0, y1 in zip(levels, levels[1:]):
            for k in range(4):
                (ax, az), (bx, bz) = ((-1, -1), (1, -1), (1, 1), (-1, 1))[k], ((1, -1), (1, 1), (-1, 1), (-1, -1))[k]
                if y0 == 0 and k in (1, 3):
                    continue
                if k == 1:
                    # Leaves room for the stairs' doorway.
                    m.bar(FRAME, (HALF, y0, -HALF), (HALF, y1, STAIRS_Z - 3.5), 0.4, caps=False)
                    continue
                m.bar(FRAME, (ax * HALF, y0, az * HALF), (bx * HALF, y1, bz * HALF), 0.4, caps=False)
                m.bar(FRAME, (bx * HALF, y0, bz * HALF), (ax * HALF, y1, az * HALF), 0.4, caps=False)
    for y, hole in zip(FLOORS, (8.0, 7.4, 6.4, 4.6)):
        platform(m, y, hole, solid)
        if not solid:
            for turn in (0, 90, 180, 270):
                with m.at(0, y, 0, turn):
                    for x in (-7.0, 0.0, 7.0):
                        m.box("light-sign #ffc070", x - 0.45, x + 0.45, 2.2, 2.75, HALF + 0.35, HALF + 0.5)
    below = 0.0
    for y in FLOORS:
        stairs(m, HALF + 1.4, STAIRS_Z, below, y, 0, solid)
        below = y
    top_works(m, solid)
    cast_house(m, solid)
    feed(m, solid)


def top_works(m: Model, solid: bool) -> None:
    """The gas left through four pipes at the top and came down one fat one to the dust catcher."""
    catcher = (0.0, -27.0)
    if solid:
        m.turned("solid", [(5, 8), (5, 20), (2, 25)], 8, *catcher)
        for sx in (-1, 1):
            for sz in (-1, 1):
                m.box("solid", catcher[0] + sx * 4 - 0.3, catcher[0] + sx * 4 + 0.3, -0.5, 12, catcher[1] + sz * 4 - 0.3, catcher[1] + sz * 4 + 0.3, skip="b")
        return
    n = 10 if m.near else 7 if not m.far else 5
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.rod(SKIN, [(sx * 3.2, 51, sz * 3.2), (sx * 5.0, 57, sz * 5.0), (sx * 5.0, 66, sz * 4.0), (sx * 2.0, 71, sz * 1.6), (0, 72, 0)], 0.95, n, up=(0, 0, 1) if sx else (1, 0, 0))
    m.rod(SKIN, [(0, 72, 1.5), (0, 72, -4), (0, 66, -11), (0, 34, -25), (0, 26, -27)], 1.55, n, up=(1, 0, 0))
    m.turned(SKIN, [(0.6, 3.4), (1.2, 4.2), (5, 10), (5, 20), (1.7, 26.5)], 18 if m.near else 10 if not m.far else 6, *catcher)
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.box(FRAME, catcher[0] + sx * 4 - 0.3, catcher[0] + sx * 4 + 0.3, -0.5, 12, catcher[1] + sz * 4 - 0.3, catcher[1] + sz * 4 + 0.3, skip="b")
    m.box(FRAME, -4.5, 4.5, 72.8, 73.2, -4.5, 4.5)
    m.box(SHEET, -3.6, 3.0, 60, 65.5, -3.0, 3.0)
    if not m.far:
        for a, b in (((-4.5, -4.5), (4.5, -4.5)), ((4.5, -4.5), (4.5, 4.5)), ((4.5, 4.5), (-4.5, 4.5)), ((-4.5, 4.5), (-4.5, -4.5))):
            handrail(m, (a[0], 73.2, a[1]), (b[0], 73.2, b[1]))
        for x, z in ((-4.3, -4.3), (4.3, 4.3)):
            m.box("light-lantern #ff4030", x - 0.3, x + 0.3, 73.3, 73.9, z - 0.3, z + 0.3)
        for y in FLOORS:
            m.box("light-lantern", HALF - 0.4, HALF - 0.1, y + 2.4, y + 2.7, STAIRS_Z + 1.3, STAIRS_Z + 1.6)


def cast_house(m: Model, solid: bool) -> None:
    """The shed round its foot, open at both ends, where the iron ran out."""
    x0, x1, z0, z1, high = -14.0, 9.0, 12.0, 40.0, 12.0
    slot = "solid" if solid else SHEET
    for x, s in ((x0, -1), (x1, 1)):
        for side in (s, -s):
            facing(m, slot, [(x, 4.0, z0), (x, 4.0, z1), (x, high, z1), (x, high, z0)], (side, 0, 0))
        if not solid:
            for i in range(6 if not m.far else 2):
                z = z0 + 0.4 + (z1 - z0 - 0.8) * i / (5 if not m.far else 1)
                m.box(FRAME, x - 0.3, x + 0.3, -0.6, high, z - 0.3, z + 0.3, skip="b")
    mid = (x0 + x1) / 2
    for way in (1, -1):
        for a, b, ya, yb in ((x0 - 1, mid, high - 0.2, high + 4), (mid, x1 + 1, high + 4, high - 0.2)):
            facing(m, slot, [(a, ya, z0 - 0.5), (b, yb, z0 - 0.5), (b, yb, z1 + 1), (a, ya, z1 + 1)], (0, way, 0))
        facing(m, slot, [(x0, high, z1), (x1, high, z1), (mid, high + 4, z1)], (0, 0, way))
        facing(m, slot, [(x0, 7.5, z1), (x1, 7.5, z1), (x1, high, z1), (x0, high, z1)], (0, 0, way))
    if solid or m.far:
        return
    # Runners in the floor, still full of cold iron, and two ladles on their cars.
    flat(m, CONCRETE, [(x0, z0), (x1, z0), (x1, z1), (x0, z1)], 0.02)
    m.box(RUST, -3.0, -2.0, 0.02, 0.14, z0, z1 - 3, skip="b")
    m.box(RUST, -2.0, 6.0, 0.02, 0.14, 25, 26, skip="b")
    for z in (21, 32):
        m.turned(SHELL, [(1.2, 1.3), (1.9, 1.7), (2.1, 4.4), (2.25, 4.5), (1.8, 4.5), (1.7, 3.6), (0, 3.6)], 16 if m.near else 8, 5.6, z)
        m.box(DARK, 3.2, 8.0, 0.5, 1.3, z - 1.4, z + 1.4)


def feed(m: Model, solid: bool) -> None:
    """The covered conveyor that brought ore and coke up to the top, on trestles, and the house where it starts."""
    a, b = (-72.0, 7.0, 0.0), (-3.0, 63.0, 0.0)
    if solid:
        for way in (1, -1):
            facing(m, "solid", [(a[0], a[1] + (3 if way > 0 else 0), -1.8), (b[0], b[1] + (3 if way > 0 else 0), -1.8), (b[0], b[1] + (3 if way > 0 else 0), 1.8), (a[0], a[1] + (3 if way > 0 else 0), 1.8)], (0, way, 0))
            facing(m, "solid", [(a[0], a[1], way * 1.8), (b[0], b[1], way * 1.8), (b[0], b[1] + 3, way * 1.8), (a[0], a[1] + 3, way * 1.8)], (0, 0, way))
        m.box("solid", -80, -70.5, -0.6, 12.5, -4.5, 4.5, skip="b")
        for x in (-55, -36, -20):
            m.box("solid", x - 0.4, x + 0.4, -0.6, a[1] + (x - a[0]) * 56 / 69, -2, 2, skip="b")
        return
    pieces = 12 if not m.far else 1
    for i in range(pieces):
        t0, t1 = i / pieces, (i + 1) / pieces
        p, q = (tuple(u + (v - u) * t for u, v in zip(a, b)) for t in (t0, t1))
        for way in (1, -1):
            facing(m, GALLERY if (i * 5) % 4 else "corrugated-rusty #8a6a55", [(p[0], p[1], way * 1.8), (q[0], q[1], way * 1.8), (q[0], q[1] + 2.6, way * 1.8), (p[0], p[1] + 2.6, way * 1.8)], (0, 0, way))
            facing(m, SHEET, [(p[0], p[1] + 2.6, way * 1.9), (q[0], q[1] + 2.6, way * 1.9), (q[0], q[1] + 3.3, 0), (p[0], p[1] + 3.3, 0)], (0, 1, way * 0.3))
            if not m.far:
                m.bar(FRAME, (p[0], p[1] - 0.2, way * 1.7), (q[0], q[1] - 0.2, way * 1.7), 0.3, 0.5, caps=False)
        facing(m, FRAME, [(p[0], p[1], -1.8), (q[0], q[1], -1.8), (q[0], q[1], 1.8), (p[0], p[1], 1.8)], (0, -1, 0))
    for x in (-55, -36, -20):
        top = a[1] + (x - a[0]) * 56 / 69
        for s in (-1, 1):
            m.bar(FRAME, (x, -0.6, s * 4.4), (x, top, s * 1.6), 0.5, caps=False)
            for dx in (-2.4, 2.4):
                m.bar(FRAME, (x + dx, -0.6, s * 4.4), (x, top, s * 1.6), 0.24, caps=False)
        for k in range(1, 5 if not m.far else 2):
            y = top * k / 5
            w = 4.4 - 2.8 * k / 5
            m.bar(FRAME, (x, y, -w), (x, y, w), 0.25, caps=False)
            if not m.far:
                m.bar(FRAME, (x, y, -w), (x, top * (k + 1) / 5, w - 0.56), 0.18, caps=False)
    m.box(SHEET, -80, -70.5, 5.0, 12.5, -4.5, 4.5)
    for x in (-79.5, -71):
        for z in (-4, 4):
            m.box(FRAME, x - 0.35, x + 0.35, -0.6, 5, z - 0.35, z + 0.35, skip="b")
    m.turned(SHEET, [(0.8, 2.6), (3.6, 5.0)], 4, -75.2, 0, 45)


def stoves(m: Model, solid: bool = False) -> None:
    sides = 20 if m.near else 12 if not m.far else 7
    for i in range(4):
        x = -18 + i * 12
        r = 4.3
        if solid:
            m.turned("solid", [(r, -0.6), (r, 32), (0, 36)], 10, x)
            continue
        dome = [(r + 0.5, 30.5), (r + 0.5, 32), *((  (r + 0.5) * math.cos(math.pi / 2 * k / 4), 32 + 4.4 * math.sin(math.pi / 2 * k / 4)) for k in range(1, 4)), (0, 36.4)]
        m.turned("painted-metal #77706a", [(r, -0.6), (r, 30.5), *dome], sides, x)
        if m.far:
            continue
        for y in (6, 14, 22, 30.4):
            m.turned(RUST, [(r, y - 0.18), (r + 0.12, y - 0.18), (r + 0.12, y + 0.18), (r, y + 0.18)], sides, x)
        # Rust that ran down from the seams.
        for k in range(9):
            a = m.random.uniform(0, math.tau)
            top = m.random.choice((14, 22, 30))
            w = m.random.uniform(0.05, 0.12)
            low = top - m.random.uniform(2, 6)
            rr = r + 0.03
            facing(m, RUST, [(x + rr * math.cos(a - w), top, rr * math.sin(a - w)), (x + rr * math.cos(a + w), top, rr * math.sin(a + w)), (x + rr * math.cos(a), low, rr * math.sin(a))], (math.cos(a), 0, math.sin(a)))
        m.box(FRAME, x - 1.2, x + 1.2, 0, 4.5, r - 0.2, r + 1.6, skip="b")
        m.rod(SKIN, [(x, 3.4, r + 1.2), (x, 9, r + 1.4), (x, 9.6, r + 3.2)], 0.6, 8 if m.near else 5, up=(1, 0, 0))
    if solid:
        m.box("solid", -24, 24, 36.3, 36.5, -1.2, 1.2)
        m.box("solid", -24, 24, 8.6, 10.6, 6.6, 8.6)
        return
    # The hot blast main along the front, and a walkway over the domes.
    m.rod(SKIN, [(-24, 9.6, 7.6), (24, 9.6, 7.6)], 1.0, 12 if m.near else 7 if not m.far else 5)
    catwalk(m, (-24, 36.6, 0), (24, 36.6, 0), 2.0)
    if not m.far:
        for x in (-22, -12, 0, 12, 22):
            m.box(FRAME, x - 0.2, x + 0.2, -0.6, 8.7, 7.4, 7.8, skip="b")
        lattice(m, FRAME, 1.2, 1.2, -0.4, 36.5, 9, 0.18, 24.8, 0)


def chimney(m: Model, solid: bool = False) -> None:
    high = 84.0
    if solid:
        m.turned("solid", [(4.0, -0.8), (3.2, 30), (2.4, high)], 10)
        return
    sides = 24 if m.near else 14 if not m.far else 8

    def radius(y: float) -> float:
        return 2.3 + 1.7 * (1 - y / high) ** 1.5

    ys = [-0.8, 10, 24, 40, 56, 68]
    m.turned("concrete-cast #77716a", [(radius(max(0, y)), y) for y in ys], sides)
    for i in range(4):
        y0, y1 = 68 + 4 * i, 72 + 4 * i
        m.turned("painted-metal #a83a2c" if i % 2 == 0 else "painted-metal #cfcdc4", [(radius(y0), y0), (radius(y1), y1)], sides)
    m.turned(BLACK, [(radius(high), high), (radius(high) + 0.25, high), (radius(high) + 0.25, high - 0.9), (radius(high), high - 0.9)][::-1] + [(1.6, high), (1.5, high - 4), (0, high - 4)], sides)
    if m.far:
        return
    for y in (40.0, 68.0, 80.0):
        r = radius(y)
        n = 16
        ring = [(math.cos(math.tau * k / n), math.sin(math.tau * k / n)) for k in range(n)]
        for (ax, az), (bx, bz) in zip(ring, [*ring[1:], ring[0]]):
            for way in (1, -1):
                facing(m, GRATE, [(ax * r, y, az * r), (bx * r, y, bz * r), (bx * (r + 1.1), y, bz * (r + 1.1)), (ax * (r + 1.1), y, az * (r + 1.1))], (0, way, 0))
            handrail(m, (ax * (r + 1.1), y, az * (r + 1.1)), (bx * (r + 1.1), y, bz * (r + 1.1)))
        for a in (0.4, 2.5, 4.6):
            x, z = (r + 1.2) * math.cos(a), (r + 1.2) * math.sin(a)
            m.box("light-lantern #ff4030", x - 0.2, x + 0.2, y + 1.1, y + 1.5, z - 0.2, z + 0.2)
    if m.near:
        for y in range(2, 80, 2):
            r = radius(y)
            m.box(DARK, -0.3, 0.3, y - 0.03, y + 0.03, r - 0.05, r + 0.25)
        for s in (-0.3, 0.3):
            m.sweep(DARK, [(s, y, radius(max(0, y)) + 0.22) for y in (0, 10, 24, 40, 56, 68, 80)], rect(-0.03, 0.03, -0.03, 0.03), up=(0, 0, 1))


JUMP, RISE, KICK = 82.0, 7.0, 8.0
WIDTH = 6.4


def belt(z: float) -> float:
    """Height of the old belt, from its foot at z = 0 to where it was cut off."""
    t = -z / JUMP
    # The last few metres turn up, or a car would leave them with its nose going down.
    return RISE * (0.1 * t + 0.9 * t * t) + 0.01 * max(0.0, KICK - z - JUMP) ** 2


def jump(m: Model, solid: bool = False) -> None:
    """The belt is gone, so a car has the deck to itself. It is cut off over the road."""
    steps = 24 if m.near or solid else 14 if not m.far else 6
    zs = [-(JUMP - KICK) * i / steps for i in range(steps)] + [-JUMP + KICK * (1 - i / 4) for i in range(5)]
    w = WIDTH / 2
    for i, (z0, z1) in enumerate(zip(zs, zs[1:])):
        y0, y1 = belt(z0), belt(z1)
        facing(m, "solid" if solid else "rust #6a5a50" if i % 3 else "painted-metal #5a5653", [(-w, y0, z0), (w, y0, z0), (w, y1, z1), (-w, y1, z1)], (0, 1, 0))
        if y0 > 0.4 or not solid:
            facing(m, "solid" if solid else FRAME, [(-w, y0 - 0.35, z0), (w, y0 - 0.35, z0), (w, y1 - 0.35, z1), (-w, y1 - 0.35, z1)], (0, -1, 0))
        for s in (-1, 1):
            for way in (1, -1):
                facing(m, "solid" if solid else GALLERY, [(s * w, y0 - 0.35, z0), (s * w, y1 - 0.35, z1), (s * w, y1 + 0.75, z1), (s * w, y0 + 0.75, z0)], (way, 0, 0))
            if not solid and not m.far:
                m.bar(FRAME, (s * w, y0 + 0.75, z0), (s * w, y1 + 0.75, z1), 0.14, caps=False)
                m.bar(FRAME, (s * w, y0 - 0.45, z0), (s * w, y1 - 0.45, z1), 0.3, 0.5, caps=False)
    if solid:
        for z in (-36, -52, -66, -79):
            m.box("solid", -w, w, -0.6, belt(z) - 0.5, z - 0.5, z + 0.5, skip="bt")
        return
    for z in (-36, -52, -66, -79):
        y = belt(z) - 0.6
        for s in (-1, 1):
            m.bar(FRAME, (s * (w + 1.0), -0.6, z), (s * (w - 0.3), y, z), 0.4, caps=False)
        m.bar(FRAME, (-w, y, z), (w, y, z), 0.35)
        if not m.far:
            m.bar(FRAME, (-w - 0.8, 0.2, z), (w - 0.2, y, z), 0.2, caps=False)
            m.bar(FRAME, (w + 0.8, 0.2, z), (-w + 0.2, y, z), 0.2, caps=False)
    if m.far:
        return
    # What is left of the hoops of its roof, thinner towards the end.
    for i, z in enumerate((-20, -25, -30, -35, -42, -47, -56, -70)):
        y = belt(z) + 0.75
        whole = i not in (2, 5)
        points = [(w * math.cos(math.pi * k / 8), y + 3.6 * math.sin(math.pi * k / 8) ** 0.8, z) for k in range(9 if whole else 4)]
        m.rod(FRAME, points, 0.09, 5, up=(0, 0, 1))
    for z0, z1 in ((-20, -25), (-30, -35), (-42, -47)):
        for s in (0, 1):
            corners = [(w * math.cos(math.pi * k / 8) * 1.01, belt(z) + 0.75 + 3.64 * math.sin(math.pi * k / 8) ** 0.8, z) for z, ks in ((z0, (2, 3)), (z1, (3, 2))) for k in ks]
            facing(m, SHEET, corners, (1, 1, 0) if s else (-1, -1, 0))
    for i in range(8):
        # Warning stripes across the end and at the foot.
        x = -w + WIDTH * i / 8
        slot = YELLOW if i % 2 else BLACK
        m.box(slot, x, x + WIDTH / 8, belt(-JUMP) - 0.33, belt(-JUMP) + 0.012, -JUMP - 0.05, -JUMP + 0.02)
        flat(m, slot, [(x, -0.6), (x + WIDTH / 8, -0.6), (x + WIDTH / 8, -1.4), (x, -1.4)], 0.045)
    for s in (-1, 1):
        m.box("light-lantern #ff4030", s * w - 0.15, s * w + 0.15, belt(-JUMP) + 0.8, belt(-JUMP) + 1.1, -JUMP + 0.1, -JUMP + 0.4)


def piles(m: Model, solid: bool = False) -> None:
    """Three heaps in a row along x, against low walls of sleepers."""
    heaps = ((-17, 7.5, 5.4, "concrete-ground #6b3f30"), (0, 8.4, 6.2, "concrete-ground #2f2d2d"), (17, 6.8, 4.8, "concrete-ground #7d6f61"))
    n = 22 if m.near and not solid else 14 if not m.far else 8
    for x, r, h, slot in heaps:
        rings = [(1.0, 0.0), (0.72, 0.3), (0.45, 0.62), (0.2, 0.9), (0.0, 1.0)]
        points: list[Point3] = []
        for k, (rr, hh) in enumerate(rings[:-1]):
            for i in range(n):
                a = math.tau * i / n
                bump = 0.0 if k == 0 else 0.05 * math.sin(3 * a + x) + 0.04 * math.sin(7 * a + k)
                points.append((x + r * (rr + bump) * math.cos(a), h * hh - (0.4 if k == 0 else 0), r * (rr + bump) * math.sin(a)))
        points.append((x, h, 0))
        faces: list = []
        for k in range(len(rings) - 2):
            for i in range(n):
                j = (i + 1) % n
                faces.append((k * n + j, k * n + i, (k + 1) * n + i, (k + 1) * n + j))
        for i in range(n):
            faces.append(((len(rings) - 2) * n + (i + 1) % n, (len(rings) - 2) * n + i, len(points) - 1))
        m.add("solid" if solid else slot, points, faces)
    for x in (-26, -8.6, 8.9, 25):
        m.box("solid" if solid else "timber-weathered #5b4c3c", x - 0.2, x + 0.2, -0.6, 2.6, -7, 8, skip="b")


PARTS = {"furnace": furnace, "stoves": stoves, "chimney": chimney, "jump": jump, "piles": piles}


def build(params: dict) -> None:
    part = PARTS[params["part"]]
    build_levels(part, lambda m: part(m, True), 3, seed=2004)
