"""What the landmarks of Stow Hill share. As in `parts.py`, x runs to the right, y up and z towards the viewer."""

import sys
from collections.abc import Sequence
from pathlib import Path

HERE = Path(__file__).parent
sys.path[:0] = [str(HERE.parent), str(HERE.parent / "riverfront")]

from common import Model, Opening, Point, Point3, arch, balustrade, build_levels, cornice, front, grid, light, math, pierced, rect, segment, side, slab, spread  # noqa: E402
from street import finial, pointed, rounded  # noqa: E402

FELT = "roofing-felt"
DARK = "painted-metal #1f2224"


def gable_roof(m: Model, slot: str, x0: float, x1: float, z0: float, z1: float, eaves: float, ridge: float, over: float = 0.3, wall: str | None = None, along: str = "x", thick: float = 0.18) -> None:
    """A pitched roof whose ridge runs along x or z. With `wall` it fills the gables below."""
    if along == "z":
        with m.at((x0 + x1) / 2, 0, (z0 + z1) / 2, 90):
            half, deep = (z1 - z0) / 2, (x1 - x0) / 2
            gable_roof(m, slot, -half, half, -deep, deep, eaves, ridge, over, wall, "x", thick)
        return
    mid, half = (z0 + z1) / 2, (z1 - z0) / 2
    drop = (ridge - eaves) * over / half
    for s in (-1, 1):
        foot, top = mid + s * (half + over), mid
        a, b = (x0 - over, x1 + over) if s > 0 else (x1 + over, x0 - over)
        m.add(slot, [(a, eaves - drop + thick, foot), (b, eaves - drop + thick, foot), (b, ridge + thick, top), (a, ridge + thick, top)], [(0, 1, 2, 3)])
        if not m.far:
            # The underside of the eaves, and the edges.
            m.add(slot, [(a, eaves - drop, foot), (b, eaves - drop, foot), (b, eaves - drop + thick, foot), (a, eaves - drop + thick, foot)], [(0, 1, 2, 3)])
            m.add(slot, [(b, eaves - drop, foot), (a, eaves - drop, foot), (a, eaves, mid + s * half), (b, eaves, mid + s * half)], [(0, 1, 2, 3)])
    for x, s in ((x0, -1), (x1, 1)):
        if wall:
            face = [(x, eaves, mid + half), (x, eaves, mid - half), (x, ridge, mid)]
            m.add(wall, face if s > 0 else face[::-1], [(0, 1, 2)])
        if not m.far:
            o = x + s * over
            for t in (-1, 1):
                edge = [(o, eaves - drop, mid + t * (half + over)), (o, eaves - drop + thick, mid + t * (half + over)), (o, ridge + thick, mid), (o, ridge, mid)]
                m.add(slot, edge if t * s < 0 else edge[::-1], [(0, 1, 2, 3)])


def hip_roof(m: Model, slot: str, x0: float, x1: float, z0: float, z1: float, eaves: float, ridge: float, over: float = 0.6, thick: float = 0.2, under: str | None = None) -> None:
    """A roof that slopes on all four sides, with eaves that stand out."""
    a, b, c, d = x0 - over, x1 + over, z0 - over, z1 + over
    reach = min(b - a, d - c) / 2
    if b - a >= d - c:
        top = [(a + reach, (c + d) / 2), (b - reach, (c + d) / 2)]
        faces = [((a, d), (b, d), top[1], top[0]), ((b, c), (a, c), top[0], top[1]), ((b, d), (b, c), top[1]), ((a, c), (a, d), top[0])]
    else:
        top = [((a + b) / 2, c + reach), ((a + b) / 2, d - reach)]
        faces = [((b, d), (b, c), top[0], top[1]), ((a, c), (a, d), top[1], top[0]), ((a, d), (b, d), top[1]), ((b, c), (a, c), top[0])]
    for face in faces:
        m.add(slot, [(x, ridge if (x, z) in top else eaves + thick, z) for x, z in face], [tuple(range(len(face)))])
    m.box(under or slot, a, b, eaves, eaves + thick, c, d, skip="t")


def buttress(m: Model, wall: str, cap: str, foot: float, stages: Sequence[tuple[float, float]], width: float = 0.9) -> None:
    """Stands on the wall at z = 0. `stages` are (top, how far it stands out), from the lowest."""
    y = foot
    for top, out in stages:
        m.box(wall, -width / 2, width / 2, y, top, -0.2, out, skip="kbt" if m.far else "kb")
        if not m.far:
            m.add(cap, [(-width / 2 - 0.04, top, out + 0.05), (width / 2 + 0.04, top, out + 0.05), (width / 2 + 0.04, top + out * 0.6, 0), (-width / 2 - 0.04, top + out * 0.6, 0)], [(0, 1, 2, 3)])
        y = top


def battlements(m: Model, wall: str, cap: str, width: float, y: float, high: float = 0.9, count: int = 5, thick: float = 0.45) -> None:
    """Along a wall whose face is at z = 0, centred on x."""
    if m.far:
        m.box(wall, -width / 2, width / 2, y, y + high * 0.6, -thick, 0)
        return
    step = width / (2 * count - 1)
    for i in range(count):
        x = -width / 2 + 2 * i * step
        m.box(wall, x, x + step, y, y + high, -thick, 0, skip="b")
        m.box(cap, x - 0.04, x + step + 0.04, y + high, y + high + 0.12, -thick - 0.04, 0.05)
    for i in range(count - 1):
        x = -width / 2 + (2 * i + 1) * step
        m.box(cap, x, x + step, y, y + 0.1, -thick, 0.04, skip="b")


def bench(m: Model, slot: str, x: float, y: float, z: float, turn: float = 0, width: float = 2.2) -> None:
    """One of the park's long red seats. It looks towards +z."""
    if m.far:
        return
    with m.at(x, y, z, turn):
        h = width / 2
        for i in range(4 if m.near else 1):
            m.box(slot, -h, h, 0.42, 0.46, -0.05 + i * 0.12, 0.05 + i * 0.12 if m.near else 0.4)
        for i in range(3 if m.near else 1):
            m.box(slot, -h, h, 0.56 + i * 0.14, 0.66 + i * 0.14 if m.near else 0.94, -0.16 - i * 0.04, -0.12 - i * 0.04)
        for s in (-h + 0.25, h - 0.25):
            m.box(DARK, s - 0.03, s + 0.03, 0, 0.42, -0.08, 0.38, skip="b")
            m.box(DARK, s - 0.03, s + 0.03, 0.42, 0.95, -0.26, -0.16)


__all__ = [
    "DARK", "FELT", "Model", "Opening", "Point", "Point3", "arch", "balustrade", "battlements", "bench", "build_levels", "buttress", "cornice", "finial",
    "front", "gable_roof", "grid", "hip_roof", "light", "math", "pierced", "pointed", "rect", "rounded", "segment", "side", "slab", "spread",
]
