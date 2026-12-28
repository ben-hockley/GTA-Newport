"""One tower of the Transporter Bridge, as it stands on the west bank. The east tower is the same, turned half round.

x 0 is the middle of the tower and the land is towards -x. Two lattice legs lean together, each on two pins on round stone
piers. A stair of eleven flights hangs on the outside of the south leg and ends at the walkway of the boom.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from frame import (  # noqa: E402
    DECK, FLIGHTS, GONDOLA, MOSS, PIER_STONE, RISE, STEEL, STEEL_DARK, TOP, WALK,
    Model, along, card, build_levels, lattice, lerp, mix, rail_solid, railing, slab, strut,
)
from stair_solid import solid_steps  # noqa: E402

FOOT = 6.3
"""From the middle of a leg to each of its pins."""
PIN = 1.75
KNEE = 5.0
WIDE = [(KNEE, 6.5), (20, 6.2), (35, 5.6), (51, 4.7), (TOP, 2.6)]
THICK = [(KNEE, 1.5), (35, 1.6), (51, 1.45), (TOP, 1.05)]
PANELS = [lerp(KNEE, WALK, i / 10) for i in range(11)] + [lerp(WALK, TOP, i / 5) for i in range(1, 6)]
"""Heights of the level bars. One is at the walkway."""


def lean(y: float) -> float:
    """From the middle of the bridge to the middle of a leg."""
    return 10.5 - 0.083 * (y - 1.6)


def face(y: float) -> float:
    return lean(y) + along(THICK, y)


def corner(y: float, dx: int, dz: int):
    """`dz` is 1 on the outside."""
    return (dx * along(WIDE, y), y, lean(y) + dz * along(THICK, y))


def leg(m: Model) -> None:
    """The south leg."""
    wide = 0.42 if m.near else 0.46
    for dx in (-1, 1):
        for dz in (-1, 1):
            path = [corner(y, dx, dz) for y in (KNEE, 12, 20, 28, 35, 43, WALK, 62, TOP)]
            w, d = wide / 2, wide / 2
            m.sweep(STEEL, path, [(-w, -d), (w, -d), (w, d), (-w, d)], up=(0, 0, 1), caps=False)
    for k, (y0, y1) in enumerate(zip(PANELS, PANELS[1:])):
        portal = abs(y0 - WALK) < 0.01
        for dz in (-1, 1):
            a, b, c, d = corner(y0, -1, dz), corner(y0, 1, dz), corner(y1, 1, dz), corner(y1, -1, dz)
            strut(m, STEEL, d, c, 0.26, 0.2)
            if k == 0:
                strut(m, STEEL, a, b, 0.3, 0.3)
            low, high = mix(a, b, 0.5), mix(d, c, 0.5)
            if portal:
                # The way through to the walkway.
                for s, e, p in ((a, d, 0.27), (b, c, 0.73)):
                    strut(m, STEEL, s, mix(d, c, p), 0.2, 0.12)
                    strut(m, STEEL, mix(a, b, p), mix(d, c, p), 0.2, 0.12)
                continue
            strut(m, STEEL, low, high, 0.2, 0.14)
            for s, e in ((a, high), (low, d), (low, c), (b, high)):
                strut(m, STEEL, s, e, 0.19, 0.1)
            if m.near:
                # Plates where the bars meet.
                for p in (d, c):
                    side = 1 if p[0] > 0 else -1
                    x0, x1 = sorted((p[0], p[0] - side * 0.75))
                    m.box(STEEL, x0, x1, p[1] - 0.45, p[1] + 0.45, p[2] + dz * 0.2 - 0.02, p[2] + dz * 0.2 + 0.02)
                m.box(STEEL, high[0] - 0.35, high[0] + 0.35, high[1] - 0.35, high[1] + 0.35, high[2] + dz * 0.12 - 0.02, high[2] + dz * 0.12 + 0.02)
        for dx in (-1, 1):
            a, b, c, d = corner(y0, dx, -1), corner(y0, dx, 1), corner(y1, dx, 1), corner(y1, dx, -1)
            strut(m, STEEL, d, c, 0.22, 0.2)
            half = [mix(a, d, 0.5), mix(b, c, 0.5)]
            if m.near:
                strut(m, STEEL, half[0], half[1], 0.12, 0.1)
                for s, e in ((a, half[1]), (b, half[0]), (half[0], c), (half[1], d)):
                    strut(m, STEEL, s, e, 0.14, 0.08)
            else:
                strut(m, STEEL, a, c, 0.16, 0.1)
                strut(m, STEEL, b, d, 0.16, 0.1)
        if m.near and k % 2 == 1:
            strut(m, STEEL, corner(y1, -1, -1), corner(y1, 1, 1), 0.12)
            strut(m, STEEL, corner(y1, 1, -1), corner(y1, -1, 1), 0.12)
    # The lattice beam between the feet, with curved brackets.
    for dz in (-1, 1):
        a, b = corner(KNEE, -1, dz), corner(KNEE, 1, dz)
        lattice(m, STEEL, (a[0], KNEE - 1.0, a[2]), (b[0], KNEE - 1.0, b[2]), (0, 1, 0), 1.0, 0.2, 14 if m.near else 7, 0.12)
    for dx in (-1, 1):
        knee(m, dx)


def knee(m: Model, dx: int) -> None:
    """The riveted foot: wide at the leg, narrow at the pin."""
    n = 6 if m.near else 3
    foot = dx * FOOT
    z = lean(PIN)
    outside, inside = [], []
    for i in range(n + 1):
        t = i / n
        y = lerp(PIN + 0.75, KNEE + 0.15, t)
        outside.append((dx * lerp(FOOT + 0.42, along(WIDE, KNEE) + 0.22, t), y))
        inside.append((dx * lerp(FOOT - 0.42, FOOT - 3.1, t ** 2.4), y))
    ring = [*inside, *reversed(outside)]
    if dx > 0:
        ring.reverse()
    m.panel(STEEL, ring, [], z + 0.62, z - 0.62)
    # Above, the plate spreads to meet the posts at the corners of the leg.
    wide = along(THICK, KNEE) + 0.24
    top, low = KNEE + 0.12, 3.3
    outer = lambda y: dx * lerp(FOOT + 0.42, along(WIDE, KNEE) + 0.24, (y - PIN - 0.75) / (KNEE - 0.6 - PIN))  # noqa: E731
    points = [(x, y, z + s * deep) for y, deep in ((low, 0.63), (top, wide)) for x, s in ((outer(y), -1), (outer(y), 1), (outer(y) - dx * 0.95, 1), (outer(y) - dx * 0.95, -1))]
    faces = [(i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4) for i in range(4)] + [(4, 5, 6, 7)]
    m.add(STEEL, points, [face[::-1] for face in faces] if dx > 0 else faces)
    if m.near:
        # Flanges stand out from the plate, and stiffeners run down it.
        for line in (outside, inside):
            m.sweep(STEEL, [(x, y, z) for x, y in line], [(-0.04, -0.85), (0.04, -0.85), (0.04, 0.85), (-0.04, 0.85)], up=(0, 0, 1))
        for side in (-1, 1):
            m.box(STEEL, foot - 0.07, foot + 0.07, PIN + 0.8, KNEE - 0.2, *sorted((z + side * 0.6, z + side * 0.86)))
            for y in (3.3, 4.3):
                m.box(STEEL, foot - dx * 0.4 - 0.45, foot - dx * 0.4 + 0.45, y - 0.05, y + 0.05, *sorted((z + side * 0.6, z + side * 0.72)))
    # The pin, its cradle and the bolts.
    m.box(STEEL_DARK, foot - 0.62, foot + 0.62, PIN + 0.55, PIN + 0.8, z - 0.95, z + 0.95)
    m.box(STEEL_DARK, foot - 1.0, foot + 1.0, 1.0, 1.12, z - 1.0, z + 1.0)
    for s in (-0.7, -0.25, 0.25, 0.7) if m.near else (-0.5, 0.5):
        m.panel(STEEL_DARK, [(foot - 0.95, 1.12), (foot + 0.95, 1.12), (foot + 0.35, PIN), (foot + 0.3, PIN + 0.55), (foot - 0.3, PIN + 0.55), (foot - 0.35, PIN)], [], z + s + 0.06, z + s - 0.06)
    m.rod(STEEL_DARK, [(foot, PIN + 0.1, z - 1.05), (foot, PIN + 0.1, z + 1.05)], 0.2, 10 if m.near else 6)
    # The pier: a drum with a rolled edge that widens downwards, and a square block.
    k = 28 if m.near else 14
    m.turned(PIER_STONE, [(3.7, -12.5), (3.2, -6), (2.85, -2.2), (2.72, -0.9), (2.72, -0.72)], k, foot, z)
    m.turned(PIER_STONE, [(2.72, -0.72), (2.95, -0.66), (3.08, -0.45), (3.08, -0.2), (2.95, 0.0), (2.7, 0.08)] if m.near else [(2.72, -0.72), (3.05, -0.4), (2.9, 0.08)], k, foot, z)
    m.turned(MOSS, [(2.7, 0.08), (1.4, 0.14), (0, 0.14)], k, foot, z)
    m.box(MOSS, foot - 1.3, foot + 1.3, 0.1, 1.0, z - 1.3, z + 1.3, skip="b", chamfer=0.16)


def far_leg(m: Model) -> None:
    """The south leg as four sheets."""
    stops = [0, 3, 6, 10, 12, 15]
    for i, j in zip(stops, stops[1:]):
        y0, y1 = PANELS[i], PANELS[j]
        for dz in (-1, 1):
            card(m, 0, [corner(y0, -1, dz), corner(y0, 1, dz), corner(y1, 1, dz), corner(y1, -1, dz)], (i, j))
        for dx in (-1, 1):
            card(m, 1, [corner(y0, dx, -1), corner(y0, dx, 1), corner(y1, dx, 1), corner(y1, dx, -1)], (i, j))
    z = lean(PIN)
    for dx in (-1, 1):
        foot = dx * FOOT
        strut(m, STEEL, (foot, PIN - 0.7, z), (dx * (along(WIDE, KNEE) - 0.2), KNEE, z), 1.0, 1.4)
        m.turned(PIER_STONE, [(3.2, -9), (2.8, -1), (3.0, -0.3), (0, 0.4)], 9, foot, z)
    strut(m, STEEL, (-WIDE[0][1], KNEE - 0.5, z), (WIDE[0][1], KNEE - 0.5, z), 0.5, 1.0)


def far_middle(m: Model) -> None:
    for x in (-1, 1):
        px = x * (along(WIDE, 49) - 0.2)
        z = lean(47)
        strut(m, STEEL_DARK, (px, 48.4, -z), (px, 48.4, z), 0.3, 1.6)
        for dz in (-1, 1):
            strut(m, STEEL, (px, 57.2, dz * (lean(57.2) - 1.3)), (px * 0.75, 63, 0), 0.24)
            strut(m, STEEL, (px * 0.75, 63, 0), (px * 0.62, 69.5, dz * (lean(69.5) - 1.1)), 0.24)
    deep = lean(TOP) + 1.4
    m.box(STEEL, -3.4, 3.4, TOP - 0.7, TOP + 0.3, -deep, deep)
    m.box("light-sign #ff3a28", -0.2, 0.2, TOP + 2.3, TOP + 2.7, -0.2, 0.2)
    for i in range(FLIGHTS):
        (x0, y0), (x1, y1), z0, z1 = flight(i)
        z = (z0 + z1) / 2
        strut(m, STEEL_DARK, (x0, y0 + 0.3, z), (x1, y1 + 0.3, z), LANE, 0.5)
    for k in range(FLIGHTS + 1):
        x0, x1, z0, z1 = landing(k)
        m.box(STEEL_DARK, x0, x1, level(k) - 0.15, level(k) + 0.1, z0, z1)


def middle(m: Model) -> None:
    """What joins the two legs: the beams that carry the boom, and the crown."""
    y = 47.0
    for x in (-1, 1):
        px = x * (along(WIDE, 49) - 0.2)
        reach = lean(y) - along(THICK, y)
        lattice(m, STEEL_DARK, (px, y, -reach), (px, y, reach), (0, 1, 0), 2.9, 0.3, 6, 0.18)
        for dz in (-1, 1):
            strut(m, STEEL, (px, 57.2, dz * (lean(57.2) - 1.3)), (px * 0.75, 63, 0), 0.22, 0.14)
            strut(m, STEEL, (px * 0.75, 63, 0), (px * 0.62, 69.5, dz * (lean(69.5) - 1.1)), 0.22, 0.14)
        for h, wide in ((57.0, 0.3), (69.5, 0.26)):
            z = lean(h) - 1.0
            strut(m, STEEL, (px * (1 if h < 60 else 0.62), h, -z), (px * (1 if h < 60 else 0.62), h, z), wide)
    for z in (-3.2, 0, 3.2):
        strut(m, STEEL_DARK, (-4.6, y + 0.1, z), (4.6, y + 0.1, z), 0.2)
    # The crown, where the cables cross over on saddles.
    wide, deep = 3.4, lean(TOP) + 1.4
    m.box(STEEL, -wide, wide, TOP - 0.1, TOP + 0.12, -deep, deep)
    for x in (-wide, wide):
        lattice(m, STEEL, (x, TOP - 0.95, -deep), (x, TOP - 0.95, deep), (0, 1, 0), 0.8, 0.14, 10 if m.near else 5, 0.08)
    for z in (-3.75, 3.75):
        m.box(STEEL_DARK, -2.4, 2.4, TOP + 0.12, TOP + 0.42, z - 0.55, z + 0.55, skip="b")
        m.panel(STEEL_DARK, [(-1.9, TOP + 0.42), (1.9, TOP + 0.42), (1.1, TOP + 0.95), (-1.1, TOP + 0.95)], [], z + 0.45, z - 0.45)
    y = TOP + 0.12
    railing(m, STEEL, [(-wide, y, -deep), (wide, y, -deep), (wide, y, deep), (-wide, y, deep), (-wide, y, -deep)], 1.1, 1.2)
    # A red light for ships and aircraft.
    m.rod(STEEL_DARK, [(0, y, 0), (0, y + 2.2, 0)], 0.05, 5)
    m.box("light-sign #ff3a28", -0.14, 0.14, y + 2.2, y + 2.55, -0.14, 0.14)


# --- The stair --------------------------------------------------------------------------------------------

LANE, NEAR, FAR = 0.9, 0.12, 1.42
"""Width of a flight, and where the two lanes begin outside the leg's face."""
CORRIDOR = 1.65
"""Width of the platform that leads from the top of the stair to the way through the leg. The last flight comes up beside it."""
RUN = 3.0
"""Half the length of a flight."""
LANDING = 1.35


def level(k: int) -> float:
    return DECK + RISE * k


TREADS = 25
"""Steps in each flight."""


def flight(i: int):
    """Its ends (x, y) and its width in z. Even ones run towards the river in the outer lane."""
    away = 1 if i % 2 == 0 else -1
    z = face(level(i)) + (FAR if i % 2 == 0 else NEAR) + 0.12
    return (-away * RUN, level(i)), (away * RUN, level(i + 1)), z, z + LANE


def landing(k: int):
    z = face(level(k))
    side = -1 if k % 2 == 0 else 1
    x0, x1 = sorted((side * RUN, side * (RUN + LANDING)))
    return x0, x1, z + 0.02, z + 2.9


def stair(m: Model) -> None:
    for i in range(FLIGHTS):
        (x0, y0), (x1, y1), z0, z1 = flight(i)
        for z in (z0, z1):
            strut(m, STEEL, (x0, y0 - 0.12, z), (x1, y1 - 0.12, z), 0.06, 0.24)
            lift = 1.0
            strut(m, STEEL, (x0, y0 + lift, z), (x1, y1 + lift, z), 0.05)
            if m.near:
                strut(m, STEEL, (x0, y0 + lift / 2, z), (x1, y1 + lift / 2, z), 0.035)
                for k in range(1, 5):
                    x, y = lerp(x0, x1, k / 5), lerp(y0, y1, k / 5)
                    strut(m, STEEL, (x, y - 0.1, z), (x, y + lift, z), 0.045)
        if m.near:
            tread = (x1 - x0) / TREADS
            for k in range(TREADS):
                a, b = sorted((x0 + tread * k, x0 + tread * (k + 1)))
                y = y0 + (y1 - y0) * (k + 1) / TREADS
                m.box(STEEL_DARK, a, b, y - 0.04, y, z0, z1, skip="lr")
        else:
            m.add(STEEL_DARK, [(x0, y0, z0), (x0, y0, z1), (x1, y1, z1), (x1, y1, z0)], [(0, 1, 2, 3) if x1 > x0 else (3, 2, 1, 0), (3, 2, 1, 0) if x1 > x0 else (0, 1, 2, 3)])
    for k in range(FLIGHTS + 1):
        x0, x1, z0, z1 = landing(k)
        y = level(k)
        slab(m, STEEL_DARK, x0, x1, z0, z1, y, 0.06)
        for x in (x0, x1):
            strut(m, STEEL, (x, y - 0.15, z0 - 0.3), (x, y - 0.15, z1), 0.1, 0.2)
            if k:
                strut(m, STEEL, (x, y - 0.2, z1 - 0.1), (x, y - 2.2, face(y - 2.2)), 0.1)
        for path in rails(k):
            railing(m, STEEL, path, 1.1, 1.2, mesh=m.near)
    # Along the leg and through it to the boom.
    y = WALK
    slab(m, STEEL_DARK, -1.5, RUN, landing(FLIGHTS)[2], landing(FLIGHTS)[2] + CORRIDOR, y, 0.06)
    z0, z1 = 3.75, face(WALK) + 0.1
    slab(m, STEEL_DARK, -1.5, 1.5, z0, z1, y, 0.08)
    for x in (-1.5, 1.5):
        strut(m, STEEL, (x, y - 0.18, z0), (x, y - 0.18, z1), 0.1, 0.22)
        railing(m, STEEL, [(x, y, 4.3), (x, y, z1)], 1.1, 1.2)


def rails(k: int):
    """Railings round landing k: everywhere but where flights meet it, the leg stands or people come in."""
    x0, x1, z0, z1 = landing(k)
    y = level(k)
    away, near = (x0, x1) if k % 2 == 0 else (x1, x0)
    if k == FLIGHTS:
        edge = z0 + CORRIDOR
        return [[(x0 + 0.1, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], [(-1.5, y, z0 + 0.1), (-1.5, y, edge), (x0, y, edge), (x0, y, edge + 0.15)]]
    if k == 0:
        return [[(near, y, z0), (x0, y, z0)]]
    if k == 2:
        # The bridge to the visitor centre on the west bank meets this one. On the east bank it is closed by a gate.
        return [[(away, y, z0 + 0.05), (away, y, z0 + 0.2)], [(away, y, z1 - 0.1), (away, y, z1), (near, y, z1)]]
    return [[(away, y, z0 + 0.05), (away, y, z1), (near, y, z1)]]


PATH = (-12.4, -10.6)
"""The footway from the landing's road to the foot of the stair, in x."""


def footway(m: Model, solid: bool = False) -> None:
    edge = GONDOLA[1]
    x0, x1 = PATH
    _, end, z0, z1 = landing(0)
    slot = "solid" if solid else "concrete-cast"
    # Nobody gets stuck below it, where there is barely room to stand.
    deep = 3.5 if solid else 0.25
    slab(m, slot, x0, x1, edge, z1, DECK, deep)
    slab(m, slot, x1, end, z0 + 0.4, z1, DECK, deep)
    paths = [[(x0, DECK, edge + 0.3), (x0, DECK, z1), (end, DECK, z1)], [(x1, DECK, edge + 0.3), (x1, DECK, z0 + 0.4), (-RUN - LANDING, DECK, z0 + 0.4)]]
    for path in paths:
        if solid:
            rail_solid(m, path)
        else:
            railing(m, "painted-metal #2b6aa0", path, 1.1, 1.3, 3)
    for x, z in ((x0 + 0.3, z1 - 0.3), (x1 - 0.3, 8.5), (-6.5, z1 - 0.3), (-3.3, z1 - 0.3)):
        m.box(slot, x - 0.2, x + 0.2, -6, DECK - 0.25, z - 0.2, z + 0.2, skip="tb")


def tower(m: Model) -> None:
    if m.far:
        far_leg(m)
        with m.at(turn=180):
            far_leg(m)
        far_middle(m)
        return
    leg(m)
    with m.at(turn=180):
        leg(m)
    middle(m)
    stair(m)
    footway(m)


def solid(m: Model) -> None:
    for turn in (0, 180):
        with m.at(turn=turn):
            for dx in (-1, 1):
                foot, z = dx * FOOT, lean(PIN)
                m.turned("solid", [(3.7, -12.5), (2.8, -2), (3.0, -0.7), (3.0, 0.08), (0, 0.12)], 12, foot, z)
                m.box("solid", foot - 1.3, foot + 1.3, 0, 1.0, z - 1.3, z + 1.3, skip="b")
                m.box("solid", foot - 0.6, foot + 0.6, 1.0, KNEE, z - 0.8, z + 0.8, skip="b")
                for dz in (-1, 1):
                    for y0, y1 in ((KNEE - 0.2, 28), (28, WALK), (WALK, TOP)):
                        strut(m, "solid", corner(y0, dx, dz), corner(y1, dx, dz), 0.42)
    for z in (-1, 1):
        m.box("solid", -3.4, 3.4, TOP - 0.1, TOP + 0.12, *sorted((0, z * (lean(TOP) + 1.4))))
    m.box("solid", -4.7, 4.7, 47, 49.9, -5, 5)
    for i in range(FLIGHTS):
        (x0, y0), (x1, y1), z0, z1 = flight(i)
        solid_steps(m, (x0, y0, (z0 + z1) / 2), (x1, y1, (z0 + z1) / 2), TREADS, (0, (z1 - z0) / 2), skirt=0)
        # Its lower side is deep enough to be safe from below.
        points = [(x, y + d, z) for x, y in ((x0, y0), (x1, y1)) for d in (-0.35, 0.0) for z in (z0, z1)]
        faces = [(0, 4, 5, 1), (0, 2, 6, 4), (1, 5, 7, 3)]
        m.add("solid", points, faces if x1 > x0 else [f[::-1] for f in faces])
        # A lane is hardly wider than a person, so the rail away from the other one is a little further out than it looks.
        for z in (z0, z1 + 0.05) if i % 2 == 0 else (z0 - 0.05, z1):
            rail_solid(m, [(x0, y0, z), (x1, y1, z)], 1.0)
    for k in range(FLIGHTS + 1):
        x0, x1, z0, z1 = landing(k)
        slab(m, "solid", x0, x1, z0, z1, level(k), 0.3)
        for path in rails(k):
            rail_solid(m, path)
        # The leg's own bars keep people from stepping off towards it.
        if 0 < k < FLIGHTS:
            rail_solid(m, [(x0, level(k), z0), (x1, level(k), z0)])
    slab(m, "solid", -1.5, RUN, landing(FLIGHTS)[2], landing(FLIGHTS)[2] + CORRIDOR, WALK, 0.3)
    y, z1 = WALK, face(WALK)
    slab(m, "solid", -1.5, 1.5, 3.6, z1 + 0.1, y, 0.3)
    for x in (-1.5, 1.5):
        rail_solid(m, [(x, y, 4.1), (x, y, z1)])
        rail_solid(m, [(x, y, z1 - 0.05), (3 * x, y, z1 - 0.05)])
    footway(m, True)


def build(_params: dict) -> None:
    build_levels(tower, solid, levels=3, seed=1906)
