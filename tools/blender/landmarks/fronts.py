"""Windows, walls and roofs that the market and the hotel share."""

from collections.abc import Sequence
from dataclasses import dataclass

from parts import Model, Point, arch, rect


@dataclass
class Opening:
    """A window or door. x is its middle and y its sill."""

    x: float
    y: float
    width: float
    height: float
    glass: str = "office"
    floor: float | None = None
    rise: float = 0
    lights: int = 1
    """How many panes stand side by side, with stone or timber between them."""
    bar: float | None = 0.5
    """Share of the height at which a sash's rail lies."""
    head: str = "flat"
    """flat, hood, pediment or none"""

    def outline(self, steps: int = 6) -> list[Point]:
        if self.rise:
            return arch(self.x, self.y, self.width, self.height, self.rise, steps)
        half = self.width / 2
        return rect(self.x - half, self.x + half, self.y, self.y + self.height)


def front(m: Model, wall: str, dressing: str, paint: str, outline: Sequence[Point], openings: Sequence[Opening], deep: float = 0.24, surround: float = 0.16, rim: bool = False) -> None:
    """A flat wall whose face is at z = 0, with everything that sits in its openings."""
    if m.far:
        m.panel(wall, outline)
        for o in openings:
            if o.glass != "none":
                m.glass(o.glass, o.x - o.width / 2, o.x + o.width / 2, o.y, o.y + o.height - o.rise * 0.3, 0.03, o.floor)
        return
    steps = 6 if m.near else 3
    m.panel(wall, outline, [o.outline(steps) for o in openings], 0, -deep, reveal=dressing, inside="", rim=rim)
    for o in openings:
        window(m, dressing, paint, o, deep, surround, steps)


def window(m: Model, dressing: str, paint: str, o: Opening, deep: float, surround: float, steps: int) -> None:
    half, top = o.width / 2, o.y + o.height
    if surround:
        if m.near:
            m.frame(dressing, o.outline(steps), surround, -0.02, 0.05, sill=False)
        else:
            m.frame(dressing, o.outline(steps), surround, 0, 0.04, sill=False)
        m.box(dressing, o.x - half - surround, o.x + half + surround, o.y - 0.16, o.y, -0.05, 0.13, skip="k")
    if m.near and o.head != "none":
        reach = half + surround + 0.1
        if o.head == "hood":
            m.box(dressing, o.x - reach, o.x + reach, top + surround, top + surround + 0.13, -0.02, 0.2, skip="k")
        elif o.head == "pediment":
            base = top + surround
            m.box(dressing, o.x - reach, o.x + reach, base, base + 0.11, -0.02, 0.2, skip="k")
            m.panel(dressing, [(o.x - reach, base + 0.11), (o.x + reach, base + 0.11), (o.x, base + 0.11 + reach * 0.5)], [], 0.18, 0)
        elif o.head == "key":
            m.panel(dressing, [(o.x - 0.1, top - 0.06), (o.x + 0.1, top - 0.06), (o.x + 0.16, top + surround + 0.12), (o.x - 0.16, top + surround + 0.12)], [], 0.12, 0)
    if o.glass == "none":
        return
    # The arched top is covered by the pane, which reaches behind the wall.
    m.glass(o.glass, o.x - half, o.x + half, o.y, top, -deep + 0.03, o.floor)
    if not m.near:
        return
    z0, z1, w = -deep + 0.03, -deep + 0.1, 0.055
    if o.rise:
        m.frame(paint, [(x, y) for x, y in arch(o.x, o.y, o.width - 2 * w, o.height - w, o.rise - w / 2, steps)], w, z0, z1)
    else:
        m.box(paint, o.x - half, o.x - half + w, o.y, top, z0, z1, skip="klbt")
        m.box(paint, o.x + half - w, o.x + half, o.y, top, z0, z1, skip="krbt")
        m.box(paint, o.x - half, o.x + half, top - w, top, z0, z1, skip="klrt")
    m.box(paint, o.x - half, o.x + half, o.y, o.y + w * 1.4, z0, z1, skip="klrb")
    if o.bar is not None:
        at = o.y + o.height * o.bar
        m.box(paint, o.x - half, o.x + half, at - 0.03, at + 0.03, z0, z1 + 0.02, skip="klr")
    for i in range(1, o.lights):
        x = o.x - half + o.width * i / o.lights
        m.box(dressing, x - 0.07, x + 0.07, o.y, top - o.rise * 0.2, z0, 0.0, skip="kbt")


def quoins(m: Model, slot: str, x: float, y0: float, y1: float, side: int) -> None:
    """Corner stones, long and short in turn. `side` is 1 where the wall lies to the right of x."""
    if not m.near:
        if not m.far:
            m.box(slot, *sorted((x, x + side * 0.42)), y0, y1, 0, 0.05, skip="k")
        return
    count = max(1, round((y1 - y0) / 0.62))
    step = (y1 - y0) / count
    for i in range(count):
        m.box(slot, *sorted((x - side * 0.05, x + side * (0.58 if i % 2 else 0.36))), y0 + i * step + 0.02, y0 + (i + 1) * step - 0.02, -0.05, 0.06, skip="k")


def chimney(m: Model, brick: str, stone: str, x: float, z: float, y0: float, y1: float, width: float, depth: float, pots: int) -> None:
    w, d = width / 2, depth / 2
    m.box(brick, x - w, x + w, y0, y1, z - d, z + d, skip="b")
    if m.far:
        return
    m.box(stone, x - w - 0.09, x + w + 0.09, y1 - 0.42, y1 - 0.24, z - d - 0.09, z + d + 0.09)
    m.box(stone, x - w - 0.14, x + w + 0.14, y1, y1 + 0.14, z - d - 0.14, z + d + 0.14)
    for i in range(pots):
        px = x - w + width * (i + 0.5) / pots
        m.turned("clay-roof", [(0.13, y1 + 0.14), (0.1, y1 + 0.6), (0.13, y1 + 0.62), (0.13, y1 + 0.7), (0.07, y1 + 0.7), (0.07, y1 + 0.4)], 8 if m.near else 5, px, z)
