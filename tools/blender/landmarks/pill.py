"""Smaller buildings that people in Pill know. Fronts look towards +z and y 0 is the pavement.

`part` is one of:
- "library", the old library on Temple Street, now a community hub, with "Knowledge is Power" over its door;
- "masonic-hall", stucco in cream and sage with a rounded corner (Cadw 3028);
- "oil-works", the Baltic Oil Works on Usk Way (Cadw 18173);
- "gentlemen", the old conveniences at the foot of Commercial Road, now a tiny theatre (Cadw 18177);
- "mosque", the Jamia Mosque on Commercial Road. Only its size is known from the map: no photograph was found, so its
  look is a guess in the manner of its street;
- "mural", a painted end wall. The picture is invented.
- "ghost-sign", an old advertisement for a firm that never was, fading on the side of a shop.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from fronts import Opening, chimney, front, quoins  # noqa: E402
from parts import Model, arch, build_levels, rect  # noqa: E402
from street import cornice  # noqa: E402

BRICK = "red-brick"
STONE = "bath-stone"
SLATE = "slate-roof"
WHITE = "painted-metal #dcd8cb"
CREAM = "render #ddd3b8"
SAGE = "render #93a58c"
BLACK = "painted-metal #15181a"
RUBBLE = "rubble-stone #6a645b"
GREEN = "painted-metal #24573f"
LETTER = "painted-metal #2b2a26"


def body(m: Model, wall: str, half: float, deep: float, top: float) -> None:
    """Plain sides and back."""
    m.box(wall, -half, half, -0.8, top, -deep, -0.02, skip="ftb")


def library(m: Model) -> None:
    half, deep, f1, f2, eaves = 5.2, 14.0, 4.6, 8.6, 12.4
    front(m, BRICK, STONE, WHITE, rect(-half, half, -0.8, eaves), [
        *(Opening(x, 1.0, 1.7, 2.6, "home", 0, lights=2) for x in (-3.5, 3.5)),
        *(Opening(x, f1 + 0.9, 1.7, 2.4, "office", f1, lights=2) for x in (-3.5, 3.5)),
        *(Opening(x, f2 + 0.8, 1.7, 2.1, "office", f2, lights=2, rise=0.4) for x in (-3.5, 3.5)),
    ])
    # The middle bay of Bath stone, with the arched door below and a carved pediment on top.
    with m.at(0, 0, 0.3):
        door = arch(0, 0, 1.7, 3.3, 0.85, 6 if m.near else 3)
        m.panel(STONE, rect(-1.75, 1.75, -0.8, eaves + 0.4), [] if m.far else [door], 0, -0.3, reveal=STONE, inside="")
        m.panel(GREEN, door, [], 0.02 if m.far else -0.22)
        for y, high in ((f1 + 0.8, 2.6), (f2 + 0.7, 2.4)):
            m.glass("office", -1.15, 1.15, y, y + high, 0.03, y - 0.8)
            if not m.far:
                for x in (-1.2, -0.4, 0.4, 1.2):
                    m.box(STONE, x - 0.07, x + 0.07, y, y + high, 0, 0.13, skip="kbt")
                m.box(STONE, -1.2, 1.2, y + high * 0.62, y + high * 0.62 + 0.1, 0, 0.1, skip="k")
        m.box(STONE, -1.95, 1.95, f1 - 0.25, f1 + 0.05, -0.2, 0.25, skip="k")
        m.box(STONE, -1.95, 1.95, eaves + 0.3, eaves + 0.6, -0.3, 0.25, skip="k")
        m.panel(STONE, [(-1.95, eaves + 0.6), (1.95, eaves + 0.6), (0, eaves + 2.1)], [], 0.2, -0.4)
        if not m.far:
            m.panel("bath-stone #8d7f63", [(-1.4, eaves + 0.75), (1.4, eaves + 0.75), (0, eaves + 1.8)], [], 0.23)
            m.text(STONE, "1889", 0.42, 0, eaves + 0.85, 0.23, 0.04)
            m.text(LETTER, "KNOWLEDGE IS POWER", 0.23, 0, f1 - 0.92, 0, 0.03)
            m.text(LETTER, "PILL LIBRARY", 0.3, 0, f1 - 0.56, 0, 0.03)
    if not m.far:
        for y in (f1, f2):
            m.box(STONE, -half, half, y - 0.1, y + 0.16, 0, 0.12, skip="k")
        for side in (-1, 1):
            quoins(m, STONE, side * half, -0.4, eaves - 0.3, -side)
        # A banner for the hub, and steps with a rail.
        m.box("painted-metal #b8792a", -4.8, -4.7, 4.9, 7.6, 0.15, 1.15)
        m.box("painted-metal #2d6f7a", 4.7, 4.8, 4.9, 7.6, 0.15, 1.15)
        for i in range(3):
            m.box(STONE, -1.3, 1.3, -0.8, -0.15 * i, 0, 0.6 + i * 0.32, skip="kb")
    m.text(WHITE, "HWB CYMUNEDOL  ·  COMMUNITY HUB", 0.19, 0, 0.35, 0.36, 0.02) if m.near else None
    cornice(m, STONE, -half - 0.1, half + 0.1, eaves - 0.3, 0.5, 0.4)
    body(m, BRICK, half, deep, eaves)
    for side in (-1, 1):
        with m.at(side * half, 0, -deep / 2, 90 * side):
            for y in (1.2, f1 + 1.0, f2 + 0.9):
                for x in (-3.8, 0, 3.8):
                    m.glass("office", x - 0.55, x + 0.55, y, y + 1.9, 0.03, y - 1)
                    if not m.far:
                        m.frame(STONE, rect(x - 0.55, x + 0.55, y, y + 1.9), 0.16, 0, 0.08)
    m.prism(SLATE, [(-half - 0.2, 0.2), (half + 0.2, 0.2), (half + 0.2, -deep - 0.2), (-half - 0.2, -deep - 0.2)], eaves + 0.1, eaves + 3.6, taper=[(-1, -4), (1, -4), (1, -deep + 4), (-1, -deep + 4)])
    for side in (-1, 1):
        chimney(m, BRICK, STONE, side * (half - 0.6), -deep / 2, eaves - 1, eaves + 4.6, 0.8, 1.8, 4)


def masonic(m: Model) -> None:
    """The corner is at the origin and curves. One front looks to +z and runs to -x, the other to +x and runs to -z."""
    long, side, f1, top, r = 17.0, 13.0, 4.8, 10.6, 3.2
    for turn, length, sign in ((0, long, 1), (90, side, -1)):
        with m.at(0, 0, 0, turn, mirror=sign < 0):
            x0, x1 = -length, -r
            count = max(2, round((x1 - x0) / 3.3))
            xs = [x0 + (x1 - x0) * (i + 0.5) / count for i in range(count)]
            m.panel(CREAM, rect(x0, x1, -0.8, f1))
            m.panel(CREAM, rect(x0, x1, f1, top))
            for i, x in enumerate(xs):
                m.glass("office", x - 0.65, x + 0.65, 1.2, 3.5, 0.03, 0)
                m.glass("office", x - 0.6, x + 0.6, f1 + 1.0, f1 + 3.5, 0.03, f1)
                if m.far:
                    continue
                m.frame(SAGE, rect(x - 0.65, x + 0.65, 1.2, 3.5), 0.16, 0, 0.1)
                m.frame(SAGE, arch(x, f1 + 1.0, 1.2, 2.7, 0.6, 5), 0.18, 0, 0.12, sill=False)
                m.box(SAGE, x - 0.95, x + 0.95, f1 + 0.8, f1 + 1.0, 0, 0.2, skip="k")
                # Roundels between the windows.
                if i:
                    cx = (x + xs[i - 1]) / 2
                    around = 16 if m.near else 8
                    m.panel(SAGE, [(cx + 0.42 * math.cos(math.tau * k / around), f1 + 4.1 + 0.42 * math.sin(math.tau * k / around)) for k in range(around)], [], 0.08, 0)
            if not m.far:
                for y in range(1, 9 if m.near else 0):
                    # Grooves of the rusticated ground floor.
                    m.box("render #b9b097", x0, x1, y * 0.52 - 0.02, y * 0.52 + 0.02, 0, 0.008, skip="klrtb")
                for k in range(count + 1):
                    x = x0 + (x1 - x0) * k / count
                    m.box(SAGE, max(x0, x - 0.22), min(x1, x + 0.22), f1 + 0.35, top - 0.5, 0, 0.12, skip="kbt")
            m.box(SAGE, x0, x1, -0.8, 0.5, 0, 0.1, skip="kb")
            m.box(SAGE, x0, x1, f1, f1 + 0.35, -0.1, 0.24, skip="k")
            cornice(m, SAGE, x0, x1, top - 0.45, 0.5, 0.5)
            m.box(CREAM, x0, x1, top, top + 0.9, -0.3, 0.02, skip="kb")
    # The rounded corner, with the door and a tall arched window above it.
    steps = 3 if m.far else 10
    for profile, slot in (([(r, -0.8), (r, f1)], CREAM), ([(r, f1), (r, top)], CREAM), ([(r + 0.24, f1), (r + 0.24, f1 + 0.35), (r, f1 + 0.35)], SAGE), ([(r, top - 0.45), (r + 0.5, top - 0.2), (r + 0.5, top + 0.05), (r, top + 0.05)], SAGE), ([(r, top), (r, top + 1.5), (r - 0.35, top + 1.5)], CREAM), ([(r + 0.1, -0.8), (r + 0.1, 0.5), (r, 0.5)], SAGE)):
        m.turned(slot, profile, steps, -r, -r, -90, 0.25)
    with m.at(-r, 0, -r, 45):
        out = r + 0.02
        m.box("painted-metal #2f4a5e", -0.85, 0.85, 0, 2.9, out - 0.4, out + 0.02, skip="kb")
        m.frame(SAGE, rect(-0.85, 0.85, 0, 2.9), 0.28, out - 0.4, out + 0.16, sill=False)
        window = arch(0, f1 + 1.1, 1.8, 3.6, 0.9, 6)
        m.glass("office", -0.9, 0.9, f1 + 1.1, f1 + 4.3, out + 0.02, f1)
        if not m.far:
            m.frame(SAGE, window, 0.24, out - 0.35, out + 0.16)
            # Compasses and a square.
            y = f1 + 3.2
            for a, b in (((0, y + 0.8), (-0.5, y - 0.35)), ((0, y + 0.8), (0.5, y - 0.35)), ((-0.5, y + 0.1), (0, y - 0.45)), ((0, y - 0.45), (0.5, y + 0.1))):
                m.bar("painted-metal #b99a4a", (*a, out + 0.1), (*b, out + 0.1), 0.07, 0.04)
            m.text(LETTER, "MASONIC HALL", 0.3, 0, f1 - 0.5, out + 0.03, 0.03)
    m.box(CREAM, -long, -r, -0.8, top + 0.9, -side, -0.3, skip="fbtr")
    m.add(CREAM, [(-r, -0.8, -side), (-long, -0.8, -side), (-long, top + 0.9, -side), (-r, top + 0.9, -side)], [(0, 1, 2, 3)])
    m.add(CREAM, [(0, -0.8, -side), (-r, -0.8, -side), (-r, top + 0.9, -side), (0, top + 0.9, -side)], [(0, 1, 2, 3)])
    m.prism("roofing-felt", [(-long, 0), (-r, 0), (-r * 0.3, -r * 0.3), (0, -r), (0, -side), (-long, -side)], top - 0.3, top + 0.12)


def oil_works(m: Model) -> None:
    """Three storeys of dark rubble under a low slate gable, with painted words on black bands."""
    half, deep, eaves, ridge = 8.2, 10.6, 10.2, 13.0
    for z, turn in ((0, 0), (-deep, 180)):
        with m.at(0, 0, z, turn):
            front(m, RUBBLE, "blue-brick", WHITE, rect(-half, half, -0.8, eaves), [Opening(-6.2 + i * 3.1, y, 1.15, 1.9, "store", y - 1, rise=0.2, head="none") for y in (1.0, 4.4, 7.7) for i in range(5) if not (y == 1.0 and i == 2)], surround=0.18)
            m.box(GREEN, -0.95, 0.95, 0, 2.8, -0.05, 0.06, skip="kb")
            for y, words in ((3.35, "BALTIC OIL WORKS"), (6.68, "OILS  ·  PAINTS  ·  SHIP STORES")):
                m.box(BLACK, -half, half, y, y + 0.72, 0, 0.03, skip="klr")
                if turn == 0:
                    m.text(WHITE, words, 0.46, 0, y + 0.13, 0.03, 0.015)
    for side in (-1, 1):
        with m.at(side * half, 0, -deep / 2, 90 * side):
            d = deep / 2
            m.panel(RUBBLE, [(-d, -0.8), (d, -0.8), (d, eaves), (0, ridge), (-d, eaves)])
            for y in (1.0, 4.4, 7.7):
                for x in (-3.2, 0, 3.2):
                    m.glass("store", x - 0.55, x + 0.55, y, y + 1.8, 0.03, y - 1)
                    if not m.far:
                        m.frame("blue-brick", rect(x - 0.55, x + 0.55, y, y + 1.8), 0.18, 0, 0.07)
            m.box(BLACK, -d, d, 6.68, 7.4, 0, 0.03, skip="klr")
            m.text(WHITE, "BALTIC OIL WORKS", 0.42, 0, 6.83, 0.03, 0.015)
            if not m.far:
                # The hoist beam over the loading doors.
                m.box(BLACK, -0.12, 0.12, 11.0, 11.3, 0, 1.6, skip="k")
    slope = 0.3
    for z0, z1 in ((0.3, -deep / 2), (-deep - 0.3, -deep / 2)):
        p = [(-half - slope, eaves - 0.08, z0), (half + slope, eaves - 0.08, z0), (half + slope, ridge + 0.1, z1), (-half - slope, ridge + 0.1, z1)]
        m.add(SLATE, p, [(0, 1, 2, 3) if z0 > z1 else (3, 2, 1, 0)])


def gentlemen(m: Model) -> None:
    half, deep, eaves, ridge = 3.3, 7.6, 3.3, 5.7
    for z, turn in ((0, 0), (-deep, 180)):
        with m.at(0, 0, z, turn):
            m.panel(BRICK, [(-half, -0.6), (half, -0.6), (half, eaves), (-half, eaves)])
            m.panel(CREAM, [(-half, eaves), (half, eaves), (0, ridge)], [], 0.02)
            m.box(CREAM, -half, half, eaves - 0.15, eaves + 0.05, 0, 0.12, skip="k")
            around = 18 if m.near else 8
            hole = [(0.38 * math.cos(math.tau * i / around), 4.25 + 0.38 * math.sin(math.tau * i / around)) for i in range(around)]
            m.panel(BLACK, hole, [], 0.04)
            # A squat window in three parts, the middle one arched.
            for x, w, h in ((0, 1.0, 1.7), (-1.05, 0.6, 1.2), (1.05, 0.6, 1.2)):
                m.glass("home", x - w / 2, x + w / 2, 1.15, 1.15 + h, 0.03, 0)
                if not m.far:
                    m.frame(CREAM, arch(x, 1.15, w, h + 0.25, w / 2, 5) if x == 0 else rect(x - w / 2, x + w / 2, 1.15, 1.15 + h), 0.14, 0, 0.1)
            if not m.far:
                m.frame(BRICK, hole, 0.13, 0.02, 0.08)
                for s in (-1, 1):
                    m.bar(WHITE, (s * (half + 0.3), eaves - 0.1, 0.18), (0, ridge + 0.18, 0.18), 0.12, 0.26)
    for side in (-1, 1):
        with m.at(side * half, 0, -deep / 2, 90 * side):
            d = deep / 2
            door = arch(-1.6, 0, 1.1, 2.6, 0.55, 6 if m.near else 3)
            m.panel(BRICK, rect(-d, d, -0.6, eaves), [] if m.far else [door], 0, -0.35, reveal=CREAM, inside="", rim=False)
            m.panel(BLACK, door, [], 0.02 if m.far else -0.34)
            if not m.far:
                m.frame(CREAM, door, 0.16, 0, 0.08, sill=False)
            m.box(CREAM, -d, d, 2.72, 3.16, 0, 0.05, skip="k")
            m.text(LETTER, "GENTLEMEN", 0.27, -1.6, 2.82, 0.05, 0.03)
            for x in (0.6, 2.2):
                m.glass("home", x - 0.4, x + 0.4, 1.7, 2.4, 0.03, 0)
    with m.at(0, 0, 0):
        for s in (-1, 1):
            p = [(s * (half + 0.35), eaves - 0.2, 0.3), (s * (half + 0.35), eaves - 0.2, -deep - 0.3), (0, ridge + 0.1, -deep - 0.3), (0, ridge + 0.1, 0.3)]
            m.add(SLATE, p, [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)])
        # The louvred lantern along the ridge.
        m.box(WHITE, -0.55, 0.55, ridge - 0.3, ridge + 0.65, -deep + 2, -2, skip="b")
        for i in range(4 if m.near else 0):
            for s in (-1, 1):
                m.box("painted-metal #77786f", *sorted((s * 0.55, s * 0.6)), ridge + 0.05 + i * 0.14, ridge + 0.1 + i * 0.14, -deep + 2.1, -2.1, skip="")
        m.prism(SLATE, [(-0.75, -1.8), (0.75, -1.8), (0.75, -deep + 1.8), (-0.75, -deep + 1.8)], ridge + 0.65, ridge + 1.15, taper=[(-0.05, -2.2), (0.05, -2.2), (0.05, -deep + 2.2), (-0.05, -deep + 2.2)])


def mosque(m: Model) -> None:
    half, deep, f1, top = 9.6, 18.0, 4.2, 8.4
    tile = "painted-metal #1f6b5a"
    openings = [Opening(-7.3 + i * 2.92, f1 + 1.0, 1.3, 2.5, "office", f1, rise=0.65, head="none", bar=None) for i in range(6)]
    openings += [Opening(-7.3 + i * 2.92, 1.0, 1.4, 2.3, "office", 0, head="none") for i in (0, 1, 4, 5)]
    front(m, "red-brick", CREAM, WHITE, rect(-half, half, -0.8, top), openings)
    # The entrance stands forward: a tall pointed arch in cream with a green door.
    with m.at(0, 0, 0.6):
        outline = arch(0, 0, 2.6, 4.6, 1.6, 6 if m.near else 3, pointed=True)
        m.panel(CREAM, rect(-2.4, 2.4, -0.8, 6.4), [] if m.far else [outline], 0, -0.6, reveal=tile, inside="")
        m.panel(tile, outline, [], 0.02 if m.far else -0.5)
        if not m.far:
            m.box(WHITE, -0.9, 0.9, 0, 2.5, -0.5, -0.42, skip="kb")
            m.glass("office", -0.8, -0.05, 0.15, 2.4, -0.4, 0)
            m.glass("office", 0.05, 0.8, 0.15, 2.4, -0.4, 0)
            m.frame(tile, outline, 0.14, 0, 0.06, sill=False)
        m.box(tile, -2.4, 2.4, 5.55, 6.1, 0, 0.05, skip="k")
        m.text(WHITE, "JAMIA MOSQUE  ·  MOSG", 0.28, 0, 5.7, 0.05, 0.03)
    m.box(CREAM, -half, half, f1, f1 + 0.25, 0, 0.12, skip="k")
    m.box(CREAM, -half - 0.1, half + 0.1, top, top + 0.9, -0.35, 0.12, skip="b")
    if not m.far:
        for i in range(17):
            x = -half + 0.6 + i * (2 * half - 1.2) / 16
            m.prism(CREAM, [(x - 0.35, 0.05), (x + 0.35, 0.05), (x + 0.35, -0.2), (x - 0.35, -0.2)], top + 0.9, top + 1.35, taper=[(x - 0.02, 0.05), (x + 0.02, 0.05), (x + 0.02, -0.2), (x - 0.02, -0.2)])
    body(m, "red-brick", half, deep, top + 0.5)
    m.box("roofing-felt", -half + 0.2, half - 0.2, top - 0.1, top + 0.2, -deep + 0.2, -0.3, skip="blrfk")
    # A small green dome, and a slender minaret at the corner by the street.
    sides = 10 if m.far else 24 if m.near else 14
    with m.at(0, 0, -7):
        m.turned(CREAM, [(2.8, top), (2.8, top + 1.4), (3.0, top + 1.5), (2.7, top + 1.6)], sides)
        dome = [(2.7 * math.cos(a) * (1.06 if 0.1 < a < 0.8 else 1), top + 1.6 + 3.1 * math.sin(a)) for a in (math.pi / 2 * i / 7 for i in range(8))]
        m.turned(tile, [*dome[:-1], (0.1, dome[-1][1]), (0.05, dome[-1][1] + 1.3), (0, dome[-1][1] + 1.3)], sides)
    with m.at(half - 1.2, 0, -1.2):
        m.box("red-brick", -1.0, 1.0, top, top + 1.6, -1.0, 1.0, skip="b")
        m.turned(CREAM, [(0.8, top + 1.6), (0.75, top + 6.0), (1.15, top + 6.4), (1.15, top + 6.7), (0.62, top + 6.7), (0.6, top + 8.4), (0.8, top + 8.5)], 8 if m.far else 12)
        m.turned(tile, [(0.78, top + 8.5), (0.7, top + 9.1), (0.3, top + 9.8), (0.05, top + 10.2), (0.04, top + 11.0), (0, top + 11.0)], 8 if m.far else 12)


def mural(m: Model) -> None:
    """Hands of many colours hold up a row of houses, with the bridge behind them and flags above."""
    half, eaves, ridge = 4.5, 6.2, 9.0
    m.panel("painted-brick #2c6f86", [(-half, -0.6), (half, -0.6), (half, eaves), (0, ridge), (-half, eaves)], [], 0, -0.3)
    z = 0.02
    around = 22 if m.near else 10
    disc = lambda x, y, r: [(x + r * math.cos(math.tau * i / around), y + r * math.sin(math.tau * i / around)) for i in range(around)]  # noqa: E731
    m.panel("painted-brick #e0a040", disc(0.4, 5.2, 2.3), [], z)
    m.panel("painted-brick #ecc877", disc(0.4, 5.2, 1.7), [], z + 0.005)
    # The Transporter Bridge in outline.
    dark = "painted-brick #1b3340"
    for x in (-3.3, 3.3):
        m.bar(dark, (x - 0.35, 2.4, z + 0.01), (x - 0.06, 6.3, z + 0.01), 0.11, 0.02)
        m.bar(dark, (x + 0.35, 2.4, z + 0.01), (x + 0.06, 6.3, z + 0.01), 0.11, 0.02)
        if not m.far:
            for i in range(5):
                m.bar(dark, (x - 0.32 + i * 0.05, 2.9 + i * 0.65, z + 0.01), (x + 0.28 - i * 0.05, 3.4 + i * 0.65, z + 0.01), 0.05, 0.02)
    m.box(dark, -4.4, 4.4, 5.3, 5.48, z, z + 0.02, skip="klrtb")
    m.bar(dark, (-3.3, 6.25, z + 0.01), (0, 5.5, z + 0.01), 0.06, 0.02)
    m.bar(dark, (3.3, 6.25, z + 0.01), (0, 5.5, z + 0.01), 0.06, 0.02)
    # A row of houses.
    for i, colour in enumerate(("#b5483a", "#e6dcc3", "#4f8a6a", "#d9a03c", "#7a5a8c", "#cf6f4a")):
        x = -3.0 + i
        y = 2.5 + 0.12 * math.sin(i * 1.3)
        m.panel(f"painted-brick {colour}", [(x, y), (x + 0.94, y), (x + 0.94, y + 1.25), (x + 0.47, y + 1.75), (x, y + 1.25)], [], z + 0.025)
        if not m.far:
            for wx, wy, w, h in ((0.16, 0.75, 0.24, 0.32), (0.54, 0.75, 0.24, 0.32), (0.55, 0.0, 0.25, 0.5), (0.14, 0.18, 0.28, 0.34)):
                m.panel("painted-brick #22323a", rect(x + wx, x + wx + w, y + wy, y + wy + h), [], z + 0.03)
    # The hands.
    for i, colour in enumerate(("#6b442f", "#e2b391", "#a87148", "#3f2a20", "#cf9a72")):
        x = -3.5 + i * 1.75
        skin = f"painted-brick {colour}"
        m.panel(skin, [(x - 0.28, -0.2), (x + 0.28, -0.2), (x + 0.42, 1.5), (x - 0.42, 1.5)], [], z + 0.03)
        for k in range(4):
            fx = x - 0.33 + k * 0.22
            m.panel(skin, [(fx - 0.1, 1.45), (fx + 0.1, 1.45), (fx + 0.09 + (k - 1.5) * 0.06, 2.3), (fx - 0.09 + (k - 1.5) * 0.06, 2.3)], [], z + 0.03)
        m.bar(skin, (x + 0.35, 0.95, z + 0.03), (x + 0.75, 1.65, z + 0.03), 0.2, 0.02)
    # Strings of flags in colours, not in any country's pattern.
    if not m.far:
        for i in range(13):
            t = i / 12
            x = -3.9 + 7.8 * t
            y = 7.0 - 0.8 * math.sin(math.pi * t) + 0.35 * (1 - abs(2 * t - 1))
            colour = ("#d8463a", "#f0ede0", "#3f9a5f", "#e8b83a", "#3d6fb0")[i % 5]
            if abs(x) < half - (y - eaves) * half / (ridge - eaves) - 0.3 or y < eaves:
                m.panel(f"painted-brick {colour}", [(x - 0.22, y), (x + 0.22, y), (x, y - 0.42)][::-1], [], z + 0.035)
        m.text("painted-brick #f2ead2", "PILL", 1.0, 0, 7.15, z + 0.03, 0.015)
    # Slates along the top of the wall.
    for s in (-1, 1):
        m.bar(SLATE, (s * (half + 0.2), eaves + 0.02, -0.15), (0, ridge + 0.12, -0.15), 0.5, 0.12)
    m.box("red-brick-old", -half, half, -0.6, eaves, -0.35, -0.3, skip="ftblr")


def ghost_sign(m: Model) -> None:
    """Hangs on another building's side wall. Its middle is over x 0."""
    m.panel("painted-brick #8f8a78", rect(-3.6, 3.6, 2.9, 6.7), [], 0.02, -0.05)
    if m.far:
        return
    m.panel("painted-brick #4a5a60", rect(-3.4, 3.4, 5.35, 6.5), [], 0.03)
    faded = "painted-brick #c9c2a8"
    m.text(faded, "PROSSER & DAUGHTERS", 0.47, 0, 5.7, 0.03, 0.006)
    m.text("painted-brick #4a4a44", "SHIP CHANDLERS", 0.56, 0, 4.42, 0.02, 0.006)
    if m.near:
        m.text("painted-brick #6d4038", "ROPE · OILSKINS · LAMPS · TEA", 0.29, 0, 3.75, 0.02, 0.006)
        m.text("painted-brick #4a4a44", "PILLGWENLLY", 0.42, 0, 3.12, 0.02, 0.006)


SIZES = {"library": (5.2, 14, 12.6), "oil-works": (8.2, 10.6, 11.6), "gentlemen": (3.3, 7.6, 4.4), "mosque": (9.6, 18, 9.3), "mural": (4.5, 0.35, 7.5)}


def solid(m: Model, part: str) -> None:
    if part == "ghost-sign":
        m.box("solid", -3.6, 3.6, 2.9, 6.7, -0.05, 0.02)
        return
    if part == "masonic-hall":
        m.prism("solid", [(-17, 0.1), (-3.2, 0.1), (-0.9, -0.9), (0.1, -3.2), (0.1, -13), (-17, -13)], -0.8, 11.5)
        return
    half, deep, top = SIZES[part]
    m.box("solid", -half, half, -0.8, top, -deep, 0.1, skip="b")
    if part == "library":
        m.box("solid", -1.75, 1.75, -0.8, 12.6, 0, 0.3, skip="b")
    if part == "mosque":
        m.box("solid", -2.4, 2.4, -0.8, 6.4, 0, 0.6, skip="b")


PARTS = {"library": library, "masonic-hall": masonic, "oil-works": oil_works, "gentlemen": gentlemen, "mosque": mosque, "mural": mural, "ghost-sign": ghost_sign}


def build(params: dict) -> None:
    part = params["part"]
    build_levels(PARTS[part], lambda m: solid(m, part), seed=1889)
