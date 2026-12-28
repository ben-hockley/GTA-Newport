"""A subway for people on foot, under a road at Old Green.

z runs along it from one end to the other, x lies across it and y is the height in the game's world. The
terrain has a trench here (`underpasses` in data/terrain/terrain.json), which everything below lines and covers.
"""

import bisect
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from parts import Model, build_levels, rect  # noqa: E402
from stair_solid import solid_steps  # noqa: E402

WALL = "render #c9c3b0"
BAND = "painted-metal #27508c"
CONCRETE = "concrete-cast #9a978d"
COPING = "concrete-cast #b2afa5"
FLOOR = "paving-slabs"
RAIL = "painted-metal #8f9496"
SIGN = "light-sign"
BOARD = "painted-metal #1d4a38"
TUBE = "light-tube"

HALF = 1.7
THICK = 0.3
OUTER = 4.4
"""As far as the trench in the terrain reaches on each side."""
GUARD = 1.0


def at(profile, s: float) -> float:
    k = min(max(bisect.bisect_right([p[0] for p in profile], s), 1), len(profile) - 1)
    (a, ya), (b, yb) = profile[k - 1], profile[k]
    return ya + (yb - ya) * min(1, max(0, (s - a) / (b - a)))


def strip(m: Model, slot: str, x0: float, x1: float, rows, skip: str = "") -> None:
    """A band along the way. `rows` are (z, bottom, top). `skip` as for `box`."""
    points = [p for z, low, high in rows for p in ((x0, low, z), (x1, low, z), (x1, high, z), (x0, high, z))]
    faces = []
    for k in range(len(rows) - 1):
        a, b = k * 4, k * 4 + 4
        for name, i, j in (("b", 0, 1), ("r", 1, 2), ("t", 2, 3), ("l", 3, 0)):
            if name not in skip:
                faces.append((a + i, a + j, b + j, b + i))
    if "k" not in skip:
        faces.append((3, 2, 1, 0))
    if "f" not in skip:
        n = len(points) - 4
        faces.append((n, n + 1, n + 2, n + 3))
    m.add(slot, points, faces)


def underpass(m: Model, p: dict, solid: bool = False) -> None:
    floor, ground = p["floor"], p["ground"]
    start, end = floor[0][0], floor[-1][0]
    roof0, roof1 = p["roof"]
    soffit = p["soffit"]
    stations = sorted({start, end, roof0, roof1, *(s for s, _ in floor), *(float(s) for s in range(math.ceil(start), math.floor(end) + 1, 2))})
    span = lambda a, b: [s for s in stations if a <= s <= b]  # noqa: E731
    stairs = p.get("stairs")

    # The floor. Its ends reach a little way over the ground.
    strip(m, FLOOR, -HALF - THICK, HALF + THICK, [(s, at(floor, s) - 0.3, at(floor, s)) for s in stations if not stairs or s >= stairs[1]], skip="b")
    for s, away, land in ((start, -1, p["ends"][0]), (end, 1, p["ends"][1])):
        y, on = at(floor, s), s + away * 2
        xs = (-OUTER, -HALF - THICK, HALF + THICK, OUTER)
        sides = [at(ground["left"], s) + 0.03, at(ground["right"], s) + 0.03]
        beyond = [at(ground["left"], on) - 0.05, at(ground["right"], on) - 0.05]
        rows = [[(sides[0], s), (y, s), (y, s), (sides[1], s)], [(beyond[0], on), (land - 0.03, on), (land - 0.03, on), (beyond[1], on)]]
        rows.append([(h - 0.5, z + away * 0.05) for h, z in rows[1]])
        points = [(x, h, z) for row in rows for x, (h, z) in zip(xs, row)]
        faces = [(r * 4 + i, r * 4 + i + 1, r * 4 + i + 5, r * 4 + i + 4) for r in range(2) for i in range(3)]
        m.add(FLOOR, points, [f[::-1] if away > 0 else f for f in faces])
    if stairs:
        s0, s1 = stairs
        count = round((at(floor, s0) - at(floor, s1)) / 0.168)
        if solid:
            solid_steps(m, (0, at(floor, s1), s1), (0, at(floor, s0), s0), count, (HALF + THICK, 0), sunk=True)
        for i in range(0 if solid else count if not m.far else 6):
            n = count if not m.far else 6
            z0, z1 = s0 + (s1 - s0) * i / n, s0 + (s1 - s0) * (i + 1) / n
            top = at(floor, s0) - (at(floor, s0) - at(floor, s1)) * (i + 1) / n
            m.box(CONCRETE, -HALF, HALF, at(floor, s1) - 0.4, top, z0, z1, skip="blrk")
            if m.near:
                m.box(COPING, -HALF, HALF, top - 0.03, top + 0.004, z1 - 0.06, z1 + 0.01, skip="blrk")

    for side in (-1, 1):
        outer = ground["left" if side < 0 else "right"]

        # Beside the wall the ground comes down, or up, to meet the ends of the floor.
        def edge(s: float) -> float:
            near = min((s - start, at(floor, start)), (end - s, at(floor, end)))
            return near[1] + (at(outer, s) - near[1]) * min(1, near[0] / 5)

        x0, x1 = sorted((side * HALF, side * (HALF + THICK)))
        # Walls: up to a guard beside the ramps, and up to the roof under the road.
        for a, b in ((start, roof0), (roof1, end)):
            strip(m, WALL, x0, x1, [(s, at(floor, s) - 0.4, edge(s)) for s in span(a, b)], skip="bt")
            strip(m, CONCRETE, x0, x1, [(s, edge(s), edge(s) + GUARD) for s in span(a, b)], skip="b")
            if not solid:
                strip(m, COPING, x0 - 0.05, x1 + 0.05, [(s, edge(s) + GUARD, edge(s) + GUARD + 0.1) for s in span(a, b)])
            # Paving over the edge of the trench, down into the ground at its outer side.
            places = span(a, b)
            n = len(places)
            points = [(side * x, y(s), s) for x, y in ((HALF + THICK, lambda s: edge(s) + 0.03), (OUTER, lambda s: at(outer, s) + 0.05), (OUTER + 0.1, lambda s: at(outer, s) - 0.5)) for s in places]
            faces = [(r * n + i, r * n + i + 1, (r + 1) * n + i + 1, (r + 1) * n + i) for r in range(2) for i in range(n - 1)]
            faces += [(0, n, 2 * n), (n - 1, 2 * n - 1, 3 * n - 1)]
            m.add(FLOOR, points, [f if (side > 0) == (k < len(faces) - 1) else f[::-1] for k, f in enumerate(faces)])
        strip(m, WALL, x0, x1, [(s, at(floor, s) - 0.4, soffit) for s in span(roof0, roof1)], skip="btfk")
        if solid:
            continue
        # A band of blue along the wall, and a rail to hold.
        reach = span(roof0, roof1)
        for low, high, slot in ((0.0, 0.16, CONCRETE), (2.12, 2.24, BAND)) if not m.far else ():
            strip(m, slot, *sorted((side * HALF, side * (HALF - 0.012))), [(s, at(floor, s) + low, at(floor, s) + high) for s in reach], skip="b" + ("r" if side > 0 else "l"))
        for a, b in ((start, roof0), (roof1, end)):
            if m.far:
                break
            x = side * (HALF - 0.09)
            line = [(x, at(floor, s) + 0.95, s) for s in span(a + 0.4, b)]
            m.rod(RAIL, line, 0.024, 6 if m.near else 3)
            if m.near:
                for i in range(int((b - a) / 1.8)):
                    s = a + 0.7 + i * 1.8
                    y = at(floor, s) + 0.95
                    m.rod(RAIL, [(x, y - 0.02, s), (x, y - 0.09, s), (side * HALF, y - 0.11, s)], 0.012, 4, up=(0, 0, 1))

    # The roof carries the road. Outside the road's own edges it is paved.
    low, high = roof0, roof1
    m.box(CONCRETE, -HALF - THICK, HALF + THICK, soffit, p["road"], low, high, skip="")
    middle = lambda s: min(at(ground["left"], s), at(ground["right"], s)) - 0.02  # noqa: E731
    for a, b in p["paved"]:
        rows = [(a, p["road"] - 0.05, middle(a)), (b, p["road"] - 0.05, middle(b))]
        strip(m, FLOOR, -OUTER, OUTER, rows, skip="b")
    # A wall over each mouth, with a name.
    for s, away, words in ((roof0, -1, p["signs"][0]), (roof1, 1, p["signs"][1])):
        top = max(at(ground["left"], s), at(ground["right"], s)) + GUARD
        z0, z1 = sorted((s, s + away * 0.3))
        m.box(CONCRETE, -HALF - THICK, HALF + THICK, soffit, top, z0, z1)
        if solid:
            continue
        m.box(COPING, -HALF - THICK - 0.05, HALF + THICK + 0.05, top, top + 0.1, z0 - 0.05, z1 + 0.05)
        if m.far:
            continue
        with m.at(0, 0, s + away * 0.3, 0 if away > 0 else 180):
            y = soffit + 0.22
            m.box(BOARD, -1.45, 1.45, y, y + 0.62, 0, 0.03, skip="k")
            if m.near:
                m.text("light-board", words[0], 0.22, 0, y + 0.335, 0.03, 0.02)
                m.text("light-board", words[1], 0.17, 0, y + 0.09, 0.03, 0.02)
    if solid:
        return
    count = max(2, round((high - low) / 4.2))
    for i in range(count):
        z = low + (high - low) * (i + 0.5) / count
        m.box("painted-metal #3b3f42", -0.16, 0.16, soffit - 0.07, soffit, z - 0.45, z + 0.45, skip="t")
        m.box(TUBE, -0.1, 0.1, soffit - 0.11, soffit - 0.07, z - 0.38, z + 0.38, skip="t")

    if "mural" in p:
        s0, s1 = p["mural"]
        y0 = at(floor, (s0 + s1) / 2) + 0.2
        y1 = y0 + (s1 - s0) / 9
        mid = (s0 + s1) / 2
        with m.at(HALF - 0.02, 0, 0, -90):
            # Seen from the way, z runs to the right. The picture holds its two halves one above
            # the other, and its v runs downwards.
            for a, b, v0, v1 in ((s0, mid, 0.5, 0.0), (mid, s1, 1.0, 0.5)):
                m.add("mural", [(a, y0, 0), (b, y0, 0), (b, y1, 0), (a, y1, 0)], [(0, 1, 2, 3)], [[(0, v0), (1, v0), (1, v1), (0, v1)]])
            if not m.far:
                m.frame(COPING, rect(s0, s1, y0, y1), 0.07, -0.01, 0.035)
                if m.near:
                    m.box(BOARD, s1 + 0.25, s1 + 0.7, y0 + 0.75, y0 + 1.15, 0, 0.02, skip="k")
                    for i, line in enumerate(("Y SIARTWYR", "THE CHARTISTS", "1839")):
                        m.text(SIGN, line, 0.045, s1 + 0.475, y0 + 1.04 - i * 0.1, 0.02, 0.004)


def build(params: dict) -> None:
    build_levels(lambda m: underpass(m, params), lambda m: underpass(m, params, solid=True), seed=32)
