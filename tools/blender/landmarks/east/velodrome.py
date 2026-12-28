"""The national velodrome at Spytty, with its track.

x runs along the building and the front, with the car park, looks to +z. y 0 is the ground, and the floor inside the track. The
hall is 116 x 97 m, as in reality. A passage through the front block climbs to the top of the banking, which is lowest on the
straights, so that a car can drive in, roll down on to the track and lap it. A second door does the same at the back.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from shared import *  # noqa: E402, F403
from stadium import seats, tier  # noqa: E402

BLOCK = "concrete-block #c2b48d"
PANEL = "steel-cladding #d9dcd9"
ROOF = "steel-cladding #98a0a2"
CEILING = "painted-metal #c9ccca"
TRUSS = "painted-metal #e4e6e3"
PINE = ("painted-metal #c49a62", "painted-metal #bd9159", "painted-metal #caa26b")
AZURE = "painted-metal #2b7fb5"
COURT = "painted-metal #43735d"
LINE = "painted-metal #ecece6"

HALF = 58.0
BACK, FRONT = -48.5, 48.5
WING = 22.0
"""Where the hall ends and the block of rooms in front of it begins."""
ZC = -13.2
"""The middle of the track."""
STRAIGHT, RADIUS = 23.25, 25.0
"""Half the length of a straight, and the radius of the bends, at the black line."""
FLAT, STEEP = 12.0, 42.0
PROFILE = ((0.9, 1 / 3), (0.9, 2 / 3), (2.3, 1), (2.3, 1), (2.3, 1))
"""Widths of the boards from the inside out, and the share of the slope that each has."""
GATE = (-18.5, -11.5)
"""The way in, on both straights."""


def slope_at(s: float) -> float:
    """Banking in degrees. `s` is the distance from the start of a bend, which is pi * RADIUS long."""
    bend = math.pi * RADIUS
    inside = min(s, bend - s)
    t = max(0.0, min(1.0, (inside + 9) / 27))
    return FLAT + (STEEP - FLAT) * t * t * (3 - 2 * t)


def stations(step: float) -> list[tuple[float, float, float, float, float]]:
    """Points on the inner edge, once round: x, z, the way out (x, z) and the banking."""
    bend = math.pi * RADIUS
    result = []
    for side in (1, -1):
        # Along the straight at +z towards +x, then round the bend at +x, and the same the other way.
        count = round(2 * STRAIGHT / step)
        for i in range(count):
            x = -STRAIGHT + 2 * STRAIGHT * i / count
            near = max(-(x + STRAIGHT), -(STRAIGHT - x))
            result.append((side * x, ZC + side * RADIUS, 0.0, side * 1.0, slope_at(near)))
        count = round(bend / step)
        for i in range(count):
            a = math.pi * i / count
            result.append((side * (STRAIGHT + RADIUS * math.sin(a)), ZC + side * RADIUS * math.cos(a), side * math.sin(a), side * math.cos(a), slope_at(bend * i / count)))
    return result


def across(slope: float) -> list[Point]:
    """The banking's section: distance out and height, from the inner edge to the top."""
    points = [(0.0, 0.0)]
    for wide, share in PROFILE:
        a = math.radians(slope * share)
        points.append((points[-1][0] + wide * math.cos(a), points[-1][1] + wide * math.sin(a)))
    return points


TOP = across(FLAT)[-1][1]
"""Height of the banking on the straights, and of the ways in."""


def track(m: Model, step: float, solid: bool = False) -> None:
    ring = stations(step)
    n = len(ring)
    rows = [[(x + ox * d, y, z + oz * d) for d, y in across(slope)] for x, z, ox, oz, slope in ring]
    lengths = [math.dist(rows[i][0], rows[(i + 1) % n][0]) for i in range(n)]
    k = len(PROFILE)
    for j in range(k):
        slot = "solid" if solid else PINE[j % 3] if not m.far else PINE[0]
        points = [row[j] for row in rows] + [row[j + 1] for row in rows]
        faces = [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
        m.add(slot, points, [f[::-1] for f in faces] if up(points, faces[0]) < 0 else faces)
    # The wall below its top edge, seen from outside.
    points = [row[-1] for row in rows] + [(row[-1][0], -0.2, row[-1][2]) for row in rows]
    for i in range(n):
        x, z, ox, oz, _ = ring[i]
        j = (i + 1) % n
        facing(m, "solid" if solid else DARK, [points[i], points[j], points[j + n], points[i + n]], (ox, 0, oz))
    fence(m, ring, rows, solid)
    if solid or m.far:
        return
    # Lines: black, red and blue, and a white one to finish at.
    for at, wide, slot in ((0.22, 0.09, BLACK), (0.95, 0.09, "painted-metal #a3271f"), (2.6, 0.09, "painted-metal #1f4f9c")):
        for i in range(n):
            j = (i + 1) % n
            corners = [on_track(ring[i], at), on_track(ring[j], at), on_track(ring[j], at + wide), on_track(ring[i], at + wide)]
            facing(m, slot, corners, (0, 1, 0))
    if m.near:
        # The joints between the boards.
        for at in (0.55, 1.4, 2.1, 3.3, 4.0, 4.9, 5.6, 6.4, 7.2, 8.0):
            for i in range(n):
                j = (i + 1) % n
                facing(m, "painted-metal #a37d4b", [on_track(ring[i], at), on_track(ring[j], at), on_track(ring[j], at + 0.03), on_track(ring[i], at + 0.03)], (0, 1, 0))
    for x, wide, slot in ((8.0, 0.5, LINE), (8.15, 0.2, BLACK)):
        for a, b in ((0, 1.8), (1.8, 8.6)):
            corners = [on_track((xx, ZC + RADIUS, 0.0, 1.0, FLAT), w, 0.012 if slot == LINE else 0.018) for xx, w in ((x, a), (x + wide, a), (x + wide, b), (x, b))]
            facing(m, slot, corners, (0, 1, 0))


def up(points, face) -> float:
    a, b, c = (points[i] for i in face[:3])
    return (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])


def on_track(station, along: float, lift: float = 0.008) -> Point3:
    """A point on the boards, measured up the slope from the inner edge."""
    x, z, ox, oz, slope = station
    section = across(slope)
    gone = 0.0
    for (wide, _), (d0, y0), (d1, y1) in zip(PROFILE, section, section[1:]):
        if along <= gone + wide + 1e-6:
            t = (along - gone) / wide
            d, y = d0 + (d1 - d0) * t, y0 + (y1 - y0) * t
            return (x + ox * d, y + lift, z + oz * d)
        gone += wide
    return (x + ox * section[-1][0], section[-1][1] + lift, z + oz * section[-1][0])


def fence(m: Model, ring, rows, solid: bool) -> None:
    """White boards and a rail along the top, open at both ways in."""
    n = len(ring)
    for i in range(n):
        j = (i + 1) % n
        a, b = rows[i][-1], rows[j][-1]
        x = (a[0] + b[0]) / 2
        if abs(ring[i][2]) < 1e-6 and GATE[0] < x < GATE[1]:
            continue
        ox, oz = ring[i][2], ring[i][3]
        high = 1.15
        quad = [a, b, (b[0], b[1] + high, b[2]), (a[0], a[1] + high, a[2])]
        for s in (-1, 1):
            facing(m, "solid" if solid else WHITE, quad, (ox * s, 0, oz * s))
        if solid or m.far:
            continue
        stripe = [(p[0] - ox * 0.012, p[1] + h, p[2] - oz * 0.012) for p, h in ((a, 0.72), (b, 0.72), (b, 0.98), (a, 0.98))]
        facing(m, TEAL if (i // 6) % 2 else "painted-metal #a3271f", stripe, (-ox, 0, -oz))
        m.bar(STEEL, (a[0], a[1] + high, a[2]), (b[0], b[1] + high, b[2]), 0.07, caps=False)


def oval(shrink: float, count: int) -> list[Point]:
    """The outline of the floor inside the track, a distance in from its edge. Clockwise from above."""
    r = RADIUS - shrink
    points = []
    for side in (1, -1):
        for i in range(count + 1):
            a = math.pi * i / count
            points.append((side * (STRAIGHT + r * math.sin(a)), ZC + side * r * math.cos(a)))
    return points


def infield(m: Model) -> None:
    count = 24 if m.near else 12 if not m.far else 6
    flat(m, AZURE, oval(-0.02, count), 0.0)
    flat(m, COURT, oval(4.0, count), 0.006)
    if m.far:
        return
    # Three courts side by side.
    for cx in (-24, 0, 24):
        for x0, x1, z0, z1 in ((-7.6, 7.6, -14, -13.92), (-7.6, 7.6, 13.92, 14), (-7.6, -7.52, -14, 14), (7.52, 7.6, -14, 14), (-7.6, 7.6, -0.04, 0.04), (-2.5, 2.5, -8.2, -8.12), (-2.5, 2.5, 8.12, 8.2)):
            flat(m, LINE, [(cx + x0, ZC + z0), (cx + x1, ZC + z0), (cx + x1, ZC + z1), (cx + x0, ZC + z1)], 0.012)
    # The rail that keeps riders off the floor, with gaps at the straights.
    edge = oval(3.6, count)
    for a, b in zip(edge, edge[1:]):
        if min(abs(a[0]), abs(b[0])) > STRAIGHT:
            handrail(m, (a[0], 0, a[1]), (b[0], 0, b[1]), WHITE, 0.95, 1.6)
    from mathutils import Matrix  # noqa: PLC0415

    with m.at(-2, 0.014, ZC + RADIUS - 1.0), m.tilted(Matrix.Rotation(math.radians(-90), 4, "X")):
        m.text(LINE, "CASNEWYDD  NEWPORT", 1.5, 0, 0, 0, 0.0)
    if m.near:
        # Bikes on their stands, and the starting gate.
        for i in range(9):
            with m.at(-14 + i * 1.5, 0, ZC + 17.6, 78):
                for x in (-0.5, 0.5):
                    m.rod(BLACK, [(x + 0.33 * math.cos(math.tau * k / 12), 0.35 + 0.33 * math.sin(math.tau * k / 12), 0) for k in range(12)], 0.018, 4, up=(0, 0, 1), closed=True)
                frame = f"painted-metal {('#a3271f', '#e1e2dd', '#1f6f46')[i % 3]}"
                for a, b in (((-0.5, 0.35, 0), (-0.05, 0.3, 0)), ((-0.05, 0.3, 0), (-0.2, 0.85, 0)), ((-0.05, 0.3, 0), (0.38, 0.75, 0)), ((-0.18, 0.78, 0), (0.38, 0.8, 0)), ((0.38, 0.82, 0), (0.5, 0.35, 0))):
                    m.bar(frame, a, b, 0.035, caps=False)
                m.box(BLACK, -0.32, -0.08, 0.86, 0.9, -0.05, 0.05)
    m.box("painted-metal #c79a1e", -21, -20.2, 0, 1.0, ZC + 21.4, ZC + 23.4, skip="b")


def roof_at(z: float) -> float:
    """Underside of the roof: a long shallow curve, higher over the track."""
    if z > ZC:
        t = (z - ZC) / (FRONT + 2.5 - ZC)
        return 15.2 - 6.4 * t**1.7
    t = (ZC - z) / (ZC - BACK + 2.5)
    return 15.2 - 5.2 * t**1.9


def roof(m: Model, solid: bool = False) -> None:
    steps = 16 if m.near else 10 if not m.far else 6
    zs = [BACK - 2.5 + (FRONT - BACK + 5) * i / steps for i in range(steps + 1)]
    if ZC not in zs:
        zs = sorted([*zs, ZC])
    x = HALF + 2.4
    for z0, z1 in zip(zs, zs[1:]):
        y0, y1 = roof_at(z0), roof_at(z1)
        facing(m, "solid" if solid else ROOF, [(-x, y0 + 0.55, z0), (x, y0 + 0.55, z0), (x, y1 + 0.55, z1), (-x, y1 + 0.55, z1)], (0, 1, 0))
        facing(m, "solid" if solid else CEILING, [(-x, y0, z0), (x, y0, z0), (x, y1, z1), (-x, y1, z1)], (0, -1, 0))
        for s in (-1, 1):
            facing(m, "solid" if solid else "painted-metal #4e5557", [(s * x, y0, z0), (s * x, y1, z1), (s * x, y1 + 0.55, z1), (s * x, y0 + 0.55, z0)], (s, 0, 0))
        if m.near and not solid:
            # Standing seams.
            for i in range(41):
                sx = -x + 2 * x * i / 40
                m.bar("painted-metal #868e90", (sx, y0 + 0.57, z0), (sx, y1 + 0.57, z1), 0.05, caps=False)
    for z, s in ((zs[0], -1), (zs[-1], 1)):
        y = roof_at(z)
        facing(m, "solid" if solid else "painted-metal #4e5557", [(-x, y, z), (x, y, z), (x, y + 0.55, z), (-x, y + 0.55, z)], (0, 0, s))


def gable(m: Model, s: int, solid: bool) -> None:
    """An end wall: blocks up to the top of the banking and white panels above."""
    zs = [BACK, -36, -24, ZC, 0, 11, WING, 35, FRONT] if not m.far else [BACK, ZC, FRONT]
    low = 3.2
    for side in (s, -s):
        x = s * (HALF if side == s else HALF - 0.35)
        for z0, z1 in zip(zs, zs[1:]):
            facing(m, "solid" if solid else BLOCK, [(x, FOOT, z0), (x, FOOT, z1), (x, low, z1), (x, low, z0)], (side, 0, 0))
            facing(m, "solid" if solid else PANEL, [(x, low, z0), (x, low, z1), (x, roof_at(z1), z1), (x, roof_at(z0), z0)], (side, 0, 0))
    if solid or m.far:
        return
    # Teal columns stand off the wall and bow out to carry the edge of the roof.
    for z in (-46, -34, -22, -10, 2, 14) if s < 0 else (-46, -34, -22, -10, 2, 14, 26, 38):
        top = roof_at(z)
        bow = [(s * (HALF + 0.9 + 1.3 * math.sin(math.pi / 2 * k / 6) ** 3), top * k / 6 - (0.3 if k == 0 else 0), z) for k in range(7)]
        m.rod(TEAL, bow, 0.13, 8 if m.near else 5, up=(0, 0, 1))
        m.bar(TEAL, (s * HALF, top * 0.72, z), (s * (HALF + 1.7), top * 0.9, z), 0.12)


SIGN = (0.0, 19.0)


def windows(m: Model, x0: float, x1: float) -> None:
    """The long front: big square windows above and small ones below."""
    z = FRONT + 0.02
    count = round((x1 - x0) / 5.2)
    for i in range(count):
        x = x0 + (x1 - x0) * (i + 0.5) / count
        if GATE[0] - 3 < x < GATE[1] + 3 or SIGN[0] - 1.6 < x < SIGN[1] + 1.6:
            continue
        m.glass("office", x - 1.35, x + 1.35, 5.0, 7.5, z, 4.2)
        if not m.far:
            for k in range(4):
                m.box(DARK, x - 1.35 + k * 0.9 - 0.04, x - 1.35 + k * 0.9 + 0.04, 5.0, 7.5, z, z + 0.06, skip="kbt")
            for y in (5.0, 6.7, 7.5):
                m.box(DARK, x - 1.39, x + 1.39, y - 0.04, y + 0.04, z, z + 0.06, skip="k")
        if i % 3 == 1:
            m.glass("office", x - 0.55, x + 0.55, 1.6, 2.5, z, 0.5)


def rotunda(m: Model, solid: bool = False) -> None:
    """The entrance: a drum of glass under the eaves, between the blocks and the white panels."""
    cx, cz, r = 30.0, FRONT - 1.5, 5.4
    sides = 16 if m.near else 10 if not m.far else 6
    ring = [(cx - r * math.cos(math.pi * i / sides), cz + r * math.sin(math.pi * i / sides)) for i in range(sides + 1)]
    top = roof_at(FRONT + 2) - 0.9
    for (ax, az), (bx, bz) in zip(ring, ring[1:]):
        out = ((ax + bx) / 2 - cx, 0, (az + bz) / 2 - cz)
        if solid:
            facing(m, "solid", [(ax, FOOT, az), (bx, FOOT, bz), (bx, top, bz), (ax, top, az)], out)
            continue
        wide = math.dist((ax, az), (bx, bz))
        for k in range(3):
            y0, y1 = 0.1 + (top - 0.1) * k / 3, 0.1 + (top - 0.1) * (k + 1) / 3
            corners = [(ax, y0, az), (bx, y0, bz), (bx, y1, bz), (ax, y1, az)]
            facing(m, "glass-office", corners, out, [(0, 0.1), (wide, 0.1), (wide, y1 - y0), (0, y1 - y0)])
        if not m.far:
            m.bar(TEAL, (ax, 0, az), (ax, top, az), 0.09, caps=False)
            for k in range(1, 7 if m.near else 4):
                y = top * k / (7 if m.near else 4)
                m.bar(TEAL, (ax, y, az), (bx, y, bz), 0.07, caps=False)
    if solid:
        return
    # A green collar, on three columns that lean out.
    collar = [(cx + (x - cx) * 1.06, cz + (z - cz) * 1.06) for x, z in ring]
    m.prism(TEAL, collar, top, top + 0.8, bottom=True)
    if not m.far:
        for a in (35, 90, 145):
            x, z = cx + 6.6 * math.cos(math.radians(a)), cz + 6.6 * math.sin(math.radians(a))
            m.rod(TEAL, [(x, -0.3, z), (x, 5.5, z), (cx + (x - cx) * 1.25, top + 1.2, cz + (z - cz) * 1.25)], 0.12, 6, up=(0, 0, 1))
        m.box(DARK, cx - 1.6, cx + 1.6, 0.05, 2.5, cz + r - 0.05, cz + r + 0.12, skip="b")
        for x in (cx - 0.8, cx + 0.8):
            m.box("glass-clear", x - 0.7, x + 0.7, 0.15, 2.4, cz + r + 0.12, cz + r + 0.14, skip="kb")


def front(m: Model, solid: bool = False) -> None:
    """The block along the front, with the way in through it."""
    g0, g1 = GATE
    door = 4.8
    top = roof_at(FRONT)
    block, panel = ("solid", "solid") if solid else (BLOCK, PANEL)
    for x0, x1, slot in ((-HALF, g0, block), (g1, 36, block), (36, HALF, panel)):
        facing(m, slot, [(x0, FOOT, FRONT), (x1, FOOT, FRONT), (x1, top, FRONT), (x0, top, FRONT)], (0, 0, 1))
    facing(m, block, [(g0, door, FRONT), (g1, door, FRONT), (g1, top, FRONT), (g0, top, FRONT)], (0, 0, 1))
    # The passage and its floor.
    steps = [(FRONT + 0.4, -0.03), (FRONT - 1.2, -0.03), (WING + 3.5, TOP), (WING - 2.2, TOP)]
    for (z0, y0), (z1, y1) in zip(steps, steps[1:]):
        facing(m, "solid" if solid else CONCRETE, [(g0, y0, z0), (g1, y0, z0), (g1, y1, z1), (g0, y1, z1)], (0, 1, 0))
    for x, s in ((g0, 1), (g1, -1)):
        facing(m, "solid" if solid else "painted-metal #c9ccca", [(x, FOOT, FRONT), (x, FOOT, WING), (x, 6.4, WING), (x, 6.4, FRONT)], (s, 0, 0))
    ceiling = [(g0, door, FRONT), (g1, door, FRONT), (g1, 6.4, WING), (g0, 6.4, WING)]
    facing(m, "solid" if solid else CEILING, ceiling, (0, -1, 0))
    if solid:
        return
    m.box(TEAL, g0 - 0.35, g1 + 0.35, door, door + 0.45, FRONT, FRONT + 0.25, skip="k")
    for x in (g0 - 0.35, g1):
        m.box(TEAL, x, x + 0.35, -0.3, door, FRONT, FRONT + 0.25, skip="kb")
    for x in ((g0 + g1) / 2,):
        lettering(m, DARK, "TRAC  ·  TRACK", 0.95, 6.8, x, door + 0.85, FRONT, 0.06)
    if not m.far:
        for i in range(4):
            z = FRONT - 4 - i * 6
            y = door + 1.6 * (FRONT - z) / (FRONT - WING) - 0.06
            m.box("light-tube", -15.8, -14.2, y - 0.08, y, z - 0.12, z + 0.12, skip="t")
        # A stripe leads up the ramp.
        for x in (g0 + 0.3, g1 - 0.42):
            for (z0, y0), (z1, y1) in zip(steps, steps[1:]):
                facing(m, "painted-metal #c79a1e", [(x, y0 + 0.01, z0), (x + 0.12, y0 + 0.01, z0), (x + 0.12, y1 + 0.01, z1), (x, y1 + 0.01, z1)], (0, 1, 0))
        for x in (40, 44.8, 49.6, 54.4):
            m.rod(TEAL, [(x, -0.3, FRONT + 1.0), (x, 4.5, FRONT + 1.05), (x, 7.2, FRONT + 1.6), (x, top + 0.1, FRONT + 2.3)], 0.13, 6, up=(1, 0, 0))
        ribs(m, PANEL, 36, HALF, 0.4, top, FRONT, 1.0)
    # The name in both languages, on a board that is lit at night.
    m.box(DARK, SIGN[0] - 0.15, SIGN[1] + 0.15, 2.95, 7.35, FRONT, FRONT + 0.14, skip="k")
    facing(m, "painted-metal #17575c", [(SIGN[0], 3.1, FRONT + 0.15), (SIGN[1], 3.1, FRONT + 0.15), (SIGN[1], 7.2, FRONT + 0.15), (SIGN[0], 7.2, FRONT + 0.15)], (0, 0, 1))
    lettering(m, "light-sign #f2efe2", "FELODROM CASNEWYDD", 1.35, 16.8, 9.5, 5.55, FRONT + 0.16, 0.03)
    lettering(m, "light-sign #f2efe2", "NEWPORT VELODROME", 1.35, 16.8, 9.5, 3.6, FRONT + 0.16, 0.03)
    # A picture of the city's champion is on the real one. Here it is an invented race.
    m.box("painted-metal #18191b", -54.5, -47.5, 3.4, 7.8, FRONT, FRONT + 0.12, skip="k")
    if not m.far:
        lettering(m, "painted-metal #d99a1f", "GRAND PRIX", 0.95, 6.0, -51, 6.2, FRONT + 0.12, 0.02)
        lettering(m, WHITE, "CASNEWYDD", 0.8, 6.0, -51, 5.0, FRONT + 0.12, 0.02)
        lettering(m, WHITE, "250 M  ·  42°", 0.6, 6.0, -51, 3.9, FRONT + 0.12, 0.02)
    windows(m, -46, 23)
    rotunda(m)


def hall(m: Model, solid: bool = False) -> None:
    """Its long walls inside and at the back, the floor behind the fence, and the seats."""
    g0, g1 = GATE
    top = TOP
    plaster = "solid" if solid else "painted-metal #c3c8c6"
    block, panel = ("solid", "solid") if solid else (BLOCK, PANEL)
    # At the back.
    y = roof_at(BACK)
    for x0, x1, low in ((-HALF, g0, FOOT), (g0, g1, top + 4.6), (g1, HALF, FOOT)):
        mid = max(low, 3.4)
        if low < 3.4:
            facing(m, block, [(x0, low, BACK), (x1, low, BACK), (x1, mid, BACK), (x0, mid, BACK)], (0, 0, -1))
        facing(m, panel, [(x0, mid, BACK), (x1, mid, BACK), (x1, y, BACK), (x0, y, BACK)], (0, 0, -1))
        facing(m, plaster, [(x0, low, BACK + 0.35), (x1, low, BACK + 0.35), (x1, y, BACK + 0.35), (x0, y, BACK + 0.35)], (0, 0, 1))
    for x, s in ((g0, 1), (g1, -1)):
        facing(m, plaster, [(x, top - 0.1, BACK), (x, top - 0.1, BACK + 0.35), (x, top + 4.6, BACK + 0.35), (x, top + 4.6, BACK)], (s, 0, 0))
    if not solid and not m.far:
        m.box(TEAL, g0 - 0.35, g1 + 0.35, top + 4.6, top + 5.0, BACK - 0.2, BACK, skip="f")
        with m.at(0, 0, 0, 180):
            ribs(m, PANEL, -HALF, HALF, 3.4, y, -BACK, 1.2)
    # The wall between the track and the rooms, with the gallery cut into it.
    s0, s1, sill, head = 0.0, 46.0, top, 7.9
    y = roof_at(WING)
    pieces = [(-HALF, g0, FOOT, y), (g0, g1, 6.4, y), (g1, s0, FOOT, y), (s0, s1, head, y), (s1, HALF, FOOT, y), (s0, s1, FOOT, sill)]
    for x0, x1, a, b in pieces:
        facing(m, plaster, [(x0, a, WING), (x1, a, WING), (x1, b, WING), (x0, b, WING)], (0, 0, -1))
    deep = 6.2
    for x, s in ((s0, 1), (s1, -1)):
        facing(m, plaster, [(x, sill, WING), (x, sill, WING + deep), (x, head, WING + deep), (x, head, WING)], (s, 0, 0))
    facing(m, plaster, [(s0, sill, WING + deep), (s1, sill, WING + deep), (s1, head, WING + deep), (s0, head, WING + deep)], (0, 0, -1))
    facing(m, "solid" if solid else CEILING, [(s0, head, WING), (s1, head, WING), (s1, head, WING + deep), (s0, head, WING + deep)], (0, -1, 0))
    # Floors behind the fence.
    for z0, z1 in ((ZC + RADIUS + across(FLAT)[-1][0] - 0.02, WING + 0.6), (BACK, ZC - RADIUS - across(FLAT)[-1][0] + 0.02)):
        flat(m, "solid" if solid else CONCRETE, [(-24, z0), (46 if z0 > 0 else 24, z0), (46 if z0 > 0 else 24, z1), (-24, z1)], top)
    # They end in the corners at a board, because behind the bends is a drop.
    near, far = ZC + RADIUS + across(FLAT)[-1][0], ZC - RADIUS - across(FLAT)[-1][0]
    for x0, z0, x1, z1 in ((-24, near, -24, WING), (24, near, 46, near), (46, near, 46, WING + 0.6), (-24, BACK, -24, far), (24, BACK, 24, far)):
        for s in (1, -1):
            facing(m, "solid" if solid else WHITE, [(x0, top, z0), (x1, top, z1), (x1, top + 1.15, z1), (x0, top + 1.15, z0)], (s * (z1 - z0), 0, s * (x1 - x0)))
    gaps = ((-15.5, -14.3), (-0.6, 0.6), (14.3, 15.5))
    with m.at((s0 + s1) / 2, 0, WING + 0.6, 90):
        if solid:
            # As a slope, which feet climb at the gangways and in between.
            facing(m, "solid", [(0, top, -23), (0, top, 23), (-5.4, top + 2.9, 23), (-5.4, top + 2.9, -23)], (0, 1, 0))
        else:
            tier(m, 0, top - 0.02, 1, 0, 45.6, 7, 0.78, 0.4, gaps, first=1)
    if solid or m.far:
        return
    m.box(TEAL, -HALF + 0.4, HALF - 0.4, 8.5, 9.0, WING - 0.06, WING, skip="f")
    with m.at(-36, 0, WING - 0.02, 180):
        m.text(TEAL, "CROESO  WELCOME", 1.1, 0, 6.2, 0, 0.05)


def frame(m: Model) -> None:
    """Trusses, lamps and flags below the roof."""
    xs = [-46.4 + 11.6 * i for i in range(9)]
    zs = [BACK + 0.4 + (WING - BACK - 0.8) * i / 10 for i in range(11)]
    if not m.far:
        for x in xs:
            high = [(x, roof_at(z) - 0.25, z) for z in zs]
            low = [(x, roof_at(z) - 1.15 - 0.55 * math.sin(math.pi * i / 10), z) for i, z in enumerate(zs)]
            for line in (high, low):
                for a, b in zip(line, line[1:]):
                    m.bar(TRUSS, a, b, 0.16, caps=False)
            if m.near:
                for i in range(10):
                    m.bar(TRUSS, high[i] if i % 2 else low[i], low[i + 1] if i % 2 else high[i + 1], 0.09, caps=False)
    for i in range(8):
        x = -40.6 + 11.6 * i
        for z in (ZC - 29, ZC - 10, ZC + 10, ZC + 29):
            y = roof_at(z) - 1.9
            m.box("light-tube", x - 1.3, x + 1.3, y, y + 0.1, z - 0.22, z + 0.22)
            if m.near:
                m.box(STEEL, x - 1.35, x + 1.35, y + 0.1, y + 0.2, z - 0.27, z + 0.27)
                for d in (-1, 1):
                    m.box(STEEL, x + d - 0.015, x + d + 0.015, y + 0.2, y + 1.9, z - 0.015, z + 0.015, skip="tb")
    if m.far:
        return
    for i, x in enumerate(xs[1:-1]):
        # Hung along the middle.
        y = roof_at(ZC) - 4.4
        top, low = (("#e1e2dd", "#1f7a46"), ("#a3271f", "#a3271f"), ("#17181a", "#d99a1f"))[i % 3]
        for y0, y1, colour in ((y, y + 1.1, low), (y + 1.1, y + 2.2, top)):
            m.box(f"painted-metal {colour}", x - 0.02, x + 0.02, y0, y1, ZC - 1.8, ZC + 1.8)
    # The scoreboard over the far bend.
    m.box(BLACK, HALF - 1.1, HALF - 0.6, 8.2, 11.6, ZC - 4.2, ZC + 4.2)
    facing(m, "light-board #b9c98a", [(HALF - 1.12, 8.5, ZC - 3.9), (HALF - 1.12, 8.5, ZC + 3.9), (HALF - 1.12, 11.3, ZC + 3.9), (HALF - 1.12, 11.3, ZC - 3.9)], (-1, 0, 0))
    with m.at(HALF - 1.13, 0, ZC, -90):
        lettering(m, BLACK, "250 M", 1.0, 5.0, 0, 10.0, 0, 0.02)
        lettering(m, BLACK, "LAP  -:--.---", 0.75, 5.0, 0, 8.9, 0, 0.02)


def back_ramp(m: Model, solid: bool = False) -> None:
    """From the back door down to the grass."""
    g0, g1 = GATE
    z0, z1 = BACK + 0.4, BACK - 13.5
    slot = "solid" if solid else CONCRETE
    facing(m, slot, [(g0, TOP, z0), (g1, TOP, z0), (g1, TOP, BACK - 1.5), (g0, TOP, BACK - 1.5)], (0, 1, 0))
    facing(m, slot, [(g0, TOP, BACK - 1.5), (g1, TOP, BACK - 1.5), (g1, -0.1, z1), (g0, -0.1, z1)], (0, 1, 0))
    for x, s in ((g0, -1), (g1, 1)):
        facing(m, slot, [(x, FOOT, z0), (x, TOP, z0), (x, TOP, BACK - 1.5), (x, -0.1, z1), (x, FOOT, z1)], (s, 0, 0))
        if not solid:
            handrail(m, (x, TOP, BACK - 0.1), (x, TOP, BACK - 1.5), TEAL)
            handrail(m, (x, TOP, BACK - 1.5), (x, 0, z1 + 1), TEAL)


def shape(m: Model) -> None:
    roof(m)
    for s in (-1, 1):
        gable(m, s, False)
    front(m)
    hall(m)
    back_ramp(m)
    track(m, 1.6 if m.near else 3.4 if not m.far else 8.0)
    infield(m)
    frame(m)


def solid(m: Model) -> None:
    roof(m, True)
    for s in (-1, 1):
        gable(m, s, True)
    front(m, True)
    rotunda(m, True)
    hall(m, True)
    back_ramp(m, True)
    track(m, 1.0, True)
    flat(m, "solid", oval(-0.02, 40), 0.0)


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=48)
