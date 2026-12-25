"""St Cadoc's church at Caerleon: red-brown sandstone with pale windows, three gables and a battlemented tower.

The church runs along x with its altar at the right end, as seen from the front (+z), which is its south side. y 0 is
the churchyard. Sizes are in docs/reference/north.md.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from parts import Model, arch, build_levels, rect  # noqa: E402

STONE = "rubble-stone #93806f"
DARK = "rubble-stone #7d6d60"
PALE = "bath-stone #b9a888"
SLATE = "slate-roof #4d5157"
OAK = "timber-painted #5b3f2a"
LEAD = "painted-metal #5d6469"
GLASS = "glass-stained #3a4650"
GOLD = "painted-metal #b8923c"
WHITE = "painted-metal #d9d6ca"
BLACK = "painted-metal #1f2224"

FOOT = -2.5


def lancet(m: Model, x: float, y: float, width: float, height: float, lights: int = 1) -> list:
    """The outline of a pointed window. Draws its stone and glass in front of a wall at z = 0."""
    steps = 6 if m.near else 3
    hole = arch(x, y, width, height, width * 0.72, steps, pointed=True)
    if m.far:
        m.panel(GLASS, hole, [], 0.04)
        return hole
    m.panel(GLASS, hole, [], -0.22)
    m.frame(PALE, hole, 0.24, -0.25, 0.07)
    if lights > 1 and m.near:
        spring = y + height - width * 0.72
        for i in range(1, lights):
            px = x - width / 2 + width * i / lights
            m.box(PALE, px - 0.055, px + 0.055, y, spring + width * (0.45 if lights % 2 == 0 or lights > 2 else 0.2), -0.22, -0.08, skip="kbt")
        step = width / lights
        for i in range(lights):
            cx = x - width / 2 + step * (i + 0.5)
            m.sweep(PALE, [(cx + (step / 2) * math.cos(math.pi * k / 6), spring - 0.05 + step * 0.75 * math.sin(math.pi * k / 6), -0.15) for k in range(7)], [(-0.04, -0.06), (0.04, -0.06), (0.04, 0.06), (-0.04, 0.06)], up=(0, 0, 1))
        m.box(PALE, x - width / 2, x + width / 2, y + (height - width * 0.72) * 0.48, y + (height - width * 0.72) * 0.48 + 0.09, -0.21, -0.1, skip="klr")
    return hole


def buttress(m: Model, x: float, high: float, out: float = 0.9) -> None:
    """A stepped pier against a wall at z = 0."""
    if m.far:
        m.box(STONE, x - 0.32, x + 0.32, FOOT, high, 0, out * 0.7, skip="kb")
        return
    m.box(STONE, x - 0.36, x + 0.36, FOOT, high * 0.55, 0, out, skip="kb")
    m.loft(PALE, [rect(x - 0.38, x + 0.38, high * 0.55, high * 0.55 + 0.42), rect(x - 0.38, x + 0.38, high * 0.55, high * 0.55 + 0.06)], [out * 0.5, out + 0.03])
    m.box(STONE, x - 0.33, x + 0.33, high * 0.55, high * 0.94, 0, out * 0.55, skip="kb")
    m.loft(PALE, [rect(x - 0.35, x + 0.35, high * 0.94, high + 0.12), rect(x - 0.35, x + 0.35, high * 0.94, high * 0.94 + 0.05)], [0.0, out * 0.58])


def cross(m: Model, x: float, y: float, z: float) -> None:
    m.box(PALE, x - 0.16, x + 0.16, y, y + 0.22, z - 0.16, z + 0.16, skip="b")
    m.box(PALE, x - 0.06, x + 0.06, y + 0.2, y + 1.0, z - 0.06, z + 0.06, skip="b")
    m.box(PALE, x - 0.28, x + 0.28, y + 0.58, y + 0.7, z - 0.055, z + 0.055)


def body(m: Model, x0: float, x1: float, z0: float, z1: float, eaves: float, ridge: float, east, west: bool = True) -> None:
    """A long room under a slate roof along x. `east` draws the window of its right gable."""
    mid, half = (z0 + z1) / 2, (z1 - z0) / 2
    for side, turn in ((1, 90), (-1, -90)):
        if side < 0 and not west:
            continue
        with m.at(x1 if side > 0 else x0, 0, mid, turn):
            outline = [(-half, FOOT), (half, FOOT), (half, eaves), (0, ridge), (-half, eaves)]
            hole = east(m) if side > 0 and east else None
            m.panel(STONE, outline, [hole] if hole and not m.far else [], 0, -0.4, reveal=PALE, inside="", rim=False)
            for s in (-1, 1):
                # Pale copings stand above the slates.
                a, b = (s * (half + 0.12), eaves - 0.12), (0, ridge + 0.02)
                m.bar(PALE, (a[0], a[1] + 0.2, -0.12), (b[0], b[1] + 0.2, -0.12), 0.42 if m.far else 0.5, 0.26)
            cross(m, 0, ridge + 0.28, -0.12)
    for s in (-1, 1):
        low, high = (z1 + 0.35, eaves - 0.25) if s > 0 else (z0 - 0.35, eaves - 0.25), ridge
        z, y = low
        order = (0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)
        m.add(SLATE, [(x0 + 0.3, y, z), (x1 - 0.3, y, z), (x1 - 0.3, high, mid), (x0 + 0.3, high, mid)], [order])
        if not m.far:
            m.box(LEAD, x0 + 0.3, x1 - 0.3, y - 0.14, y, *sorted((z - s * 0.02, z + s * 0.12)))


def tower(m: Model) -> None:
    x, z, half, top = -17.0, -1.0, 3.1, 14.2
    for turn in (0, 90, 180, 270):
        with m.at(x, 0, z, turn):
            with m.at(0, 0, half):
                holes = []
                if turn != 90:
                    holes.append(lancet(m, 0, 10.0, 1.3, 2.5, 2))
                    if turn in (0, 270):
                        holes.append(lancet(m, 0, 4.4, 0.7, 1.9))
                m.panel(STONE, rect(-half, half, FOOT, top), [] if m.far else holes, 0, -0.3, reveal=PALE, inside="", rim=False)
                if turn == 0:
                    clock(m, 8.4)
                for y in (3.6, 9.1, top - 0.1):
                    m.box(PALE, -half - 0.1, half + 0.1, y, y + 0.22, 0, 0.14, skip="k")
                count = 4
                for i in range(count):
                    cx = -half + 0.45 + (2 * half - 0.9) * i / (count - 1)
                    m.box(STONE, cx - 0.45, cx + 0.45, top + 0.7, top + 1.4, -0.35, 0.08, skip="b")
                    if not m.far:
                        m.box(PALE, cx - 0.5, cx + 0.5, top + 1.4, top + 1.52, -0.42, 0.14)
                m.box(STONE, -half - 0.08, half + 0.08, top + 0.1, top + 0.72, -0.35, 0.08, skip="b")
                for s in (-1, 1):
                    with m.at(s * (half - 0.35), 0, 0):
                        buttress(m, 0, 8.6, 0.8)
    m.box(LEAD, x - half + 0.2, x + half - 0.2, top, top + 0.15, z - half + 0.2, z + half - 0.2, skip="b")
    if not m.far:
        m.turned(WHITE, [(0.05, top), (0.03, top + 5)], 6, x, z)
        m.box(STONE, x - half - 0.2, x - half + 1.3, FOOT, top + 1.9, z - half - 0.2, z - half + 1.3, skip="b")


def clock(m: Model, y: float) -> None:
    sides = 20 if m.near else 10
    ring = [(0.62 * math.cos(math.tau * i / sides), y + 0.62 * math.sin(math.tau * i / sides)) for i in range(sides)]
    m.panel(BLACK, ring, [], 0.09, 0)
    if m.near:
        for i in range(12):
            a = math.tau * i / 12
            m.bar(GOLD, (0.46 * math.sin(a), y + 0.46 * math.cos(a), 0.1), (0.56 * math.sin(a), y + 0.56 * math.cos(a), 0.1), 0.04, 0.02)
        for length, turn in ((0.3, 100), (0.46, 0)):
            a = math.radians(turn)
            m.bar(GOLD, (0, y, 0.11), (length * math.sin(a), y + length * math.cos(a), 0.11), 0.05, 0.02)


def porch(m: Model, x: float, z: float) -> None:
    with m.at(x, 0, z):
        half, eaves, ridge = 1.9, 2.5, 4.4
        door = arch(0, 0, 1.9, 2.9, 1.2, 6 if m.near else 3, pointed=True)
        with m.at(0, 0, 3.0):
            m.panel(STONE, [(-half, FOOT), (half, FOOT), (half, eaves), (0, ridge), (-half, eaves)], [] if m.far else [door], 0, -0.4, reveal=PALE, inside="", rim=False)
            if not m.far:
                m.frame(PALE, door, 0.26, -0.02, 0.08, sill=False)
            for s in (-1, 1):
                m.bar(PALE, (s * (half + 0.1), eaves + 0.05, -0.1), (0, ridge + 0.2, -0.1), 0.4, 0.22)
            m.box(OAK, -1.0, 1.0, 0, 3.0, -0.5, -0.36 if not m.far else 0.02, skip="kb")
            cross(m, 0, ridge + 0.25, -0.1)
        for s, turn in ((-1, -90), (1, 90)):
            with m.at(s * half, 0, 1.5, turn):
                m.panel(STONE, rect(-1.5, 1.5, FOOT, eaves))
            order = (0, 1, 2, 3) if s < 0 else (3, 2, 1, 0)
            m.add(SLATE, [(s * (half + 0.25), eaves - 0.2, 0), (s * (half + 0.25), eaves - 0.2, 2.9), (0, ridge, 2.9), (0, ridge, 0)], [order])


CHANCEL = (6.0, 15.5, -4.6, 1.6, 5.6, 10.2)
NAVE = (-14.0, 6.0, -4.9, 1.9, 6.4, 11.4)
SOUTH = (-9.0, 11.0, 1.9, 7.4, 4.6, 8.8)
NORTH = (-12.0, 9.0, -10.0, -4.9, 4.4, 8.4)


def long_side(m: Model, room: tuple, front: bool, windows: list[tuple], skip: tuple[float, float] | None = None) -> None:
    x0, x1, z0, z1, eaves, _ = room
    mid, half = (x0 + x1) / 2, (x1 - x0) / 2
    with m.at(mid, 0, z1 if front else z0, 0 if front else 180):
        holes = [lancet(m, (x - mid) * (1 if front else -1), y, w, h, n) for x, y, w, h, n in windows]
        m.panel(STONE, rect(-half, half, FOOT, eaves), [] if m.far else holes, 0, -0.4, reveal=PALE, inside="", rim=False)
        m.box(PALE, -half, half, 0.55, 0.75, 0, 0.1, skip="k")
        places = sorted(x for x, *_ in windows)
        for a, b in zip(places, places[1:]):
            x = ((a + b) / 2 - mid) * (1 if front else -1)
            if not skip or not skip[0] < (a + b) / 2 < skip[1]:
                buttress(m, x, eaves - 0.5)


def church(m: Model) -> None:
    body(m, *CHANCEL, lambda m: lancet(m, 0, 2.0, 3.0, 5.6, 5))
    body(m, *NAVE, None)
    body(m, *SOUTH, lambda m: lancet(m, 0, 1.7, 2.6, 4.7, 4))
    body(m, *NORTH, lambda m: lancet(m, 0, 1.7, 2.2, 4.0, 3))
    long_side(m, CHANCEL, True, [(13.2, 1.8, 1.5, 2.9, 2)])
    long_side(m, NAVE, True, [(-11.4, 2.0, 1.5, 3.4, 2)])
    long_side(m, SOUTH, True, [(-7.4, 1.6, 1.4, 2.5, 2), (0.6, 1.6, 1.4, 2.5, 2), (4.6, 1.6, 1.4, 2.5, 2), (8.8, 1.6, 1.4, 2.5, 2)], skip=(-6, 0))
    long_side(m, NORTH, False, [(-10, 1.6, 1.3, 2.4, 2), (-5.5, 1.6, 1.3, 2.4, 2), (-1, 1.6, 1.3, 2.4, 2), (3.5, 1.6, 1.3, 2.4, 2), (7.4, 1.6, 1.3, 2.4, 2)])
    long_side(m, CHANCEL, False, [(13.0, 1.8, 1.5, 2.9, 2)])
    for room in (CHANCEL, SOUTH):
        x1, z1 = room[1], room[3]
        with m.at(x1, 0, z1, 45):
            buttress(m, 0, room[4] - 0.3, 1.2)
    tower(m)
    porch(m, -3.6, SOUTH[3])


def solid(m: Model) -> None:
    for x0, x1, z0, z1, eaves, ridge in (CHANCEL, NAVE, SOUTH, NORTH):
        m.box("solid", x0, x1, FOOT, eaves, z0, z1, skip="b")
        m.prism("solid", [(x0, z0 - 0.3), (x1, z0 - 0.3), (x1, z1 + 0.3), (x0, z1 + 0.3)], eaves - 0.2, ridge, taper=[(x0, (z0 + z1) / 2 - 0.05), (x1, (z0 + z1) / 2 - 0.05), (x1, (z0 + z1) / 2 + 0.05), (x0, (z0 + z1) / 2 + 0.05)])
    m.box("solid", -20.2, -13.8, FOOT, 14.4, -4.2, 2.2, skip="b")
    for x0, x1, z0, z1 in ((-20.2, -13.8, -4.2, -3.8), (-20.2, -13.8, 1.8, 2.2), (-20.2, -19.8, -4.2, 2.2), (-14.2, -13.8, -4.2, 2.2)):
        m.box("solid", x0, x1, 14.2, 15.6, z0, z1, skip="b")
    z = SOUTH[3]
    for x in (-5.4, -1.8):
        m.box("solid", x - 0.2, x + 0.2, FOOT, 2.6, z, z + 3, skip="b")
    m.box("solid", -5.6, -1.6, 3.0, 4.4, z, z + 3)


def build(_params: dict) -> None:
    build_levels(church, solid, seed=1867)
