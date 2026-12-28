"""Newport station's terminals and the covered bridge between them (Grimshaw and Atkins, 2010).

The south terminal's middle is at x = z = 0. x runs along the railway to the east and z to the south.
y is the height in the game's world, because the two terminals stand on very different ground.

One can walk through all of it: in at the south doors, up the stairs round the hall to platform 1 and to the bridge, over
the tracks, down to platforms 2 to 4, and out at the north doors.
"""

import math
import sys
from contextlib import contextmanager
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from mathutils import Vector  # noqa: E402
from parts import Model, build_levels, rect  # noqa: E402
from stair_solid import solid_steps  # noqa: E402

CLAD = "steel-cladding #aab1b4"
FIN = "painted-metal #c3c8c9"
FRAME = "painted-metal #4b5256"
CUSHION = "etfe"
OUTSIDE = ("steel-floodlit #b5ada0", "steel-floodlit #a5a29b", "steel-floodlit #979b9b", "steel-floodlit #8b9396")
"""The cushions from outside, from the eaves up. They glow far less than those one sees from inside: a dome is large."""
NAVY = "painted-metal #27314f"
DARK = "painted-metal #2a2f33"
ROOF = "roofing-felt"
CONCRETE = "concrete-cast"
SIGN = "light-sign"

RADIUS = 9.0
NORTH = -54.0
"""The other terminal's place along z."""
SOUTH_FLOOR, NORTH_FLOOR = 7.5, 18.5
DECK = 17.8
"""Floor of the bridge at its south end, high enough for trains and their wires. It climbs to the north floor."""
WAY = RADIUS - 2.75
TUBE_END = 0.956
"""Where the bridge opens into the north hall, as a share of its length."""
WHITE = "painted-metal #c9ccca"
PALE = "concrete-cast #a5a39c"
WALL = "rubble-stone #74675a"
BAYS = 32
RAILWAY = 17.5
"""How far the railway is turned from the x axis, in degrees."""
DOOR = 108.0
"""Where platform 1 touches the south drum, in degrees from east, anticlockwise."""
PLATFORM_1 = 12.79
INSIDE = RADIUS - 0.42
STAIRS = [(0.472, 5.995, 10.2), (0.685, 6.25, 10.62)]
"""Down to the island and to platform 4: where they leave the bridge, how far they go down, and how long they are."""


@contextmanager
def cut(m: Model, gone):
    """Leaves out every face whose middle is where `gone(x, y, z)` says."""
    add = m.add

    def keep(slot, points, faces, uvs=None):
        frame = m._frames[-1]
        placed = [frame @ Vector(p) for p in points]
        left = [i for i, face in enumerate(faces) if not gone(*(sum((placed[k] for k in face), Vector()) / len(face)))]
        if left:
            add(slot, points, [faces[i] for i in left], [uvs[i] for i in left] if uvs else None)

    m.add = keep
    yield
    m.add = add


def in_tube(x: float, y: float, z: float) -> bool:
    """Whether a place is in the way of someone on the bridge."""
    t = (1.5 - z) / 57
    if not 0 < t < TUBE_END + 0.01:
        return False
    cx, floor, _ = way(t)
    return abs(x - cx) < 2.62 and floor - 0.45 < y < floor + 3.75


def at_door(x: float, y: float, z: float) -> bool:
    away = abs((math.degrees(math.atan2(-z, x)) - DOOR + 180) % 360 - 180)
    return away < 9 and PLATFORM_1 - 0.1 < y < PLATFORM_1 + 2.6 and math.hypot(x, z) < RADIUS + 1


def open_bay(i: int) -> bool:
    return i in (BAYS - 1, 0, 1)


def gone(x: float, y: float, z: float) -> bool:
    return in_tube(x, y, z) or at_door(x, y, z)


def drum(m: Model, floor: float, eaves: float, crown: float, z: float, glass: float, facing: float, solid: bool) -> None:
    """A round terminal: glass at the foot, metal round its body and a dome of plastic cushions."""
    segments = 16 if m.far else 32 if not m.near else 64
    glazed = floor + glass
    with m.at(0, 0, z, facing):
        dome = [(RADIUS, eaves), (RADIUS - 0.25, eaves + (crown - eaves) * 0.28), (RADIUS - 1.2, eaves + (crown - eaves) * 0.55), (RADIUS - 3.0, eaves + (crown - eaves) * 0.8), (RADIUS - 5.4, crown)]
        body = [(RADIUS + 0.05, glazed), (RADIUS + 0.22, glazed + 0.15), (RADIUS + 0.28, (glazed + eaves) / 2), (RADIUS + 0.12, eaves), (RADIUS, eaves + 0.12)]
        if solid:
            for i in range(BAYS):
                if open_bay(i):
                    continue
                with m.at(0, 0, 0, 360 * i / BAYS):
                    m.box(CLAD, -0.87, 0.87, floor - 1, glazed, INSIDE, INSIDE + 0.15)
            rows = round((eaves - glazed) / 0.7)
            m.turned(CLAD, [(INSIDE, glazed + (eaves - glazed) * i / rows) for i in range(rows + 1)], 48)
            m.turned(CUSHION, refined([*dome, (0, crown + 0.6)], 3), 48)
            return
        # Close enough together for the openings to have straight edges.
        rows = 4 if m.far else 9
        m.turned(CLAD, [*body[:2], *(p for p in refined(body[1:4], rows)[1:]), body[4]], segments)
        # Doors and windows all round the foot, between steel posts.
        inner = RADIUS - 0.35
        for i in range(BAYS):
            a = 360 * i / BAYS
            width = 2 * inner * math.tan(math.pi / BAYS)
            way_in = open_bay(i)
            low = floor + 2.4 if way_in else floor + 0.08
            with m.at(0, 0, 0, a):
                if m.far and way_in:
                    m.box(DARK, -width / 2, width / 2, floor, low, inner - 0.3, inner - 0.2, skip="btlr")
                if m.far:
                    m.glass("office", -width / 2, width / 2, low, glazed, inner, floor + 0.05)
                else:
                    m.box("glass-clear", -width / 2, width / 2, low, glazed, inner, inner + 0.01, skip="kbtlr")
                if not m.far:
                    m.box(FRAME, width / 2 - 0.06, width / 2 + 0.06, floor if not way_in or i == 1 else low, glazed, inner - 0.02, inner + 0.12, skip="bt")
                if m.near:
                    for up in (2.29, 3.8):
                        if floor + up < glazed:
                            m.box(FRAME, -width / 2, width / 2, floor + up - 0.04, floor + up + 0.04, inner - 0.02, inner + 0.06, skip="lr")
                    if not way_in:
                        m.box(FRAME, -width / 2, width / 2, floor + 0.05, floor + 0.22, inner - 0.02, inner + 0.06, skip="lr")
        m.turned(DARK, [(inner, glazed - 0.02), (RADIUS + 0.05, glazed + 0.01)], segments)
        # The way in: a flat canopy with the name over it.
        roof = floor + 3.3
        if not m.far:
            m.box(FRAME, -3.2, 3.2, roof - 0.32, roof - 0.1, inner - 0.6, RADIUS + 2.4, chamfer=0.03)
            for x in (-2.9, 2.9):
                m.rod(FRAME, [(x, floor, RADIUS + 2.1), (x, roof - 0.3, RADIUS + 2.1)], 0.07, 8, up=(0, 0, 1))
            m.text("painted-metal #1f2f63", "NEWPORT · CASNEWYDD", 0.42, 0, roof + 0.02, RADIUS + 2.0, 0.07)
        if m.near:
            for i in range(120):
                a = math.tau * i / 120
                c, s = math.cos(a), math.sin(a)
                m.sweep(FIN, [((r + 0.05) * c, y, -(r + 0.05) * s) for r, y in refined(body[1:4], 3)], [(-0.025, -0.06), (0.025, -0.06), (0.025, 0.04), (-0.025, 0.04)], up=(c, 0, -s), caps=False)
        # Cushions swell between the ribs.
        ribs = 16
        if m.far:
            m.turned(OUTSIDE[1], dome, segments)
        else:
            across = 4 if m.near else 2
            fine = refined(dome, 3 if m.near else 1)
            count = ribs * across
            points, faces = [], []
            for row, (r, y) in enumerate(fine):
                for i in range(count):
                    a = math.tau * i / count
                    swell = 0.3 * math.sin(math.pi * (i % across) / across) * math.sin(math.pi * min(1, (row + 0.3) / len(fine)))
                    points.append(((r + swell * 0.7) * math.cos(a), y + swell, -(r + swell * 0.7) * math.sin(a)))
            for row in range(len(fine) - 1):
                for i in range(count):
                    j = (i + 1) % count
                    faces.append((row * count + i, row * count + j, (row + 1) * count + j, (row + 1) * count + i))
            part = len(faces) // len(OUTSIDE)
            for k, slot in enumerate(OUTSIDE):
                m.add(slot, points, faces[k * part:(k + 1) * part])
            for i in range(ribs):
                a = math.tau * i / ribs
                c, s = math.cos(a), math.sin(a)
                m.rod(FRAME if m.near else FIN, [((r + 0.04) * c, y + 0.05, -(r + 0.04) * s) for r, y in dome], 0.09, 5 if m.near else 4, up=(-s, 0, -c))
        inner_ring = RADIUS - 5.4
        m.turned(FIN, [(inner_ring + 0.35, crown - 0.15), (inner_ring + 0.42, crown + 0.12), (inner_ring + 0.1, crown + 0.22)], segments // 2)
        m.turned(DARK, [(inner_ring + 0.05, crown + 0.1), (inner_ring + 0.05, crown + 0.5)], segments // 2)
        m.turned(OUTSIDE[3], [(inner_ring + 0.5, crown + 0.5), (inner_ring + 0.45, crown + 0.62), (inner_ring * 0.6, crown + 0.95), (0, crown + 1.05)], segments // 2)


def refined(profile, by: int):
    return [(a[0] + (b[0] - a[0]) * k / by, a[1] + (b[1] - a[1]) * k / by) for a, b in zip(profile, profile[1:]) for k in range(by)] + [profile[-1]]


def way(t: float) -> tuple[float, float, float]:
    """The middle of the bridge's floor. It leaves each drum along its rim, on opposite sides."""
    ease = t * t * (3 - 2 * t)
    return (WAY * (1 - 2 * ease), DECK + 0.79 * ease, 1.5 + (NORTH - 3.0) * t)


def in_gap(x: float, y: float, z: float) -> bool:
    """The openings in the bridge's east side, where stairs go down."""
    for t, _, _ in STAIRS:
        cx, floor, cz = way(t)
        if abs(z - cz - (x - cx) * -0.3) < 1.45 and x > cx + 2.0 and floor + 0.01 < y < floor + 2.45:
            return True
    return False


def tube(m: Model, solid: bool) -> None:
    """The covered bridge: ribbed metal on both sides, windows between, and cushions on top."""
    steps = 10 if m.far else 114 if solid else 76 if m.near else 30
    path = [way(TUBE_END * i / steps) for i in range(steps + 1)]
    shell = [(-2.55, -0.55), (2.55, -0.55), (2.85, 0.6), (2.7, 2.4), (1.75, 3.7), (0, 4.05), (-1.75, 3.7), (-2.7, 2.4), (-2.85, 0.6)]
    if m.far:
        m.sweep(CLAD, path, shell)
        m.sweep(OUTSIDE[1], path, [(-1.6, 3.72), (1.6, 3.72), (0.9, 4.22), (-0.9, 4.22)])
        return
    floor = [(-2.5, -0.55), (2.5, -0.55), (2.5, 0), (-2.5, 0)]
    if solid:
        m.sweep(CLAD, path, floor)
        with cut(m, in_gap):
            for side in (-1, 1):
                m.sweep(CLAD, path, [(side * 2.55 - 0.04, 0.1), (side * 2.55 + 0.04, 0.1), (side * 2.55 + 0.04, 2.0), (side * 2.55 - 0.04, 2.0)], caps=False)
                m.sweep(CLAD, path, [(side * 2.55 - 0.04, 2.0), (side * 2.55 + 0.04, 2.0), (side * 2.55 + 0.04, 3.4), (side * 2.55 - 0.04, 3.4)], caps=False)
        m.sweep(CLAD, path, [(-2.55, 3.4), (2.55, 3.4), (1.75, 3.7), (0, 4.05), (-1.75, 3.7)])
        return
    m.sweep(PALE, path, floor)
    roof = [(2.76, 2.1), (2.7, 2.4), (1.75, 3.7), (0, 4.05), (-1.75, 3.7), (-2.7, 2.4), (-2.76, 2.1), (-2.64, 2.1), (-2.58, 2.36), (-1.68, 3.58), (0, 3.92), (1.68, 3.58), (2.58, 2.36), (2.64, 2.1)]
    with cut(m, in_gap):
        m.sweep(CLAD, path, roof)
        m.sweep(OUTSIDE[1], path, [(-1.6, 3.72), (1.6, 3.72), (0.9, 4.22), (-0.9, 4.22)])
        for side in (-1, 1):
            wall = [(2.5, -0.55), (2.55, -0.55), (2.85, 0.6), (2.8, 1.25), (2.68, 1.25), (2.72, 0.6), (2.5, 0.05)]
            m.sweep(CLAD, path, wall if side > 0 else [(-x, y) for x, y in reversed(wall)], caps=False)
            m.sweep("glass-clear", path, [(side * 2.72 - 0.01, 1.25), (side * 2.72 + 0.01, 1.25), (side * 2.7 + 0.01, 2.1), (side * 2.7 - 0.01, 2.1)], caps=False)
            for up in (1.22, 2.12):
                m.sweep(FIN, path, [(side * 2.75 - 0.12, up - 0.05), (side * 2.75 + 0.12, up - 0.05), (side * 2.75 + 0.12, up + 0.05), (side * 2.75 - 0.12, up + 0.05)], caps=False)
    ribs = 72 if m.near else 14
    for i in range(1, ribs):
        t = TUBE_END * i / ribs
        # Both sides alone, so that the way through stays free.
        x, y, z = way(t)
        for side in (-1, 1):
            if side > 0 and any(abs(t - at) < 0.031 for at, _, _ in STAIRS):
                continue
            points = [(side * px * 1.015, py) for px, py in ((2.55, -0.55), (2.85, 0.6), (2.76, 2.1), (2.7, 2.4), (1.75, 3.72), (0, 4.09))]
            for (ax, ay), (bx, by) in zip(points, points[1:]):
                m.bar(FIN if m.near else FRAME, (x + ax, y + ay, z), (x + bx, y + by, z), 0.09, 0.05, caps=False)
    for i in range(1, 12):
        x, y, z = way(TUBE_END * i / 12)
        m.box("light-tube", x - 0.05, x + 0.05, y + 3.72, y + 3.77, z - 0.8, z + 0.8, skip="t")


def pylon(m: Model, solid: bool) -> None:
    """On the island, where the bridge has to rest."""
    x, y, z = way(STAIRS[0][0])
    m.turned(CONCRETE, [(1.0, 9.0), (0.8, y - 2.6), (1.5, y - 1.0), (2.3, y - 0.52)], 8 if m.far or solid else 20, x, z)


def down(m: Model, solid: bool) -> None:
    """Covered stairs from the bridge to the platforms."""
    for t, rise, run in STAIRS:
        x, y, z = way(t)
        with m.at(x, y, z, RAILWAY):
            slot = CLAD if solid else PALE
            m.box(slot, 2.2, 4.05, -0.3, 0, -1.15, 1.15)
            foot = 4.0 + run
            if solid:
                solid_steps(m, (foot, -rise, 0), (4.0, 0, 0), round(rise / 0.168), (0, 1.1), sunk=True, slot=CLAD)
                for side in (-1.1, 1.1):
                    m.sweep(CLAD, [(2.6, 0, side), (4.0, 0, side), (foot, -rise, side)], [(-0.06, -0.3), (0.06, -0.3), (0.06, 1.15), (-0.06, 1.15)])
                continue
            count = 6 if m.far else round(rise / 0.168)
            for i in range(count):
                m.box(PALE, 4.0 + run * i / count, 4.0 + run * (i + 1) / count, -rise * (i + 1) / count - 0.05, -rise * (i + 1) / count, -1.05, 1.05, skip="bkf")
                m.box(DARK, 4.0 + run * i / count, 4.0 + run * i / count + 0.03, -rise * (i + 1) / count, -rise * i / count, -1.05, 1.05, skip="btkf")
            path = [(2.7, 0, 0), (4.0, 0, 0), (foot, -rise, 0)]
            for side in (-1, 1):
                m.sweep(CLAD, path, [(side * 1.1 - 0.06, -0.55), (side * 1.1 + 0.06, -0.55), (side * 1.16 + 0.06, 1.1), (side * 1.16 - 0.06, 1.1)])
            m.sweep(CLAD, path, [(-1.1, -0.55), (1.1, -0.55), (1.1, -0.36), (-1.1, -0.36)])
            if m.far:
                continue
            # A vault of clear cushions on hoops.
            arch = [(1.2 * math.cos(math.pi * i / 6), 1.95 + 0.72 * math.sin(math.pi * i / 6)) for i in range(7)]
            m.sweep("glass-cushion", path, [*arch, *((px * 0.98, py - 0.03) for px, py in reversed(arch))], caps=False)
            hoops = 9 if m.near else 4
            for i in range(hoops + 1):
                px = 4.0 + run * i / hoops
                py = -rise * i / hoops
                m.rod(FRAME, [(px, py + 1.05, 1.16), *((px, py + h, w) for w, h in arch), (px, py + 1.05, -1.16)], 0.04, 5, up=(1, 0, 0))


def curve(m: Model, slot: str, a0: float, a1: float, y0: float, y1: float, r0: float, r1: float, thick: float, count: int, walls: bool = True) -> None:
    """A floor or slope round the hall, between two angles in degrees."""
    points = []
    for i in range(count + 1):
        a, y = math.radians(a0 + (a1 - a0) * i / count), y0 + (y1 - y0) * i / count
        c, s = math.cos(a), math.sin(a)
        points += [(r0 * c, y, -r0 * s), (r1 * c, y, -r1 * s), (r0 * c, y - thick, -r0 * s), (r1 * c, y - thick, -r1 * s)]
    faces = []
    for i in range(count):
        p, q = 4 * i, 4 * i + 4
        faces += [(p, p + 1, q + 1, q), (p + 2, q + 2, q + 3, p + 3)]
        if walls:
            faces += [(p, q, q + 2, p + 2), (p + 1, p + 3, q + 3, q + 1)]
    m.add(slot, points, faces)


def hall(m: Model, solid: bool) -> None:
    """Inside the south drum: stairs round the wall up to platform 1, and on to a gallery and the bridge."""
    floor = SOUTH_FLOOR + 0.08
    r0, r1 = 6.3, INSIDE - 0.02
    flights = [(10, 88, floor, PLATFORM_1), (127, 209, PLATFORM_1, DECK)]
    levels = [(88, 127, PLATFORM_1), (209, 349, DECK)]
    slot = CLAD if solid else PALE
    for a0, a1, y in levels:
        curve(m, slot, a0, a1, y, y, r0, r1, 0.3, round((a1 - a0) / 6))
    for a0, a1, y0, y1 in flights:
        count = round((y1 - y0) / (0.168 if m.near or solid else 0.6))
        for i in range(count):
            step = (a1 - a0) / count
            y = y0 + (y1 - y0) * (i + 1) / count
            curve(m, slot, a0 + step * i, a0 + step * (i + 1), y, y, r0, r1, 0.2, 1)
            if solid:
                c, s = math.cos(math.radians(a0 + step * i)), math.sin(math.radians(a0 + step * i))
                m.add(slot, [(r0 * c, y, -r0 * s), (r0 * c, y - 0.2, -r0 * s), (r1 * c, y - 0.2, -r1 * s), (r1 * c, y, -r1 * s)], [(0, 1, 2, 3)])
    # Glass along the open side, with a steel rail. Its foot follows the floor.
    edge = [(10 + 78 * i / 12, floor + (PLATFORM_1 - floor) * i / 12) for i in range(13)]
    edge += [(127 + 82 * i / 12, PLATFORM_1 + (DECK - PLATFORM_1) * i / 12) for i in range(13)]
    edge += [(209 + 140 * i / 18, DECK) for i in range(1, 19)]
    rim = [((r0 + 0.05) * math.cos(math.radians(a)), y, -(r0 + 0.05) * math.sin(math.radians(a))) for a, y in edge]
    if solid:
        m.sweep(CLAD, rim, [(-0.04, -0.3), (0.04, -0.3), (0.04, 1.1), (-0.04, 1.1)])
    else:
        m.sweep("glass-clear", rim, [(-0.01, 0.05), (0.01, 0.05), (0.01, 1.0), (-0.01, 1.0)], caps=False)
        m.sweep(FIN, rim, [(-0.04, 1.0), (0.04, 1.0), (0.04, 1.07), (-0.04, 1.07)])
        m.sweep(NAVY, rim, [(-0.05, -0.34), (0.05, -0.34), (0.05, 0.06), (-0.05, 0.06)])
    if solid:
        # Nobody gets into the corner between the drum and the wall of platform 1.
        curve(m, slot, 118, 145, PLATFORM_1 + 1.2, PLATFORM_1 + 1.2, RADIUS - 0.2, RADIUS + 1.1, 7, 5)
    # The open end of the bridge, beside the gallery.
    m.box(CLAD, 3.4, 5.95, DECK - 0.5, DECK + 3.6, 1.42, 1.5)
    # Out to platform 1.
    with m.at(0, 0, 0, DOOR - 270):
        m.box(slot, -1.3, 1.3, PLATFORM_1 - 0.3, PLATFORM_1, INSIDE - 0.6, RADIUS + 0.6)
        if not solid:
            m.box(FRAME, -1.45, 1.45, PLATFORM_1 + 2.45, PLATFORM_1 + 2.7, INSIDE - 0.1, RADIUS + 0.9)
            for x in (-1.36, 1.36):
                m.box(FRAME, x - 0.09, x + 0.09, PLATFORM_1 - 0.3, PLATFORM_1 + 2.5, INSIDE - 0.1, RADIUS + 0.4)


def lining(m: Model, floor: float, eaves: float, crown: float, z: float, glass: float) -> None:
    """What one sees of a drum's wall and dome from inside."""
    glazed = floor + glass
    segments = 64 if m.near else 32
    rows = 8 if m.near else 4
    m.turned(WHITE, [(INSIDE, eaves + (glazed - eaves) * i / rows) for i in range(rows + 1)], segments, 0, z)
    dome = [(RADIUS - 0.12, eaves), (RADIUS - 0.4, eaves + (crown - eaves) * 0.28), (RADIUS - 1.3, eaves + (crown - eaves) * 0.55), (RADIUS - 3.1, eaves + (crown - eaves) * 0.8), (RADIUS - 5.4, crown - 0.1), (0, crown + 0.4)]
    m.turned(CUSHION, refined(dome, 2)[::-1], segments // 2, 0, z)
    if m.near:
        for i in range(16):
            a = math.tau * i / 16
            m.rod(FRAME, [((r - 0.08) * math.cos(a), y - 0.06, z - (r - 0.08) * math.sin(a)) for r, y in dome[:5]], 0.07, 4, up=(-math.sin(a), 0, -math.cos(a)))
        m.turned(FRAME, [(RADIUS - 5.3, crown - 0.14), (RADIUS - 5.3, crown - 0.3), (RADIUS - 5.5, crown - 0.3), (RADIUS - 5.5, crown - 0.1)][::-1], 32, 0, z)


def desk(m: Model, x: float, y: float, z: float, turn: float, words: str, solid: bool) -> None:
    with m.at(x, y, z, turn):
        if solid:
            m.box(CLAD, -1.8, 1.8, 0, 1.1, -0.4, 0.4)
            return
        m.box(NAVY, -1.8, 1.8, 0, 1.02, -0.4, 0.4, skip="b")
        m.box(PALE, -1.9, 1.9, 1.02, 1.1, -0.5, 0.5)
        m.box(FRAME, -1.8, 1.8, 2.3, 2.75, -0.05, 0.05)
        for k in (-1.7, 1.7):
            m.box(FRAME, k - 0.04, k + 0.04, 1.1, 2.3, -0.04, 0.04, skip="tb")
        for side in (0, 180):
            with m.at(0, 0, 0, side):
                m.text(SIGN, words, 0.2, 0, 2.43, 0.05, 0.01)


def terrace(m: Model, solid: bool) -> None:
    """Paving outside the north doors, level with the hill to the west, with steps down to the street."""
    y = NORTH_FLOOR + 0.06
    slot = CLAD if solid else PALE
    x0, x1, z0, z1 = -13.5, 8.0, NORTH - 15.2, NORTH - 6.0
    m.box(CLAD if solid else WALL, x0, x1, y - 5, y - 0.35, z0, z1, skip="bt")
    m.box(slot, x0, x1, y - 0.35, y, z0 - (0 if solid else 0.08), z1, skip="b")
    drop, run = 1.75, 3.2
    if solid:
        solid_steps(m, (-5.5, y - drop, z0 - run), (-5.5, y, z0), 10, (3.5, 0), sunk=True, slot=CLAD)
    else:
        for i in range(10):
            m.box(PALE, -9.0, -2.0, y - drop - 1.6, y - drop * i / 10 - 0.175, z0 - run * (i + 1) / 10, z0 - run * i / 10, skip="b")
    for a, b in (((x0 + 3.0, z0), (-9.0, z0)), ((-2.0, z0), (x1, z0)), ((x1, z0), (x1, z1 + 1.0))):
        path = [(a[0], y, a[1]), (b[0], y, b[1])]
        if solid:
            m.sweep(CLAD, path, [(-0.05, 0), (0.05, 0), (0.05, 1.1), (-0.05, 1.1)])
            continue
        m.sweep(FIN, path, [(-0.035, 1.02), (0.035, 1.02), (0.035, 1.09), (-0.035, 1.09)])
        long = math.dist(a, b)
        count = round(long / (0.16 if m.near else 1.6))
        for i in range(count + 1):
            x, z = (a[k] + (b[k] - a[k]) * i / count for k in range(2))
            m.box(FIN, x - 0.012, x + 0.012, y, y + 1.05, z - 0.012, z + 0.012, skip="tb")


def wing(m: Model, z: float, floor: float, solid: bool) -> None:
    """A low block of offices beside each drum."""
    x0, x1, z0, z1, top = RADIUS - 1.2, RADIUS + 14, z - 5.6, z + 1.2, floor + 4.3
    m.box(CONCRETE, x0, x1, floor - 8, floor + 0.3, z0, z1, skip="bl")
    m.box(NAVY, x0, x1, floor + 0.3, top, z0, z1, skip="btl")
    m.box(FIN, x0, x1 + 0.7, top, top + 0.5, z0 - 0.7, z1 + 0.7, chamfer=0.06)
    if solid:
        return
    m.box(ROOF, x0 + 0.4, x1 + 0.3, top + 0.5, top + 0.52, z0 - 0.3, z1 + 0.3, skip="blrfk")
    for turn, zz in ((0, z1), (180, -z0)):
        for i in range(7):
            x = x0 + 2.2 + i * 1.78
            with m.at(0, 0, 0, turn):
                a = x if turn == 0 else -x - 1.4
                m.glass("office", a, a + 1.4, floor + 0.6, top - 0.7, zz + 0.03, floor + 0.3)
                if not m.far:
                    m.frame(FRAME, [(a, floor + 0.6), (a + 1.4, floor + 0.6), (a + 1.4, top - 0.7), (a, top - 0.7)], 0.07, zz, zz + 0.09)


def station(m: Model, solid: bool = False) -> None:
    # Floor, eaves, crown, place and height of the glass.
    south, north = (SOUTH_FLOOR, DECK + 1.1, DECK + 5.0, 0, 5.0), (NORTH_FLOOR, NORTH_FLOOR + 5.2, NORTH_FLOOR + 8.2, NORTH, 3.3)
    for floor, z in ((SOUTH_FLOOR, 0), (NORTH_FLOOR, NORTH)):
        m.turned(CONCRETE, [(RADIUS + 0.5, floor - 6), (RADIUS + 0.5, floor + 0.08), (0, floor + 0.08)], 8 if m.far else 32, 0, z)
    with cut(m, gone):
        drum(m, *south, 10, solid)
        drum(m, *north, 190, solid)
        if not solid and not m.far:
            lining(m, *south)
            lining(m, *north)
    tube(m, solid)
    pylon(m, solid)
    down(m, solid)
    wing(m, 0.5, SOUTH_FLOOR, solid)
    wing(m, NORTH + 2.2, NORTH_FLOOR, solid)
    terrace(m, solid)
    if m.far:
        return
    hall(m, solid)
    desk(m, -1.5, SOUTH_FLOOR + 0.08, -3.4, 0, "Tocynnau · Tickets", solid)
    desk(m, 2.6, NORTH_FLOOR + 0.08, NORTH + 3.2, 180, "Tocynnau · Tickets", solid)


def build(_params: dict) -> None:
    build_levels(station, lambda m: station(m, solid=True), seed=29)
