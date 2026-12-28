"""LePuke on High Street: a late bar in an old shop of red brick, with arched windows and a teal shopfront.

It looks as it does on its loading screen. y 0 is the pavement at the middle of the front, and z 0 the wall.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from fronts import chimney  # noqa: E402
from letters import BOLD, write  # noqa: E402
from parts import Model, build_levels, rect  # noqa: E402
from street import light, pierced, rounded, shopfront  # noqa: E402

BRICK = "red-brick #9a3a2c"
DARK_BRICK = "red-brick #7c3126"
STONE = "bath-stone #cfc2a4"
SASH = "painted-metal #1f2226"
TEAL = "painted-metal #1f8f97"
DEEP_TEAL = "painted-metal #14666e"
BOARD = "painted-metal #17181c"
IRON = "painted-metal #101214"
YELLOW = "light-sign #c98a12"
"""Canvas that the bulbs under it shine through."""
SHADE = "painted-metal #c98a14"
WHITE = "painted-metal #f2efe6"
INK = "render #0c0d10"
PLATE = "painted-metal #cfcabd"
PURPLE = "light-sign #b048ff"
WASH = "light-lantern #b048ff"
BULB = "light-tube #ffcf80"
SLATE = "slate-roof"
LEAD = "painted-metal #4a4f55"
POSTERS = ("painted-metal #d94b8c", "painted-metal #ece4cf", "painted-metal #2b2430", "painted-metal #e3b63a")

HALF = 5.25
BACK = -11.0
SHOP, SECOND, EAVES = 3.95, 8.05, 10.7
BAY = 2 * HALF / 4
DOOR = 0.58
"""Where the door stands, as a share of the width."""


def awning(m: Model, x0: float, x1: float) -> None:
    """Yellow canvas on a frame, with a short skirt."""
    top, low, out = SHOP - 0.92, SHOP - 1.5, 1.25
    m.add(YELLOW, [(x0, low, out), (x1, low, out), (x1, top, 0.14), (x0, top, 0.14)], [(0, 1, 2, 3)])
    m.box(YELLOW, x0, x1, low - 0.2, low, out - 0.02, out, skip="ktb")
    if m.far:
        return
    m.add(SHADE, [(x0, low, out), (x1, low, out), (x1, top, 0.14), (x0, top, 0.14)], [(3, 2, 1, 0)])
    m.add(SHADE, [(x0, low - 0.2, out - 0.02), (x1, low - 0.2, out - 0.02), (x1, low, out - 0.02), (x0, low, out - 0.02)], [(3, 2, 1, 0)])
    for x, order in ((x0, (0, 1, 2)), (x1, (2, 1, 0))):
        m.add(SHADE, [(x, low, 0.14), (x, low, out), (x, top, 0.14)], [order, order[::-1]])
    if m.near:
        # Warm bulbs on a wire under its edge.
        count = round((x1 - x0) / 0.42)
        for i in range(count):
            x = x0 + (x1 - x0) * (i + 0.5) / count
            y = low - 0.3 - 0.07 * math.sin(math.pi * (i % 4) / 3)
            m.box(BULB, x - 0.03, x + 0.03, y - 0.04, y + 0.04, out - 0.2, out - 0.14)


def shop(m: Model) -> None:
    shopfront(m, -HALF, HALF, SHOP, TEAL, DEEP_TEAL, fascia=0.95, door=DOOR)
    # A bar with its lamps low, not a shop with shelves.
    m.slots = ["glass-home" if slot == "glass-shop" else slot for slot in m.slots]
    m.box(BOARD, -HALF - 0.02, HALF + 0.02, SHOP - 0.95, SHOP + 0.02, -0.1, 0.2, skip="k")
    m.box(IRON, -HALF - 0.05, HALF + 0.05, SHOP, SHOP + 0.14, -0.05, 0.42, skip="k")
    at = -HALF + 0.3 + (2 * HALF - 0.6) * DOOR
    awning(m, -HALF + 0.25, at - 0.62)
    awning(m, at + 0.62, HALF - 0.25)
    if m.far:
        m.box("light-sign", -1.2, 1.2, SHOP - 0.68, SHOP - 0.26, 0.19, 0.21, skip="k")
        return
    write(m, "light-sign #ffffff", "LePuke", 0.52, 0, SHOP - 0.7, 0.2, 0.05)
    write(m, WHITE, "14", 0.22, -HALF + 0.75, SHOP - 0.56, 0.2, 0.02)
    if m.near:
        # Posters for the bands, inside the glass.
        for i, (x, y, wide) in enumerate(((-4.55, 0.95, 0.42), (-4.0, 0.9, 0.46), (-3.4, 1.0, 0.36), (-1.2, 0.85, 0.4), (2.35, 0.95, 0.4), (3.2, 1.05, 0.34), (4.2, 0.9, 0.42))):
            m.box(POSTERS[i % 4], x - wide / 2, x + wide / 2, y, y + wide * 1.5, -0.14, -0.125, skip="k")
            m.box(POSTERS[(i + 2) % 4], x - wide * 0.3, x + wide * 0.3, y + wide * 0.35, y + wide * 0.95, -0.125, -0.12, skip="k")


def sign(m: Model) -> None:
    """The white board that hangs over the pavement, with its three words on both sides."""
    x, y0, y1, z0, z1 = HALF - 0.35, 4.85, 6.5, 0.32, 2.12
    m.box(IRON, x - 0.05, x + 0.05, y0 - 0.05, y1 + 0.05, z0 - 0.05, z1 + 0.05)
    for side in (-1, 1):
        with m.at(x + side * 0.05, 0, (z0 + z1) / 2, 90 * side):
            half = (z1 - z0) / 2
            m.box(PLATE, -half, half, y0, y1, -0.01, 0.012, skip="k")
            if not m.far:
                for i, word in enumerate(("Le", "Public", "Disgrace")):
                    write(m, INK, word, 0.33, -half + 0.1, y1 - 0.47 - i * 0.49, 0.012, 0.03, BOLD, "left", 2 * half - 0.18)
    if m.far:
        return
    m.bar(IRON, (x, y1 + 0.24, -0.02), (x, y1 + 0.24, z1 + 0.12), 0.05)
    m.bar(IRON, (x, y1 + 0.75, 0.02), (x, y1 + 0.26, 0.95), 0.035)
    for z in (z0 + 0.1, z1 - 0.1):
        m.bar(IRON, (x, y1, z), (x, y1 + 0.24, z), 0.03)
    if m.near:
        for i in range(6):
            z = 0.2 + i * 0.28
            m.bar(IRON, (x, y1 + 0.24, z), (x, y1 + 0.4, z), 0.022)


def wall(m: Model) -> None:
    arches = [rounded(m, -HALF + BAY * (i + 0.5), SHOP + 0.75, 1.5, 2.85) for i in range(4)]
    small = [rect(-HALF + BAY * (i + 0.5) - 0.48, -HALF + BAY * (i + 0.5) + 0.48, SECOND + 0.75, SECOND + 1.95) for i in range(4)]
    pierced(m, BRICK, BRICK, rect(-HALF, HALF, SHOP - 0.2, EAVES), [*arches, *small], 0.26)
    for hole in arches:
        light(m, "home", hole, SASH, 0.24, SHOP + 0.1, (1 / 3, 2 / 3), (0.28, 0.55))
    for hole in small:
        light(m, "home", hole, SASH, 0.2, SECOND, (0.5,), (0.5,))
    for i in range(4):
        x = -HALF + BAY * (i + 0.5)
        if m.far:
            continue
        # Stone arches that rest on a band between the windows.
        m.frame(STONE, arches[i], 0.24, -0.02, 0.1, sill=False)
        m.box(STONE, x - 1.0, x + 1.0, SHOP + 0.58, SHOP + 0.76, -0.05, 0.16, skip="k")
        spring = SHOP + 0.75 + 2.85 - 0.75
        for side in (-1, 1):
            m.box(STONE, *sorted((x + side * 0.74, x + side * BAY / 2)), spring - 0.12, spring + 0.1, -0.02, 0.13, skip="k")
        m.box(STONE, x - 0.66, x + 0.66, SECOND + 0.6, SECOND + 0.75, -0.05, 0.13, skip="k")
        m.box(STONE, x - 0.62, x + 0.62, SECOND + 1.95, SECOND + 2.15, -0.05, 0.07, skip="k")
        if m.near:
            top = SHOP + 0.75 + 2.85
            m.panel(STONE, [(x - 0.1, top - 0.03), (x + 0.1, top - 0.03), (x + 0.16, top + 0.4), (x - 0.16, top + 0.4)], [], 0.15, 0)
    # The brick steps out below the gutter.
    for i, out in enumerate((0.07, 0.14, 0.22)):
        if m.near or i == 2:
            m.box(DARK_BRICK, -HALF, HALF, EAVES - 0.5 + i * 0.13, EAVES - 0.35 + i * 0.13, -0.1, out, skip="k")
    if m.near:
        for i in range(26):
            x = -HALF + (i + 0.5) * 2 * HALF / 26
            m.box(DARK_BRICK, x - 0.09, x + 0.09, EAVES - 0.68, EAVES - 0.5, 0, 0.1, skip="kt")
    m.box(IRON, -HALF, HALF, EAVES - 0.1, EAVES + 0.04, 0, 0.34, skip="k")
    # Purple lamps on the shop's roof shine up the brick between the windows.
    for i in range(5):
        x = max(-HALF + 0.2, min(HALF - 0.75, -HALF + BAY * i))
        if not m.far:
            m.box(IRON, x - 0.11, x + 0.11, SHOP + 0.14, SHOP + 0.36, 0.2, 0.4, skip="b")
        # What lights the wall sits higher, so that the brick turns purple and not the pavement.
        m.box(WASH, x - 0.06, x + 0.06, SHOP + 2.5, SHOP + 2.62, 0.18, 0.28)
        m.box(PURPLE, x - 0.085, x + 0.085, SHOP + 0.36, SHOP + 0.4, 0.22, 0.38, skip="b")
    if not m.far:
        m.rod(IRON, [(-HALF + 0.1, SHOP + 0.1, 0.08), (-HALF + 0.1, EAVES - 0.1, 0.08)], 0.05, 6 if m.near else 4)


def house(m: Model) -> None:
    shop(m)
    wall(m)
    sign(m)
    m.box(BRICK, -HALF, HALF, -1.0, EAVES, BACK, -0.05, skip="fbt")
    middle, ridge = BACK / 2, EAVES + 2.5
    m.add(SLATE, [(-HALF, EAVES, 0.3), (HALF, EAVES, 0.3), (HALF, ridge, middle), (-HALF, ridge, middle)], [(0, 1, 2, 3)])
    m.add(SLATE, [(HALF, EAVES, BACK - 0.2), (-HALF, EAVES, BACK - 0.2), (-HALF, ridge, middle), (HALF, ridge, middle)], [(0, 1, 2, 3)])
    for side in (-1, 1):
        points = [(side * HALF, EAVES, 0), (side * HALF, EAVES, BACK), (side * HALF, ridge, middle)]
        m.add(BRICK, points, [(0, 1, 2) if side > 0 else (2, 1, 0)])
    if not m.far:
        m.box(LEAD, -HALF, HALF, ridge - 0.05, ridge + 0.08, middle - 0.12, middle + 0.12, skip="b")
    chimney(m, DARK_BRICK, STONE, HALF - 0.6, middle, EAVES + 1.2, ridge + 1.3, 0.85, 1.7, 4)
    with m.at(0, 0, BACK, 180):
        for y in (1.3, 4.8, SECOND + 0.6):
            for x in (-3, 0, 3):
                m.glass("home", x - 0.5, x + 0.5, y, y + 1.4, 0.02, y - 0.9)


def solid(m: Model) -> None:
    m.box("solid", -HALF, HALF, -1.0, EAVES, BACK, 0.1, skip="b")
    middle, ridge = BACK / 2, EAVES + 2.5
    m.add("solid", [(-HALF, EAVES, 0.3), (HALF, EAVES, 0.3), (HALF, ridge, middle), (-HALF, ridge, middle), (-HALF, EAVES, BACK), (HALF, EAVES, BACK)], [(0, 1, 2, 3), (3, 2, 5, 4), (1, 5, 2), (4, 0, 3)])


def build(_params: dict) -> None:
    build_levels(house, solid, seed=14)
