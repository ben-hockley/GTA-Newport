"""Sir Charles Morgan of Tredegar in his chair, after the bronze by John Evan Thomas (1850), on its granite pedestal.

y 0 is the paving, and he looks towards +z.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from figures import joint, person  # noqa: E402
from mathutils import Matrix  # noqa: E402
from parts import Model, build_levels  # noqa: E402

BRONZE = "painted-metal #48695f"
"""Green with age."""
GRANITE = "dressed-stone"
CUT = "painted-metal #1c1e1e"
FOOT = 3.35
SCALE = 1.55


def pedestal(m: Model) -> None:
    skip = dict(skip="b", chamfer=0 if m.far else 0.025)
    for i, size in enumerate((1.95, 1.6, 1.27)):
        m.box(GRANITE, -size, size, -1.3 if i == 0 else i * 0.26, (i + 1) * 0.26, -size - 0.1, size + 0.1, **skip)
    m.box(GRANITE, -1.0, 1.0, 0.78, 1.35, -1.1, 1.1, **skip)
    m.box(GRANITE, -0.9, 0.9, 1.35, 1.45, -1.0, 1.0, **skip)
    m.box(GRANITE, -0.8, 0.8, 1.45, 2.95, -0.9, 0.9, **skip)
    m.box(GRANITE, -0.9, 0.9, 2.95, 3.05, -1.0, 1.0, **skip)
    m.box(GRANITE, -1.02, 1.02, 3.05, 3.25, -1.12, 1.12, skip="", chamfer=0 if m.far else 0.04)
    m.box(BRONZE, -0.85, 0.85, 3.25, FOOT, -0.98, 0.98, skip="b")
    if not m.near:
        return
    for i, (words, size) in enumerate((("SIR CHARLES MORGAN", 0.098), ("OF TREADAGAIN", 0.1), ("BARONET", 0.085), ("1760 TO 1846", 0.085))):
        m.text(CUT, words, size * 1.15, 0, 2.62 - i * 0.23, 0.9, 0.02)


def chair(m: Model) -> None:
    """A deep armchair with rolled arms and a cloak thrown over its back."""
    m.box(BRONZE, -0.36, 0.36, 0.3, 0.46, -0.36, 0.3, chamfer=0 if m.far else 0.04)
    m.box(BRONZE, -0.36, 0.36, 0.04, 0.32, -0.34, 0.22, skip="tb")
    back = [(-0.4, 0.4), (0.4, 0.4), (0.4, 1.02), (0.28, 1.14), (0, 1.19), (-0.28, 1.14), (-0.4, 1.02)]
    with m.tilted(Matrix.Translation((0, 0, -0.28)) @ Matrix.Rotation(math.radians(-7), 4, "X")):
        m.panel(BRONZE, back, [], 0.0, -0.1)
        if not m.far:
            m.rod(BRONZE, [(x * 1.02, y, -0.05) for x, y in back[2:]], 0.055, 8 if m.near else 4, up=(0, 0, 1))
            # Folds of the cloak behind.
            for i in range(7):
                x = -0.33 + i * 0.11
                m.rod(BRONZE, [(x, 1.12, -0.1), (x * 1.08, 0.7, -0.17), (x * 1.2, 0.08, -0.16)], 0.07, 6 if m.near else 4, up=(0, 0, 1))
    for side in (-1, 1):
        m.box(BRONZE, *sorted((side * 0.36, side * 0.44)), 0.04, 0.6, -0.32, 0.18, skip="b")
        m.rod(BRONZE, [(side * 0.42, 0.62, -0.3), (side * 0.42, 0.62, 0.2)], 0.05, 10 if m.near else 5)
        if m.near:
            m.rod(BRONZE, [(side * 0.42, 0.62, 0.19), (side * 0.42, 0.62, 0.23)], 0.07, 12)
            for z in (-0.26, 0.16):
                m.turned(BRONZE, [(0.05, 0), (0.07, 0.06), (0.04, 0.12)], 8, side * 0.36, z)


def statue(m: Model) -> None:
    pedestal(m)
    with m.tilted(Matrix.Translation((0, FOOT, 0.15)) @ Matrix.Scale(SCALE, 4)):
        hips = joint("morgan", "Hips")
        # The seat is where his weight is.
        with m.at(0, hips[1] - 0.57, -hips[2] + 0.1):
            chair(m)
        with m.at(0, 0, 0, 180):
            person(m, BRONZE, "morgan")
        x, y, z = joint("morgan", "RightHandMiddle1")
        m.rod(BRONZE, [(-x, y + 0.03, -z - 0.16), (-x, y + 0.0, -z + 0.2)], 0.032, 8 if m.near else 4)


def solid(m: Model) -> None:
    for i, size in enumerate((1.95, 1.6, 1.27)):
        m.box("solid", -size, size, -1.3 if i == 0 else i * 0.26, (i + 1) * 0.26, -size - 0.1, size + 0.1, skip="b")
    m.box("solid", -1, 1, 0.78, 3.25, -1.1, 1.1, skip="b")
    m.box("solid", -0.6, 0.6, 3.25, 5.2, -0.7, 0.8, skip="b")


def build(_params: dict) -> None:
    build_levels(statue, solid, seed=1850)
