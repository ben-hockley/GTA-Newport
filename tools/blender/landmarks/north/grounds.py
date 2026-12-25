"""What stands in the grounds of Celtic Manor: the lookout over the city, and the stone with the name at the gate.

`params["what"]` is "lookout" or "gate". The front of both is at +z.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
sys.path.insert(0, str(Path(__file__).parent.parent))

from resort import balustrade  # noqa: E402
from mathutils import Matrix  # noqa: E402
from parts import Model, build_levels, rect  # noqa: E402

STONE = "rubble-stone #857c6d"
CAP = "bath-stone #c4baa0"
SLATE = "slate-roof #353b42"
STEEL = "painted-metal #3c4f45"
BRASS = "painted-metal #a98b4c"
LETTER = "painted-metal #d9d4c3"
PAVING = "paving-slabs"
SIGN = "light-sign"

RADIUS = 8.0
DEEP = 5.0
SIDES = 7


def rim() -> list[tuple[float, float]]:
    """The curved front of the lookout, from left to right."""
    return [(-RADIUS * math.cos(math.pi * i / SIDES), RADIUS * math.sin(math.pi * i / SIDES)) for i in range(SIDES + 1)]


def lookout(m: Model) -> None:
    plan = [(-RADIUS, -DEEP), *rim(), (RADIUS, -DEEP)]
    m.prism(STONE, plan, -6, 0.0, top=False)
    m.prism(PAVING, plan, -0.2, 0.1)
    for (ax, az), (bx, bz) in zip(rim(), rim()[1:]):
        length = math.hypot(bx - ax, bz - az)
        with m.at((ax + bx) / 2, 0, (az + bz) / 2, -math.degrees(math.atan2(bz - az, bx - ax))):
            balustrade(m, -length / 2, length / 2, 0.08, -0.35)
    if m.far:
        return
    # A slate table that names what one sees.
    m.turned(STONE, [(0.85, 0.0), (0.85, 0.85)], 16 if m.near else 9, 0, 3.4)
    m.turned(CAP, [(1.0, 0.85), (1.0, 0.95), (0, 0.95)], 16 if m.near else 9, 0, 3.4)
    m.turned(SLATE, [(0.88, 0.955), (0.88, 0.97), (0, 0.97)], 16 if m.near else 9, 0, 3.4)
    if m.near:
        # Each name lies along the line to its place, to be read from behind the table.
        flat = Matrix.Rotation(-math.pi / 2, 4, "X")
        for angle, words in ((52, "MÔR HAFREN"), (27, "Y BONT GLUDO"), (-9, "CASNEWYDD"), (-31, "TWMBARLWM"), (-53, "CAERLLION")):
            a = math.radians(angle)
            m.bar(BRASS, (0.12 * math.sin(a), 0.975, 2.85 + 0.12 * math.cos(a)), (0.88 * math.sin(a), 0.975, 2.85 + 0.88 * math.cos(a)), 0.014, 0.01)
            with m.at(0, 0.972, 2.85, 180 + angle), m.tilted(flat):
                m.text(BRASS, words, 0.042, 0, 0.93, 0, 0.004)
    # Two telescopes that take coins.
    for x in (-4.1, 4.1):
        with m.at(x, 0.1, 4.9, 20 if x < 0 else -20):
            sides = 10 if m.near else 6
            m.turned(STEEL, [(0.22, 0), (0.2, 0.06), (0.06, 0.12), (0.05, 1.2), (0.11, 1.25), (0.11, 1.32)], sides)
            m.box(STEEL, -0.13, 0.13, 1.32, 1.58, -0.2, 0.22, chamfer=0.03)
            for dx in (-0.07, 0.07):
                m.rod(STEEL, [(dx, 1.48, 0.2), (dx, 1.45, 0.52)], 0.055, sides)
                m.rod(BRASS, [(dx, 1.45, 0.52), (dx, 1.447, 0.55)], 0.06, sides)
            m.box(BRASS, -0.05, 0.05, 1.36, 1.44, -0.215, -0.2, skip="f")


def gate(m: Model) -> None:
    """A low bent wall with the name of the hill on it, between two piers."""
    count = 6 if not m.far else 2
    half, bend = 4.6, 1.1
    def front(x: float) -> float:
        return -bend * (x / half) ** 2

    for i in range(count):
        a, b = -half + 2 * half * i / count, -half + 2 * half * (i + 1) / count
        plan = [(a, front(a)), (b, front(b)), (b, front(b) - 0.55), (a, front(a) - 0.55)]
        m.prism(STONE, plan, -1.0, 1.55, top=False)
        cap = [(a, front(a) + 0.08), (b, front(b) + 0.08), (b, front(b) - 0.63), (a, front(a) - 0.63)]
        m.prism(CAP, cap, 1.55, 1.7)
    for s in (-1, 1):
        x, z = s * (half + 0.45), front(half) - 0.28
        m.box(STONE, x - 0.5, x + 0.5, -1.0, 2.15, z - 0.5, z + 0.5, skip="b")
        m.box(CAP, x - 0.6, x + 0.6, 2.15, 2.32, z - 0.6, z + 0.6)
        m.turned(CAP, [(0.2, 2.32), (0.34, 2.55), (0.24, 2.85), (0, 2.98)], 10 if m.near else 5, x, z)
    m.panel(SLATE, rect(-3.0, 3.0, 0.28, 1.36), [], 0.06, -0.6, rim=True)
    m.text(LETTER, "CELTIC MANOR", 0.44, 0, 0.72, 0.06, 0.03)
    if not m.far:
        m.text(LETTER, "CROESO I GYMRU · WELCOME TO WALES", 0.15, 0, 0.42, 0.06, 0.02)


def solid_lookout(m: Model) -> None:
    m.prism("solid", [(-RADIUS, -DEEP), *rim(), (RADIUS, -DEEP)], -6, 0.1)
    for (ax, az), (bx, bz) in zip(rim(), rim()[1:]):
        length = math.hypot(bx - ax, bz - az)
        with m.at((ax + bx) / 2, 0, (az + bz) / 2, -math.degrees(math.atan2(bz - az, bx - ax))):
            m.box("solid", -length / 2 - 0.2, length / 2 + 0.2, -0.5, 1.15, -0.65, -0.05)
    m.box("solid", -0.8, 0.8, 0, 0.95, 2.6, 4.2, skip="b")
    for x in (-4.1, 4.1):
        m.box("solid", x - 0.15, x + 0.15, 0, 1.6, 4.75, 5.05, skip="b")


def solid_gate(m: Model) -> None:
    m.box("solid", -4.6, 4.6, -1, 1.7, -1.2, 0.05, skip="b")
    for s in (-1, 1):
        x = s * 5.05
        m.box("solid", x - 0.55, x + 0.55, -1, 2.4, -1.9, -0.85, skip="b")


def build(params: dict) -> None:
    shapes = {"lookout": (lookout, solid_lookout), "gate": (gate, solid_gate)}
    build_levels(*shapes[params["what"]], seed=5)
