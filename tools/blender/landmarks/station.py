"""Newport station's terminals and the covered bridge between them (Grimshaw and Atkins, 2010).

The south terminal's middle is at x = z = 0. x runs along the railway to the east and z to the south.
y is the height in the game's world, because the two terminals stand on very different ground.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from parts import Model, build_levels  # noqa: E402

CLAD = "steel-cladding #aab1b4"
FIN = "painted-metal #c3c8c9"
FRAME = "painted-metal #4b5256"
CUSHION = "etfe"
NAVY = "painted-metal #27314f"
DARK = "painted-metal #2a2f33"
ROOF = "roofing-felt"
CONCRETE = "concrete-cast"
SIGN = "light-sign"

RADIUS = 9.0
NORTH = -54.0
"""The other terminal's place along z."""
SOUTH_FLOOR, NORTH_FLOOR = 7.5, 18.5
DECK = 17.8
"""Floor of the bridge, high enough for trains and their wires."""
WAY = RADIUS - 2.75


def drum(m: Model, floor: float, eaves: float, crown: float, z: float, facing: float, solid: bool) -> None:
    """A round terminal: glass at the foot, metal round its body and a dome of plastic cushions."""
    segments = 16 if m.far else 32 if not m.near else 64
    glazed = floor + 3.3
    with m.at(0, 0, z, facing):
        m.turned(CONCRETE, [(RADIUS + 0.5, floor - 6), (RADIUS + 0.5, floor + 0.08), (0, floor + 0.08)], segments // 2)
        dome = [(RADIUS, eaves), (RADIUS - 0.25, eaves + (crown - eaves) * 0.28), (RADIUS - 1.2, eaves + (crown - eaves) * 0.55), (RADIUS - 3.0, eaves + (crown - eaves) * 0.8), (RADIUS - 5.4, crown)]
        body = [(RADIUS + 0.05, glazed), (RADIUS + 0.22, glazed + 0.15), (RADIUS + 0.28, (glazed + eaves) / 2), (RADIUS + 0.12, eaves), (RADIUS, eaves + 0.12)]
        m.turned(CLAD, body, segments)
        if solid:
            m.turned(CLAD, [(RADIUS - 0.35, floor - 1), (RADIUS - 0.35, glazed + 0.05)], 24)
            m.turned(CUSHION, [*dome, (0, crown + 0.6)], 16)
            return
        # Doors and windows all round the foot, between steel posts.
        bays = 32
        inner = RADIUS - 0.35
        for i in range(bays):
            a = 360 * i / bays
            width = 2 * inner * math.tan(math.pi / bays)
            with m.at(0, 0, 0, a):
                m.glass("office", -width / 2, width / 2, floor + 0.08, glazed, inner, floor + 0.05)
                if not m.far:
                    m.box(FRAME, width / 2 - 0.06, width / 2 + 0.06, floor, glazed, inner - 0.02, inner + 0.12, skip="bt")
                if m.near:
                    m.box(FRAME, -width / 2, width / 2, floor + 2.25, floor + 2.33, inner - 0.02, inner + 0.06, skip="lr")
                    m.box(FRAME, -width / 2, width / 2, floor + 0.05, floor + 0.22, inner - 0.02, inner + 0.06, skip="lr")
        m.turned(DARK, [(inner, glazed - 0.02), (RADIUS + 0.05, glazed + 0.01)], segments)
        # The way in: a flat canopy with the name over it.
        if not m.far:
            m.box(FRAME, -3.2, 3.2, glazed - 0.32, glazed - 0.1, inner - 0.6, RADIUS + 2.4, chamfer=0.03)
            for x in (-2.9, 2.9):
                m.rod(FRAME, [(x, floor, RADIUS + 2.1), (x, glazed - 0.3, RADIUS + 2.1)], 0.07, 8, up=(0, 0, 1))
            m.text("painted-metal #1f2f63", "NEWPORT · CASNEWYDD", 0.42, 0, glazed + 0.02, RADIUS + 2.0, 0.07)
        if m.near:
            for i in range(120):
                a = math.tau * i / 120
                c, s = math.cos(a), math.sin(a)
                m.sweep(FIN, [((r + 0.05) * c, y, -(r + 0.05) * s) for r, y in body[1:4]], [(-0.025, -0.06), (0.025, -0.06), (0.025, 0.04), (-0.025, 0.04)], up=(c, 0, -s), caps=False)
        # Cushions swell between the ribs.
        ribs = 16
        if m.far:
            m.turned(CUSHION, dome, segments)
        else:
            across = 4 if m.near else 2
            fine = refined(dome, 3 if m.near else 1)
            count = ribs * across
            points, faces = [], []
            for row, (r, y) in enumerate(fine):
                for i in range(count):
                    a = math.tau * i / count
                    swell = 0.3 * math.sin(math.pi * (i % across) / across) * math.sin(math.pi * min(1, (row + 0.3) / len(fine)))
                    points.append(((r + swell * 0.7) * math.cos(a), y + swell, -(r + swell * 0.7) * math.sin(a)))
            for row in range(len(fine) - 1):
                for i in range(count):
                    j = (i + 1) % count
                    faces.append((row * count + i, row * count + j, (row + 1) * count + j, (row + 1) * count + i))
            m.add(CUSHION, points, faces)
            for i in range(ribs):
                a = math.tau * i / ribs
                c, s = math.cos(a), math.sin(a)
                m.rod(FRAME if m.near else FIN, [((r + 0.04) * c, y + 0.05, -(r + 0.04) * s) for r, y in dome], 0.09, 5 if m.near else 4, up=(-s, 0, -c))
        inner_ring = RADIUS - 5.4
        m.turned(FIN, [(inner_ring + 0.35, crown - 0.15), (inner_ring + 0.42, crown + 0.12), (inner_ring + 0.1, crown + 0.22)], segments // 2)
        m.turned(DARK, [(inner_ring + 0.05, crown + 0.1), (inner_ring + 0.05, crown + 0.5)], segments // 2)
        m.turned(CUSHION, [(inner_ring + 0.5, crown + 0.5), (inner_ring + 0.45, crown + 0.62), (inner_ring * 0.6, crown + 0.95), (0, crown + 1.05)], segments // 2)


def refined(profile, by: int):
    return [(a[0] + (b[0] - a[0]) * k / by, a[1] + (b[1] - a[1]) * k / by) for a, b in zip(profile, profile[1:]) for k in range(by)] + [profile[-1]]


def way(t: float) -> tuple[float, float, float]:
    """The middle of the bridge's floor. It leaves each drum along its rim, on opposite sides."""
    ease = t * t * (3 - 2 * t)
    return (WAY * (1 - 2 * ease), DECK + 1.6 * ease, 1.5 + (NORTH - 3.0) * t)


def tube(m: Model, solid: bool) -> None:
    """The covered bridge: ribbed metal on both sides and cushions on top."""
    steps = 10 if m.far else 20 if not m.near else 40
    path = [way(i / steps) for i in range(steps + 1)]
    shell = [(-2.55, -0.55), (2.55, -0.55), (2.85, 0.6), (2.7, 2.4), (1.75, 3.7), (0, 4.05), (-1.75, 3.7), (-2.7, 2.4), (-2.85, 0.6)]
    m.sweep(CLAD, path, shell)
    if solid:
        return
    m.sweep(CUSHION, path, [(-1.6, 3.72), (1.6, 3.72), (0.9, 4.22), (-0.9, 4.22)])
    if m.far:
        return
    for side in (-1, 1):
        # A strip of windows along each side.
        m.sweep(DARK, path, [(side * 2.76 - 0.1, 1.25), (side * 2.76 + 0.1, 1.25), (side * 2.72 + 0.1, 2.1), (side * 2.72 - 0.1, 2.1)])
        for up in (-0.5, 1.15, 2.2):
            m.sweep(FIN, path, [(side * 2.78 - 0.13, up - 0.05), (side * 2.78 + 0.13, up - 0.05), (side * 2.78 + 0.13, up + 0.05), (side * 2.78 - 0.13, up + 0.05)])
    ribs = 100 if m.near else 14
    for i in range(1, ribs):
        t = i / ribs
        a, b = way(t - 0.004), way(t + 0.004)
        m.sweep(FIN if m.near else FRAME, [a, b], [(x * 1.02, y + (0.04 if y > 3 else 0)) for x, y in shell[1:]] + [(-2.6, -0.5)], caps=False)


def pylon(m: Model, solid: bool) -> None:
    """Between the middle tracks, where the bridge has to rest."""
    x, y, z = way(0.52)
    m.turned(CONCRETE, [(1.0, 9.0), (0.8, y - 2.6), (1.5, y - 1.0), (2.3, y - 0.52)], 8 if m.far or solid else 20, x, z)


def wing(m: Model, z: float, floor: float, solid: bool) -> None:
    """A low block of offices beside each drum."""
    x0, x1, z0, z1, top = RADIUS - 1.2, RADIUS + 14, z - 5.6, z + 1.2, floor + 4.3
    m.box(CONCRETE, x0, x1, floor - 8, floor + 0.3, z0, z1, skip="bl")
    m.box(NAVY, x0, x1, floor + 0.3, top, z0, z1, skip="btl")
    m.box(FIN, x0, x1 + 0.7, top, top + 0.5, z0 - 0.7, z1 + 0.7, chamfer=0.06)
    if solid:
        return
    m.box(ROOF, x0 + 0.4, x1 + 0.3, top + 0.5, top + 0.52, z0 - 0.3, z1 + 0.3, skip="blrfk")
    for turn, zz in ((0, z1), (180, -z0)):
        for i in range(7):
            x = x0 + 2.2 + i * 1.78
            with m.at(0, 0, 0, turn):
                a = x if turn == 0 else -x - 1.4
                m.glass("office", a, a + 1.4, floor + 0.6, top - 0.7, zz + 0.03, floor + 0.3)
                if not m.far:
                    m.frame(FRAME, [(a, floor + 0.6), (a + 1.4, floor + 0.6), (a + 1.4, top - 0.7), (a, top - 0.7)], 0.07, zz, zz + 0.09)


def station(m: Model, solid: bool = False) -> None:
    drum(m, SOUTH_FLOOR, DECK + 1.1, DECK + 5.6, 0, 10, solid)
    drum(m, NORTH_FLOOR, NORTH_FLOOR + 5.2, NORTH_FLOOR + 8.6, NORTH, 190, solid)
    tube(m, solid)
    pylon(m, solid)
    wing(m, 0.5, SOUTH_FLOOR, solid)
    wing(m, NORTH + 2.2, NORTH_FLOOR, solid)


def build(_params: dict) -> None:
    build_levels(station, lambda m: station(m, solid=True), seed=29)
