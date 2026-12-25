"""Cranes of Alexandra Docks. y 0 is the quay, and the jib points to +z, over the water.

`kind` is "portal", a level-luffing crane that straddles the rails and the lorries on the quay, or "grab", the machine
on tracks with an orange-peel grab that sorts the scrap.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from parts import Model, build_levels  # noqa: E402

BLUE = "painted-metal #3f6d86"
GREY = "painted-metal #9aa09c"
DARK = "painted-metal #1f2426"
WHITE = "painted-metal #d6d3c6"
YELLOW = "painted-metal #c9981c"
RED = "painted-metal #a8362a"
ORANGE = "painted-metal #c8641e"
RUST = "painted-metal #6e4a35"
WINDOW = "painted-metal #131b20"

GAUGE = 9.0
"""Between the rails, which run along x."""
WIDE = 8.4


def lattice(m: Model, slot: str, a, b, wide0: float, wide1: float, bays: int, thick: float = 0.16) -> None:
    """A boom of four chords in the plane x = 0, from a to b as (y, z), with braces on every side."""
    (ay, az), (by, bz) = a, b
    length = math.hypot(by - ay, bz - az)
    ny, nz = (bz - az) / length, -(by - ay) / length  # Square to the boom, upwards.

    def corner(t: float, sx: int, up: int):
        w = (wide0 + (wide1 - wide0) * t) / 2
        return (sx * w, ay + (by - ay) * t + ny * up * w, az + (bz - az) * t + nz * up * w)

    if m.far:
        for sx in (-1, 1):
            for up in (-1, 1):
                m.bar(slot, corner(0, sx, up), corner(1, sx, up), thick * 1.5, caps=False)
        for i in range(bays // 2):
            for sx in (-1, 1):
                m.bar(slot, corner(2 * i / bays, sx, -1), corner((2 * i + 1) / bays, sx, 1), thick, caps=False)
                m.bar(slot, corner((2 * i + 1) / bays, sx, 1), corner((2 * i + 2) / bays, sx, -1), thick, caps=False)
        return
    for sx in (-1, 1):
        for up in (-1, 1):
            m.bar(slot, corner(0, sx, up), corner(1, sx, up), thick)
    for i in range(bays):
        t0, t1 = i / bays, (i + 1) / bays
        odd = i % 2
        for sx in (-1, 1):
            m.bar(slot, corner(t0, sx, 1 if odd else -1), corner(t1, sx, -1 if odd else 1), thick * 0.6, caps=False)
            m.bar(slot, corner(t1, sx, -1), corner(t1, sx, 1), thick * 0.55, caps=False)
        for up in (-1, 1):
            m.bar(slot, corner(t0, 1 if odd else -1, up), corner(t1, -1 if odd else 1, up), thick * 0.55, caps=False)


def rails(m: Model, slot: str, points, high: float = 1.05) -> None:
    if m.far:
        return
    m.rod(slot, [(x, y + high, z) for x, y, z in points], 0.03, 4 if m.near else 3)
    if m.near:
        for x, y, z in points:
            m.box(slot, x - 0.025, x + 0.025, y, y + high, z - 0.025, z + 0.025, skip="bt")


def portal(m: Model) -> None:
    half, wide = GAUGE / 2, WIDE / 2
    for sz in (-1, 1):
        for sx in (-1, 1):
            # A leg on its bogie.
            m.bar(BLUE, (sx * wide, 1.1, sz * half), (sx * wide * 0.72, 10.4, sz * half * 0.72), 0.85, 0.85)
            m.box(YELLOW, sx * wide - 1.5, sx * wide + 1.5, 0.45, 1.2, sz * half - 0.38, sz * half + 0.38)
            for k in (-0.95, -0.32, 0.32, 0.95):
                with m.at(sx * wide + k, 0.3, sz * half):
                    if m.far:
                        m.box(DARK, -0.26, 0.26, -0.28, 0.28, -0.1, 0.1)
                    else:
                        m.loft(DARK, [[(0.28 * math.cos(a), 0.28 * math.sin(a)) for a in (i * math.tau / 10 for i in range(10))]] * 2, [-0.12, 0.12])
        m.box(BLUE, -wide, wide, 3.0, 3.7, sz * half * 0.93 - 0.25, sz * half * 0.93 + 0.25)
    for sx in (-1, 1):
        m.box(BLUE, sx * wide * 0.75 - 0.3, sx * wide * 0.75 + 0.3, 8.6, 9.6, -half * 0.75, half * 0.75)
    m.box(BLUE, -3.5, 3.5, 10.2, 11.1, -3.7, 3.7, chamfer=0.1)
    m.box(GREY, -4.2, 4.2, 11.1, 11.2, -4.4, 4.4)
    ring = [(-4.1, 11.2, -4.3), (-4.1, 11.2, 0), (-4.1, 11.2, 4.3), (0, 11.2, 4.3), (4.1, 11.2, 4.3), (4.1, 11.2, 0), (4.1, 11.2, -4.3), (0, 11.2, -4.3), (-4.1, 11.2, -4.3)]
    rails(m, YELLOW, ring)
    # Stairs up one leg.
    if not m.far:
        for (ax, ay), (bx, by) in (((-3.2, 0.2), (2.2, 3.9)), ((2.2, 3.9), (-2.6, 7.6)), ((-2.6, 7.6), (2.0, 11.1))):
            m.bar(GREY, (ax, ay, -half - 0.75), (bx, by, -half - 0.75), 0.7, 0.1)
            m.bar(YELLOW, (ax, ay + 1, -half - 1.1), (bx, by + 1, -half - 1.1), 0.05, 0.05)
        m.box(GREY, 1.8, 3.2, 3.85, 3.95, -half - 1.15, -half + 0.4)
        m.box(GREY, -3.6, -2.3, 7.55, 7.65, -half - 1.15, -half + 0.8)
    # It turns on this drum. The house carries winches behind and the driver in front.
    m.turned(DARK, [(1.7, 11.2), (1.7, 12.2)], 16 if m.near else 8)
    m.box(WHITE, -2.6, 2.6, 12.2, 15.6, -7.0, 2.4, chamfer=0.12)
    m.box(BLUE, -2.62, 2.62, 12.2, 13.0, -7.02, 2.42, skip="tb")
    m.box(RED, -2.3, 2.3, 12.6, 15.0, -8.6, -7.0, chamfer=0.1)
    if not m.far:
        for sx in (-1, 1):
            with m.at(sx * 2.62, 0, -2.4, 90 * sx):
                for i in range(4):
                    m.box(WINDOW, -3.4 + i * 1.8, -2.4 + i * 1.8, 13.8, 14.7, 0, 0.02, skip="k")
    m.box(WHITE, 1.2, 3.2, 12.8, 15.0, 2.4, 4.6, chamfer=0.06)
    m.box(WINDOW, 1.25, 3.15, 13.7, 14.8, 4.55, 4.64, skip="k")
    m.box(WINDOW, 3.15, 3.24, 13.7, 14.8, 2.7, 4.5, skip="l")
    # The A-frame, the jib and the fly jib that keeps the hook level.
    peak = (24.5, -2.2)
    for sx in (-1, 1):
        m.bar(BLUE, (sx * 1.9, 15.6, 1.4), (sx * 0.7, peak[0], peak[1]), 0.36)
        m.bar(BLUE, (sx * 1.9, 15.6, -6.0), (sx * 0.7, peak[0], peak[1]), 0.36)
        if not m.far:
            m.bar(BLUE, (sx * 1.3, 20, -0.5), (sx * 1.3, 20, -4.1), 0.2)
    m.box(DARK, -0.9, 0.9, peak[0] - 0.3, peak[0] + 0.3, peak[1] - 0.4, peak[1] + 0.4)
    head = (36.0, 13.0)
    lattice(m, BLUE, (15.0, 2.2), head, 2.3, 0.9, 12)
    tip = (33.8, 18.6)
    lattice(m, BLUE, (37.8, 9.2), tip, 0.7, 0.5, 6, 0.12)
    for sx in (-0.5, 0.5):
        m.bar(BLUE, (sx, peak[0], peak[1]), (sx, 37.8, 9.2), 0.16)
        m.bar(DARK, (sx * 0.7, peak[0], peak[1]), (sx * 0.7, 26.0, 7.9), 0.12)
    # Ropes and hook.
    m.rod(DARK, [(0, tip[0], tip[1]), (0, 13.4, tip[1])], 0.05, 4, up=(0, 0, 1))
    m.box(YELLOW, -0.35, 0.35, 12.0, 13.4, tip[1] - 0.25, tip[1] + 0.25, chamfer=0.08)
    if not m.far:
        m.rod(DARK, [(0, 12.0, tip[1]), (0.0, 11.5, tip[1]), (0.22, 11.25, tip[1]), (0, 11.05, tip[1]), (-0.2, 11.2, tip[1])], 0.07, 5, up=(0, 0, 1))
    m.box("light-lantern #ff4a34", -0.12, 0.12, head[0] + 1.9, head[0] + 2.1, 12.9, 13.1)


def grab(m: Model) -> None:
    for sx in (-1, 1):
        m.box(DARK, sx * 1.75 - 0.35, sx * 1.75 + 0.35, 0, 1.0, -2.6, 2.6, chamfer=0.25)
        if m.near:
            for i in range(18):
                m.box(DARK, sx * 1.75 - 0.38, sx * 1.75 + 0.38, 0.99, 1.05, -2.3 + i * 0.27, -2.17 + i * 0.27, skip="b")
    m.box(GREY, -1.5, 1.5, 0.5, 1.2, -1.6, 1.6)
    m.turned(DARK, [(1.0, 1.2), (1.0, 1.5)], 12 if m.near else 7)
    with m.at(0, 0, 0, 0):
        m.box(ORANGE, -1.5, 1.5, 1.5, 3.0, -3.4, 1.2, chamfer=0.15)
        m.box(DARK, -1.45, 1.45, 1.6, 2.7, -3.75, -3.4, chamfer=0.1)
        # The cab is up on an arm, so that the driver can see into the heap.
        m.bar(ORANGE, (-1.0, 2.9, 0.8), (-1.0, 4.3, 1.4), 0.4)
        m.box(ORANGE, -1.7, -0.4, 4.2, 4.6, 0.7, 2.5)
        m.box(WINDOW, -1.65, -0.45, 4.6, 5.9, 0.75, 2.45, skip="bt")
        m.box(ORANGE, -1.7, -0.4, 5.9, 6.05, 0.7, 2.5)
        m.bar(ORANGE, (0.5, 2.8, 0.4), (0.5, 9.4, 5.2), 0.5, 0.75)
        m.bar(ORANGE, (0.5, 9.4, 5.2), (0.5, 7.0, 11.0), 0.4, 0.55)
        for off in (0.15, 0.85):
            m.bar(GREY, (off, 2.9, 1.1), (off, 6.4, 3.4), 0.16)
        m.bar(GREY, (0.5, 7.2, 3.9), (0.5, 9.0, 6.4), 0.16)
        # The grab: five claws round a hub.
        m.rod(DARK, [(0.5, 7.0, 11.0), (0.5, 5.9, 11.0)], 0.12, 6, up=(0, 0, 1))
        with m.at(0.5, 5.4, 11.0):
            m.turned(DARK, [(0.3, -0.3), (0.35, 0.5), (0, 0.6)], 8)
            for i in range(3 if m.far else 5):
                with m.at(0, 0, 0, i * (120 if m.far else 72)):
                    m.bar(RUST, (0, 0.2, 0.25), (0, -0.5, 1.15), 0.36, 0.14)
                    m.bar(RUST, (0, -0.5, 1.15), (0, -1.6, 0.55), 0.3, 0.12)


def solid(m: Model, kind: str) -> None:
    if kind == "grab":
        m.box("solid", -2.1, 2.1, 0, 3.0, -3.7, 2.6, skip="b")
        return
    half, wide = GAUGE / 2, WIDE / 2
    for sz in (-1, 1):
        for sx in (-1, 1):
            m.box("solid", sx * wide * 0.95 - 1.2, sx * wide * 0.95 + 0.6 * abs(sx) + 0.6, 0, 1.2, sz * half - 0.45, sz * half + 0.45, skip="b")
            m.bar("solid", (sx * wide, 1.1, sz * half), (sx * wide * 0.72, 10.4, sz * half * 0.72), 0.85, 0.85)
        m.box("solid", -wide, wide, 3.0, 3.7, sz * half * 0.93 - 0.25, sz * half * 0.93 + 0.25)
    m.box("solid", -4.2, 4.2, 10.2, 11.2, -4.4, 4.4)
    m.box("solid", -2.6, 3.2, 11.2, 15.6, -8.6, 2.4)


def build(params: dict) -> None:
    kind = params["kind"]
    build_levels(portal if kind == "portal" else grab, lambda m: solid(m, kind), seed=12)
