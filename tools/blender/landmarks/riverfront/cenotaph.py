"""Newport's war memorial on Clarence Place (Cyril Bates and Colin Jones, 1923): a tall slab of pale stone on a stepped foot.

The front looks towards +z. y 0 is the ground.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from mathutils import Matrix  # noqa: E402

from common import Model, build_levels, math  # noqa: E402

STONE = "bath-stone #b9b3a2"
PALE = "bath-stone #c5bfae"
GRANITE = "concrete-cast #83817c"
CUT = "painted-metal #4f4b42"
WREATH = "painted-metal #3f5738"
POPPY = "painted-metal #a8231d"
PAVE = "paving-granite"
FOOT = -1.0

SHAFT = [(3.0, 2.0, 1.55), (8.9, 1.72, 1.32)]
"""Height, half its width and half its depth."""


def block(m: Model, slot: str, w: float, d: float, y0: float, y1: float, w1: float | None = None, d1: float | None = None) -> None:
    w1, d1 = w if w1 is None else w1, d if d1 is None else d1
    m.prism(slot, [(-w, -d), (w, -d), (w, d), (-w, d)], y0, y1, taper=[(-w1, -d1), (w1, -d1), (w1, d1), (-w1, d1)])


def wreath(m: Model, x: float, y: float, z: float, size: float, slot: str) -> None:
    count = 14 if m.near else 7
    m.rod(slot, [(x + size * math.cos(math.tau * i / count), y + size * math.sin(math.tau * i / count), z) for i in range(count)], size * 0.24, 6 if m.near else 4, up=(0, 0, 1), closed=True)


def shape(m: Model) -> None:
    for i in range(3):
        block(m, GRANITE, 4.6 - i * 0.55, 4.0 - i * 0.55, FOOT if i == 0 else i * 0.17 - 0.02, 0.17 * (i + 1))
    block(m, GRANITE, 2.75, 2.25, 0.5, 1.35)
    block(m, STONE, 2.45, 1.95, 1.35, 2.45, 2.4, 1.9)
    block(m, PALE, 2.6, 2.1, 2.45, 2.62)
    block(m, STONE, 2.45, 1.95, 2.62, 3.0, 2.05, 1.6)
    (y0, w0, d0), (y1, w1, d1) = SHAFT
    block(m, STONE, w0, d0, y0, y1, w1, d1)
    if not m.far:
        # A panel stands forward on each side.
        block(m, PALE, w0 * 0.66, d0 + 0.13, y0, y1 - 0.25, w1 * 0.66, d1 + 0.13)
        block(m, PALE, w0 + 0.13, d0 * 0.62, y0, y1 - 0.25, w1 + 0.13, d1 * 0.62)
    # The cornice, and three steps up to the top.
    for w, d, a, b in ((2.0, 1.6, 8.9, 9.12), (2.2, 1.8, 9.12, 9.42), (1.75, 1.35, 9.42, 9.95), (1.45, 1.05, 9.95, 10.45), (1.1, 0.72, 10.45, 11.0)):
        block(m, PALE if b < 9.5 else STONE, w, d, a, b)
    if m.far:
        return
    for turn, d_low, d_high in ((0, d0, d1), (180, d0, d1)):
        with m.at(0, 0, 0, turn):
            for words, y, size in (("1914 - 1918", 7.05, 0.3), ("1939 - 1945", 6.45, 0.3), ("THEIR", 5.6, 0.29), ("MEMORY", 5.1, 0.29), ("ENDURETH", 4.6, 0.29), ("FOR EVER", 4.1, 0.29)):
                z = d_low + (d_high - d_low) * (y - y0) / (y1 - y0) + 0.14
                m.text(CUT, words, size, 0, y, z - 0.015, 0.02)
            wreath(m, 0, 8.05, d_high + 0.24, 0.36, STONE)
            for i, x in enumerate((-1.6, -0.55, 0.55, 1.6)):
                with m.tilted(Matrix.Translation((x, 0.92, 2.42 + 0.1)) @ Matrix.Rotation(-0.25, 4, "X")):
                    wreath(m, 0, 0, 0, 0.3, POPPY if i != 2 else WREATH)


def solid(m: Model) -> None:
    for i in range(3):
        block(m, "solid", 4.6 - i * 0.55, 4.0 - i * 0.55, FOOT if i == 0 else i * 0.17 - 0.02, 0.17 * (i + 1))
    block(m, "solid", 2.75, 2.25, 0.5, 1.35)
    block(m, "solid", 2.45, 1.95, 1.35, 3.0)
    block(m, "solid", 2.05, 1.6, 3.0, 10.4, 1.7, 1.3)


def build(_params: dict) -> None:
    build_levels(shape, solid, seed=47)
