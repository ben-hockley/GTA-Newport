"""The Waterloo Hotel of 1904, opposite the main gate of Alexandra Docks (Cadw 18182).

Bright red brick and terracotta over a ground floor of glazed yellow brick with green bands, and a clock tower that grows
out of the corner at the first floor. The corner stands at the origin: the long front looks to +z and runs to -x, and
the side to Alexandra Road looks to +x and runs to -z. y 0 is the pavement.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from fronts import Opening, chimney, front  # noqa: E402
from parts import Model, build_levels, rect  # noqa: E402
from street import cornice  # noqa: E402

BRICK = "red-brick #a0604c"
TERRA = "bath-stone #a8705a"
GLAZED = "painted-brick #b8a878"
BAND = "painted-metal #2f5a45"
CREAM = "painted-metal #d6cdb4"
SLATE = "slate-roof"
TILE = "slate-roof #6f5a4e"
LEAD = "painted-metal #7b8084"
WHITE = "painted-metal #dcd8cb"
LETTER = "painted-metal #7a2a22"
DOOR = "painted-metal #23402f"
BLACK = "painted-metal #15181a"

G, F1, F2, EAVES, RIDGE = 4.3, 4.9, 8.6, 11.9, 16.2
LONG, SIDE = 17.0, 15.0
CUT = 2.6
"""How far the corner is cut off on each side."""


def bay(m: Model, x: float, y0: float, y1: float) -> None:
    """A canted bay with a lead roof."""
    plan = [(x - 1.7, 0), (x - 1.05, 0.95), (x + 1.05, 0.95), (x + 1.7, 0)]
    m.prism(TERRA, plan, y0 - 0.35, y0 + 0.75, bottom=True)
    m.prism(TERRA, plan, y1 - 0.4, y1)
    m.prism(LEAD, [(x - 1.8, 0), (x - 1.12, 1.05), (x + 1.12, 1.05), (x + 1.8, 0)], y1, y1 + 0.75, taper=[(x - 1.2, 0), (x - 0.8, 0.12), (x + 0.8, 0.12), (x + 1.2, 0)])
    for (ax, az), (bx, bz) in zip(plan, plan[1:]):
        wide = math.dist((ax, az), (bx, bz))
        m.add("glass-home", [(ax, y0 + 0.75, az), (bx, y0 + 0.75, bz), (bx, y1 - 0.4, bz), (ax, y1 - 0.4, az)], [(0, 1, 2, 3)], [[(0.4, 0.8), (0.4 + wide, 0.8), (0.4 + wide, 2.5), (0.4, 2.5)]])
        if not m.far:
            for t in (0, 0.5, 1) if wide > 1.5 else (0, 1):
                px, pz = ax + (bx - ax) * t, az + (bz - az) * t
                m.box(TERRA, px - 0.07, px + 0.07, y0 + 0.75, y1 - 0.4, pz - 0.07, pz + 0.07, skip="bt")


def pub_front(m: Model, x0: float, x1: float, door: float | None) -> None:
    """The glazed ground floor: big windows between piers, green bands and the fascia."""
    m.box(GLAZED, x0, x1, -0.8, G - 0.75, -0.4, 0.05, skip="kb" if not m.far else "kblr")
    if m.far:
        m.glass("home", x0 + 1, x1 - 1, 1.1, 3.2, 0.07, 0)
        m.box(CREAM, x0, x1, G - 0.75, G + 0.2, -0.3, 0.2, skip="k")
        return
    m.box(BAND, x0, x1, -0.8, 0.3, 0, 0.09, skip="k")
    m.box(BAND, x0, x1, 0.95, 1.05, 0, 0.08, skip="k")
    m.box(BAND, x0, x1, G - 0.95, G - 0.85, 0, 0.08, skip="k")
    count = max(1, round((x1 - x0) / 2.7))
    for i in range(count):
        x = x0 + (x1 - x0) * (i + 0.5) / count
        if door is not None and abs(x - door) < 1.4:
            continue
        m.glass("home", x - 0.85, x + 0.85, 1.15, 3.15, 0.07, 0)
        m.frame(BAND, rect(x - 0.85, x + 0.85, 1.15, 3.15), 0.12, 0.02, 0.14)
        if m.near:
            m.box(BAND, x - 0.85, x + 0.85, 2.45, 2.52, 0.07, 0.11, skip="klr")
            m.box(BAND, x - 0.03, x + 0.03, 1.15, 3.15, 0.07, 0.11, skip="kbt")
    m.box(CREAM, x0, x1, G - 0.75, G + 0.1, -0.3, 0.16, skip="k")
    m.box(TERRA, x0, x1, G + 0.1, G + 0.32, -0.3, 0.34, skip="k")


def flank(m: Model, length: float, bays: list[float], singles: list[float], name: str, porch: float | None) -> None:
    """One of the two fronts, from x = -length to the cut corner."""
    end = -CUT
    pub_front(m, -length, end, porch)
    openings = [Opening(x, F1 + 0.75, 1.1, 2.0, "home", F1) for x in singles]
    openings += [Opening(x + d, F2 + 0.65, 0.95, 1.75, "home", F2, rise=0.3) for x in bays for d in (-0.75, 0.75)]
    openings += [Opening(x, F2 + 0.65, 1.05, 1.75, "home", F2, rise=0.3) for x in singles]
    front(m, BRICK, TERRA, WHITE, rect(-length, end, G + 0.2, EAVES), openings)
    for x in bays:
        bay(m, x, F1, F1 + 3.1)
    if not m.far:
        m.box(TERRA, -length, end, F2 + 0.05, F2 + 0.3, 0, 0.12, skip="k")
        for x in (-length + 0.25, *((a + b) / 2 for a, b in zip(sorted(bays + singles), sorted(bays + singles)[1:]))):
            m.box(TERRA, x - 0.2, x + 0.2, G + 0.3, EAVES - 0.2, 0, 0.1, skip="kbt")
    cornice(m, WHITE, -length - 0.1, end + 0.1, EAVES - 0.15, 0.55, 0.6)
    if name:
        m.text(LETTER, name, 0.5, (-length + end) / 2 - (1.5 if porch is not None else 0), G - 0.6, 0.16, 0.04)
    if porch is not None:
        # An arched porch of terracotta.
        m.box(TERRA, porch - 1.5, porch - 0.85, -0.8, 3.0, 0, 0.75, skip="kb")
        m.box(TERRA, porch + 0.85, porch + 1.5, -0.8, 3.0, 0, 0.75, skip="kb")
        m.box(DOOR, porch - 0.85, porch + 0.85, 0, 2.8, 0.02, 0.09, skip="kb")
        steps = 3 if m.far else 8
        arc = [(porch + 0.85 * math.cos(math.pi * i / steps), 2.75 + 0.85 * math.sin(math.pi * i / steps)) for i in range(steps + 1)]
        m.panel(TERRA, [(porch - 1.5, 3.0), *[(x, y) for x, y in reversed(arc)], (porch + 1.5, 3.0), (porch + 1.5, 4.2), (porch, 5.0), (porch - 1.5, 4.2)], [], 0.75, 0.05)
        m.glass("home", porch - 0.85, porch + 0.85, 2.8, 3.55, 0.05, 0)


def tower(m: Model) -> None:
    """Eight-sided, leaning out of the corner, with a clock, an open lantern and a dome like an onion."""
    c = -CUT / 2 - 0.35
    sides = 8
    start = 22.5

    def ring(slot: str, profile, segments: int = sides) -> None:
        m.turned(slot, profile, segments, c, c, start)

    # A corbel that swells out of the wall like a bowl.
    ring(TERRA, [(0.3, G - 0.5), (1.1, G + 0.1), (1.8, G + 0.6), (2.15, F1 + 0.3)])
    ring(BRICK, [(2.05, F1 + 0.3), (2.05, EAVES + 0.7)])
    ring(TERRA, [(2.05, F2 - 0.1), (2.2, F2), (2.2, F2 + 0.3), (2.05, F2 + 0.35)])
    ring(WHITE, [(2.05, EAVES + 0.2), (2.55, EAVES + 0.5), (2.55, EAVES + 0.75), (2.0, EAVES + 0.8)])
    ring(BRICK, [(1.85, EAVES + 0.75), (1.85, EAVES + 3.4)])
    ring(TERRA, [(1.85, EAVES + 3.35), (2.2, EAVES + 3.6), (2.2, EAVES + 3.8), (1.7, EAVES + 3.85)])
    faces = (0, 45, 90, -45, 135) if not m.far else (0, 45, 90)
    for turn in faces:
        with m.at(c, 0, c, turn):
            out = 2.05 * math.cos(math.pi / 8)
            for y, high in ((F1 + 1.0, 1.9), (F2 + 0.75, 1.7)):
                m.glass("home", -0.5, 0.5, y, y + high, out + 0.02, y - 0.8)
                if not m.far:
                    m.frame(TERRA, rect(-0.5, 0.5, y, y + high), 0.13, out - 0.05, out + 0.08)
                    m.box(WHITE, -0.5, 0.5, y + high * 0.5 - 0.03, y + high * 0.5 + 0.03, out, out + 0.05, skip="klr")
            clock = 1.85 * math.cos(math.pi / 8)
            around = 20 if m.near else 10
            m.panel(CREAM, [(0.62 * math.cos(math.tau * i / around), EAVES + 2.15 + 0.62 * math.sin(math.tau * i / around)) for i in range(around)], [], clock + 0.05, clock - 0.05)
            if not m.far:
                m.box(BLACK, -0.03, 0.03, EAVES + 2.12, EAVES + 2.62, clock + 0.05, clock + 0.08, skip="k")
                m.bar(BLACK, (0, EAVES + 2.15, clock + 0.07), (0.34, EAVES + 1.95, clock + 0.07), 0.07, 0.02)
                if m.near:
                    for i in range(12):
                        a = math.tau * i / 12
                        m.bar(BLACK, (0.5 * math.sin(a), EAVES + 2.15 + 0.5 * math.cos(a), clock + 0.06), (0.58 * math.sin(a), EAVES + 2.15 + 0.58 * math.cos(a), clock + 0.06), 0.04, 0.02)
    # The lantern: eight posts, arches between them, and the dome.
    base = EAVES + 3.85
    for i in range(sides):
        a = math.radians(start + 45 * i)
        x, z = c + 1.45 * math.cos(a), c - 1.45 * math.sin(a)
        m.box(TERRA, x - 0.17, x + 0.17, base, base + 1.9, z - 0.17, z + 0.17, skip="bt")
    ring(TERRA, [(1.65, base + 0.5), (1.3, base + 0.5), (1.3, base)])
    ring(TERRA, [(1.3, base + 1.55), (1.65, base + 1.55), (1.85, base + 1.95), (1.85, base + 2.1), (0.2, base + 2.15)])
    ogee = [(1.78, base + 2.1), (1.95, base + 2.5), (1.85, base + 3.0), (1.35, base + 3.7), (0.7, base + 4.25), (0.32, base + 4.9), (0.14, base + 5.6)]
    ring(TILE, ogee if not m.far else ogee[::2], sides if m.far else 16)
    ring(LEAD, [(0.14, base + 5.6), (0.3, base + 5.8), (0.12, base + 6.0), (0.06, base + 6.9), (0, base + 7.0)], 6)


def hotel(m: Model) -> None:
    flank(m, LONG, [-13.6, -6.6], [-10.1, -4.0], "WATERLOO  HOTEL", None)
    with m.at(0, 0, 0, 90, mirror=True):
        # Mirrored, so that it too runs away from the corner. Its letters would be too, so they are added below.
        flank(m, SIDE, [-11.9], [-8.8, -6.2, -4.0], "", -7.4)
    with m.at(0, 0, 0, 90):
        m.text(LETTER, "WATERLOO", 0.5, 11.6, G - 0.6, 0.16, 0.04)
        m.text(LETTER, "HOTEL", 0.5, 4.2, G - 0.6, 0.16, 0.04)
    # The cut corner, with a door under the tower.
    with m.at(-CUT / 2, 0, -CUT / 2, 45):
        half = CUT / math.sqrt(2)
        m.box(GLAZED, -half, half, -0.8, G - 0.75, -0.4, 0.05, skip="kblr")
        m.box(CREAM, -half - 0.05, half + 0.05, G - 0.75, G + 0.1, -0.3, 0.16, skip="k")
        m.box(DOOR, -0.8, 0.8, 0, 2.5, 0, 0.1, skip="kb")
        m.glass("home", -0.8, 0.8, 2.55, 3.3, 0.08, 0)
        if m.near:
            m.box(WHITE, -0.02, 0.02, 0.1, 2.45, 0.1, 0.12, skip="k")
        m.panel(BRICK, rect(-half, half, G + 0.2, EAVES))
    tower(m)
    # The rear and the end walls. The end by the empty plot is white, with old letters.
    m.add(CREAM, [(-LONG, -0.8, -SIDE), (-LONG, -0.8, 0), (-LONG, EAVES, 0), (-LONG, EAVES, -SIDE)], [(0, 1, 2, 3)])
    with m.at(-LONG, 0, -7.5, -90):
        for i, (words, size) in enumerate((("WATERLOO", 1.15), ("HOTEL", 1.15), ("BAR · BWYD · GWELYAU", 0.5))):
            m.text(LETTER, words, size, 0, 8.6 - i * 1.7, 0.0, 0.02)
    m.add(BRICK, [(0, -0.8, -SIDE), (-LONG, -0.8, -SIDE), (-LONG, EAVES, -SIDE), (0, EAVES, -SIDE)], [(0, 1, 2, 3)])
    if not m.far:
        with m.at(-LONG / 2, 0, -SIDE, 180):
            for y in (1.2, F1 + 0.8, F2 + 0.7):
                for x in (-6, -3, 0, 3, 6):
                    m.glass("home", x - 0.5, x + 0.5, y, y + 1.6, 0.03, y - 0.8)
    # A hipped roof round both wings.
    lean = 4.6
    foot = [(-LONG - 0.3, 0.3), (-CUT + 0.6, 0.3), (0.3, -CUT + 0.6), (0.3, -SIDE - 0.3), (-LONG - 0.3, -SIDE - 0.3)]
    peak = [(-LONG + lean, -lean), (-CUT - lean * 0.72, -lean), (-lean, -CUT - lean * 0.72), (-lean, -SIDE + lean), (-LONG + lean, -SIDE + lean)]
    m.prism(SLATE, foot, EAVES + 0.4, RIDGE, taper=peak)
    if not m.far:
        # A dormer on each front.
        for turn, x in ((0, -10.1), (90, 8.0)):
            with m.at(0, 0, 0, turn):
                m.box(BRICK, x - 1.1, x + 1.1, EAVES + 0.3, EAVES + 2.3, -2.4, -0.25, skip="b")
                m.panel(TERRA, [(x - 1.3, EAVES + 2.3), (x + 1.3, EAVES + 2.3), (x, EAVES + 3.5)], [], -0.2, -3.2)
                m.glass("home", x - 0.7, x + 0.7, EAVES + 0.7, EAVES + 2.1, -0.22, EAVES)
    for x, z, high in ((-LONG + 1.2, -5, 4.2), (-9.0, -8.5, 4.6), (-2.2, -SIDE + 1.6, 4.4), (-LONG + 1.2, -11, 3.6)):
        chimney(m, BRICK, TERRA, x, z, EAVES, RIDGE + high * 0.62, 1.0, 1.9, 4)


def solid(m: Model) -> None:
    plan = [(-LONG, 0.2), (-CUT, 0.2), (0.2, -CUT), (0.2, -SIDE), (-LONG, -SIDE)]
    m.prism("solid", plan, -0.8, EAVES + 0.4)
    lean = 4.6
    m.prism("solid", plan, EAVES + 0.4, RIDGE, taper=[(-LONG + lean, -lean), (-CUT - lean, -lean), (-lean, -CUT - lean), (-lean, -SIDE + lean), (-LONG + lean, -SIDE + lean)])
    c = -CUT / 2 - 0.35
    m.turned("solid", [(0.3, G - 0.4), (2.1, F1 + 0.3), (2.1, EAVES + 4), (1.8, EAVES + 6.5), (0.1, EAVES + 9.5)], 8, c, c, 22.5)
    with m.at(0, 0, 0, 90):
        for x in (6.2, 8.6):
            m.box("solid", x - 0.33, x + 0.33, -0.8, 4.0, 0, 0.75, skip="b")


def build(_params: dict) -> None:
    build_levels(hotel, solid, seed=1904)
