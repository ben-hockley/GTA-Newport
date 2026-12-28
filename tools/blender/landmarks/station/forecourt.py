"""Small things in front of the station: its sign, shelters for taxis and buses, one for bicycles, and the lamps of the terminals. `params["kind"]` says which.

Each stands at the origin, on ground that may slope a little, and faces +z.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from line import CONCRETE, DARK, LANTERN, LIME, NAVY, SIGN, STEEL, YELLOW, Model, build_levels, math, words  # noqa: E402

GLASS = "glass-roof"


def ring(m: Model, slot: str, x: float, y: float, z: float, radius: float, thick: float, count: int) -> None:
    m.rod(slot, [(x + radius * math.cos(math.tau * i / count), y + radius * math.sin(math.tau * i / count), z) for i in range(count)], thick, 4, up=(0, 0, 1), closed=True)


def badge(m: Model, x: float, y: float, z: float, size: float) -> None:
    """The station's own mark: a round roof over two rails."""
    count = 12
    roof = [(x + size * math.cos(math.pi * i / count), y + size * math.sin(math.pi * i / count)) for i in range(count + 1)]
    inner = [(x + (px - x) * 0.62, y + (py - y) * 0.62) for px, py in reversed(roof)]
    m.panel(SIGN, [*roof, *inner], [], z + 0.015, z)
    for up in (-0.42, -0.8):
        m.box(SIGN, x - size, x + size, y + size * up - size * 0.1, y + size * up + size * 0.1, z, z + 0.015, skip="k")


def totem(m: Model, solid: bool) -> None:
    if solid:
        m.box("solid", -0.75, 0.75, -0.5, 5.4, -0.18, 0.18)
        return
    m.box(CONCRETE, -0.95, 0.95, -0.5, 0.14, -0.35, 0.35, skip="b")
    m.box(NAVY, -0.75, 0.75, 0.14, 5.4, -0.16, 0.16, skip="b", chamfer=0.03)
    m.box(LIME, -0.78, -0.62, 0.14, 5.43, -0.18, 0.18, skip="b")
    if m.far:
        return
    for turn in (0, 180):
        with m.at(0, 0, 0, turn):
            badge(m, 0.05, 4.62, 0.16, 0.42)
            words(m, SIGN, "Dinas Borthladd", 0.12, 0.05, 3.78, 0.16)
            words(m, SIGN, "Port City", 0.17, 0.05, 3.5, 0.16)
            m.box(SIGN, -0.5, 0.6, 3.34, 3.36, 0.16, 0.17, skip="k")
            for i, text in enumerate(("Trenau · Trains", "Tacsis · Taxis", "Bysiau · Buses", "Beiciau · Cycles", "Canol y ddinas", "City centre")):
                words(m, SIGN, text, 0.092, 0.05, 3.08 - i * 0.24, 0.16)


def shelter(m: Model, solid: bool, name: str) -> None:
    """A glass roof on two posts, a seat, and a sign on both sides."""
    posts = (-2.6, 2.6)
    if solid:
        for x in posts:
            m.box("solid", x - 0.08, x + 0.08, -0.5, 2.7, -0.68, -0.52)
        m.box("solid", -2.0, 2.0, 0, 0.5, -0.62, -0.25)
        m.box("solid", -2.6, 2.6, -0.4, 2.1, -0.74, -0.7)
        return
    for x in posts:
        m.box(DARK, x - 0.07, x + 0.07, -0.5, 2.62, -0.67, -0.53, skip="b")
        m.bar(DARK, (x, 2.5, -0.6), (x, 2.72, 1.0), 0.1)
    m.add(GLASS, [(-3.2, 2.6, -0.95), (-3.2, 2.86, 1.15), (3.2, 2.86, 1.15), (3.2, 2.6, -0.95)], [(0, 1, 2, 3), (3, 2, 1, 0)])
    m.box(DARK, -3.2, 3.2, 2.52, 2.62, -0.98, -0.9)
    m.box(YELLOW, -1.5, 1.5, 2.84, 3.36, 1.06, 1.18, chamfer=0.02)
    m.box("glass-clear", -2.6, 2.6, 0.25, 2.1, -0.73, -0.71, skip="lrtb")
    m.box("glass-clear", -2.6, 2.6, 0.25, 2.1, -0.71, -0.73, skip="lrtbf")
    m.box(LIME, -2.0, 2.0, 0.42, 0.48, -0.62, -0.25)
    m.box("light-tube", -2.2, 2.2, 2.56, 2.6, -0.2, -0.12)
    if m.far:
        return
    for x in (-1.6, 0, 1.6):
        m.box(DARK, x - 0.04, x + 0.04, -0.3, 0.42, -0.5, -0.36, skip="tb")
    for turn, z in ((0, 1.18), (180, -1.06)):
        with m.at(0, 0, 0, turn):
            words(m, NAVY, name, 0.24, 0, 2.99, z)


def bicycle(m: Model, x: float, z: float, colour: str) -> None:
    """Points along z, beside its stand."""
    with m.at(x, 0, z, 90):
        for wheel in (-0.52, 0.52):
            ring(m, DARK, wheel, 0.34, 0, 0.32, 0.022, 14 if m.near else 7)
        low, seat, head = (-0.08, 0.3, 0), (-0.22, 0.86, 0), (0.36, 0.84, 0)
        for a, b in ((low, seat), (seat, head), (low, head), (low, (-0.52, 0.34, 0)), (seat, (-0.52, 0.34, 0)), (head, (0.52, 0.34, 0))):
            m.bar(colour, a, b, 0.035, caps=False)
        m.box(DARK, -0.36, -0.1, 0.9, 0.95, -0.06, 0.06)
        m.bar(DARK, (0.34, 0.98, -0.27), (0.34, 0.98, 0.27), 0.03)
        m.bar(DARK, head, (0.34, 0.98, 0), 0.03)


def cycles(m: Model, solid: bool) -> None:
    """Ten stands below a curved roof, with some bicycles."""
    half = 4.6
    if solid:
        for i in range(10):
            x = -half + 0.5 + i * 0.95
            m.box("solid", x - 0.05, x + 0.3, -0.3, 0.9, -0.75, 0.75)
        m.box("solid", -half, half, -0.5, 2.1, -1.12, -1.06)
        for x in (-half, half):
            m.box("solid", x - 0.06, x + 0.06, -0.5, 2.2, -1.12, 0.2)
        return
    curve = [(-1.15, 0.35), (-1.15, 1.6), (-1.0, 2.05), (-0.65, 2.38), (-0.1, 2.52), (0.6, 2.52), (1.2, 2.42)]
    steps = len(curve) - 1
    points = [(x, y, z) for x in (-half, half) for z, y in curve]
    n = len(curve)
    faces = [(i, i + 1, n + i + 1, n + i) for i in range(steps)]
    m.add(GLASS, points, [*faces, *(f[::-1] for f in faces)])
    for x in (-half, 0, half):
        m.rod(DARK, [(x, -0.4, -1.18), *((x, y, z - 0.03) for z, y in curve)], 0.045, 6 if m.near else 4, up=(1, 0, 0))
        m.bar(DARK, (x, -0.4, 0.3), (x, 2.5, 0.3), 0.07)
    m.box(NAVY, -1.6, 1.6, 2.44, 2.78, 1.14, 1.2)
    if m.far:
        return
    words(m, SIGN, "Beiciau · Cycles", 0.17, 0, 2.53, 1.2)
    for i in range(10):
        x = -half + 0.5 + i * 0.95
        m.rod(STEEL, [(x, -0.3, -0.38), (x, 0.7, -0.38), (x, 0.8, -0.28), (x, 0.8, 0.28), (x, 0.7, 0.38), (x, -0.3, 0.38)], 0.025, 5 if m.near else 3, up=(1, 0, 0))
    for i, colour in ((0, "painted-metal #b3322a"), (1, "painted-metal #2f5f86"), (3, DARK), (4, LIME), (6, "painted-metal #c9ccca"), (9, "painted-metal #3a5f57")):
        bicycle(m, -half + 0.66 + i * 0.95, 0.03 * i - 0.1, colour)


def pendants(m: Model, solid: bool) -> None:
    """Lamps that hang in a terminal, on a ring below its dome. The origin is on the hall's floor."""
    high = 7.2
    if solid:
        m.box("solid", -0.1, 0.1, high, high + 0.2, -0.1, 0.1)
        return
    for i in range(6):
        a = math.tau * i / 6
        x, z = 3.6 * math.cos(a), 3.6 * math.sin(a)
        m.turned(LANTERN, [(0, high), (0.26, high + 0.08), (0.3, high + 0.26), (0.12, high + 0.42)], 10 if m.near else 6, x, z)
        if not m.far:
            m.box(DARK, x - 0.012, x + 0.012, high + 0.4, high + 1.8, z - 0.012, z + 0.012, skip="tb")
    if not m.far:
        path = [(3.6 * math.cos(math.tau * i / 24), high + 1.8, 3.6 * math.sin(math.tau * i / 24)) for i in range(24)]
        m.rod(STEEL, path, 0.05, 5, closed=True)


KINDS = {
    "totem": totem,
    "taxi": lambda m, solid: shelter(m, solid, "TACSIS · TAXIS"),
    "bus": lambda m, solid: shelter(m, solid, "BYSIAU · BUSES"),
    "cycles": cycles,
    "pendants": pendants,
}


def build(params: dict) -> None:
    kind = KINDS[params["kind"]]
    build_levels(lambda m: kind(m, False), lambda m: kind(m, True), seed=41)
