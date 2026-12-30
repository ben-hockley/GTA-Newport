"""What sells things beside the A48 at Maesglas. Fronts look to +z and y 0 is the ground. All names are invented.

`part` is "parade", three shops in brick under a green roof with a glass gable over each door; "fuel", a filling station with its
canopy, pumps and shop; "prices", its board by the road; "dragon", a drive-through chip shop; or "board", the retail park's sign.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from shared import BLACK, CONCRETE, DARK, STEEL, WHITE, Model, build_levels, math, rect, write  # noqa: E402

BRICK = "red-brick-modern #9a5a41"
CREAM = "steel-cladding #d8d0b8"
GREEN = "steel-cladding #2f5d48"
FELT = "roofing-felt #55585a"
LETTERS = "light-sign #f4f3ea"
FOOT = -0.8


def quad(m: Model, slot: str, a, b, c, d) -> None:
    """Corners anticlockwise from the side that it looks to."""
    m.add(slot, [a, b, c, d], [(0, 1, 2, 3)])


def sign(m: Model, x: float, y: float, z: float, wide: float, high: float, colour: str, words: str, size: float, under: str = "") -> None:
    m.box(DARK, x - wide / 2 - 0.05, x + wide / 2 + 0.05, y - 0.05, y + high + 0.05, z - 0.06, z + 0.12, skip="k")
    quad(m, f"light-sign {colour}", (x - wide / 2, y, z + 0.125), (x + wide / 2, y, z + 0.125), (x + wide / 2, y + high, z + 0.125), (x - wide / 2, y + high, z + 0.125))
    if m.far:
        return
    write(m, LETTERS, words, size, x, y + (high - size) / 2 + (0.2 * high if under else 0), z + 0.13, 0.02, room=wide * 0.88)
    if under:
        write(m, LETTERS, under, size * 0.4, x, y + high * 0.13, z + 0.13, 0.015, room=wide * 0.88)


def window(m: Model, x0: float, x1: float, z: float, high: float) -> None:
    m.box(DARK, x0, x1, FOOT, 0.4, z - 0.2, z + 0.04, skip="kb")
    m.glass("store", x0, x1, 0.4, high, z, 0)
    if m.far:
        return
    count = max(1, round((x1 - x0) / 2.4))
    for i in range(count + 1):
        x = x0 + (x1 - x0) * i / count
        m.box(DARK, x - 0.04, x + 0.04, 0.4, high, z - 0.02, z + 0.06, skip="kb")
    m.box(DARK, x0, x1, high - 0.08, high + 0.04, z - 0.02, z + 0.06, skip="k")


def shell(m: Model, x0: float, x1: float, deep: float, high: float, base: float = 2.6) -> None:
    """Sides, back and roof of a shed whose front is built apart."""
    for slot, low, top in ((BRICK, FOOT, base), (CREAM, base, high)):
        quad(m, slot, (x0, low, -deep), (x0, low, 0), (x0, top, 0), (x0, top, -deep))
        quad(m, slot, (x1, low, 0), (x1, low, -deep), (x1, top, -deep), (x1, top, 0))
        quad(m, slot, (x1, low, -deep), (x0, low, -deep), (x0, top, -deep), (x1, top, -deep))
    quad(m, FELT, (x0, high, 0), (x1, high, 0), (x1, high, -deep), (x0, high, -deep))


UNITS = (
    (-44, -14, "#c8501e", "SGUBOR FARGEN", "THE BARGAIN BARN"),
    (-14, 14, "#1d4f91", "TWLL", "DIY & DRILLS"),
    (14, 44, "#6b2b6e", "BREUDDWYD", "BEDS & SOFAS"),
)
PARADE_DEEP = 30.0


def parade(m: Model, solid: bool = False) -> None:
    high = 6.4
    if solid:
        m.box("solid", -44, 44, FOOT, high + 1.4, -PARADE_DEEP, 0, skip="b")
        for x0, x1, *_ in UNITS:
            for s in (-5.2, 5.2):
                mid = (x0 + x1) / 2
                m.box("solid", mid + s - 0.45, mid + s + 0.45, FOOT, 5, 2.2, 3.1, skip="b")
        return
    shell(m, -44, 44, PARADE_DEEP, high)
    # The green roof slopes back from the eaves on three sides, to hide the flat one behind it.
    rim, crest, back = 0.9, 2.1, 3.2
    quad(m, GREEN, (-44 - rim, high - 0.5, rim), (44 + rim, high - 0.5, rim), (44 - back, high + crest, -back), (-44 + back, high + crest, -back))
    quad(m, GREEN, (-44 - rim, high - 0.5, -PARADE_DEEP), (-44 - rim, high - 0.5, rim), (-44 + back, high + crest, -back), (-44 + back, high + crest, -PARADE_DEEP))
    quad(m, GREEN, (44 + rim, high - 0.5, rim), (44 + rim, high - 0.5, -PARADE_DEEP), (44 - back, high + crest, -PARADE_DEEP), (44 - back, high + crest, -back))
    quad(m, DARK, (44 - back, high, -back), (-44 + back, high, -back), (-44 + back, high + crest, -back), (44 - back, high + crest, -back))
    quad(m, WHITE, (-44 - rim, high - 0.5, 0), (44 + rim, high - 0.5, 0), (44 + rim, high - 0.5, rim), (-44 - rim, high - 0.5, rim))
    if m.near:
        for i in range(74):
            x = -43 + i * 86 / 73
            t = (x / 44)
            m.bar("steel-cladding #274e3c", (x + t * rim, high - 0.47, rim), (x - t * back, high + crest + 0.03, -back), 0.06, caps=False)
    for x0, x1, colour, words, under in UNITS:
        mid = (x0 + x1) / 2
        # Brick piers with windows between them.
        for a, b in ((x0, x0 + 1.2), (x0 + 7.6, x0 + 8.4), (x1 - 8.4, x1 - 7.6), (x1 - 1.2, x1)):
            m.box(BRICK, a, b, FOOT, 4.2, -0.4, 0.12, skip="kb")
        for a, b in ((x0 + 1.2, x0 + 7.6), (x1 - 7.6, x1 - 1.2)):
            window(m, a, b, -0.1, 4.2)
        quad(m, CREAM, (x0, 4.2, 0), (x1, 4.2, 0), (x1, high, 0), (x0, high, 0))
        # The way in: a glass gable on brick piers that stands forward of the shop.
        wide, eaves, ridge, front = 5.6, 5.0, 8.6, 3.0
        for s in (-1, 1):
            m.box(BRICK, mid + s * 5.2 - 0.45, mid + s * 5.2 + 0.45, FOOT, eaves, front - 0.9, front, skip="b")
            slope = [(mid + s * (wide + 0.4), eaves - 0.3, front + 0.5), (mid, ridge, front + 0.5), (mid, ridge, -3), (mid + s * (wide + 0.4), eaves - 0.3, -3)]
            quad(m, GREEN, *(slope[::-1] if s > 0 else slope))
            under_side = [(x, y - 0.14, z) for x, y, z in slope]
            quad(m, WHITE, *(under_side if s > 0 else under_side[::-1]))
            m.bar(WHITE, (mid + s * (wide + 0.4), eaves - 0.35, front + 0.52), (mid, ridge - 0.05, front + 0.52), 0.1, 0.34)
        m.panel(CREAM, [(mid - wide, eaves - 0.1), (mid + wide, eaves - 0.1), (mid, ridge - 0.2)], front=front)
        m.box(WHITE, mid - wide, mid + wide, eaves - 0.4, eaves - 0.1, front - 0.3, front + 0.05)
        sign(m, mid, eaves + 0.05, front + 0.02, 6.6, 1.5, colour, words, 0.66, under)
        m.box(DARK, mid - 6.4, mid + 6.4, 2.9, 4.2, -0.4, 0.0, skip="k")
        for s in (-1, 1):
            m.box(BRICK, mid + s * 5.9 - 0.7, mid + s * 5.9 + 0.7, FOOT, 4.2, -0.4, 0.03, skip="k")
        window(m, mid - 5.2, mid - 1.8, 0.02, 3.6)
        window(m, mid + 1.8, mid + 5.2, 0.02, 3.6)
        m.box("painted-metal #8f9698", mid - 1.8, mid + 1.8, FOOT, 2.9, -0.2, 0.1, skip="kb")
        for x in (mid - 0.85, mid + 0.85):
            m.glass("store", x - 0.78, x + 0.78, 0.1, 2.7, 0.11, 0)
        if m.far:
            continue
        for x in (mid - 2.4, mid + 2.4):
            m.box("light-tube", x - 0.6, x + 0.6, eaves - 0.48, eaves - 0.42, 1.2, 1.4, skip="t")
        for k, text in ((-1, "SÊL"), (1, "SALE")):
            x = mid + k * 10.9
            quad(m, f"painted-metal {colour}", (x - 1.3, 1.5, 0.0), (x + 1.3, 1.5, 0.0), (x + 1.3, 3.1, 0.0), (x - 1.3, 3.1, 0.0))
            write(m, "painted-metal #f4f3ea", text, 0.7, x, 1.95, 0.01, 0.01, room=2.2)
        # A door for deliveries at the back.
        with m.at(mid, 0, -PARADE_DEEP, 180):
            m.box("roller-shutter #8b9092", -2, 2, 0, 3.8, 0, 0.06, skip="kb")
    if not m.far:
        # Two rows of bays, back to back. The ground is level there, and the paving lies 0.2 m above the foot of the model.
        for a, b in ((-41.25, 1.25), (11.75, 40.28)):
            for k in range(round((b - a) / 2.5) + 1):
                x = a + k * 2.5
                quad(m, "painted-metal #c9c9c2", (x - 0.06, 0.28, 26.6), (x + 0.06, 0.28, 26.6), (x + 0.06, 0.28, 16.6), (x - 0.06, 0.28, 16.6))
            quad(m, "painted-metal #c9c9c2", (a, 0.28, 21.66), (b, 0.28, 21.66), (b, 0.28, 21.54), (a, 0.28, 21.54))
    if m.near:
        for i in range(24):
            x = -42 + i * 84 / 23
            if min(abs(x - (a + b) / 2) for a, b, *_ in UNITS) > 6:
                m.turned(STEEL, [(0.06, FOOT), (0.06, 0.95), (0.0, 1.0)], 6, x, 3.2)


PUMPS = [(x, z) for x in (-7.5, 0, 7.5) for z in (6.2, 12.4)]


def fuel(m: Model, solid: bool = False) -> None:
    """The shop's front is at z 0 and the canopy stands before it."""
    red, shop = "painted-metal #b22a2a", 9.0
    if solid:
        m.box("solid", -10, 10, FOOT, 4.0, -shop, 0, skip="b")
        m.box("solid", -12, 12, 5.0, 6.0, 1.5, 17.0)
        for x, z in PUMPS:
            m.box("solid", x - 0.55, x + 0.55, FOOT, 1.95, z - 0.9, z + 0.9, skip="b")
        for x in (-7.5, 7.5):
            m.box("solid", x - 0.2, x + 0.2, 0, 5, 9.1, 9.5, skip="bt")
        return
    shell(m, -10, 10, shop, 3.9, 1.0)
    quad(m, CREAM, (-10, 3.0, 0), (10, 3.0, 0), (10, 3.9, 0), (-10, 3.9, 0))
    window(m, -9.6, -1.4, 0, 3.0)
    window(m, 1.4, 6, 0, 3.0)
    m.box(BRICK, 6, 10, FOOT, 3.0, -0.3, 0.04, skip="k")
    m.box(BRICK, -10, -9.6, FOOT, 3.0, -0.3, 0.04, skip="k")
    m.box("painted-metal #8f9698", -1.4, 1.4, FOOT, 2.6, -0.2, 0.06, skip="kb")
    m.glass("store", -1.2, 1.2, 0.1, 2.4, 0.07, 0)
    m.box(DARK, -1.4, 1.4, 2.6, 3.0, -0.2, 0.04, skip="k")
    sign(m, -3, 3.05, 0.02, 8, 0.75, "#b22a2a", "SIOP Y DDRAIG  ·  DRAGON SHOP", 0.36)
    # The canopy.
    for z, turn in ((17.0, 0), (1.5, 180)):
        with m.at(0, 0, z, turn):
            quad(m, "light-sign #8f8c84", (-12, 5.0, 0), (12, 5.0, 0), (12, 6.0, 0), (-12, 6.0, 0))
            quad(m, "light-sign #b22a2a", (-12, 5.0, 0.01), (12, 5.0, 0.01), (12, 5.26, 0.01), (-12, 5.26, 0.01))
            if not m.far:
                write(m, "painted-metal #b22a2a", "PETROL Y DDRAIG", 0.5, 0, 5.37, 0.01, 0.02)
    for s in (-1, 1):
        with m.at(s * 12, 0, 9.25, 90 * s):
            quad(m, "light-sign #8f8c84", (-7.75, 5.0, 0), (7.75, 5.0, 0), (7.75, 6.0, 0), (-7.75, 6.0, 0))
            quad(m, "light-sign #b22a2a", (-7.75, 5.0, 0.01), (7.75, 5.0, 0.01), (7.75, 5.26, 0.01), (-7.75, 5.26, 0.01))
    quad(m, WHITE, (-12, 5.0, 1.5), (12, 5.0, 1.5), (12, 5.0, 17), (-12, 5.0, 17))
    quad(m, FELT, (-12, 5.9, 17), (12, 5.9, 17), (12, 5.9, 1.5), (-12, 5.9, 1.5))
    for x in (-7.5, 7.5):
        m.box(WHITE, x - 0.2, x + 0.2, 0, 5, 9.1, 9.5, skip="bt")
    for i, (x, z) in enumerate(PUMPS):
        if not m.far:
            m.box("light-tube", x + 2.4, x + 3.6, 4.93, 4.99, z - 0.15, z + 0.15, skip="t")
        m.box(CONCRETE, x - 0.7, x + 0.7, FOOT, 0.15, z - 1.7, z + 1.7, skip="b", chamfer=0.03 if m.near else 0)
        m.box(WHITE, x - 0.38, x + 0.38, 0.15, 1.35, z - 0.62, z + 0.62, skip="b")
        m.box(red, x - 0.42, x + 0.42, 1.35, 1.95, z - 0.66, z + 0.66)
        if m.far:
            continue
        for s in (-1, 1):
            with m.at(x + s * 0.42, 0, z, 90 * s):
                quad(m, "light-sign #ccd8d2", (-0.4, 1.45, 0.005), (0.4, 1.45, 0.005), (0.4, 1.82, 0.005), (-0.4, 1.82, 0.005))
                if m.near:
                    write(m, BLACK, str(i * 2 + (s > 0) + 1), 0.24, 0.46, 1.52, 0.01, 0.01)
                    for k, colour in ((-0.3, "#1f7a3c"), (0.3, "#1a1b1c")):
                        m.box(DARK, k - 0.12, k + 0.12, 0.8, 1.2, -0.05, 0.03, skip="k")
                        m.box(f"painted-metal {colour}", k - 0.05, k + 0.05, 0.86, 1.1, 0.03, 0.12)
                        m.rod(BLACK, [(k, 0.9, 0.1), (k + 0.12, 0.45, 0.14), (k + 0.2, 0.32, 0.12), (k + 0.24, 0.7, 0.04)], 0.018, 5)


def prices(m: Model, solid: bool = False) -> None:
    if solid:
        m.box("solid", -1.2, 1.2, FOOT, 6.4, -0.2, 0.2, skip="b")
        return
    m.box("painted-metal #8b1f1f", -1.2, 1.2, FOOT, 6.4, -0.2, 0.2, skip="b")
    if m.near:
        m.box(CONCRETE, -1.5, 1.5, FOOT, 0.12, -0.5, 0.5, skip="b", chamfer=0.03)
    for turn in (0, 180):
        with m.at(turn=turn):
            quad(m, "light-sign #f1efe6", (-1.1, 5.0, 0.205), (1.1, 5.0, 0.205), (1.1, 6.3, 0.205), (-1.1, 6.3, 0.205))
            if not m.far:
                write(m, "painted-metal #b22a2a", "PETROL", 0.4, 0, 5.75, 0.21, 0.01, room=1.9)
                write(m, "painted-metal #b22a2a", "Y DDRAIG", 0.4, 0, 5.18, 0.21, 0.01, room=1.9)
            for i, (name, price) in enumerate((("Di-blwm  Unleaded", "139.9"), ("Diesel", "147.9"), ("Siop  Shop", "24"))):
                y = 3.7 - i * 1.2
                quad(m, "light-sign #22262a", (-1.05, y, 0.205), (1.05, y, 0.205), (1.05, y + 1.1, 0.205), (-1.05, y + 1.1, 0.205))
                if not m.far:
                    write(m, LETTERS, name, 0.17, 0, y + 0.82, 0.21, 0.01, room=1.9)
                    write(m, "light-sign #ffb52e", price, 0.5, 0, y + 0.17, 0.21, 0.01, room=1.8)


def dragon(m: Model, solid: bool = False) -> None:
    """A drive-through chip shop: a low box of brick under a red tin roof, with a window for cars on its right."""
    red = "steel-cladding #a32c25"
    if solid:
        m.box("solid", -9, 9, FOOT, 4.6, -14, 0, skip="b")
        return
    high = 3.6
    shell(m, -9, 9, 14, high, high)
    window(m, -8.4, -1.4, 0.02, 2.9)
    window(m, 1.4, 8.4, 0.02, 2.9)
    quad(m, BRICK, (-9, 2.9, 0.0), (9, 2.9, 0.0), (9, high, 0.0), (-9, high, 0.0))
    for a, b in ((-9, -8.4), (8.4, 9), (-1.4, 1.4)):
        m.box(BRICK, a, b, FOOT, 2.9, -0.3, 0.02, skip="k")
    m.box(DARK, -1.0, 1.0, FOOT, 2.5, 0, 0.06, skip="kb")
    m.glass("store", -0.9, 0.9, 0.1, 2.4, 0.07, 0)
    # The tin roof, with its peak cut off.
    low, top, eave, inset = high - 0.4, high + 2.0, 1.1, 2.2
    outer = [(-9 - eave, eave), (9 + eave, eave), (9 + eave, -14 - eave), (-9 - eave, -14 - eave)]
    inner = [(-9 + inset, -inset), (9 - inset, -inset), (9 - inset, -14 + inset), (-9 + inset, -14 + inset)]
    for i in range(4):
        j = (i + 1) % 4
        quad(m, red, (outer[i][0], low, outer[i][1]), (outer[j][0], low, outer[j][1]), (inner[j][0], top, inner[j][1]), (inner[i][0], top, inner[i][1]))
    quad(m, FELT, *((x, top, z) for x, z in inner))
    quad(m, WHITE, *((x, low, z) for x, z in reversed(outer)))
    sign(m, 0, high + 0.35, 0.35, 9.5, 1.3, "#1c3f33", "SGLODION SIÔN", 0.62, "CHIPS AT THE WHEEL")
    with m.at(9, 0, -7, 90):
        m.box(DARK, -1.1, 1.1, 0.95, 2.2, 0, 0.12, skip="k")
        m.glass("store", -1.0, 1.0, 1.05, 2.1, 0.13, 0)
        m.box("light-tube", -0.6, 0.6, 2.4, 2.46, 0.3, 0.45, skip="t")
    if m.far:
        return
    # A chip fork as tall as a house, so that nobody drives past.
    fork = "painted-metal #e3b23c"
    x, z = -5.5, -7
    m.box(fork, x - 0.45, x + 0.45, top - 0.1, top + 4.2, z - 0.14, z + 0.14)
    m.box(fork, x - 1.1, x + 1.1, top + 4.2, top + 5.4, z - 0.14, z + 0.14, chamfer=0.08 if m.near else 0)
    for s in (-0.78, 0.78):
        m.prism(fork, [(x + s - 0.32, z - 0.14), (x + s - 0.32, z + 0.14), (x + s + 0.32, z + 0.14), (x + s + 0.32, z - 0.14)], top + 5.4, top + 7.4)


def notice(m: Model, solid: bool = False) -> None:
    """The retail park's own sign, which both ways of the dual carriageway can read."""
    if solid:
        m.box("solid", -2.3, 2.3, FOOT, 9.6, -0.25, 0.25, skip="b")
        return
    for s in (-1, 1):
        m.box(BRICK, s * 2.35 - 0.35, s * 2.35 + 0.35, FOOT, 9.0, -0.4, 0.4, skip="b")
    m.prism(GREEN, [(-3, -0.55), (-3, 0.55), (3, 0.55), (3, -0.55)], 9.0, 10.2, bottom=True, taper=[(-0.6, -0.1), (-0.6, 0.1), (0.6, 0.1), (0.6, -0.1)])
    m.box(DARK, -2, 2, 1.6, 9.0, -0.25, 0.25)
    if m.near:
        for x in (-2.35, 2.35):
            m.box(CONCRETE, x - 0.45, x + 0.45, FOOT, 0.15, -0.5, 0.5, skip="b", chamfer=0.03)
    for turn in (0, 180):
        with m.at(turn=turn):
            quad(m, "light-sign #2f5d48", (-1.95, 7.2, 0.255), (1.95, 7.2, 0.255), (1.95, 8.9, 0.255), (-1.95, 8.9, 0.255))
            if not m.far:
                write(m, LETTERS, "PARC MAESGLAS", 0.42, 0, 8.22, 0.26, 0.015, room=3.5)
                write(m, LETTERS, "RETAIL PARK", 0.3, 0, 7.55, 0.26, 0.015, room=3.5)
            for i, (colour, words) in enumerate([(unit[2], unit[3]) for unit in UNITS] + [("#a32c25", "SGLODION SIÔN")]):
                y = 5.85 - i * 1.35
                quad(m, f"light-sign {colour}", (-1.9, y, 0.255), (1.9, y, 0.255), (1.9, y + 1.2, 0.255), (-1.9, y + 1.2, 0.255))
                if not m.far:
                    write(m, LETTERS, words, 0.42, 0, y + 0.39, 0.26, 0.015, room=3.4)


PARTS = {"parade": parade, "fuel": fuel, "prices": prices, "dragon": dragon, "board": notice}


def build(params: dict) -> None:
    part = PARTS[params["part"]]
    build_levels(part, lambda m: part(m, solid=True))
