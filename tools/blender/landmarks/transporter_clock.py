"""The clock in John Frost Square: a small Transporter Bridge in steel, with the dial in the middle of its boom.

A new design. The real square had a kinetic clock by Andy Plant from 1992 to 2008, and this one copies nothing from it.
People walk under the boom, which runs along x. y 0 is the paving.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from parts import Model, build_levels  # noqa: E402

STEEL = "painted-metal #c9cfd2"
BLUE = "painted-metal #3f6f93"
CREAM = "painted-metal #ece6d4"
DARK = "painted-metal #23282c"
FACE = "light-sign"
BASE = "dressed-stone"
HALF = 3.7
"""Half the distance between the towers."""
BOOM, TOP, DIAL, MIDDLE = 6.4, 9.6, 1.55, 7.0


def tower(m: Model, x: float) -> None:
    """Four legs that lean together, with crossed braces."""
    side = 1 if x > 0 else -1
    m.box(BASE, x - 0.95, x + 0.95, -0.5, 0.55, -1.15, 1.15, skip="b", chamfer=0 if m.far else 0.05)
    levels = 7

    def leg(i: float, dx: int, dz: int):
        s = i / levels
        return (x + dx * (0.55 - 0.42 * s) - side * 0.15 * s, 0.5 + (TOP - 0.5) * s, dz * (0.8 - 0.62 * s))

    for dx in (-1, 1):
        for dz in (-1, 1):
            m.bar(BLUE, leg(0, dx, dz), leg(levels, dx, dz), 0.13 if not m.far else 0.2)
    if m.far:
        return
    for i in range(levels):
        for dx, dz, ex, ez in ((-1, -1, 1, -1), (1, -1, 1, 1), (1, 1, -1, 1), (-1, 1, -1, -1)):
            m.bar(BLUE, leg(i + 1, dx, dz), leg(i + 1, ex, ez), 0.05)
            if m.near or i % 2 == 0:
                m.bar(BLUE, leg(i, dx, dz), leg(i + 1, ex, ez), 0.035)
                m.bar(BLUE, leg(i, ex, ez), leg(i + 1, dx, dz), 0.035)
    m.turned(STEEL, [(0.2, TOP), (0.26, TOP + 0.08), (0.1, TOP + 0.2), (0.16, TOP + 0.36), (0.03, TOP + 0.6), (0, TOP + 1.3)], 10 if m.near else 6, x - side * 0.15, 0)


def dial(m: Model) -> None:
    n = 40 if m.near else 20 if not m.far else 10
    for face in (0, 180):
        with m.at(0, MIDDLE, 0, face):
            ring = [(math.cos(math.tau * i / n), math.sin(math.tau * i / n)) for i in range(n)]
            m.panel(FACE, [(x * DIAL, y * DIAL) for x, y in ring], [], 0.3)
            if m.far:
                continue
            m.rod(STEEL, [(x * DIAL, y * DIAL, 0.28) for x, y in ring], 0.1, 8 if m.near else 4, up=(0, 0, 1), closed=True)
            m.rod(BLUE, [(x * DIAL * 0.7, y * DIAL * 0.7, 0.3) for x, y in ring], 0.018, 4, up=(0, 0, 1), closed=True)
            for i in range(60 if m.near else 12):
                a = math.tau * i / (60 if m.near else 12)
                hour = i % 5 == 0 if m.near else True
                r0 = DIAL * (0.74 if hour else 0.87)
                m.bar(DARK, (r0 * math.sin(a), r0 * math.cos(a), 0.31), (DIAL * 0.92 * math.sin(a), DIAL * 0.92 * math.cos(a), 0.31), 0.1 if hour else 0.03, 0.03)
            # Twenty past nine: when the shooting at the Westgate Hotel was over.
            for angle, length, wide in ((280, 0.85, 0.12), (120, 1.25, 0.08)):
                a = math.radians(angle)
                m.bar(DARK, (-0.25 * math.sin(a), -0.25 * math.cos(a), 0.36), (length * math.sin(a), length * math.cos(a), 0.36), wide, 0.03)
    m.rod(STEEL, [(DIAL * math.cos(math.tau * i / n), MIDDLE + DIAL * math.sin(math.tau * i / n), 0) for i in range(n)], 0.29, 4, up=(0, 0, 1), closed=True)


def clock(m: Model) -> None:
    for x in (-HALF, HALF):
        tower(m, x)
    reach = HALF + 1.5
    # The boom: two trusses side by side.
    for z in (-0.3, 0.3):
        for y, thick in ((BOOM, 0.12), (BOOM - 0.65, 0.09)):
            m.bar(BLUE, (-reach, y, z), (reach, y, z), thick)
        if not m.far:
            count = 16
            for i in range(count):
                a, b = (-reach + 2 * reach * k / count for k in (i, i + 1))
                m.bar(BLUE, (a, BOOM - (0.65 if i % 2 else 0), z), (b, BOOM - (0 if i % 2 else 0.65), z), 0.04)
    if m.near:
        for i in range(17):
            x = -reach + 2 * reach * i / 16
            m.bar(BLUE, (x, BOOM, -0.3), (x, BOOM, 0.3), 0.04)
    # Cables from the tops of the towers to the ends of the boom and to the dial.
    if not m.far:
        for side in (-1, 1):
            top = (side * (HALF - 0.15), TOP, 0)
            for x in (reach - 0.05, HALF + 0.8, HALF - 1.0, 1.75):
                for z in (-0.3, 0.3):
                    m.rod(DARK, [top, (side * x, BOOM + 0.05, z)], 0.014, 3)
            m.rod(DARK, [top, (side * (HALF + 2.3), 0.1, 0)], 0.018, 4)
            m.box(BASE, *sorted((side * (HALF + 2.05), side * (HALF + 2.55))), -0.4, 0.22, -0.25, 0.25, skip="b", chamfer=0.03)
    dial(m)
    # The gondola hangs from its cables, over people's heads.
    x, floor = 1.5, 3.35
    m.box(STEEL, x - 0.95, x + 0.95, floor, floor + 0.1, -0.5, 0.5)
    m.box(STEEL, x - 0.75, x + 0.75, floor + 0.95, floor + 1.03, -0.42, 0.42)
    m.box(BLUE, x - 0.4, x + 0.4, floor + 0.1, floor + 0.95, -0.35, 0.35, skip="tb")
    if not m.far:
        for dx in (-0.85, 0.85):
            for dz in (-0.42, 0.42):
                m.rod(DARK, [(x + dx, floor + 0.05, dz), (x + dx * 0.35, BOOM - 0.65, dz * 0.7)], 0.024, 3, up=(0, 0, 1))
        for dz in (-0.47, 0.47):
            m.bar(STEEL, (x - 0.93, floor + 0.5, dz), (x + 0.93, floor + 0.5, dz), 0.03)
            if m.near:
                for i in range(9):
                    px = x - 0.92 + 0.23 * i
                    m.bar(STEEL, (px, floor + 0.1, dz), (px, floor + 0.5, dz), 0.02)
        m.box("light-lantern", x - 0.2, x + 0.2, floor + 0.86, floor + 0.93, -0.36, 0.36)
        for side in (-1, 1):
            with m.at(side * HALF, 0, 0):
                m.text(CREAM, "1839" if side > 0 else "FROST", 0.3, 0, 0.12, 1.15, 0.012)


def solid(m: Model) -> None:
    for x in (-HALF, HALF):
        m.box("solid", x - 0.95, x + 0.95, -0.5, 0.55, -1.15, 1.15, skip="b")
        m.box("solid", x - 0.4, x + 0.4, 0.55, TOP, -0.5, 0.5, skip="b")
    m.box("solid", -HALF - 1.5, HALF + 1.5, BOOM - 0.65, BOOM, -0.35, 0.35)
    m.box("solid", -DIAL, DIAL, MIDDLE - DIAL, MIDDLE + DIAL, -0.3, 0.3)


def build(_params: dict) -> None:
    build_levels(clock, solid, seed=1992)
