"""The old Odeon on Clarence Place (Arthur Price for Harry Weedon, 1938): a tall brick fin with ribs over a round corner
entrance, pale tiles to its left and a drum with portholes to its right.

The corner looks towards +z. y 0 is the pavement there. The name of the cinema is invented.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from common import DARK, FELT, Model, build_levels, grid, light, math, pierced, rect, side  # noqa: E402

BRICK = "red-brick-old #6d4a3f"
BROWN = "brown-brick #5a4238"
BAND = "red-brick-old #5d3a31"
TILE = "render #d6cdb6"
JOINT = "render #a89f8b"
BLACK = "painted-metal #1d1e20"
CAP = "concrete-cast #8f8a80"
CREAM = "painted-metal #ddd5bf"
GREEN = "painted-metal #3f6a5a"
SIGN = "light-sign"
BOARD = "light-board"
FOOT = -1.4

LEFT, RIGHT = (-6.4, 0.0), (6.4, 0.0)
FAR_LEFT, FAR_RIGHT = (-15.6, -31.0), (13.4, -34.0)


def tiles(m: Model, x0: float, x1: float, y0: float, y1: float, z: float) -> None:
    """Joints of tiles that are laid like a basket's weave."""
    if m.far:
        return
    size = 0.92 if m.near else 1.84
    w = 0.016
    rows, columns = round((y1 - y0) / size), round((x1 - x0) / size)
    for i in range(rows + 1):
        y = y0 + (y1 - y0) * i / rows
        m.box(JOINT, x0, x1, y - w, y + w, z - 0.02, z + 0.008, skip="klrtb")
    for i in range(columns + 1):
        x = x0 + (x1 - x0) * i / columns
        m.box(JOINT, x - w, x + w, y0, y1, z - 0.02, z + 0.008, skip="klrtb")


def bands(m: Model, slot: str, x0: float, x1: float, y0: float, y1: float, step: float = 0.55) -> None:
    """Rows of bricks that stand out, one above the other."""
    if m.far:
        return
    for i in range(int((y1 - y0) / step)):
        y = y0 + i * step
        m.box(slot, x0, x1, y, y + step * 0.45, 0, 0.13, skip="k")


def tiled(m: Model) -> None:
    """To the left: three floors of pale tiles with strips of windows, and brick bands above."""
    with side(m, FAR_LEFT, LEFT) as long:
        h = long / 2
        windows = [rect(h - 7.6, h - 1.6, y, y + 1.35) for y in (4.3, 7.3, 10.3)]
        small = [rect(x, x + 1.3, y, y + 1.0) for y in (4.5, 7.5, 10.5) for x in (h - 14.5, h - 20.5)]
        corner = [rect(-h + 0.4, -h + 2.6, y, y + 1.35) for y in (4.3, 7.3, 10.3)]
        holes = [*windows, *small, *corner]
        pierced(m, TILE, BLACK, rect(-h, h, 3.4, 12.6), holes, 0.22)
        m.panel(BLACK, rect(-h, h, FOOT, 3.4))
        for hole in holes:
            light(m, "office", hole, DARK, 0.2, bars=(0.25, 0.5, 0.75) if hole in windows else (0.5,))
        if m.near:
            for hole in windows:
                x0, x1, y0, y1 = hole[0][0], hole[1][0], hole[0][1], hole[2][1]
                for a, b, c, d in ((x0 - 0.5, x1 + 0.3, y1, y1 + 0.32), (x0 - 0.5, x1 + 0.3, y0 - 0.32, y0), (x0 - 0.5, x0, y0, y1)):
                    m.box(BLACK, a, b, c, d, -0.02, 0.05, skip="k")
        tiles(m, -h, h, 3.4, 12.6, 0.012)
        for x in (-h + 3, -h + 7.5, -h + 12, -h + 16.5):
            m.box(CREAM, x - 0.85, x + 0.85, 0.7, 2.7, 0, 0.09, skip="k")
            m.box(BOARD if x < -h + 8 else BLACK, x - 0.72, x + 0.72, 0.83, 2.57, 0.09, 0.11, skip="k")
        m.box(BRICK, -h, h, 12.6, 15.0, -3, 0, skip="kb")
        bands(m, BAND, -h, h, 12.75, 14.9)
        m.box(CAP, -h, h, 15.0, 15.16, -3, 0.1, skip="k")
        if not m.far:
            m.text(CREAM, "TIVOLI", 1.5, -h + 7.5, 13.0, 0.14, 0.12)


def fin(m: Model) -> None:
    """The tower in the middle, in three steps, with four ribs like the pipes of an organ."""
    z0 = -9.0
    for x0, x1, top, out in ((-5.4, 4.6, 21.4, -1.6), (-4.4, 5.6, 19.8, -1.2)):
        m.box(BRICK, x0, x1, 4.0, top, z0, out, skip="b")
        m.box(CAP, x0 - 0.1, x1 + 0.1, top, top + 0.16, z0, out + 0.12)
    m.box(BRICK, -5.4, -4.2, 4.0, 21.4, z0, -0.7, skip="b")
    m.box(CAP, -5.5, -4.1, 21.4, 21.56, z0, -0.6)
    for i, top in enumerate((17.2, 16.6, 16.0, 15.4)):
        x = -2.6 + i * 2.15
        m.box(BRICK, x - 0.42, x + 0.42, 6.4, top, -1.3, -0.1, skip="kb")
        m.box(CAP, x - 0.5, x + 0.5, top, top + 0.14, -1.3, 0.0, skip="k")
        if not m.far:
            for k in range(int((top - 7) / 0.62)):
                y = 7 + k * 0.62
                m.box(BAND, x - 0.52, x + 0.52, y, y + 0.24, -1.3, 0.02, skip="k")
    # Its name, lit at night.
    if not m.far:
        m.text(SIGN, "TIVOLI", 1.25, 0.75, 18.05, -1.18, 0.1)


def entrance(m: Model) -> None:
    """A shallow curve of black tiles and doors, with a canopy and a pale board above."""
    steps = 10 if m.near else 5 if not m.far else 3
    bulge = 2.3

    def curve(out: float, half: float = 6.4):
        points = []
        for i in range(steps + 1):
            t = -1 + 2 * i / steps
            points.append((t * half, bulge * (1 - t * t) + out))
        return points

    wall = curve(0.0)
    m.prism(BLACK, [*wall, (6.4, -3), (-6.4, -3)], FOOT, 3.3, top=False)
    m.prism(TILE, [*curve(-0.5, 5.4), (5.4, -3), (-5.4, -3)], 3.9, 6.6)
    m.prism(BLACK, [*curve(-0.4, 5.5), (5.5, -3), (-5.5, -3)], 6.6, 6.8)
    canopy = [*curve(2.0, 7.6), (8.6, -1.4), (-8.6, -1.4)]
    m.prism(CREAM, canopy, 3.3, 3.62, bottom=True)
    m.prism(GREEN, [(x * 1.004, z + 0.02) for x, z in canopy], 3.62, 3.9)
    # Doors.
    if not m.far:
        for i in range(4):
            x = -3.9 + i * 2.6
            t = x / 6.4
            slope = math.degrees(math.atan2(2 * bulge * t / 6.4, 1))
            with m.at(x, 0, bulge * (1 - t * t) + 0.06, slope):
                m.box(CREAM, -0.98, 0.98, 0, 2.6, -0.1, 0.03, skip="kb")
                for a in (-0.46, 0.46):
                    m.glass("shop", a - 0.4, a + 0.4, 0.25, 2.35, 0.05, 0)
        for i in range(5):
            x = -5.2 + i * 2.6
            m.box("light-tube", x - 0.4, x + 0.4, 3.2, 3.27, 2.6 - abs(x) * 0.28, 2.85 - abs(x) * 0.28, skip="t")
    # The board over the canopy.
    points = curve(-0.42, 4.9)
    if not m.far:
        for (ax, az), (bx, bz) in zip(points, points[1:]):
            m.add(BOARD, [(ax, 4.45, az + 0.05), (bx, 4.45, bz + 0.05), (bx, 6.1, bz + 0.05), (ax, 6.1, az + 0.05)], [(0, 1, 2, 3)])
        for words, y, size in (("NOS CALAN", 5.35, 0.5), ("NEW YEAR DOUBLE BILL", 4.7, 0.36)):
            m.text(DARK, words, size, 0, y, bulge - 0.3, 0.03)


def drum(m: Model) -> None:
    """To the right: a turret with a round end, three portholes and a flat lid."""
    with side(m, RIGHT, FAR_RIGHT) as long:
        h = long / 2
        steps = 12 if m.near else 6 if not m.far else 3
        r = 2.6
        reach = 9.4
        plan = [(-h - 0.4, -3), (-h - 0.4, 0.5)]
        plan += [(-h + reach - r + r * math.sin(math.pi / 2 * i / steps), 0.5 + r * 0 - r + r * math.cos(math.pi / 2 * i / steps)) for i in range(steps + 1)]
        plan += [(-h + reach, -3)]
        m.prism(BRICK, plan, 3.4, 10.7, top=False)
        m.prism(BLACK, [(x, z) for x, z in plan], FOOT, 3.4, top=False)
        lid = [(x + (0.5 if x > -h + 2 else -0.1), z + (0.55 if z > -2.9 else 0)) for x, z in plan]
        m.prism(CAP, lid, 11.45, 11.7, bottom=True)
        m.prism(GREEN, plan, 10.7, 11.45, top=False)
        if not m.far:
            for i in range(3):
                x = -h + 0.9 + i * 2.0
                circle = [(x + 0.42 * math.cos(math.tau * k / 14), 8.4 + i * 0.35 + 0.42 * math.sin(math.tau * k / 14)) for k in range(14)]
                m.frame(CREAM, circle, 0.13, 0.45, 0.6)
                m.glass("office", x - 0.42, x + 0.42, 7.98 + i * 0.35, 8.82 + i * 0.35, 0.54)
            m.box(DARK, -h + 3.8, -h + 6.9, 5.0, 6.8, 0.3, 0.56, skip="k")
            m.glass("office", -h + 3.9, -h + 6.8, 5.1, 6.7, 0.58, 4)
            grid(m, CREAM, -h + 3.9, -h + 6.8, 5.1, 6.7, 1.0, 0.8, 0.58, 0.06, 0.05)
        # The long wall of the auditorium, which steps down to the rear.
        for a, b, top in ((-h + reach - 1, h - 14, 15.2), (h - 14, h - 5, 13.4), (h - 5, h, 11.6)):
            m.box(BRICK, a, b, 3.0, top, -4, -0.1, skip="kb")
            m.box(BROWN, a, b, FOOT, 3.0, -4, -0.06, skip="kb")
            m.box(CAP, a - 0.05, b + 0.05, top, top + 0.16, -4, 0.02)
            if a < 0 and not m.far:
                with m.at(0, 0, -0.1):
                    bands(m, BAND, a, a + 7, 12.0, 15.0)
        m.box(BRICK, -h, -h + reach, 10.7, 15.2, -6, -2.2, skip="kb")
        if not m.far:
            for x in (h - 13.6, h - 4.6):
                m.box(GREEN, x - 0.07, x + 0.07, 0, 11, -0.1, 0.06, skip="kb")
            for x in (h - 11, h - 8, h - 2.5):
                m.box(DARK, x - 0.55, x + 0.55, 4.6, 5.8, -0.1, 0.0, skip="k")
            m.box(DARK, h - 7.4, h - 5.6, 0, 2.4, -0.1, 0.02, skip="kb")
            m.box(TILE, -h + 11.4, -h + 15.0, 4.6, 7.6, -0.1, 0.02, skip="k")


def shape(m: Model) -> None:
    inside = [(-6.4, -3), (6.4, -3), (FAR_RIGHT[0] - 1, FAR_RIGHT[1]), (FAR_LEFT[0] + 1, FAR_LEFT[1])]
    m.prism(FELT, inside, 14.0, 14.3)
    with side(m, FAR_RIGHT, FAR_LEFT) as long:
        m.panel(BRICK, rect(-long / 2, long / 2, FOOT, 11.6))
        m.box(BRICK, -long / 2 + 3, long / 2 - 3, 11.6, 15.0, -4, -1, skip="kb")
    tiled(m)
    drum(m)
    fin(m)
    entrance(m)


def solid(m: Model) -> None:
    m.prism("solid", [LEFT, (0, 2.3), RIGHT, FAR_RIGHT, FAR_LEFT], FOOT, 15.0)
    m.box("solid", -5.4, 5.6, 14, 21.4, -9, -0.7, skip="b")
    m.box("solid", -7.6, 7.6, 3.3, 3.9, -1, 3.4)


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=46)
