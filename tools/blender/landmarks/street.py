"""Shopfronts, pointed windows, roofs and dormers for the old streets of the centre.

As in `fronts.py`, a front looks towards +z and its wall stands at z = 0.
"""

import math
from collections.abc import Callable, Sequence

from parts import Model, Point, arch, rect, scaled

FootOf = Callable[[float], float]


def level(_x: float) -> float:
    return 0.0


def shopfront(
    m: Model,
    x0: float,
    x1: float,
    top: float,
    paint: str,
    trim: str,
    name: str = "",
    letters: str = "light-sign",
    foot: FootOf = level,
    fascia: float = 0.8,
    door: float | None = None,
    dark: str = "painted-metal #22262a",
    out: float = 0.0,
) -> None:
    """A shop between two pilasters, under a fascia that ends at `top`.

    `foot` gives the height of the pavement, which may slope. `door` is the middle of a door, as a share of the width.
    """
    low = min(foot(x0), foot(x1))
    head = top - fascia
    pier = 0.3
    a, b = x0 + pier, x1 - pier
    m.box(paint, x0, x1, head, top, -0.35, out + 0.1, skip="k" if m.far else "kt")
    if m.far:
        m.glass("shop", a, b, low + 0.5, head, out - 0.02, low)
        m.box(paint, x0, x1, low - 0.5, low + 0.5, -0.3, out, skip="kb")
        return
    for x in (x0, b):
        base = min(foot(x), foot(x + pier))
        m.box(paint, x, x + pier, base - 0.5, head, -0.3, out + 0.12, skip="kbt")
        if m.near:
            m.box(trim, x + 0.06, x + pier - 0.06, base + 0.55, head - 0.25, out + 0.11, out + 0.145, skip="k")
            m.box(paint, x - 0.02, x + pier + 0.02, base - 0.5, base + 0.35, out, out + 0.17, skip="kb")
            # A scrolled bracket at each end of the fascia.
            m.box(trim, x + 0.02, x + pier - 0.02, head - 0.1, top - 0.06, out + 0.08, out + 0.3, skip="k", chamfer=0.07)
    m.box(trim, x0 - 0.04, x1 + 0.04, top - 0.02, top + 0.12, -0.05, out + 0.36, skip="k", chamfer=0.04)
    if m.near:
        m.box(trim, a, b, head - 0.03, head + 0.05, out, out + 0.16, skip="klr")
    width = b - a
    gap = None
    if door is not None:
        at = a + width * door
        gap = (max(a, at - 0.55), min(b, at + 0.55))
    spans = [(a, b)] if gap is None else [(a, gap[0]), (gap[1], b)]
    for s0, s1 in spans:
        if s1 - s0 < 0.3:
            continue
        ground = max(foot(s0), foot(s1))
        sill = ground + 0.5
        m.box(paint, s0, s1, min(foot(s0), foot(s1)) - 0.5, sill, -0.3, out + 0.02, skip="klrb")
        m.glass("shop", s0, s1, sill, head, out - 0.14, ground)
        panes = max(1, round((s1 - s0) / 1.35))
        for i in range(panes + 1):
            x = min(s1 - 0.03, max(s0 + 0.03, s0 + (s1 - s0) * i / panes))
            m.box(paint, x - 0.03, x + 0.03, sill, head, out - 0.16, out - 0.04, skip="kbt")
        if m.near:
            m.box(paint, s0, s1, sill, sill + 0.07, out - 0.16, out + 0.05, skip="klr")
            m.box(paint, s0, s1, head - 0.55, head - 0.49, out - 0.16, out - 0.05, skip="klr")
    if gap is not None:
        # The door stands back from the glass.
        ground = foot((gap[0] + gap[1]) / 2)
        m.box(paint, gap[0], gap[1], ground, head, out - 0.75, out - 0.6, skip="kb")
        m.glass("shop", gap[0] + 0.16, gap[1] - 0.16, ground + 0.45, min(head - 0.2, ground + 2.3), out - 0.585, ground)
        for x, side in ((gap[0], "l"), (gap[1], "r")):
            m.box(paint, x - 0.02, x + 0.02, ground, head, out - 0.7, out - 0.05, skip="kbt")
        if m.near:
            m.box(trim, gap[1] - 0.3, gap[1] - 0.26, ground + 0.95, ground + 1.35, out - 0.58, out - 0.53, skip="k")
    if name:
        # Letters are about 0.78 as wide as they are high, spaces included.
        size = min(0.42, fascia * 0.5, (width - 0.3) / (len(name) * 0.86))
        m.text(letters, name, size, (x0 + x1) / 2, head + (fascia - size) / 2 + 0.02, out + 0.1, 0.03)
    elif m.near:
        m.box(dark, a + 0.2, b - 0.2, head + 0.16, top - 0.16, out + 0.09, out + 0.115, skip="k")


def light(m: Model, kind: str, hole: Sequence[Point], frame: str, deep: float = 0.2, floor: float | None = None, bars: Sequence[float] = (), rails: Sequence[float] = ()) -> None:
    """What stands in an opening: a pane, its frame, and bars at shares of its width and height."""
    xs, ys = [p[0] for p in hole], [p[1] for p in hole]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    if m.far:
        m.glass(kind, x0, x1, y0, y0 + (y1 - y0) * 0.93, 0.03, floor)
        return
    z = -deep + 0.02
    m.glass(kind, x0, x1, y0, y1, z, floor)
    if not m.near:
        return
    if len(hole) == 4:
        m.frame(frame, scaled(hole, 1 - 0.1 / (x1 - x0), 1 - 0.1 / (y1 - y0)), 0.05, z, z + 0.07)
    else:
        m.frame(frame, scaled(hole, 1 - 0.1 / (x1 - x0), 1 - 0.1 / (y1 - y0)), 0.06, z, z + 0.07)
    for share in bars:
        x = x0 + (x1 - x0) * share
        m.box(frame, x - 0.022, x + 0.022, y0, y1 - (0 if len(hole) == 4 else (y1 - y0) * 0.06), z, z + 0.06, skip="kbt")
    for share in rails:
        y = y0 + (y1 - y0) * share
        m.box(frame, x0, x1, y - 0.025, y + 0.025, z, z + 0.075, skip="klr")


def pierced(m: Model, wall: str, reveal: str, outline: Sequence[Point], holes: Sequence[Sequence[Point]], deep: float = 0.24, rim: bool = False) -> None:
    """A wall with openings of any shape. Far away it is whole, and `light` stands in front of it."""
    if m.far:
        m.panel(wall, outline)
    else:
        m.panel(wall, outline, holes, 0, -deep, reveal=reveal, inside="", rim=rim)


def pointed(m: Model, x: float, y: float, width: float, height: float) -> list[Point]:
    return arch(x, y, width, height, width * 0.82, 6 if m.near else 3, pointed=True)


def rounded(m: Model, x: float, y: float, width: float, height: float) -> list[Point]:
    return arch(x, y, width, height, width / 2, 6 if m.near else 3)


def mansard(m: Model, slot: str, lead: str, x0: float, x1: float, back: float, y0: float, y1: float, lean: float = 1.3, ends: bool = False) -> None:
    """A steep front slope with a flat top behind it. With `ends` it slopes at the sides too."""
    side = lean if ends else 0
    foot = [(x0, 0.1), (x1, 0.1), (x1, back), (x0, back)]
    m.prism(slot, foot, y0, y1, taper=[(x0 + side, -lean), (x1 - side, -lean), (x1 - side, back + 0.3), (x0 + side, back + 0.3)], top=False)
    m.box(lead, x0 + side - 0.05, x1 - side + 0.05, y1 - 0.06, y1 + 0.1, back + 0.2, -lean + 0.1, skip="b")


def dentils(m: Model, slot: str, x0: float, x1: float, y: float, out: float, step: float = 0.42, size: float = 0.16) -> None:
    if not m.near:
        return
    count = max(1, round((x1 - x0) / step))
    for i in range(count):
        x = x0 + (x1 - x0) * (i + 0.5) / count
        m.box(slot, x - size / 2, x + size / 2, y - size, y, 0, out, skip="kt")


def cornice(m: Model, slot: str, x0: float, x1: float, y: float, high: float, out: float, teeth: bool = True) -> None:
    """A moulding whose top is at y + high, in two steps."""
    m.box(slot, x0, x1, y + high * 0.45, y + high, -0.1, out, skip="k")
    if not m.far:
        m.box(slot, x0, x1, y, y + high * 0.45, -0.1, out * 0.55, skip="k")
    if teeth:
        dentils(m, slot, x0, x1, y, out * 0.42)


def balustrade(m: Model, slot: str, x0: float, x1: float, y: float, z: float, high: float = 0.85, piers: Sequence[float] = ()) -> None:
    m.box(slot, x0, x1, y, y + 0.14, z - 0.14, z + 0.14, skip="b")
    m.box(slot, x0, x1, y + high - 0.14, y + high, z - 0.16, z + 0.16)
    if m.near:
        count = max(1, round((x1 - x0) / 0.27))
        for i in range(count):
            x = x0 + (x1 - x0) * (i + 0.5) / count
            m.turned(slot, [(0.05, y + 0.14), (0.085, y + 0.3), (0.04, y + 0.52), (0.06, y + high - 0.14)], 5, x, z)
    elif not m.far:
        m.box(slot, x0, x1, y + 0.1, y + high - 0.1, z - 0.03, z + 0.03, skip="btlr")
    else:
        m.box(slot, x0, x1, y, y + high, z - 0.1, z + 0.1, skip="blr")
    for x in piers:
        m.box(slot, x - 0.28, x + 0.28, y, y + high + 0.08, z - 0.2, z + 0.2, skip="b")


def shell(m: Model, wall: str, x0: float, x1: float, back: float, y0: float, y1: float, sides: str = "lr") -> None:
    """The plain walls at the sides and the rear. `sides` leaves out those that touch a neighbour."""
    skip = "fbt" + "".join(side for side in "lr" if side not in sides)
    m.box(wall, x0, x1, y0, y1, back, -0.05, skip=skip)


def ground_wall(m: Model, slot: str, x0: float, x1: float, foot: FootOf, top: float) -> None:
    """Fills the foot of a front that stands on a slope."""
    m.add(slot, [(x0, foot(x0) - 0.6, 0), (x1, foot(x1) - 0.6, 0), (x1, top, 0), (x0, top, 0)], [(0, 1, 2, 3)])


def segment(x: float, y: float, width: float, rise: float, steps: int = 10) -> list[Point]:
    """The top of a flat arch from its right end to its left. The outline of a curved pediment."""
    radius = (width * width / 4 + rise * rise) / (2 * rise)
    reach = math.asin(min(1, width / 2 / radius))
    return [(x + radius * math.sin(reach * (1 - 2 * i / steps)), y + rise - radius + radius * math.cos(reach * (1 - 2 * i / steps))) for i in range(steps + 1)]


def finial(m: Model, slot: str, x: float, y: float, z: float, size: float = 1.0) -> None:
    if not m.far:
        m.turned(slot, [(0.1 * size, y), (0.05 * size, y + 0.18 * size), (0.13 * size, y + 0.32 * size), (0.04 * size, y + 0.5 * size), (0, y + 0.95 * size)], 8 if m.near else 5, x, z)


__all__ = ["arch", "balustrade", "cornice", "dentils", "finial", "ground_wall", "level", "light", "mansard", "pierced", "pointed", "rect", "rounded", "segment", "shell", "shopfront"]
