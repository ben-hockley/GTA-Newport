"""The retail park at Spytty. The shops look to +z and y 0 is the car park. All names are invented.

`part` is "terrace", three shops under one silver front; "store", the white supermarket with a wide canopy; "bowl", the old
bowling alley, black above buff brick; "homes", a blue and cream shed; "totem", the tall blue sign on the main road;
"bridge", the steel footbridge over the dual carriageway; "trolleys", a trolley shelter; or "loader", a low trailer with
its ramps down, which cars can leave at speed.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from shared import *  # noqa: E402, F403

# isort: split
from boutique import case, door, dummy, pile  # noqa: E402
from letters import write  # noqa: E402

SILVER = "steel-cladding #b3b9bd"
PALE = "steel-cladding #dfe1df"
SLATE = "steel-cladding #59636c"
BUFF = "yellow-brick #b08c5c"
ROOFING = "roofing-felt #5a5d5f"
BLUE = "painted-metal #1f3f96"


def sign(m: Model, x: float, y: float, z: float, wide: float, high: float, colour: str, words: str, size: float, ink: str = WHITE) -> None:
    """A box sign that is lit at night."""
    m.box(DARK, x - wide / 2 - 0.06, x + wide / 2 + 0.06, y - 0.06, y + high + 0.06, z - 0.02, z + 0.2, skip="k")
    facing(m, f"light-sign {colour}", [(x - wide / 2, y, z + 0.21), (x + wide / 2, y, z + 0.21), (x + wide / 2, y + high, z + 0.21), (x - wide / 2, y + high, z + 0.21)], (0, 0, 1))
    if not m.far:
        lettering(m, ink, words, size, wide * 0.86, x, y + (high - size) / 2, z + 0.22, 0.02)


def shell(m: Model, x0: float, x1: float, deep: float, high: float, slot: str, base: str, parapet: float = 0.5) -> None:
    """Three walls and a flat roof behind a front that is built apart."""
    for side, a, b in ((-1, x0, -deep), (1, x1, -deep)):
        facing(m, base, [(a, FOOT, 0), (a, FOOT, b), (a, 1.2, b), (a, 1.2, 0)], (side, 0, 0))
        facing(m, slot, [(a, 1.2, 0), (a, 1.2, b), (a, high, b), (a, high, 0)], (side, 0, 0))
    facing(m, base, [(x0, FOOT, -deep), (x1, FOOT, -deep), (x1, 1.2, -deep), (x0, 1.2, -deep)], (0, 0, -1))
    facing(m, slot, [(x0, 1.2, -deep), (x1, 1.2, -deep), (x1, high, -deep), (x0, high, -deep)], (0, 0, -1))
    facing(m, ROOFING, [(x0, high - parapet, 0), (x1, high - parapet, 0), (x1, high - parapet, -deep), (x0, high - parapet, -deep)], (0, 1, 0))
    for a, b, way in (((x0, 0), (x1, 0), -1), ((x0, -deep), (x1, -deep), 1)):
        facing(m, slot, [(a[0], high - parapet, a[1]), (b[0], high - parapet, b[1]), (b[0], high, b[1]), (a[0], high, a[1])], (0, 0, way))
    for x, way in ((x0, 1), (x1, -1)):
        facing(m, slot, [(x, high - parapet, 0), (x, high - parapet, -deep), (x, high, -deep), (x, high, 0)], (way, 0, 0))
    if not m.far:
        for i in range(max(2, int((x1 - x0) / 14))):
            x = x0 + 7 + i * 14
            m.box(SILVER, x - 1.3, x + 1.3, high - parapet, high + 0.7, -deep * 0.6 - 1, -deep * 0.6 + 1, skip="b", chamfer=0.1)
        with m.at(0, 0, -deep, 180):
            for i in range(max(2, int((x1 - x0) / 11))):
                x = -x1 + 5 + i * 11
                m.box("roller-shutter #8b9092", x - 1.8, x + 1.8, 0, 3.6, 0, 0.06, skip="kb")
        for x, turn in ((x0, -90), (x1, 90)):
            with m.at(x, 0, -deep / 2, turn):
                ribs(m, slot, -deep / 2, deep / 2, 1.2, high, 0, 1.0)


def glazing(m: Model, x0: float, x1: float, z: float, high: float, door: float) -> None:
    """A shop window with doors in its middle."""
    m.box(DARK, x0, x1, 0, 0.35, z - 0.2, z, skip="kb")
    m.glass("store", x0, x1, 0.35, high, z - 0.05, 0)
    if m.far:
        return
    count = max(2, round((x1 - x0) / 2.2))
    for i in range(count + 1):
        x = x0 + (x1 - x0) * i / count
        m.box(DARK, x - 0.04, x + 0.04, 0.3, high, z - 0.08, z + 0.02, skip="kb")
    m.box(DARK, x0, x1, high * 0.72 - 0.04, high * 0.72 + 0.04, z - 0.08, z + 0.02, skip="k")
    m.box("painted-metal #8f9698", door - 1.9, door + 1.9, 0, 2.6, z, z + 0.08, skip="kb")
    for x in (door - 0.9, door + 0.9):
        m.glass("store", x - 0.8, x + 0.8, 0.08, 2.45, z + 0.09, 0)


def previous(m: Model, x0: float, x1: float, high: float) -> None:
    """Previous, a clothes shop that is pleased with itself: charcoal, thin white letters and a lot of space."""
    charcoal, taupe, white = "steel-cladding #24272b", "render #7d766a", "painted-metal #ecebe6"
    mid = (x0 + x1) / 2
    facing(m, charcoal, [(x0, 3.9, 0), (x1, 3.9, 0), (x1, high, 0), (x0, high, 0)], (0, 0, 1))
    m.box("painted-metal #111316", mid - 8.5, mid + 8.5, 4.8, high + 0.9, 0, 0.35, skip="k")
    for y in (4.8, high + 0.84):
        m.box(white, mid - 8.5, mid + 8.5, y, y + 0.06, 0.3, 0.38, skip="k")
    for a, b in ((x0, x0 + 2.2), (x1 - 2.2, x1)):
        m.box(charcoal, a, b, FOOT, 3.9, -0.95, 0.1, skip="bk")
    m.box("painted-metal #111316", x0 + 2.2, x1 - 2.2, 3.2, 3.9, -0.95, 0.02, skip="kblr")
    m.panel(charcoal, rect(x0 + 2.2, x1 - 2.2, FOOT, 3.3), front=-0.95)
    windows = ((x0 + 2.2, mid - 1.7), (mid + 1.7, x1 - 2.2))
    for a, b in windows:
        m.box("painted-metal #111316", a, b, FOOT, 0.32, -0.95, 0.02, skip="bk")
        case(m, a, b, 0.38, 3.2, -0.9, 0, taupe, white, white, 4)
    for x in (mid - 1.6, mid + 1.6):
        m.box(white, x - 0.1, x + 0.1, 0, 3.2, -0.95, 0.04, skip="kbt")
    m.box("concrete-cast #8d8a81", mid - 1.5, mid + 1.5, FOOT, 0.04, -0.95, 0.02, skip="kb")
    door(m, mid - 1.5, mid + 1.5, 0.06, 3.2, -0.3, white, "store")
    if m.far:
        return
    write(m, "light-sign #ffffff", "previous", 1.75, mid, 6.55, 0.35, 0.08, room=14.5)
    write(m, "light-sign #ffffff", "clothes much like the last ones", 0.36, mid, 5.35, 0.35, 0.03, room=14)
    navy, stone, oat, olive, grey, blue, brown = (f"painted-metal {c}" for c in ("#222c42", "#9a8a6c", "#b5a78c", "#4d5236", "#34363b", "#9fb4cf", "#4a2e1a"))
    dressed = (((navy, stone, brown), (oat, navy, brown), (blue, grey, BLACK), (grey, grey, BLACK)), ((white, navy, brown), (olive, stone, brown), (navy, grey, BLACK), (oat, grey, BLACK)))
    for (a, b), people, words in zip(windows, dressed, ("Perfectly nice.", "You will do.")):
        gap = (b - a) / 4
        for i, (top, legs, shoes) in enumerate(people):
            x = a + gap * (i + 0.5)
            m.box(white, x - 0.45, x + 0.45, 0.38, 0.5, -0.8, -0.2, skip="b")
            dummy(m, x, 0.5, -0.5, top, legs, shoes, 10 if i % 2 else -10, trim=white if top in (navy, grey) else "")
            if i < 3:
                pile(m, x + gap / 2, 0.38, -0.4, (navy, oat, white, grey)[: 2 + i % 2])
        # On the glass of the second pane, clear of the bars.
        write(m, "light-sign #ffffff", words, 0.3, a + gap * 1.5, 2.6, 0.005, 0.01, room=gap - 0.3)


def terrace(m: Model) -> None:
    units = ((-51, -17, "#b3271f", "SEVERN SPORTS"), (-17, 15, "#111316", "previous"), (15, 51, "#2a7a45", "WYVERN PETS"))
    high, deep = 9.2, 34.0
    shell(m, -51, 51, deep, high, SLATE, "concrete-block #77756f")
    for x0, x1, colour, words in units:
        mid = (x0 + x1) / 2
        if words == "previous":
            previous(m, x0, x1, high)
            continue
        # Silver above, with a raised piece in the middle for the sign, as on the real one.
        facing(m, SILVER, [(x0, 3.9, 0), (x1, 3.9, 0), (x1, high, 0), (x0, high, 0)], (0, 0, 1))
        m.box(PALE, mid - 8.5, mid + 8.5, 4.8, high + 0.9, 0, 0.35, skip="k")
        sign(m, mid, 5.6, 0.35, 13.5, 2.5, colour, words, 1.35)
        glazing(m, x0 + 2.2, x1 - 2.2, -0.5, 3.8, mid)
        for a, b in ((x0, x0 + 2.2), (x1 - 2.2, x1)):
            m.box("concrete-block #77756f", a, b, FOOT, 3.9, -0.7, 0.1, skip="bk")
        if m.near:
            for x in (x0 + 0.4, mid - 10, mid + 10, x1 - 0.4):
                m.box(SLATE, x - 0.1, x + 0.1, 3.9, high, 0, 0.08, skip="kb")
    # The rounded canopy along the whole front, on brackets.
    path = [(2.3, 3.5), (2.5, 3.9), (2.1, 4.35), (0.0, 4.75)]
    for (za, ya), (zb, yb) in zip(path, path[1:]):
        facing(m, "painted-metal #6d2f2b", [(-51, ya, za), (51, ya, za), (51, yb, zb), (-51, yb, zb)], (0, 1, 0.4))
    facing(m, "painted-metal #c9ccca", [(-51, 3.5, 2.3), (51, 3.5, 2.3), (51, 3.9, 0), (-51, 3.9, 0)], (0, -1, 0))
    if not m.far:
        for i in range(18):
            x = -49.5 + i * 99 / 17
            m.bar(STEEL, (x, 3.0, 0.0), (x, 3.55, 2.2), 0.09)
            m.bar(STEEL, (x, 6.0, 0.0), (x, 4.0, 2.4), 0.06)
            if i % 3 == 1:
                m.box("light-tube", x - 0.6, x + 0.6, 3.5, 3.56, 1.0, 1.15, skip="t")
            m.box(STEEL, x - 0.06, x + 0.06, 0, 0.95, 4.0, 4.12, skip="b")


def store(m: Model) -> None:
    """The supermarket: long, white, with a deep flat canopy on thin columns at its right half."""
    high, deep = 8.6, 38.0
    shell(m, -38, 38, deep, high, PALE, BUFF)
    facing(m, PALE, [(-38, 3.6, 0), (38, 3.6, 0), (38, high, 0), (-38, high, 0)], (0, 0, 1))
    m.box(BUFF, -38, -13, FOOT, 3.6, -0.4, 0.05, skip="bk")
    if m.near:
        ribs(m, PALE, -38, 38, 3.6, high, 0, 1.4)
    glazing(m, -13, 38, -0.4, 3.6, 12)
    # The canopy.
    m.box(WHITE, -8, 43, 6.6, 7.2, 0, 9.0, skip="k")
    m.box(BLUE, -8.05, 43.05, 6.75, 7.05, 8.9, 9.06, skip="k")
    for x in (-6, 6, 18, 30, 41):
        m.turned(WHITE, [(0.16, -0.3), (0.16, 6.6)], 10 if m.near else 6 if not m.far else 4, x, 8.0)
    sign(m, -25, 4.9, 0, 17, 2.4, "#1f3f96", "ARCHFARCHNAD GWENT", 1.05)
    m.text(BLUE, "GWENT SUPERSTORE", 1.5, 18, 7.3, 8.7, 0.12) if not m.far else None
    if m.far:
        return
    for i in range(6):
        x = -4 + i * 8.8
        m.box("light-tube", x - 0.7, x + 0.7, 6.52, 6.6, 4.4, 4.6, skip="t")
    for x in (24, 27):
        for k in range(8 if m.near else 0):
            # Trolleys pushed together.
            z = 1.0 + k * 0.32
            m.box(STEEL, x - 0.3, x + 0.3, 0.55, 0.95, z, z + 0.02)
            m.box(BLUE, x - 0.3, x + 0.3, 0.98, 1.03, z, z + 0.04)
            for s in (-0.27, 0.27):
                m.box(STEEL, x + s - 0.015, x + s + 0.015, 0, 0.95, z, z + 0.03, skip="b")


def bowl(m: Model) -> None:
    """Black boxes on a buff brick ground floor. It has not been a bowling alley for years."""
    high, deep = 8.4, 36.0
    black = "steel-cladding #2b2d2f"
    shell(m, -27, 27, deep, high, black, BUFF)
    facing(m, black, [(-27, 4.0, 0.9), (27, 4.0, 0.9), (27, high, 0.9), (-27, high, 0.9)], (0, 0, 1))
    facing(m, black, [(-27, 4.0, 0), (27, 4.0, 0), (27, 4.0, 0.9), (-27, 4.0, 0.9)], (0, -1, 0))
    facing(m, black, [(-27, high, 0), (27, high, 0), (27, high, 0.9), (-27, high, 0.9)], (0, 1, 0))
    for x, s in ((-27, -1), (27, 1)):
        facing(m, black, [(x, 4.0, 0), (x, 4.0, 0.9), (x, high, 0.9), (x, high, 0)], (s, 0, 0))
    facing(m, BUFF, [(-27, FOOT, 0), (27, FOOT, 0), (27, 4.0, 0), (-27, 4.0, 0)], (0, 0, 1))
    for i in range(10 if not m.far else 0):
        x = -24.3 + i * 5.4
        m.box(SLATE, x + 2.66, x + 2.74, 4.0, high, 0.9, 0.98, skip="k")
        if i not in (4, 5):
            m.glass("office", x - 1.6, x + 1.6, 1.0, 2.8, 0.03, 0)
            m.box("brown-brick #8a5b3c", x - 2.7, x + 2.7, 3.1, 3.4, 0, 0.05, skip="k")
    m.box(DARK, -4, 4, 0, 3.2, 0, 0.1, skip="kb")
    m.glass("store", -3.6, 3.6, 0.2, 3.0, 0.12, 0)
    sign(m, 0, 4.9, 0.9, 13, 2.4, "#c4372b", "MEGA PINS", 1.5, "painted-metal #f0c93a")
    if not m.far:
        for x, tall in ((8.6, 3.0), (10.4, 2.6), (12.0, 2.9)):
            # Ten pins, or three of them.
            m.turned(WHITE, [(0.18, 4.6), (0.42, 4.6 + tall * 0.3), (0.2, 4.6 + tall * 0.66), (0.26, 4.6 + tall * 0.84), (0.0, 4.6 + tall)], 12, x, 1.3)
            m.turned("painted-metal #b3271f", [(0.21, 4.6 + tall * 0.62), (0.215, 4.6 + tall * 0.7)], 12, x, 1.3)


def homes(m: Model) -> None:
    high, deep = 8.2, 36.0
    blue = "steel-cladding #7893a3"
    shell(m, -23, 23, deep, high, blue, "brown-brick #6a4a3c")
    facing(m, "brown-brick #6a4a3c", [(-23, FOOT, 0), (23, FOOT, 0), (23, 1.2, 0), (-23, 1.2, 0)], (0, 0, 1))
    facing(m, blue, [(-23, 1.2, 0), (23, 1.2, 0), (23, 5.9, 0), (-23, 5.9, 0)], (0, 0, 1))
    facing(m, "steel-cladding #ded8c4", [(-23, 5.9, 0), (23, 5.9, 0), (23, high, 0), (-23, high, 0)], (0, 0, 1))
    m.box("painted-metal #2d5a48", -23.4, 23.4, high - 0.1, high + 0.35, -0.2, 0.6)
    glazing(m, -7, 7, 0.1, 3.3, 0)
    m.box("painted-metal #2d5a48", -8, 8, 3.4, 3.8, 0, 2.6, skip="k")
    sign(m, 0, 4.5, 0, 11, 2.7, "#5fae3a", "CWTCH HOMES", 1.08)
    if m.far:
        return
    ribs(m, blue, -23, 23, 1.2, 5.9, 0, 0.9)
    for x in (-22.6, -11, 11, 22.6):
        m.box("painted-metal #2d5a48", x - 0.12, x + 0.12, -0.3, high, 0, 0.14, skip="kb")
    for x, colour, words in ((-16, "#d0502a", "SALE"), (15, "#d0502a", "SALE"), (19, "#e4e2d8", "SOFAS")):
        m.box(f"painted-metal {colour}", x - 1.1, x + 1.1, 1.8, 3.8, 0, 0.05, skip="k")
        m.text(WHITE if colour != "#e4e2d8" else DARK, words, 0.5, x, 2.6, 0.05, 0.01)


def totem(m: Model) -> None:
    """The blue board that says where one is, 15 m up, with the shops below it."""
    for s in (0, 180):
        with m.at(0, 0, 0, s):
            facing(m, "light-sign #1f3f96", [(-3.4, 12.0, 0.36), (3.4, 12.0, 0.36), (3.4, 15.2, 0.36), (-3.4, 15.2, 0.36)], (0, 0, 1))
            lettering(m, WHITE, "Port City", 1.4, 6.0, 0, 12.62, 0.37, 0.02)
            if not m.far:
                m.text(WHITE, "Dinas Borthladd", 0.62, 0, 14.32, 0.37, 0.02)
                m.text(WHITE, "PARC MANWERTHU  ·  RETAIL PARK", 0.24, 0, 12.14, 0.37, 0.01)
            for i, (colour, words) in enumerate((("#b3271f", "SEVERN SPORTS"), ("#111316", "previous"), ("#2a7a45", "WYVERN PETS"), ("#23262a", "MEGA PINS"), ("#5fae3a", "CWTCH HOMES"), ("#1f3f96", "GWENT SUPERSTORE"))):
                y = 10.3 - i * 1.35
                facing(m, f"light-sign {colour}", [(-1.7, y, 0.31), (1.7, y, 0.31), (1.7, y + 1.2, 0.31), (-1.7, y + 1.2, 0.31)], (0, 0, 1))
                if not m.far:
                    lettering(m, WHITE, words, 0.42, 3.0, 0, y + 0.4, 0.32, 0.01)
    m.box(DARK, -3.5, 3.5, 11.9, 15.3, -0.35, 0.35)
    m.box("painted-metal #9aa0a3", -1.8, 1.8, 2.9, 11.9, -0.3, 0.3)
    for x in (-1.5, 1.5):
        m.box("painted-metal #9aa0a3", x - 0.16, x + 0.16, -0.6, 3.0, -0.16, 0.16, skip="b")
    m.box(BUFF, -2.4, 2.4, -0.6, 0.7, -0.7, 0.7, skip="b")


LONG, DECK = 34.0, 6.1


def bridge(m: Model, solid: bool = False) -> None:
    """A bowed truss over the road, x from one bank to the other, with stairs down at both ends. y 0 is the ground."""
    half = LONG / 2
    bays = 20 if not m.far else 8

    def arch(x: float) -> float:
        return DECK + 1.0 * (1 - (x / half) ** 2)

    xs = [-half + LONG * i / bays for i in range(bays + 1)]
    for a, b in zip(xs, xs[1:]):
        catwalk(m, (a, arch(a), 0), (b, arch(b), 0), 2.4, solid)
    for s in (-1, 1):
        # Stairs run away from the road at right angles, and then a landing.
        with m.at(s * (half + 1.2), 0, 0):
            flat(m, "solid" if solid else GRATE, [(-1.3, -1.3), (1.3, -1.3), (1.3, 1.3), (-1.3, 1.3)], DECK)
            steps, run = 30, 9.6
            foot = [(-1.1, DECK, 1.3), (1.1, DECK, 1.3), (1.1, -0.1, 1.3 + run), (-1.1, -0.1, 1.3 + run)]
            if solid:
                solid_steps(m, (0, -0.1, 1.3 + run), (0, DECK, 1.3), steps, (1.1, 0), sunk=True)
                for x in (-1.1, 1.1):
                    for way in (1, -1):
                        facing(m, "solid", [(x, DECK, 1.3), (x, DECK + 1.1, 1.3), (x, 1.0, 1.3 + run), (x, -0.1, 1.3 + run)], (way, 0, 0))
                for a, b in (((-1.3, -1.3), (1.3, -1.3)), ((s * 1.3, -1.3), (s * 1.3, 1.3))):
                    for way in (1, -1):
                        facing(m, "solid", [(a[0], DECK, a[1]), (b[0], DECK, b[1]), (b[0], DECK + 1.1, b[1]), (a[0], DECK + 1.1, a[1])], ((b[1] - a[1]) * way, 0, (a[0] - b[0]) * way))
                m.box("solid", -0.35, 0.35, -0.6, DECK - 0.2, -0.35, 0.35, skip="bt")
                continue
            if m.far:
                facing(m, STEEL, foot, (0, 1, 0))
                facing(m, STEEL, foot, (0, -1, 0))
            else:
                for i in range(steps if m.near else 10):
                    n = steps if m.near else 10
                    y, z = DECK - (DECK + 0.1) * (i + 1) / n, 1.3 + run * i / n
                    m.box(GRATE, -1.1, 1.1, y - 0.06, y, z, z + run / n + 0.03)
                for x in (-1.15, 1.15):
                    m.bar(STEEL, (x, DECK, 1.3), (x, -0.1, 1.3 + run), 0.08, 0.34)
                    handrail(m, (x, DECK, 1.3), (x, -0.1, 1.3 + run), STEEL)
                handrail(m, (-1.3, DECK, -1.3), (1.3, DECK, -1.3), STEEL)
                handrail(m, (s * 1.3, DECK, -1.3), (s * 1.3, DECK, 1.3), STEEL)
            m.box(STEEL, -0.35, 0.35, -0.6, DECK - 0.02, -0.35, 0.35, skip="b")
            m.box(STEEL, -0.2, 0.2, -0.6, 2.8, 5.8, 6.1, skip="b")
    if solid:
        return
    # The sides are Warren trusses, 1.5 m high.
    slot = "painted-metal #7b6f60"
    for z in (-1.28, 1.28):
        for a, b in zip(xs, xs[1:]):
            m.bar(slot, (a, arch(a) - 0.2, z), (b, arch(b) - 0.2, z), 0.12, 0.2, caps=False)
            m.bar(slot, (a, arch(a) + 1.45, z), (b, arch(b) + 1.45, z), 0.12, 0.14, caps=False)
            mid = (a + b) / 2
            if not m.far:
                m.bar(slot, (a, arch(a) - 0.2, z), (mid, arch(mid) + 1.45, z), 0.07, caps=False)
                m.bar(slot, (mid, arch(mid) + 1.45, z), (b, arch(b) - 0.2, z), 0.07, caps=False)


def trolleys(m: Model) -> None:
    """A hooped shelter over two rows of trolleys, one bay wide and two long."""
    hoops = [(1.2 * math.cos(math.pi * i / 8), 1.35 + 0.95 * math.sin(math.pi * i / 8)) for i in range(9)]
    for z in (-2.3, 0, 2.3):
        m.rod(BLUE, [(1.2, -0.1, z), *((x, y, z) for x, y in hoops), (-1.2, -0.1, z)], 0.035, 5, up=(0, 0, 1))
    for (xa, ya), (xb, yb) in zip(hoops, hoops[1:]):
        facing(m, "glass-clear", [(xa, ya, -2.4), (xb, yb, -2.4), (xb, yb, 2.4), (xa, ya, 2.4)], (0, 1, 0.01))
    if m.far:
        return
    for row, count in ((-0.55, 9), (0.55, 6)):
        for k in range(count):
            z = -2.0 + k * 0.34
            m.box(STEEL, row - 0.28, row + 0.28, 0.5, 0.52, z, z + 0.3)
            m.box(STEEL, row - 0.28, row + 0.28, 0.5, 0.95, z, z + 0.02)
            if not m.near:
                continue
            m.box("painted-metal #b3271f", row - 0.28, row + 0.28, 0.98, 1.03, z, z + 0.04)
            for s in (-0.27, 0.27):
                m.box(STEEL, row + s - 0.015, row + s + 0.015, 0, 0.95, z, z + 0.03, skip="b")


def loader(m: Model, solid: bool = False) -> None:
    """A plant trailer. One drives up from +z and leaves its neck at -z, 2.3 m up."""
    yellow = "painted-metal #c7921c"
    # The deck's section from the foot of the ramps to the top of the neck.
    way = [(8.2, -0.05), (4.4, 0.95), (-3.8, 1.05), (-8.2, 2.35)]
    for (z0, y0), (z1, y1) in zip(way, way[1:]):
        facing(m, "solid" if solid else "timber-weathered #7a6246" if y1 < 1.2 and y0 > 0.5 else DARK, [(-1.45, y0, z0), (1.45, y0, z0), (1.45, y1, z1), (-1.45, y1, z1)], (0, 1, 0))
        facing(m, "solid" if solid else DARK, [(-1.45, max(-0.1, y0 - 0.3), z0), (1.45, max(-0.1, y0 - 0.3), z0), (1.45, y1 - 0.3, z1), (-1.45, y1 - 0.3, z1)], (0, -1, 0))
        for x in (-1.45, 1.45):
            facing(m, "solid" if solid else yellow, [(x, max(-0.1, y0 - 0.3), z0), (x, max(-0.1, y1 - 0.3), z1), (x, y1, z1), (x, y0, z0)], (x, 0, 0))
    facing(m, "solid" if solid else yellow, [(-1.45, 1.2, -8.2), (1.45, 1.2, -8.2), (1.45, 2.35, -8.2), (-1.45, 2.35, -8.2)], (0, 0, -1))
    if solid:
        m.box("solid", -1.2, 1.2, -0.3, 1.6, -7.8, -7.2, skip="b")
        return
    for x in (-1.0, 1.0):
        m.box(STEEL, x - 0.1, x + 0.1, -0.2, 1.7, -7.6, -7.4, skip="b")
    if m.far:
        return
    sides = 14 if m.near else 7
    for z in (0.2, 1.4, 2.6):
        for x in (-1.25, 1.0):
            with m.at(x, 0.42, z, 90):
                ring = [(0.42 * math.cos(math.tau * i / sides), 0.42 * math.sin(math.tau * i / sides)) for i in range(sides)]
                m.loft(BLACK, [ring, ring], [0, 0.25])
    for i in range(10):
        # Bars across the ramps for grip.
        t = (i + 0.5) / 10
        z, y = 8.2 - 3.8 * t, -0.05 + 1.0 * t
        m.box(STEEL, -1.4, 1.4, y, y + 0.02, z - 0.03, z + 0.03, skip="b")
    for i in range(6):
        m.box(yellow if i % 2 else DARK, -1.45 + i * 0.483, -1.45 + (i + 1) * 0.483, 1.95, 2.3, -8.24, -8.2, skip="f")


def solid(m: Model, part: str) -> None:
    boxes = {
        "terrace": [(-51, 51, FOOT, 8.7, -34, 0), (-51, 51, 3.5, 4.4, 0, 2.3)],
        "store": [(-38, 38, FOOT, 8.1, -38, 0), (-8, 43, 6.6, 7.2, 0, 9), *((x - 0.16, x + 0.16, -0.3, 6.6, 7.84, 8.16) for x in (-6, 6, 18, 30, 41))],
        "bowl": [(-27, 27, FOOT, 7.9, -36, 0), (-27, 27, 4, 8.4, 0, 0.9)],
        "homes": [(-23, 23, FOOT, 7.7, -36, 0)],
        "totem": [(-2.4, 2.4, -0.6, 0.7, -0.7, 0.7), (-1.8, 1.8, 0.7, 11.9, -0.35, 0.35), (-3.5, 3.5, 11.9, 15.3, -0.35, 0.35)],
        "trolleys": [(-1.25, -1.15, 0, 1.6, -2.4, 2.4), (1.15, 1.25, 0, 1.6, -2.4, 2.4), (-0.85, 0.85, 0, 1.0, -2.0, 1.0)],
    }
    if part == "bridge":
        bridge(m, True)
    elif part == "loader":
        loader(m, True)
    else:
        for x0, x1, y0, y1, z0, z1 in boxes[part]:
            m.box("solid", x0, x1, y0, y1, z0, z1, skip="b" if y0 < 0 else "")


PARTS = {"terrace": terrace, "store": store, "bowl": bowl, "homes": homes, "totem": totem, "bridge": bridge, "trolleys": trolleys, "loader": loader}


def build(params: dict) -> None:
    part = params["part"]
    build_levels(PARTS[part], lambda m: solid(m, part), 3, seed=17)
