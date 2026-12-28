"""What the landmarks of Tredegar Park share: the shapes of Maindee's, and the stonework of the 1670s."""

import sys
from collections.abc import Sequence
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent / "maindee"))
sys.path.insert(0, str(Path(__file__).parent.parent))

from fronts import chimney, quoins  # noqa: E402
from shared import IRON, Model, Opening, Point, build_levels, cornice, front, hipped, light, math, pierced, rect, side, spread  # noqa: E402
from street import balustrade, segment, shopfront  # noqa: E402

BRICK = "red-brick-old #8a604a"
STONE = "bath-stone #b7a684"
SLATE = "slate-roof"
CREAM = "painted-metal #cfc8b4"
LEAD = "painted-metal #596168"
GOLD = "painted-metal #b08a35"


def urn(m: Model, slot: str, x: float, y: float, z: float, size: float = 1.0) -> None:
    """A gadrooned urn with a lid."""
    if m.far:
        m.box(slot, x - 0.2 * size, x + 0.2 * size, y, y + size, z - 0.2 * size, z + 0.2 * size, skip="b")
        return
    shape = [(0.24, 0), (0.24, 0.08), (0.08, 0.16), (0.09, 0.24), (0.27, 0.46), (0.31, 0.62), (0.24, 0.68), (0.26, 0.74), (0.12, 0.9), (0.05, 0.94), (0.08, 1.02), (0, 1.1)]
    m.turned(slot, [(r * size, y + h * size) for r, h in shape], 12 if m.near else 6, x, z)


def twisted(m: Model, slot: str, x: float, y0: float, y1: float, z: float, radius: float) -> None:
    """A Salomonic column: a shaft that winds round its own axis like barley sugar, on a base and under a leafy head."""
    high = y1 - y0
    m.box(slot, x - radius * 1.5, x + radius * 1.5, y0, y0 + 0.16, z - radius * 1.5, z + radius * 1.5, skip="b")
    if m.far:
        m.box(slot, x - radius, x + radius, y0, y1, z - radius, z + radius, skip="tb")
        return
    steps = 40 if m.near else 14
    turns = 4.5
    path = []
    for i in range(steps + 1):
        t = i / steps
        a = math.tau * turns * t
        path.append((x + math.cos(a) * radius * 0.34, y0 + 0.14 + (high - 0.55) * t, z + math.sin(a) * radius * 0.34))
    m.rod(slot, path, radius * 0.82, 8 if m.near else 5, up=(0, 0, 1))
    m.turned(slot, [(radius * 0.8, y1 - 0.45), (radius * 1.05, y1 - 0.3), (radius * 1.5, y1 - 0.08), (radius * 1.5, y1)], 10 if m.near else 6, x, z)


def broken_pediment(m: Model, slot: str, x: float, y: float, width: float, rise: float, z: float, out: float) -> None:
    """Two curved horns with a gap between them, and a shield in it."""
    half = width / 2
    m.box(slot, x - half, x + half, y, y + 0.11, z - 0.05, z + out, skip="k")
    if m.far:
        return
    steps = 5 if m.near else 2
    for s in (-1, 1):
        for i in range(steps):
            # The horn starts flat at its outer end and rises towards the middle.
            a, b = i / steps, (i + 1) / steps
            xa, xb = x + s * half * (1 - 0.62 * a), x + s * half * (1 - 0.62 * b)
            ya, yb = y + 0.11 + rise * math.sin(a * math.pi / 2), y + 0.11 + rise * math.sin(b * math.pi / 2)
            m.bar(slot, (xa, ya, z + out / 2), (xb, yb, z + out / 2), out, 0.13)
    if m.near:
        m.loft(slot, [[(x - 0.1, y + 0.12), (x + 0.1, y + 0.12), (x + 0.19, y + 0.34), (x + 0.19, y + rise + 0.2), (x - 0.19, y + rise + 0.2), (x - 0.19, y + 0.34)]] * 2, [z, z + out * 0.8])


def solid_box(m: Model, x0: float, x1: float, y0: float, y1: float, z0: float, z1: float) -> None:
    m.box("solid", x0, x1, y0, y1, z0, z1, skip="b")


__all__ = [
    "BRICK", "CREAM", "GOLD", "IRON", "LEAD", "SLATE", "STONE", "Model", "Opening", "Point", "Sequence", "balustrade", "broken_pediment", "build_levels", "chimney", "cornice",
    "front", "hipped", "light", "math", "pierced", "quoins", "rect", "segment", "shopfront", "side", "solid_box", "spread", "twisted", "urn",
]
