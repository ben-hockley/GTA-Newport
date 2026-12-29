"""The Kingsway end of Buyers Walk, which is Friars Walk (2015) in the real city: broad steps with the Charter's six points, a dark slate terrace with
restaurants under it, a glass lift tower, the arched roof of clear cushions, a black brick store and the round cinema
with its orange tiles. Shops and signs are invented.

y 0 is the pavement of Kingsway, and z 0 the front of the store. The street runs back from there between the store on
the left and the cinema on the right, and falls towards John Frost Square.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from boutique import case, door, dummy, shoe_wall  # noqa: E402
from letters import width, write  # noqa: E402
from parts import Model, build_levels, rect  # noqa: E402
from stair_solid import ribbon  # noqa: E402

SLATE = "rubble-stone #3b3d42"
BLACK_BRICK = "brown-brick #3a3634"
GREY = "corrugated-steel #69747c"
WHITE = "painted-metal #d9dbd8"
TUBE = "painted-metal #dfe1df"
FRAME = "painted-metal #1d2023"
CREAM = "render #c9c5ba"
STONE = "concrete-cast #a09f9b"
NOSE = "concrete-cast #55565a"
DECK = "paving-granite"
CLEAR = "glass-clear"
SIGN = "light-sign"
TILES = ("painted-metal #c9632a", "painted-metal #b4502a", "painted-metal #9a3f2a", "painted-metal #6f3a30", "painted-metal #a9aaa6")
SHARES = (34, 24, 16, 14, 12)
NAVY = "painted-metal #14213d"
PALE_BLUE = "#7fb9ea"
CYAN = "light-sign #2fe0e6"
SHOP_COLOURS = ("painted-metal #10191f", "painted-metal #1b2747", "painted-metal #e2d6b8", "painted-metal #3c4a35", "painted-metal #26282c")
SHOP_NAMES = ("PRIMARKUP", "NEW DEBT", "", "", "LANTERN")
"""PC Sports has the two in the middle."""
REAR_NAMES = ("CWTCH & CO", "THE LOOM", "BRIGHTWORK", "FERNLEA")
CUSHION = "glass-cushion"
TINTED = ("glass-clear #d8b23a", "glass-clear #b0447a", "glass-clear #3f6fb5", "glass-clear #7a4a9a")

EDGE = 3.0
"""The front of the terrace."""
END = -40.0
TOP = 4.2
WAY = 9.0
"""Half the width of the street."""
STEPS = (-9.0, -1.0)
RISERS = 24
TREAD = 0.34
LANDING = 1.7
LOW = 0.3
"""The pavement at the foot of the steps."""

DRUM = (27.0, -6.0)
R = 18.0
STORE_TOP = 12.6
STORE_LEFT = -30.0
CORNER = -33.0

CHARTER = ("A VOTE FOR EVERY MAN", "THE SECRET BALLOT", "NO PROPERTY QUALIFICATION", "PAYMENT OF MEMBERS", "EQUAL CONSTITUENCIES", "ANNUAL PARLIAMENTS")


def deck(z: float) -> float:
    return TOP + min(0.0, z) * 0.05


def drum_x(z: float) -> float:
    """The cinema's wall towards the street."""
    return DRUM[0] - math.sqrt(max(0.0, R * R - (z - DRUM[1]) ** 2))


# --- Steps and terrace --------------------------------------------------------------------------------


def treads() -> list[tuple[float, float]]:
    """Front and height of each step, from the top."""
    rise = (TOP - LOW) / RISERS
    z, found = EDGE, []
    for i in range(1, RISERS):
        z += LANDING if i == RISERS // 2 else TREAD
        found.append((z, TOP - rise * i))
    return found


def steps(m: Model) -> None:
    x0, x1 = STEPS
    rise = (TOP - LOW) / RISERS
    if m.far:
        foot = treads()[-1][0]
        m.add(STONE, [(x0, LOW - 0.6, foot + 1), (x1, LOW - 0.6, foot + 1), (x1, TOP, EDGE), (x0, TOP, EDGE)], [(0, 1, 2, 3)])
        return
    behind = EDGE
    for i, (front, y) in enumerate(treads()):
        m.box(STONE, x0, x1, y - (rise if i < RISERS - 2 else 0.9), y, behind - 0.02, front, skip="klrb")
        if m.near:
            m.box(NOSE, x0, x1, y - 0.03, y + 0.004, front - 0.06, front + 0.004, skip="klrb")
        behind = front
    m.box(STONE, x0, x1, TOP - rise, TOP + 0.004, EDGE - 0.4, EDGE, skip="klrb")
    if m.near:
        # What the Chartists asked for, one point on every fourth riser.
        fronts = treads()
        for i, words in enumerate(CHARTER):
            front, y = fronts[RISERS - 3 - i * 4]
            m.text(FRAME, words, 0.095, (x0 + x1) / 2, y - 0.125, front, 0.006)
    foot = treads()[-1][0]
    ramp = lambda z: LOW + (TOP - LOW) * min(1, max(0, (foot + TREAD - z) / (foot + TREAD - EDGE)))  # noqa: E731
    # Slate cheeks with lights, and rails.
    for a, b in ((x0 - 0.45, x0), (x1, x1 + 0.45)):
        points = [(z, ramp(z) + 0.5) for z in (EDGE, (EDGE + foot) / 2, foot + 0.5)]
        plan = [(a, EDGE), (b, EDGE), (b, foot + 0.5), (a, foot + 0.5)]
        m.prism(SLATE, plan, -0.6, [TOP + 0.35, TOP + 0.35, points[2][1], points[2][1]], top=False)
        m.prism(STONE, [(a - 0.04, EDGE - 0.1), (b + 0.04, EDGE - 0.1), (b + 0.04, foot + 0.56), (a - 0.04, foot + 0.56)], points[2][1] - 0.05, [TOP + 0.42, TOP + 0.42, points[2][1] + 0.07, points[2][1] + 0.07])
    for x in (x0 + 0.12, (x0 + x1) / 2, x1 - 0.12):
        path = [(x, TOP + 0.95, EDGE - 0.4), (x, TOP + 0.95, EDGE), (x, ramp(foot + TREAD) + 0.95, foot + TREAD), (x, ramp(foot + TREAD) + 0.95, foot + TREAD + 0.35)]
        m.rod(WHITE, path, 0.028, 6 if m.near else 4)
        for i in range(8):
            z = EDGE + (foot + TREAD - EDGE) * i / 7
            m.bar(WHITE, (x, ramp(z) - 0.1, z), (x, ramp(z) + 0.95, z), 0.035)


def balustrade(m: Model, points: list[tuple[float, float]]) -> None:
    """Glass between posts along the edge of the terrace."""
    for (ax, az), (bx, bz) in zip(points, points[1:]):
        ay, by = deck(az), deck(bz)
        if not m.far:
            m.add(CLEAR, [(ax, ay + 0.1, az), (bx, by + 0.1, bz), (bx, by + 1.05, bz), (ax, ay + 1.05, az)], [(0, 1, 2, 3), (3, 2, 1, 0)])
        m.rod(WHITE, [(ax, ay + 1.1, az), (bx, by + 1.1, bz)], 0.03, 5 if m.near else 4)
        if m.near:
            count = max(1, round(math.dist((ax, az), (bx, bz)) / 1.6))
            for i in range(count + 1):
                x, z = ax + (bx - ax) * i / count, az + (bz - az) * i / count
                m.box(WHITE, x - 0.02, x + 0.02, deck(z), deck(z) + 1.1, z - 0.03, z + 0.03, skip="b")


def terrace(m: Model) -> None:
    right = drum_x(EDGE)
    # What people walk on.
    outline = [(-WAY, EDGE), (right + 0.3, EDGE), (drum_x(-6) + 0.3, -6), (drum_x(-14) + 0.3, -14), (WAY + 0.5, END), (-WAY, END)]
    m.add(DECK, [(x, deck(z), z) for x, z in outline], [tuple(range(len(outline)))])
    m.add(DECK, [(STORE_LEFT, TOP, EDGE), (-WAY, TOP, EDGE), (-WAY, TOP, 0), (STORE_LEFT, TOP, 0)], [(0, 1, 2, 3)])
    m.box(STONE, -WAY, WAY + 0.5, -0.2, deck(END), END - 0.05, END, skip="blrft")
    # The slate band along its front, and the restaurants in its shade.
    for x0, x1 in ((STORE_LEFT, STEPS[0] - 0.4), (STEPS[1] + 0.4, right + 0.4)):
        m.box(SLATE, x0, x1, TOP - 1.05, TOP - 0.06, EDGE - 0.35, EDGE, skip="t" if x0 > STORE_LEFT else "t")
        m.box(STONE, x0, x1, TOP - 0.06, TOP + 0.06, EDGE - 0.4, EDGE + 0.06, skip="k")
        m.box(CREAM, x0, x1, TOP - 0.9, TOP - 0.8, 0.0, EDGE - 0.3, skip="tlrkf")
        z = 0.35
        m.glass("store", x0, x1, 0.2, TOP - 0.9, z, 0.6)
        if m.far:
            continue
        panes = max(1, round((x1 - x0) / 1.9))
        for i in range(panes + 1):
            x = x0 + (x1 - x0) * i / panes
            m.box(FRAME, x - 0.04, x + 0.04, 0.2, TOP - 0.9, z - 0.02, z + 0.08, skip="kbt")
        for y in (0.95, 2.75):
            m.box(FRAME, x0, x1, y - 0.035, y + 0.035, z - 0.02, z + 0.07, skip="klr")
        # Lights in the ceiling.
        for i in range(max(2, round((x1 - x0) / 3.2))):
            x = x0 + 1.5 + i * 3.2
            if x < x1 - 0.5:
                m.box("light-tube", x - 0.13, x + 0.13, TOP - 0.93, TOP - 0.895, 1.5, 1.76, skip="t")
    m.box(SLATE, STORE_LEFT, STORE_LEFT + 0.4, -0.6, TOP - 0.06, 0, EDGE, skip="tk")
    for x in (-25.0, -16.0):
        m.box(SLATE, x - 0.35, x + 0.35, -0.6, TOP - 0.9, EDGE - 0.9, EDGE - 0.2, skip="tb")
    if not m.far:
        # Two restaurants, with screens round their tables.
        m.box("painted-metal #a02a26", -24.0, -20.0, 2.85, 3.3, 0.42, 0.5, skip="k")
        m.text(SIGN, "GRIDIRON", 0.3, -22, 2.93, 0.5, 0.03)
        m.text(SIGN, "PRIMO", 0.42, 7.6, 2.4, 0.46, 0.05)
        for i in range(12):
            x = -24.6 + i * 0.75
            colour = "painted-metal #b3302b" if i % 2 else WHITE
            m.box(colour, x, x + 0.75, 0.2, 1.15, EDGE + 1.95, EDGE + 2.0, skip="b")
        m.box(FRAME, -24.65, -15.55, 1.15, 1.22, EDGE + 1.92, EDGE + 2.03)
    # Low slate walls with planting between the street and what lies beside it.
    for (ax, az), (bx, bz) in (((drum_x(-14) - 0.1, -14.5), (WAY + 0.4, END + 0.4)), ((-WAY, CORNER), (-WAY, END + 1.2))):
        side = 1 if ax > 0 else -1
        points = [(ax, az), (ax + side * 0.9, az), (bx + side * 0.9, bz), (bx, bz)]
        m.prism(SLATE, points, 0.8, [deck(az) + 0.55, deck(az) + 0.55, deck(bz) + 0.55, deck(bz) + 0.55], top=False)
        m.add("painted-metal #3c4a2c", [(x, deck(z) + 0.5, z) for x, z in points], [(0, 1, 2, 3) if side < 0 else (3, 2, 1, 0)])
        if m.far:
            m.box("painted-metal #46572f", *sorted((ax + side * 0.15, ax + side * 0.75)), deck(END) + 0.5, deck(END) + 1.5, min(az, bz), max(az, bz), skip="b")
            continue
        length = abs(bz - az)
        for _ in range(int(length * (34 if m.near else 7))):
            s = m.random.random()
            x, z = ax + (bx - ax) * s + side * m.random.uniform(0.12, 0.8), az + (bz - az) * s
            y, size, a = deck(z) + 0.5 + m.random.random() * 0.55, m.random.uniform(0.1, 0.2) * (1 if m.near else 2.2), m.random.uniform(0, math.tau)
            dx, dz = math.cos(a) * size, math.sin(a) * size
            m.add(("painted-metal #46572f", "painted-metal #5b6b3a", "painted-metal #37472a")[_ % 3], [(x - dx, y, z - dz), (x + dz, y + size * 0.3, z - dx), (x + dx, y + size, z + dz), (x - dz, y + size * 0.8, z + dx)], [(0, 1, 2, 3), (3, 2, 1, 0)])


def lift(m: Model) -> None:
    """Two lifts in a tower of glass whose roof opens like a book."""
    x0, x1, z0, z1, high = 1.6, 6.4, EDGE + 0.15, EDGE + 3.8, TOP + 5.6
    middle, sag = (x0 + x1) / 2, 0.55
    levels = [0.2, 1.9, 3.2, TOP + 0.3, TOP + 2.4, TOP + 4.0, TOP + 4.75, high]
    m.box(FRAME, x0, x1, -0.4, 0.4, z0, z1, skip="b")
    roof = [(x0 - 0.1, high + 0.1, z0 - 0.1), (middle, high - sag, z0 - 0.1), (x1 + 0.1, high + 0.1, z0 - 0.1), (x0 - 0.1, high + 0.1, z1 + 0.25), (middle, high - sag, z1 + 0.25), (x1 + 0.1, high + 0.1, z1 + 0.25)]
    m.add(FRAME, roof, [(0, 3, 4, 1), (1, 4, 5, 2), (1, 4, 3, 0), (2, 5, 4, 1)])
    walls = (((x0, z1), (x1, z1)), ((x1, z1), (x1, z0)), ((x1, z0), (x0, z0)), ((x0, z0), (x0, z1)))
    if m.far:
        for (ax, az), (bx, bz) in walls:
            m.add("glass-roof #5d6c74", [(ax, 0.2, az), (bx, 0.2, bz), (bx, high - 0.3, bz), (ax, high - 0.3, az)], [(0, 1, 2, 3)])
        return
    for number, ((ax, az), (bx, bz)) in enumerate(walls):
        at = lambda s, y: (ax + (bx - ax) * s, y, az + (bz - az) * s)  # noqa: E731, B023
        for k, (y0, y1) in enumerate(zip(levels, levels[1:])):
            if k < 5:
                m.add(CLEAR, [at(0, y0), at(1, y0), at(1, y1), at(0, y1)], [(0, 1, 2, 3)])
                continue
            # Strips of coloured glass near the top.
            rows, cuts = 3, 7
            for row in range(rows):
                for i in range(cuts):
                    if m.random.random() < 0.3:
                        continue
                    a, b = i / cuts, (i + 1) / cuts
                    ya, yb = y0 + (y1 - y0) * row / rows, y0 + (y1 - y0) * (row + 1) / rows
                    m.add(TINTED[m.random.randrange(4)], [at(a, ya), at(b, ya), at(b, yb), at(a, yb)], [(0, 1, 2, 3)])
        for s in (0, 0.5, 1):
            m.bar(WHITE if s == 0.5 and number == 0 else FRAME, at(s, 0.2), at(s, high - (sag if s == 0.5 and number % 2 == 0 else 0)), 0.16 if s == 0.5 and number == 0 else 0.09)
        for y in levels[1:-1]:
            m.bar(FRAME, at(0, y), at(1, y), 0.07)
    # The cars and their rails.
    for x, y in ((x0 + 1.25, 0.45), (x1 - 1.25, TOP)):
        m.box("painted-metal #8d9496", x - 0.8, x + 0.8, y, y + 0.1, z0 + 0.6, z1 - 0.7)
        m.box("painted-metal #8d9496", x - 0.8, x + 0.8, y + 2.2, y + 2.35, z0 + 0.6, z1 - 0.7)
        m.box("painted-metal #b9bebe", x - 0.75, x + 0.75, y + 0.1, y + 2.2, z0 + 0.6, z0 + 0.68)
        m.box("light-tube", x - 0.35, x + 0.35, y + 2.17, y + 2.2, z0 + 1.2, z0 + 1.6, skip="t")
        for side in (-0.95, 0.95):
            m.box(FRAME, x + side - 0.05, x + side + 0.05, 0.4, high - 0.6, z0 + 1.4, z0 + 1.5, skip="tb")


# --- Buildings ----------------------------------------------------------------------------------------


def window(m: Model, x0: float, x1: float, y0: float, y1: float, fascia: str, name: str, floor: float, high: float = 0.75, letters: float = 0.4) -> None:
    """A tall shop window in a frame, with its fascia on top."""
    m.glass("shop", x0, x1, y0, y1, 0.04, floor)
    m.box(fascia, x0 - 0.12, x1 + 0.12, y1, y1 + high, 0, 0.2, skip="k")
    if m.far:
        return
    ink = CYAN if name == "PRIMARKUP" else FRAME if fascia in (SHOP_COLOURS[2], WHITE) else SIGN
    write(m, ink, name, letters, (x0 + x1) / 2, y1 + (high - letters) / 2, 0.2, 0.03, room=(x1 - x0) * 0.9)
    count = max(2, round((x1 - x0) / 1.7))
    for i in range(count + 1):
        x = x0 + (x1 - x0) * i / count
        m.box(FRAME, x - 0.035, x + 0.035, y0, y1, 0.0, 0.1, skip="kbt")
    m.box(FRAME, x0, x1, y0, y0 + 0.12, 0, 0.11, skip="klr")
    if y1 - y0 > 2.9:
        m.box(FRAME, x0, x1, y0 + 2.3, y0 + 2.37, 0, 0.1, skip="klr")
    if m.near:
        # Doors in the middle.
        at = x0 + (x1 - x0) * (count // 2) / count
        for side in (-0.06, 0.06):
            m.box(WHITE, at + side - 0.015, at + side + 0.015, y0 + 0.8, y0 + 1.5, 0.1, 0.16)


PITCH = (-CORNER - 5.4) / 5
SPORTS = (5.4 + PITCH * 2 + 0.12, 5.4 + PITCH * 4 - 0.12)
"""From where to where the front of PC Sports runs along the street."""
OUT = 0.75
"""How far it stands out."""


def sports(m: Model) -> None:
    """PC Sports: black and loud yellow, with trainers up the wall. x runs down the street and z out of the shop."""
    black, yellow, chalk = "painted-metal #111214", "painted-metal #f2d11b", "painted-metal #e8e6de"
    red, blue, green = "painted-metal #a32024", "painted-metal #1f4f9a", "painted-metal #1f5a3c"
    a, b = SPORTS
    mid = (a + b) / 2
    level, head, top = deck(-a) + 0.12, 6.35, 8.35
    ground = lambda x: deck(-x)  # noqa: E731
    # The frame.
    for x0, x1 in ((a, a + 0.3), (b - 0.3, b), (mid - 1.5, mid - 1.2), (mid + 1.2, mid + 1.5)):
        m.box(black, x0, x1, 1.8, head, 0, OUT, skip="kbt")
    for x0, x1 in ((a + 0.3, mid - 1.5), (mid + 1.5, b - 0.3)):
        m.box(black, x0, x1, 1.8, level, 0, OUT, skip="kblr")
    m.box(black, a, b, head, top, 0, OUT + 0.1, skip="k")
    m.box("light-sign #f2d11b", a, b, head - 0.02, head + 0.12, OUT + 0.08, OUT + 0.14, skip="k")
    m.box("light-sign #f2d11b", a, b, top - 0.12, top + 0.02, OUT + 0.08, OUT + 0.14, skip="k")
    # The name: PC on a yellow block, SPORTS in white beside it.
    m.box("light-sign #f2d11b", a, a + 2.75, head + 0.12, top - 0.12, OUT + 0.08, OUT + 0.13, skip="k")
    door(m, mid - 1.2, mid + 1.2, ground(mid) + 0.02, head, OUT - 0.3, yellow)
    m.box(black, mid - 1.2, mid + 1.2, 1.8, ground(mid) + 0.02, 0, OUT, skip="kblr")
    case(m, a + 0.3, mid - 1.5, level + 0.04, head, 0.05, OUT, yellow, black, black, 2)
    case(m, mid + 1.5, b - 0.3, level + 0.04, head, 0.05, OUT, black, yellow, black, 2)
    if m.far:
        return
    write(m, black, "PC", 1.24, a + 1.42, head + 0.38, OUT + 0.13, 0.03)
    write(m, "light-sign #ffffff", "SPORTS", 1.24, a + 3.1, head + 0.38, OUT + 0.1, 0.06, align="left", room=b - a - 3.5)
    stand = level + 0.04
    # Three in tracksuits on the left.
    for i, (shirt, trim, legs, shoes, cap) in enumerate(((black, chalk, black, chalk, ""), (red, chalk, red, black, red), (blue, black, black, chalk, black))):
        x = a + 0.3 + (mid - 1.8 - a) * (i + 0.5) / 3
        dummy(m, x, stand, 0.4, shirt, legs, shoes, (12, 0, -12)[i], cap, trim)
        with m.at(x, stand, 0.4, (12, 0, -12)[i]):
            # The stripe down their arms and legs.
            for s in (-1, 1):
                if i < 2:
                    m.bar(chalk, (s * 0.292, 1.33, 0.03), (s * 0.322, 1.13, 0.0), 0.03, 0.02)
                    m.bar(chalk, (s * 0.17, 0.85, 0.03), (s * 0.178, 0.2, 0.03), 0.03, 0.02)
    # Trainers from floor to ceiling on the right.
    shoe_wall(m, mid + 1.6, b - 0.4, stand + 0.3, head - 0.25, 0.08, (chalk, red, black, blue, chalk, green), "painted-metal #3a3c40")
    dummy(m, b - 0.95, stand, 0.45, blue, black, chalk, -14, black, black)
    # Stickers on the glass.
    for x, y, size, words, below in ((a + 1.15, stand + 2.2, 0.36, "SALE", "ALWAYS ON"), (mid + 2.35, stand + 2.2, 0.36, "3% OFF", "SOME SOCKS")):
        m.box("light-board #f2d11b", x - 0.72, x + 0.72, y - 0.2, y + 0.5, OUT + 0.035, OUT + 0.045, skip="k")
        write(m, black, words, size, x, y + 0.06, OUT + 0.045, 0.01, room=1.3)
        write(m, black, below, 0.14, x, y - 0.13, OUT + 0.045, 0.01, room=1.3)


def store(m: Model) -> None:
    left, split = STORE_LEFT, -20.0
    # Towards Kingsway: black brick, and grey ribs further along.
    m.box(BLACK_BRICK, split, -WAY, TOP, STORE_TOP, -0.4, 0, skip="bkl")
    m.box(GREY, left, split, TOP, STORE_TOP - 1.1, -0.4, -0.15, skip="bkr")
    m.box(BLACK_BRICK, split - 0.02, split, STORE_TOP - 1.3, STORE_TOP, -6, 0, skip="brk")
    window(m, -18.4, -10.2, TOP, TOP + 3.3, SHOP_COLOURS[0], "WOMEN · MEN · HOME", TOP, 0.7, 0.3)
    with m.at(0, 0, -0.15):
        window(m, left + 0.8, split - 0.8, TOP, TOP + 3.0, SHOP_COLOURS[2], "LIVER ISLAND", TOP, 0.95, 0.5)
        for x in (-27.8, -24.9, -22.0):
            m.glass("shop", x - 0.7, x + 0.7, TOP + 4.6, TOP + 6.2, 0.05, TOP + 3.8)
            if not m.far:
                m.frame(FRAME, rect(x - 0.7, x + 0.7, TOP + 4.6, TOP + 6.2), 0.08, 0, 0.12)
    if not m.far:
        write(m, CYAN, "PRIMARKUP", 0.9, (split - WAY) / 2 - 0.7, TOP + 5.3, 0, 0.12)
    # Along the street.
    with m.at(-WAY, 0, 0, 90):
        depth = -CORNER
        m.panel(CREAM, rect(5.4, depth, 1.8, STORE_TOP - 0.9))
        m.panel(BLACK_BRICK, rect(0, 5.4, 1.8, STORE_TOP), front=0)
        bays = 5
        for i in range(bays):
            a, b = 5.4 + (depth - 5.4) * i / bays, 5.4 + (depth - 5.4) * (i + 1) / bays
            floor = deck(-(a + b) / 2)
            m.box(BLACK_BRICK, a - 0.25, a + 0.25, 1.8, STORE_TOP - 0.7, -0.05, 0.22, skip="kb")
            if SHOP_NAMES[i]:
                window(m, a + 0.5, b - 0.5, deck(-a) - 0.02 if m.far else floor, TOP + 2.7, SHOP_COLOURS[i], SHOP_NAMES[i], floor, 0.8)
            m.glass("office", a + 0.7, b - 0.7, TOP + 4.7, TOP + 6.4, 0.05, TOP + 4)
            if not m.far:
                m.frame(FRAME, rect(a + 0.7, b - 0.7, TOP + 4.7, TOP + 6.4), 0.09, 0, 0.13)
                for k in (1, 2, 3):
                    x = a + 0.7 + (b - a - 1.4) * k / 4
                    m.box(FRAME, x - 0.03, x + 0.03, TOP + 4.7, TOP + 6.4, 0, 0.11, skip="kbt")
        m.box(WHITE, 5.4, depth + 0.1, STORE_TOP - 0.95, STORE_TOP - 0.7, -0.4, 0.3, skip="k")
        sports(m)
    # The rear, on the pedestrian street towards Canal Parade.
    ax, az, bx, bz = left, -16.7, -WAY, CORNER
    length = math.dist((ax, az), (bx, bz))
    with m.at((ax + bx) / 2, 0, (az + bz) / 2, math.degrees(math.atan2(bz - az, -(bx - ax)))):
        half = length / 2
        m.panel(CREAM, rect(-half, half, -0.2, STORE_TOP - 0.9))
        for i in range(4):
            a, b = -half + length * i / 4, -half + length * (i + 1) / 4
            m.box(BLACK_BRICK, a, a + 0.5, 0, STORE_TOP - 0.7, -0.05, 0.2, skip="kb")
            floor = 1.75 - 0.95 * (i + 0.5) / 4
            window(m, a + 0.9, b - 0.4, floor, 4.9, SHOP_COLOURS[(i + 2) % 5], REAR_NAMES[i], floor, 0.8)
            m.box(SLATE, a + 0.5, b, -0.2, floor, 0, 0.06, skip="kb")
            m.glass("office", a + 1.1, b - 0.6, 7.2, 9.6, 0.05, 6.4)
            if not m.far:
                m.frame(FRAME, rect(a + 1.1, b - 0.6, 7.2, 9.6), 0.09, 0, 0.13)
        m.box(WHITE, -half, half, STORE_TOP - 0.95, STORE_TOP - 0.7, -0.4, 0.3, skip="k")
    with m.at(left, 0, -8.35, -90):
        m.panel(GREY, rect(-8.35, 8.35, -0.6, STORE_TOP - 1.1))
        m.box(SLATE, -8.35, 8.35, -0.6, 2.4, 0, 0.1, skip="kb")
    m.prism("roofing-felt", [(left, -0.2), (-WAY, -0.2), (-WAY, CORNER), (left, -16.7)], STORE_TOP - 1.3, STORE_TOP - 1.2)


def drum_top(turn: float) -> float:
    """The parapet climbs towards Kingsway."""
    return 14.6 + 1.7 * math.sin(math.radians(turn + 50))


def cinema(m: Model) -> None:
    cx, cz = DRUM
    count = 60
    step = 360 / count
    base = TOP + 0.05
    rows = 20
    # From the street, past Kingsway, to the yard. The rest is grey.
    bright = lambda turn: -128 < turn < 112  # noqa: E731
    span = 2 if m.level == 1 else 1
    wide = 2 * R * math.tan(math.radians(step / 2))
    for i in range(count):
        turn = -180 + step * (i + 0.5)
        a = math.radians(turn)
        with m.at(cx + R * math.sin(a), 0, cz + R * math.cos(a), turn):
            half = wide / 2
            top = drum_top(turn)
            mall = -112 < turn < -78
            foot = TOP + 5.2 if mall else base
            if not bright(turn):
                m.panel(GREY, rect(-half, half, -0.2, top))
                continue
            if m.far:
                share = m.random.choices(range(5), SHARES)[0]
                tall = (top - foot) / 4
                for row in range(4):
                    m.panel(TILES[(share + row * 2) % 5], rect(-half, half, foot + row * tall, foot + (row + 1) * tall))
            else:
                m.panel(TILES[3], rect(-half, half, foot, top))
                high = (top - base) / rows
                first = round((foot - base) / high)
                row = first
                while row < rows:
                    run = span
                    y0, y1 = base + row * high, base + min(rows, row + run) * high
                    slot = m.random.choices(TILES, SHARES)[0]
                    m.panel(slot, rect(-half + 0.02, half - 0.02, y0 + 0.02, y1 - 0.02), front=0.03)
                    row += run
            m.box(TILES[3], -half, half, top, top + 0.12, -0.35, 0.06, skip="kblr")
            if mall:
                # A café looks into the street through a tall window.
                m.glass("shop", -half, half, deck(-8) - 0.1, foot, 0.0, deck(-8) - 0.1)
                if not m.far:
                    m.box(FRAME, half - 0.04, half + 0.04, deck(-8) - 0.1, foot, -0.02, 0.1, skip="kbt")
                    for y in (TOP + 2.4, foot - 0.06):
                        m.box(FRAME, -half, half, y, y + 0.08, -0.02, 0.1, skip="klr")
                continue
            if turn < -78:
                m.panel(SLATE, rect(-half, half, 1.5, base))
                continue
            # At street level restaurants alternate with slate.
            if i % 5 in (0, 1, 2) and turn < 60:
                m.glass("store", -half, half, 0.35, TOP - 0.85, 0.02, 0.6)
                m.panel(SLATE, rect(-half, half, TOP - 0.85, base), front=0.05)
                m.box(SLATE, -half, half, -0.8, 0.35, -0.1, 0.05, skip="kblr")
                if not m.far:
                    for x in (-half, half):
                        m.box(FRAME, x - 0.035, x + 0.035, 0.35, TOP - 0.85, 0, 0.1, skip="kbt")
                    m.box(FRAME, -half, half, 2.7, 2.77, 0, 0.09, skip="klr")
            else:
                m.panel(SLATE, rect(-half, half, -0.8, base), front=0.05)
    roof = [(cx + (R - 0.1) * math.sin(math.radians(-180 + step * i)), cz + (R - 0.1) * math.cos(math.radians(-180 + step * i))) for i in range(count)]
    m.prism("roofing-felt", roof, 12.4, 12.5)
    if not m.far:
        for word, start, height, y in (("ORBIT", -17, 1.6, 9.4), ("CINEMA", -17, 0.95, 7.8)):
            for k, letter in enumerate(word):
                turn = start + (k - (len(word) - 1) / 2) * math.degrees(height * 0.95 / R)
                a = math.radians(turn)
                with m.at(cx + R * math.sin(a), 0, cz + R * math.cos(a), turn):
                    m.text("light-board", letter, height, 0, y, 0.05, 0.12)
        turn = -86.0
        a = math.radians(turn)
        with m.at(cx + R * math.sin(a), 0, cz + R * math.cos(a), turn):
            m.text(SIGN, "FFWRN COFFEE", 0.34, 0, TOP + 2.7, 0.1, 0.05)


# --- The glass roof -----------------------------------------------------------------------------------

SPRING, CROWN, HALF = 10.4, 13.3, 9.7


def rib(z: float, swing: float = 0, crown: float = CROWN, spring: float = SPRING, count: int = 16) -> list[tuple[float, float, float]]:
    """A tube from wall to wall. `swing` throws its middle forward."""
    points = []
    for i in range(count + 1):
        k = -1 + 2 * i / count
        bow = 1 - abs(k) ** 2.2
        points.append((HALF * k, spring + (crown - spring) * bow, z + swing * bow))
    return points


def canopy(m: Model) -> None:
    count = 16 if m.near else 8
    front = rib(1.4, 6.8, CROWN + 0.9, SPRING - 0.4, count)
    ribs = [front, *(rib(z, 0, count=count) for z in [-3 - 4.6 * i for i in range(8)])]
    sides = 8 if m.near else 5 if not m.far else 3
    for k, points in enumerate(ribs):
        if m.far and k % 2:
            continue
        m.rod(TUBE, points, 0.17 if k == 0 else 0.1, sides)
    for a, b in zip(ribs, ribs[1:]):
        for i in range(count):
            if m.far and i % 2:
                continue
            e = i + (2 if m.far else 1)
            m.add(CUSHION, [a[i], a[e], b[e], b[i]], [(0, 1, 2, 3), (3, 2, 1, 0)])
    if m.far:
        return
    # Each bay is braced lengthwise.
    for i in range(0, count + 1, 2 if m.near else 1):
        for a, b in zip(ribs, ribs[1:]):
            m.rod(TUBE, [a[i], b[i]], 0.075 if i % 4 == 0 else 0.045, 5)
    # The front one is a truss: a second tube behind and below, and struts between them.
    lower = rib(0.6, 4.6, CROWN - 0.9, SPRING - 0.6, count)
    m.rod(TUBE, lower, 0.13, sides)
    for i in range(1, count):
        m.rod(TUBE, [front[i], lower[i]], 0.05, 5) if i % 2 else None
        if i % 2 and i + 1 <= count:
            m.rod(TUBE, [front[i], lower[i + 1]], 0.05, 5)
            m.rod(TUBE, [front[i], lower[i - 1]], 0.05, 5)
    # Feet on brackets, or on columns where the cinema has turned away.
    for k, points in enumerate(ribs):
        for x, y, z in (points[0], points[-1]):
            side = 1 if x > 0 else -1
            wall = -WAY if side < 0 else drum_x(z)
            stands = z < CORNER if side < 0 else z < -13
            if stands:
                m.rod(TUBE, [(x, deck(z) - 0.2, z), (x, y, z)], 0.13, sides)
            else:
                m.box(TUBE, *sorted((wall + side * 0.1, x - side * 0.35)), y - 0.3, y + 0.05, z - 0.2, z + 0.2)
        if k % 2 == 1:
            x, y, z = points[count // 2]
            m.rod(FRAME, [(0, y, z), (0, y - 3.2, z)], 0.02, 4)
            m.turned("light-lantern", [(0, y - 3.55), (0.55, y - 3.5), (0.6, y - 3.3), (0.5, y - 3.2), (0, y - 3.15)], 14 if m.near else 8, 0, z)


def logo(m: Model, x: float, y: float, z: float, size: float, stacked: bool = False, depth: float = 0.06) -> None:
    """The centre's name under a white arc, about 5.5 times as wide as its capitals. `x` and `y` are its middle and foot."""
    steps = 12 if m.near else 6
    wide = width("buyers", size)
    left = x - (wide if stacked else wide + size * 1.75) / 2
    write(m, "light-board #ffffff", "buyers", size, left, y + size * 0.98, z, depth, align="left")
    write(m, f"light-board {PALE_BLUE}", "walk", size, left + (0.05 * size if stacked else wide * 0.6), y, z, depth, align="left")
    # A crescent, thickest in the middle.
    a, b = left + size * 0.75, left + (wide + size * 0.1 if stacked else wide + size * 1.65)
    foot, high = y + size * 2.02, size * (0.5 if stacked else 0.62)
    lower = [(a + (b - a) * i / steps, foot + high * 0.72 * math.sin(math.pi * i / steps)) for i in range(steps + 1)]
    upper = [(a + (b - a) * i / steps, foot + high * math.sin(math.pi * i / steps)) for i in range(steps, -1, -1)]
    m.panel("light-board #ffffff", [*lower, *upper[1:-1]], [], z + depth)


def signs(m: Model) -> None:
    """The name under the front of the roof, and on banners along the terrace."""
    # It hangs left of the middle, clear of the lifts.
    z, y0, y1, half, middle = 3.4, 8.0, 11.0, 4.1, -2.9
    m.box(NAVY, middle - half, middle + half, y0, y1, z - 0.12, z)
    if not m.far:
        for x in (middle - half + 0.5, middle + half - 0.5):
            m.rod(TUBE, [(x, y1, z - 0.06), (x, y1 + 1.0, z - 0.06)], 0.035, 5)
    if not m.far:
        logo(m, middle, y0 + 0.36, z, 0.92)
    for x in (-29.9, -9.75, 7.6):
        base, at = TOP, EDGE - 0.35
        m.rod(FRAME, [(x, base, at), (x, base + 5.9, at)], 0.07, 6 if m.near else 4)
        a, b, low, high = x + 0.12, x + 1.62, base + 2.5, base + 5.6
        m.box(NAVY, a, b, low, high, at - 0.02, at + 0.02)
        for y in (low, high):
            m.box(FRAME, x, b + 0.05, y - 0.03, y + 0.03, at - 0.03, at + 0.03)
        if m.far:
            continue
        for face in (0, 180):
            with m.at((a + b) / 2, 0, at, face):
                logo(m, 0, low + 0.95, 0.02, 0.31, stacked=True, depth=0.01)


def shape(m: Model) -> None:
    steps(m)
    terrace(m)
    right = drum_x(EDGE)
    balustrade(m, [(STORE_LEFT, EDGE - 0.1), (STEPS[0] - 0.4, EDGE - 0.1)])
    balustrade(m, [(STEPS[1] + 0.4, EDGE - 0.1), (1.5, EDGE - 0.1)])
    balustrade(m, [(6.5, EDGE - 0.1), (right, EDGE - 0.1)])
    lift(m)
    store(m)
    cinema(m)
    canopy(m)
    signs(m)


def solid(m: Model) -> None:
    s = "solid"
    foot = treads()[-1][0] + TREAD
    x0, x1 = STEPS
    right = drum_x(EDGE) + 0.4
    line = [((x0 + x1) / 2, TOP, EDGE)]
    for front, y in treads():
        line += [(line[-1][0], y, line[-1][2]), (line[-1][0], y, front)]
    line.append((line[-1][0], LOW - 0.6, line[-1][2]))
    ribbon(m, line[::-1], ((x1 - x0) / 2, 0))
    for a, b in ((x0 - 0.45, x0), (x1, x1 + 0.45)):
        m.prism(s, [(a, EDGE - 0.1), (b, EDGE - 0.1), (b, foot + 0.2), (a, foot + 0.2)], -0.6, [TOP + 1.1, TOP + 1.1, LOW + 0.9, LOW + 0.9])
    outline = [(-WAY, EDGE), (right, EDGE), (right, -14), (WAY + 0.5, END), (-WAY, END)]
    m.add(s, [(x, deck(z), z) for x, z in outline], [tuple(range(len(outline)))])
    m.add(s, [(STORE_LEFT, TOP, EDGE), (-WAY, TOP, EDGE), (-WAY, TOP, 0), (STORE_LEFT, TOP, 0)], [(0, 1, 2, 3)])
    m.box(s, STORE_LEFT, right, TOP - 1.05, TOP - 0.02, EDGE - 0.35, EDGE)
    # Ceiling and front of the restaurants.
    m.box(s, STORE_LEFT, right, TOP - 0.9, TOP - 0.3, 0.2, EDGE, skip="t")
    m.box(s, STORE_LEFT, x0, -0.6, TOP - 0.9, 0.0, 0.4, skip="tb")
    m.box(s, x1, right, -0.6, TOP - 0.9, 0.0, 0.4, skip="tb")
    for a, b in ((STORE_LEFT, x0 - 0.4), (x1 + 0.4, 1.6), (6.4, right)):
        m.box(s, a, b, TOP, TOP + 1.1, EDGE - 0.2, EDGE, skip="b")
    # The front of PC Sports.
    m.box(s, -WAY, -WAY + OUT, 1.8, 8.35, -SPORTS[1], -SPORTS[0], skip="lb")
    for x in (-25.0, -16.0):
        m.box(s, x - 0.35, x + 0.35, -0.6, TOP - 0.9, EDGE - 0.9, EDGE - 0.2, skip="tb")
    m.box(s, STORE_LEFT, STORE_LEFT + 0.4, -0.6, TOP + 1.1, 0, EDGE, skip="b")
    m.box(s, -24.65, -15.55, 0, 1.2, EDGE + 1.9, EDGE + 2.05, skip="b")
    m.box(s, 1.6, 6.4, -0.4, TOP + 5.6, EDGE + 0.1, EDGE + 3.8, skip="b")
    m.prism(s, [(STORE_LEFT, 0), (-WAY, 0), (-WAY, CORNER), (STORE_LEFT, -16.7)], -0.6, STORE_TOP - 0.8)
    ring = [(DRUM[0] + R * math.sin(math.radians(15 * i)), DRUM[1] + R * math.cos(math.radians(15 * i))) for i in range(24)]
    m.prism(s, ring, -0.8, 14)
    for (ax, az), (bx, bz) in (((drum_x(-14) - 0.1, -14.5), (WAY + 0.4, END + 0.4)), ((-WAY, CORNER), (-WAY, END + 1.2))):
        side = 1 if ax > 0 else -1
        m.prism(s, [(ax, az), (ax + side * 0.9, az), (bx + side * 0.9, bz), (bx, bz)], 0.8, 4.4)


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=2015)
