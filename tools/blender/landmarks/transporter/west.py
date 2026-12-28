"""The west bank: the landing at the end of Brunel Street, the visitor centre, the old brick kiosk and the cable chamber."""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import banks  # noqa: E402
from banks import KERB, STOP, call_post, chamber, height, landing_road, lamp_post, words  # noqa: E402
from frame import (  # noqa: E402
    BLACK, BLUE, DECK, MOSS, RISE, STEEL_DARK, TOWER, WHITE, Model, build_levels, lattice, rail_solid, railing, slab, strut,
)
from stair_solid import solid_steps  # noqa: E402

PROFILE = [(STOP, DECK), (112, DECK), (126, DECK), (130, 0.45), (142, -0.44), (146.6, -0.63)]
"""Distance from the middle of the river, and height of the road. It ends at the last node of Brunel Street."""
WALKS = 142
CHAMBER = (-208.0, 4.0, -0.25)
CLAD = "steel-cladding #2a3034"
RIBS = "corrugated-steel #262b2f"
FLOORS = (DECK, 5.0, DECK + 2 * RISE, 13.8)

GROUND = [(-133, 20.5), (-118.5, 19), (-116, 22), (-117, 30.5), (-131, 32), (-134, 28.5)]
FIRST = [(-135.5, 19), (-117, 16.9), (-113.2, 21), (-114.5, 30.5), (-121.3, 35), (-134, 34.5), (-137, 28.5)]
SECOND = [(-136.4, 18), (-121, 16), (-121.4, 35.6), (-134.4, 36.4), (-138.4, 28.5)]
TERRACE = [(-121, 14.3), (-115.6, 14.3), (-112.6, 21), (-114, 31), (-121.4, 35.2)]
"""Plans of the visitor centre's floors, as (x, z)."""
LINK = (11.75, 14.1)
"""The link bridge to the stair, in z."""
CORNER = (-121.0, -115.7, LINK[0], 14.35)
"""Where the link turns onto the terrace: x0, x1, z0, z1."""


def edges(plan):
    """Each side of a plan with its length, and the frame in which it is a wall seen from outside."""
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(plan, plan[1:] + plan[:1]))
    plan = plan[::-1] if area > 0 else list(plan)
    for p, q in zip(plan, plan[1:] + plan[:1]):
        dx, dz = q[0] - p[0], q[1] - p[1]
        yield p, math.hypot(dx, dz), math.degrees(math.atan2(-dz, dx))


def glazed(m: Model, plan, y0: float, y1: float, kind: str, every: float) -> None:
    """Glass walls in black frames."""
    for p, length, turn in edges(plan):
        n = max(1, round(length / every))
        with m.at(p[0], 0, p[1], turn):
            w = length / n
            for k in range(n):
                m.glass(kind, k * w + 0.05, (k + 1) * w - 0.05, y0 + 0.05, y1 - 0.05, 0, floor=y0)
                m.box(BLACK, k * w - 0.05, k * w + 0.05, y0, y1, -0.05, 0.1, skip="bt")
            m.box(BLACK, 0, length, y0, y0 + 0.12, -0.05, 0.08)
            m.box(BLACK, 0, length, y1 - 0.12, y1, -0.05, 0.08)


OVER = [(-137.6, 16.6), (-119.2, 14.4), (-119.6, 36.6), (-134.8, 38), (-139.8, 28.4)]


def far_centre(m: Model) -> None:
    """Seen from across the river and further: bands of dark boards and of glass."""
    g, f, s, top = FLOORS
    m.prism("brown-brick #6d4f42", GROUND, -3.5, g + 0.05, top=False)
    m.prism(RIBS, FIRST, f - 0.1, s - 0.3, bottom=True)
    m.prism(CLAD, TERRACE, s - 0.32, s, bottom=True)
    for plan, y0, y1, kind in ((GROUND, g, f - 0.1, "shop"), (SECOND, s, top - 0.35, "office")):
        for p, length, turn in edges(plan):
            with m.at(p[0], 0, p[1], turn):
                m.glass(kind, 0, length, y0, y1, 0, floor=y0)
    for p, length, turn in edges(FIRST):
        if length > 5:
            w = min(length - 1.6, 7.5)
            with m.at(p[0], 0, p[1], turn):
                m.glass("office", (length - w) / 2, (length + w) / 2, f + 0.7, s - 1.0, 0.14, floor=f)
    m.prism(RIBS, OVER, top - 0.4, [top + 0.5, top + 1.5, top + 1.5, top + 0.6, top + 0.3], bottom=True)
    z0, z1 = LINK
    m.box(BLACK, -115.7, -TOWER - 4.35, s - 0.16, s + 0.5, z0, z1)


def centre(m: Model) -> None:
    if m.far:
        far_centre(m)
        return
    g, f, s, top = FLOORS
    # A brick foot above the floods.
    m.prism("brown-brick #6d4f42", GROUND, -3.5, g + 0.05)
    m.prism("concrete-ground", [(x, z) for x, z in GROUND], g, g + 0.06)
    glazed(m, GROUND, g + 0.05, f - 0.1, "shop", 2.0)
    # First floor: dark ribbed boards that jut out over the glass.
    m.prism(RIBS, FIRST, f - 0.1, s - 0.3, bottom=True)
    m.prism(CLAD, FIRST, f - 0.3, f - 0.08, bottom=True)
    for p, length, turn in edges(FIRST):
        with m.at(p[0], 0, p[1], turn):
            if m.near:
                for k in range(1, int(length / 1.2)):
                    m.box(CLAD, k * 1.2 - 0.03, k * 1.2 + 0.03, f, s - 0.3, 0, 0.07, skip="bt")
            # Picture windows stand out from the wall in deep black frames.
            if length > 5:
                w = min(length - 1.6, 7.5)
                a, b, lo, hi = (length - w) / 2, (length + w) / 2, f + 0.7, s - 1.0
                m.panel(BLACK, [(a - 0.25, lo - 0.25), (b + 0.25, lo - 0.25), (b + 0.25, hi + 0.25), (a - 0.25, hi + 0.25)], [[(a, lo), (b, lo), (b, hi), (a, hi)]], 0.55, 0.02)
                n = max(1, round(w / 2.4))
                for k in range(n):
                    m.glass("office", a + w * k / n, a + w * (k + 1) / n, lo, hi, 0.14, floor=f)
                    if k:
                        m.box(BLACK, a + w * k / n - 0.04, a + w * k / n + 0.04, lo, hi, 0.12, 0.22, skip="bt")
    # The terrace, and the floor of the second storey.
    for plan in (TERRACE, SECOND):
        m.prism(CLAD, plan, s - 0.32, s, bottom=True)
    slab_plan = [(x + (0.12 if x < -118 else -0.12), z + (0.12 if z < 25 else -0.12)) for x, z in TERRACE]
    m.prism("timber-weathered", slab_plan, s, s + 0.02)
    glazed(m, SECOND, s, top - 0.35, "office", 2.4)
    # A roof that rises towards the river, with a planted top and panels for the sun.
    rise = [top + 0.5, top + 1.5, top + 1.5, top + 0.6, top + 0.3]
    m.prism(RIBS, OVER, top - 0.4, rise, bottom=True)
    inner = [(-136.5, 18), (-120.4, 16), (-120.8, 35.4), (-134.4, 36.6), (-138.5, 28.4)]
    m.prism(MOSS, inner, top, [r + 0.03 for r in rise])
    if m.near:
        for i in range(5):
            x = -134 + i * 2.6
            y = top + 0.62 + 0.9 * (x + 138) / 18
            m.add("painted-metal #16202c", [(x, y + 0.1, 21), (x + 1.7, y + 0.45, 21), (x + 1.7, y + 0.45, 32), (x, y + 0.1, 32)], [(3, 2, 1, 0), (0, 1, 2, 3)])
    # Thin black columns.
    for x, z in ((-114.6, 21.2), (-115.4, 30), (-121.4, 34), (-133.5, 33.6), (-135.8, 28.5), (-134.8, 19.8), (-118, 17.8)):
        m.rod(BLACK, [(x, -3.5, z), (x, f - 0.2, z)], 0.17, 8 if m.near else 5)
    # Names, large enough to read from the landing.
    p, length, turn = next(e for e in edges(FIRST) if e[1] > 18)
    with m.at(p[0], 0, p[1], turn):
        m.text(WHITE, "PONT GLUDO  PORT CITY", 0.5, length / 2, s - 0.82, 0.08, 0.05)
    q, wide, spin = next(e for e in edges(OVER) if e[1] > 18)
    with m.at(q[0], 0, q[1], spin):
        m.text(WHITE, "TRANSPORTER BRIDGE", 0.72, wide / 2, top - 0.05, 0.02, 0.06)
    # The link to the stair, a black lattice tube without a lid.
    z0, z1 = LINK
    x0, x1 = -115.7, -TOWER - 4.35
    slab(m, CLAD, x0, x1, z0, z1, s, 0.16)
    for z in (z0, z1):
        lattice(m, BLACK, (x0, s - 0.1, z), (x1, s - 0.1, z), (0, 1, 0), 1.3, 0.14, 8, 0.08)
        if m.near:
            m.add("lattice-mesh", [(x0, s, z), (x1, s, z), (x1, s + 1.2, z), (x0, s + 1.2, z)], [(0, 1, 2, 3)])
    for x in (-108.0,):
        for z in (z0 + 0.2, z1 - 0.2):
            m.rod(BLACK, [(x, -3.5, z), (x, s - 0.1, z)], 0.14, 6)
    slab(m, CLAD, *CORNER, s, 0.32)
    for path in terrace_rails():
        railing(m, BLACK, path, 1.1, 1.5, 3)
    # Steps up to the entrance, on the side of the landing.
    for i in range(7):
        m.box("concrete-ground", -128, -124, -1.2, DECK - 0.18 * i, 20.1 - 0.35 * (i + 1), 20.1 - 0.35 * i, skip="bk")


def terrace_rails():
    y = FLOORS[2]
    z0, z1 = LINK
    return [[(-115.6, y, 14.3), (-112.7, y, 21), (-114.1, y, 30.9), (-121.3, y, 35)], [(-121, y, 16), (-121, y, z0), (-115.7, y, z0)]]


def kiosk(m: Model, solid: bool = False) -> None:
    """The small brick visitor centre of old, now a ticket office: yellow brick and a hipped slate roof."""
    x, z, y = -120.0, -9.0, DECK + KERB
    a, b, top = 2.6, 2.2, y + 2.7
    if solid:
        m.box("solid", x - a - 1, x + a + 1, -4, y, z - b - 0.6, -banks.SIDE + 0.1)
        m.box("solid", x - a, x + a, y, top + 0.6, z - b, z + b, skip="b")
        return
    m.box("concrete-ground", x - a - 1, x + a + 1, -4, y, z - b - 0.6, -banks.SIDE + 0.1, skip="b")
    m.box("yellow-brick", x - a, x + a, y, top, z - b, z + b, skip="bt")
    m.box("blue-brick", x - a - 0.03, x + a + 0.03, y, y + 0.45, z - b - 0.03, z + b + 0.03, skip="b")
    eave = [(x - a - 0.45, z - b - 0.45), (x + a + 0.45, z - b - 0.45), (x + a + 0.45, z + b + 0.45), (x - a - 0.45, z + b + 0.45)]
    m.prism("slate-roof", eave, top, top + 1.45, taper=[(x - 0.6, z - 0.05), (x + 0.6, z - 0.05), (x + 0.6, z + 0.05), (x - 0.6, z + 0.05)])
    if m.far:
        return
    m.prism(BLUE, eave, top - 0.16, top + 0.01, bottom=True)
    with m.at(x, 0, z + b, 0):
        for c in (-1.45, 1.45):
            m.box(BLUE, c - 0.7, c + 0.7, y + 0.95, y + 2.15, 0, 0.05)
            m.glass("shop", c - 0.62, c + 0.62, y + 1.03, y + 2.07, 0.055, floor=y)
        m.box(BLUE, -0.5, 0.5, y, y + 2.15, 0, 0.06, skip="b")
        m.text(WHITE, "TOCYNNAU  TICKETS", 0.17, 0, y + 2.27, 0.02, 0.03)


def sign(m: Model) -> None:
    """The brown road sign."""
    x, z = -150.5, 6.4
    for dz in (-0.9, 0.9):
        m.rod("painted-metal #8a9092", [(x, -1.4, z + dz), (x, 2.7, z + dz)], 0.045, 6)
    m.box("painted-metal #6a3a22", x - 0.05, x - 0.02, 1.0, 2.75, z - 1.35, z + 1.35)
    m.box(WHITE, x - 0.02, x + 0.0, 1.0, 2.75, z - 1.35, z + 1.35)
    if m.near:
        words(m, WHITE, [("Transporter", 0.2, 0.62), ("Bridge", 0.2, 0.33), ("Pont Gludo", 0.2, 0.02)], x - 0.05, 1.55, z, -90)
        words(m, WHITE, [("Visitor centre  Canolfan ymwelwyr", 0.095, 0)], x - 0.05, 1.18, z, -90)


FORECOURT = -0.7
"""Height of the paving before the entrance. The ground lies up to half a metre lower."""


def paving(m: Model, slot: str = "concrete-ground") -> None:
    """The way from the end of the street to the steps of the visitor centre."""
    m.box(slot, -131, -121.5, -1.9, FORECOURT, 6.4, 17.7, skip="b")
    m.prism(slot, [(-147, 6.4), (-131, 6.4), (-131, 9.6), (-147, 9.6)], -1.9, [-0.58, FORECOURT, FORECOURT, -0.58])


def west(m: Model) -> None:
    with m.at(turn=180):
        landing_road(m, PROFILE, WALKS, -1)
        chamber(m, -CHAMBER[0], -CHAMBER[1], CHAMBER[2])
        for x in (108.0, 124.0, 138.0):
            lamp_post(m, x, height(PROFILE, x) + KERB, 5.7)
        lamp_post(m, 116.0, DECK + KERB, -5.7)
        call_post(m, STOP + 1.4, DECK + KERB, -5.3)
    centre(m)
    paving(m)
    kiosk(m)
    if not m.far:
        sign(m)


def solid(m: Model) -> None:
    with m.at(turn=180):
        landing_road(m, PROFILE, WALKS, -1, True)
        chamber(m, -CHAMBER[0], -CHAMBER[1], CHAMBER[2], True)
    g, f, s, top = FLOORS
    m.prism("solid", GROUND, -3.5, f)
    m.prism("solid", FIRST, f - 0.3, s, bottom=True)
    m.prism("solid", TERRACE, s - 0.32, s, bottom=True)
    m.prism("solid", SECOND, s - 0.32, top + 0.6, bottom=True)
    slab(m, "solid", -115.7, -TOWER - 4.35 + 0.05, *LINK, s, 0.3)
    slab(m, "solid", *CORNER, s, 0.3)
    for z in LINK:
        rail_solid(m, [(-115.7, s, z), (-TOWER - 4.35, s, z)], 1.25)
    for path in terrace_rails():
        rail_solid(m, path)
    solid_steps(m, (-126, DECK - 7 * 0.18, 20.1 - 7 * 0.35), (-126, DECK, 20.1), 7, (2, 0))
    kiosk(m, True)
    paving(m, "solid")


def build(_params: dict) -> None:
    build_levels(west, solid, levels=3, seed=1906)
