"""What stands in the windows of the clothes shops: dressed dummies, shoes on shelves and folded piles.

As in `parts.py`, x runs to the right, y up and z towards the viewer. Nothing here is drawn from far away.
"""

import math
from collections.abc import Sequence

from mathutils import Matrix
from parts import Model

SKIN = "painted-metal #d8d3c8"
CHROME = "painted-metal #8f9698"

# Radius and height of a dummy, from the hips to the neck.
TORSO = ((0.17, 0.9), (0.165, 0.98), (0.15, 1.1), (0.17, 1.22), (0.19, 1.34), (0.185, 1.42), (0.12, 1.485), (0.06, 1.5))


def dummy(m: Model, x: float, y: float, z: float, top: str | Sequence[str], legs: str, shoes: str, turn: float = 0, cap: str = "", trim: str = "", head: bool = True) -> None:
    """A shop dummy, 1.8 m tall. More than one colour for `top` makes hoops, from the hem up."""
    if m.far:
        return
    around = 14 if m.near else 7
    hoops = [top] if isinstance(top, str) else list(top)
    with m.at(x, y, z, turn):
        m.box(CHROME, -0.24, 0.24, 0, 0.02, -0.16, 0.16, skip="b")
        with m.tilted(Matrix.Diagonal((1, 1, 0.64, 1))):
            for i, (a, b) in enumerate(zip(TORSO, TORSO[1:])):
                m.turned(hoops[i % len(hoops)], [a, b], around)
            m.turned(trim or hoops[-1], [(0.075, 1.48), (0.066, 1.52)], around)
            m.turned(legs, [(0.155, 0.84), (0.168, 0.93)], around)
        if head:
            m.turned(SKIN, [(0.05, 1.5), (0.048, 1.57), (0.078, 1.62), (0.092, 1.7), (0.078, 1.79), (0, 1.83)], around)
        if cap:
            m.turned(cap, [(0.1, 1.71), (0.098, 1.78), (0.06, 1.835), (0, 1.845)], around)
            m.box(cap, -0.075, 0.075, 1.71, 1.722, 0.07, 0.19)
        for s in (-1, 1):
            sides = 8 if m.near else 5
            m.rod(hoops[-1], [(s * 0.17, 1.42, 0), (s * 0.235, 1.32, 0)], 0.062, sides)
            m.rod(hoops[0], [(s * 0.225, 1.35, 0), (s * 0.27, 1.13, -0.02), (s * 0.255, 0.92, 0.05)], 0.05, sides)
            m.rod(trim or hoops[0], [(s * 0.2555, 0.935, 0.045), (s * 0.254, 0.9, 0.055)], 0.053, sides)
            m.rod(SKIN, [(s * 0.254, 0.91, 0.05), (s * 0.25, 0.8, 0.07)], 0.032, sides)
            m.rod(legs, [(s * 0.085, 0.9, 0), (s * 0.095, 0.5, 0.01), (s * 0.1, 0.09, -0.01)], 0.078, sides)
            shoe(m, s * 0.105, 0.02, 0.04, shoes)


def shoe(m: Model, x: float, y: float, z: float, colour: str, sole: str = "painted-metal #e2e0d8", mark: str = "") -> None:
    """One shoe with its toe towards the viewer."""
    m.box(sole, x - 0.045, x + 0.045, y, y + 0.025, z - 0.13, z + 0.15, skip="b")
    outline = [(z - 0.125, 0.025), (z + 0.145, 0.025), (z + 0.13, 0.06), (z + 0.03, 0.105), (z - 0.03, 0.13), (z - 0.12, 0.125)]
    n = len(outline)
    points = [(x + s * 0.04, y + h, at) for s in (-1, 1) for at, h in outline]
    m.add(colour, points, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1)), *((i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n))])
    if mark and m.near:
        for s in (-1, 1):
            m.box(mark, *sorted((x + s * 0.04, x + s * 0.043)), y + 0.05, y + 0.075, z - 0.05, z + 0.05)


def shoe_wall(m: Model, x0: float, x1: float, y0: float, y1: float, z: float, colours: Sequence[str], shelf: str) -> None:
    """Shelves of single shoes, seen from the side."""
    if m.far:
        return
    rows, columns = max(1, int((y1 - y0) / 0.33)), max(1, int((x1 - x0) / 0.4))
    for row in range(rows):
        y = y0 + (y1 - y0) * row / rows
        m.box(shelf, x0, x1, y - 0.02, y, z, z + 0.16, skip="k")
        for k in range(columns):
            with m.at(x0 + (x1 - x0) * (k + 0.5) / columns, 0, z + 0.09, 90):
                pick = (row * 3 + k * 2 + row // 2) % len(colours)
                shoe(m, 0, y, 0, colours[pick], mark=colours[(pick + 1) % len(colours)])


def pile(m: Model, x: float, y: float, z: float, colours: Sequence[str]) -> None:
    """Folded jumpers."""
    if m.far:
        return
    for i, colour in enumerate(colours):
        m.box(colour, x - 0.16, x + 0.16, y + i * 0.055, y + i * 0.055 + 0.05, z - 0.13, z + 0.13, skip="b", chamfer=0.015)


def case(m: Model, x0: float, x1: float, y0: float, y1: float, back: float, front: float, wall: str, floor: str, frame: str, panes: int, lights: bool = True) -> None:
    """A window that one can see into: a lit box behind clear glass."""
    m.box(floor, x0, x1, y0 - 0.06, y0, back, front, skip="b")
    m.panel(wall, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], front=back)
    if m.far:
        return
    m.add(floor, [(x0, y1, back), (x1, y1, back), (x1, y1, front), (x0, y1, front)], [(0, 1, 2, 3)])
    for x, face in ((x0, (0, 1, 2, 3)), (x1, (3, 2, 1, 0))):
        m.add(wall, [(x, y0, front), (x, y0, back), (x, y1, back), (x, y1, front)], [face])
    m.add("glass-clear", [(x0, y0, front), (x1, y0, front), (x1, y1, front), (x0, y1, front)], [(0, 1, 2, 3)])
    for i in range(panes + 1):
        x = x0 + (x1 - x0) * i / panes
        m.box(frame, x - 0.03, x + 0.03, y0, y1, front - 0.03, front + 0.03, skip="tb")
    for y in (y0, y1):
        m.box(frame, x0, x1, y - 0.035, y + 0.035, front - 0.03, front + 0.035)
    if lights:
        count = max(1, math.ceil((x1 - x0) / 1.6))
        for i in range(count):
            x = x0 + (x1 - x0) * (i + 0.5) / count
            m.box("light-tube", x - 0.45, x + 0.45, y1 - 0.05, y1 - 0.02, front - 0.14, front - 0.08, skip="t")


def door(m: Model, x0: float, x1: float, y0: float, y1: float, z: float, frame: str, kind: str = "shop") -> None:
    """A pair of glass doors."""
    m.glass(kind, x0, x1, y0, y1, z, y0)
    if m.far:
        return
    middle = (x0 + x1) / 2
    for x, half in ((x0, 0.05), (middle, 0.035), (x1, 0.05)):
        m.box(frame, x - half, x + half, y0, y1, z - 0.02, z + 0.05, skip="kb")
    for y in (y0 + 0.05, y0 + 2.25, y1 - 0.04):
        if y < y1:
            m.box(frame, x0, x1, y - 0.045, y + 0.045, z - 0.02, z + 0.045, skip="k")
    for s in (-0.09, 0.09):
        m.box(CHROME, middle + s - 0.015, middle + s + 0.015, y0 + 0.8, y0 + 1.45, z + 0.06, z + 0.09)
