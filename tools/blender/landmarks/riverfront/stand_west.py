"""The old west stand at Rodney Parade: a standing terrace below, seats above and a great hipped roof on thin black posts."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from badges import badge, crest  # noqa: E402
from letters import write  # noqa: E402
from stadium import *  # noqa: E402, F403

MIDDLE, LONG = 8.0, 78.0
Z0, Z1 = MIDDLE - LONG / 2, MIDDLE + LONG / 2
FRONT = -37.4
"""The lowest step of the terrace."""
LOW_ROWS, LOW_DEEP, LOW_RISE = 7, 0.62, 0.2
SEAT_X, SEAT_Y, SEAT_ROWS, SEAT_DEEP, SEAT_RISE = -42.4, 2.7, 9, 0.78, 0.42
BACK = -53.5
EAVE, RIDGE_Y, RIDGE_X = 8.3, 13.0, -47.0
EAVE_X = (-38.2, -55.0)
ROOF = "corrugated-steel #8b9092"
TIN = "corrugated-steel #30353a"
BOARD = "painted-metal #17181b"
PAINT = "light-sign #f4f2ec"
BOARDING = "painted-metal #3a4038"
GAPS = [(z - 0.55, z + 0.55) for z in (-20, -6, 8, 22, 36)]


def roof(m: Model, slot: str, thick: float = 0.0) -> None:
    out = 1.6
    a, b, c, d = (EAVE_X[0], EAVE, Z0 - out), (EAVE_X[0], EAVE, Z1 + out), (EAVE_X[1], EAVE, Z1 + out), (EAVE_X[1], EAVE, Z0 - out)
    r0, r1 = (RIDGE_X, RIDGE_Y, Z0 + 7.5), (RIDGE_X, RIDGE_Y, Z1 - 7.5)
    points = [a, b, c, d, r0, r1]
    faces = [(1, 0, 4, 5), (3, 2, 5, 4), (0, 3, 4), (2, 1, 5)]
    m.add(slot, points, faces)
    m.add(slot if slot == "solid" else BOARDING, [(x, y - 0.12, z) for x, y, z in points], [f[::-1] for f in faces])


def shape(m: Model) -> None:
    # The terrace and its barriers.
    tier(m, FRONT, 0.1, 1, MIDDLE, LONG, LOW_ROWS, LOW_DEEP, LOW_RISE, seated=False)
    m.box(CONCRETE, FRONT, FRONT + 0.16, FOOT, 1.0, Z0, Z1, skip="b")
    if not m.far:
        for i, z in enumerate(spread(12, LONG)):
            x = -39.3 if i % 2 else -40.6
            y = 0.1 + LOW_RISE * (1 + int((FRONT - x) / LOW_DEEP))
            m.bar(AMBER, (x, y + 1.05, MIDDLE + z - 1.7), (x, y + 1.05, MIDDLE + z + 1.7), 0.07)
            for dz in (-1.5, 0, 1.5):
                m.box(AMBER, x - 0.03, x + 0.03, y, y + 1.05, MIDDLE + z + dz - 0.03, MIDDLE + z + dz + 0.03, skip="b")
    # The front of the upper deck, with a pale rail and boards along it.
    m.box(BLACK, SEAT_X - 0.3, SEAT_X + 0.1, 1.4, SEAT_Y + 0.35, Z0, Z1)
    with m.at(SEAT_X + 0.12, 0, MIDDLE, 90):
        for i, x in enumerate(spread(13, LONG)):
            colour, words = BOARDS[(i * 5 + 1) % len(BOARDS)]
            m.box(f"painted-metal {colour}", x - 2.9, x + 2.9, SEAT_Y - 0.75, SEAT_Y + 0.3, -0.05, 0.05, skip="k")
            if m.near:
                m.text("painted-metal #e8e4d8" if colour not in ("#d8d4c8", "#d99a1f") else BLACK, words, 0.4, x, SEAT_Y - 0.42, 0.05, 0.012)
    tier(m, SEAT_X - 0.2, SEAT_Y, 1, MIDDLE, LONG, SEAT_ROWS, SEAT_DEEP, SEAT_RISE, GAPS, first=3)
    if not m.far:
        rail(m, (SEAT_X, SEAT_Y + 0.3, Z0), (SEAT_X, SEAT_Y + 0.3, Z1), 0.8, 2, 2.4)
    # Walls: dark boards at the ends and the rear, over old brick.
    for z, turn in ((Z0, 180), (Z1, 0)):
        sign = -1 if turn else 1
        with m.at(0, 0, z, turn):
            low = [(x * sign, y) for x, y in ((-41.8, FOOT), (BACK, FOOT), (BACK, EAVE), (-49.4, EAVE), (-42.6, 3.9), (-41.8, 3.9))]
            outline = low if sign < 0 else low[::-1]
            m.panel(BOARDING, outline, [], 0.0, -0.18)
            if m.near:
                for k in range(6):
                    y = 0.6 + k * 1.1
                    m.box(BLACK, *sorted((BACK * sign, (-43.4 if y < 4 else -45.6 - (y - 4) * 1.1) * sign)), y, y + 0.05, 0, 0.03, skip="k")
    with m.at(BACK, 0, MIDDLE, -90):
        h = LONG / 2
        m.box(BRICK, -h, h, FOOT, 3.0, -0.3, 0.12, skip="kb")
        m.box(TIN, -h, h, 3.0, EAVE, -0.2, 0.0, skip="kb")
        if not m.far:
            m.box(BOARD, -13.5, 13.5, 4.1, 7.5, 0.0, 0.08, skip="k")
            write(m, PAINT, "ROWDY PARADE", 1.7, 0, 4.95, 0.08, 0.08)
            crest(m, -17.4, 5.8, 0.1, 3.6)
            badge(m, 17.4, 5.8, 0.1, 3.5)
            for x in spread(8, LONG):
                m.box(AMBER, x - 1.0, x + 1.0, FOOT, 2.4, 0.1, 0.18, skip="kb")
                m.box(DARK, x - 0.85, x + 0.85, FOOT, 2.2, 0.16, 0.2, skip="kb")
            for x in (-30, -16, 16, 30):
                m.glass("office", x - 1.4, x + 1.4, 1.2, 2.3, 0.14, 0)
    # Posts, beams and the roof.
    for z in (Z0 + 0.4, *(MIDDLE + s for s in spread(6, LONG)), Z1 - 0.4):
        m.box(BLACK, -39.55, -39.35, 0.4, EAVE + 0.3, z - 0.1, z + 0.1, skip="bt")
        if not m.far:
            m.bar(BLACK, (-39.45, EAVE - 1.2, z), (-41.4, EAVE + 1.0, z), 0.12, caps=False)
            m.bar(BLACK, (-39.45, EAVE + 0.1, z), (BACK, EAVE + 0.1, z), 0.16, 0.24, caps=False)
    m.box(BLACK, EAVE_X[0] - 0.1, EAVE_X[0] + 0.12, EAVE - 0.55, EAVE + 0.06, Z0 - 1.6, Z1 + 1.6)
    # The name in white on a dark board above the seats, and the clubs beside it.
    with m.at(EAVE_X[0] + 0.12, 0, MIDDLE, 90):
        m.box(BOARD, -11.5, 11.5, EAVE - 0.85, EAVE + 1.15, -0.1, 0.1)
        if m.far:
            m.box(PAINT, -7.6, 7.6, EAVE - 0.2, EAVE + 0.5, 0.09, 0.12, skip="k")
        else:
            write(m, PAINT, "ROWDY PARADE", 1.15, 0, EAVE - 0.42, 0.1, 0.05)
        m.box(AMBER, -11.4, -9.2, EAVE - 0.85, EAVE + 1.15, 0.08, 0.12, skip="k")
        crest(m, -10.3, EAVE + 0.15, 0.14, 1.95)
        badge(m, 10.3, EAVE + 0.15, 0.12, 1.95)
    roof(m, ROOF)
    m.box(BLACK, RIDGE_X - 0.18, RIDGE_X + 0.18, RIDGE_Y - 0.04, RIDGE_Y + 0.12, Z0 + 7.4, Z1 - 7.4, skip="b")
    if not m.far:
        # The town's name in seats' colours on the slope that the river and the hill see, and on the other for the pitch.
        lean = math.atan2(RIDGE_Y - EAVE, EAVE_X[0] - RIDGE_X)
        with m.at((EAVE_X[0] + RIDGE_X) / 2, (EAVE + RIDGE_Y) / 2, MIDDLE, 90):
            from mathutils import Matrix

            with m.tilted(Matrix.Rotation(-(math.pi / 2 - lean), 4, "X")):
                m.box(AMBER, -13.5, 13.5, -1.9, 1.9, 0.03, 0.07, skip="k")
                m.text(BLACK, "WYVERNS", 2.4, 0, -1.15, 0.07, 0.03)
        for z in (Z0 + 8, MIDDLE, Z1 - 8):
            m.box("light-sign #fff1d6", -44.2, -43.9, EAVE + 1.4, EAVE + 1.46, z - 0.7, z + 0.7, skip="t")
    for z in (-26, -4, 18, 42):
        floodlight(m, -44.2, EAVE + (RIDGE_Y - EAVE) * 0.66, z, 6.2, 1, 1.2)
    # An open terrace carries on to the north.
    tier(m, FRONT, 0.1, 1, (Z0 - 57) / 2 - 0.4, -57 * -1 + Z0 - 0.8, 6, 0.62, 0.2, seated=False)
    m.box(BRICK, FRONT - 4.1, FRONT - 3.75, FOOT, 3.0, -57, Z0 - 0.2, skip="b")
    m.box(CONCRETE, FRONT, FRONT + 0.16, FOOT, 1.0, -57, Z0 - 0.2, skip="b")


def solid(m: Model) -> None:
    for z0, z1, rows in ((Z0, Z1, LOW_ROWS), (-57, Z0, 6)):
        m.box("solid", FRONT, FRONT + 0.16, FOOT, 1.0, z0, z1, skip="b")
        end = FRONT - rows * LOW_DEEP
        m.add("solid", [(FRONT, 0.2, z0), (FRONT, 0.2, z1), (end, 0.1 + rows * LOW_RISE, z1), (end, 0.1 + rows * LOW_RISE, z0)], [(3, 2, 1, 0)])
    m.box("solid", FRONT - 4.1, FRONT - 3.75, FOOT, 3.0, -57, Z0 - 0.2, skip="b")
    m.box("solid", BACK, -42.3, FOOT, SEAT_Y + 0.4, Z0, Z1, skip="b")
    end = SEAT_X - 0.2 - SEAT_ROWS * SEAT_DEEP
    m.add("solid", [(SEAT_X, SEAT_Y + 0.4, Z0), (SEAT_X, SEAT_Y + 0.4, Z1), (end, SEAT_Y + SEAT_ROWS * SEAT_RISE, Z1), (end, SEAT_Y + SEAT_ROWS * SEAT_RISE, Z0)], [(3, 2, 1, 0)])
    m.box("solid", BACK - 0.1, BACK + 0.2, FOOT, EAVE, Z0, Z1, skip="b")
    for z in (Z0, Z1 - 0.18):
        m.box("solid", BACK, -46, FOOT, EAVE, z, z + 0.18, skip="b")
    for z in (Z0 + 0.4, *(MIDDLE + s for s in spread(6, LONG)), Z1 - 0.4):
        m.box("solid", -39.55, -39.35, 0.4, EAVE, z - 0.1, z + 0.1, skip="bt")
    roof(m, "solid")


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=49)
