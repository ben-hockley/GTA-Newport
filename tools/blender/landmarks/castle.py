"""Newport Castle: the ruined river front with its three towers. Sizes are in docs/reference/centre.md.

The front looks at +z, towards the river, so the south tower is on the left. y 0 is the level of the
green behind it. The foot goes far down, because the bank falls away in front.
"""

import math
import sys
from pathlib import Path

from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))

from parts import Model, Point, arch, build_levels, grown, rect  # noqa: E402

STONE = "rubble-stone #6f5c54"
FOOT = "rubble-stone #857c6d"
PALE = "bath-stone-weathered #958c78"
CORE = "rubble-stone #5d5049"
MOSS = "grass-rough"

FOUNDATION = -9.0
TIDE = -0.6

# Along the front, in metres from its middle.
SOUTH, CENTRE, NORTH = -22.5, 1.2, 22.5
TOWER = 9.0
CENTRAL = 11.0


def ragged(m: Model, x0: float, x1: float, height, step: float = 0.9, rough: float = 0.35) -> list[Point]:
    """The broken top of a wall, from right to left. `height` is a number or a function of x."""
    at = height if callable(height) else lambda _: height
    if m.far:
        step, rough = step * 4, rough * 0.5
    elif not m.near:
        step *= 2
    count = max(1, round((x1 - x0) / step))
    points: list[Point] = []
    for i in range(count, 0, -1):
        # Stones break off in steps, so most tops are level with an upright side.
        right, left = x0 + (x1 - x0) * i / count, x0 + (x1 - x0) * (i - 1) / count
        y = at((left + right) / 2) + m.random.uniform(-rough, rough)
        points += [(right, y), (left + (0.02 if i > 1 else 0), y + m.random.uniform(-0.06, 0.06))]
    return points


def crown(m: Model, top: list[Point], front: float, back: float) -> None:
    """Loose stones and grass along a broken top."""
    if m.far:
        return
    for (xr, yr), (xl, yl) in zip(top[::2], top[1::2]):
        y = min(yr, yl)
        if m.random.random() < 0.55:
            tuft(m, (xl + xr) / 2, y, (front + back) / 2, (xr - xl) * 0.62, abs(front - back) * 0.5)
        elif m.near:
            for _ in range(2):
                x, z = m.random.uniform(xl, xr), m.random.uniform(min(front, back) + 0.2, max(front, back) - 0.2)
                a, b, c = (m.random.uniform(0.1, 0.24) for _ in range(3))
                m.box(CORE, x - a, x + a, y - 0.05, y + b, z - c, z + c, skip="b", chamfer=0.03)


def tuft(m: Model, x: float, y: float, z: float, rx: float, rz: float) -> None:
    sides = 8 if m.near else 6
    rise = m.random.uniform(0.1, 0.26)
    ring = [(math.cos(math.tau * i / sides) * m.random.uniform(0.75, 1.05), math.sin(math.tau * i / sides) * m.random.uniform(0.75, 1.05)) for i in range(sides)]
    points = [(x + c * rx, y - 0.08, z - s * rz) for c, s in ring] + [(x + c * rx * 0.6, y + rise * m.random.uniform(0.6, 1), z - s * rz * 0.6) for c, s in ring] + [(x, y + rise, z)]
    faces = [(i, (i + 1) % sides, (i + 1) % sides + sides, i + sides) for i in range(sides)]
    faces += [(i + sides, (i + 1) % sides + sides, 2 * sides) for i in range(sides)]
    m.add(MOSS, points, faces)


def bands(m: Model, x0: float, x1: float, y0: float, y1: float, holes, z: float, amount: float = 0.35) -> None:
    """Pale courses and stones that stand a little out of the wall, clear of its openings."""
    if not m.near:
        return
    y = y0
    while y < y1 - 0.3:
        x = x0
        pale = m.random.random() < 0.3
        while x < x1 - 0.2:
            length = m.random.uniform(0.35, 0.95)
            end = min(x + length, x1)
            high = m.random.uniform(0.16, 0.26)
            clear = all(end < min(p[0] for p in hole) - 0.3 or x > max(p[0] for p in hole) + 0.3 or y > max(p[1] for p in hole) + 0.3 or y + high < min(p[1] for p in hole) - 0.3 for hole in holes)
            if clear and m.random.random() < (amount * 1.7 if pale else amount * 0.42):
                m.box(PALE if pale or m.random.random() < 0.12 else STONE, x + 0.015, end - 0.015, y, y + high, z - 0.05, z + m.random.uniform(0.02, 0.055), skip="k")
            x = end
        y += m.random.uniform(0.3, 0.55)


def quoins(m: Model, x: float, z: float, y0: float, y1: float, turn: float, angle: float = 90) -> None:
    """Pale corner stones. The corner is at (x, z) and its left face looks along `turn`."""
    if m.far:
        return
    y, k = y0, 0
    # Half the turn between the two faces, to fit the stones round the corner.
    bend = math.radians(angle)
    while y < y1 - 0.2:
        high = m.random.uniform(0.3, 0.42) if m.near else 1.2
        a, b = (0.62, 0.34) if k % 2 else (0.34, 0.62)
        if not m.near:
            a = b = 0.48
        if m.near and m.random.random() < 0.08:
            y, k = y + high, k + 1
            continue
        out = m.random.uniform(0.025, 0.05)
        first, second = Vector((-1, 0)), Vector((math.cos(bend), -math.sin(bend)))
        n1, n2 = Vector((0, 1)), Vector((math.sin(bend), math.cos(bend)))
        tip = (n1 + n2) / (1 + n1.dot(n2)) * out
        plan = [first * a + n1 * out, tip, second * b + n2 * out, second * b - n2 * 0.1, -tip * 3, first * a - n1 * 0.1]
        with m.at(x, 0, z, turn):
            m.prism(PALE, [(p.x, p.y) for p in plan], y + 0.012, y + high - 0.012, bottom=m.near)
        y, k = y + high, k + 1


def window(m: Model, hole, front: float, width: float = 0.2, lights: int = 1) -> None:
    """Pale dressed stone round an opening, and tracery if it has two lights."""
    if m.far:
        return
    m.frame(PALE, hole, width, front - 0.25, front + 0.05)
    xs, ys = [p[0] for p in hole], [p[1] for p in hole]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    m.box(PALE, x0 - width - 0.12, x1 + width + 0.12, y0 - 0.2, y0, front - 0.3, front + 0.12, skip="k", chamfer=0.03)
    if lights == 2 and m.near:
        mid, head = (x0 + x1) / 2, y1 - (x1 - x0) * 0.62
        # A mullion that has lost its lower half, and two small arches that lean on it.
        m.box(PALE, mid - 0.06, mid + 0.06, head - 0.5, head + 0.12, front - 0.42, front - 0.28)
        for side in (-1, 1):
            centre = mid + side * (x1 - x0) / 4
            r = (x1 - x0) / 4 - 0.02
            m.sweep(PALE, [(centre + r * math.cos(math.pi * i / 8), head + r * 1.15 * math.sin(math.pi * i / 8), front - 0.35) for i in range(9)], [(-0.06, -0.05), (0.06, -0.05), (0.06, 0.05), (-0.06, 0.05)], up=(0, 0, 1))


def octagon(size: float) -> list[Point]:
    """Corners as (x, z), clockwise from the front's left. Half of `size` is from the middle to a face."""
    a, b = size / 2, size / 2 * math.tan(math.pi / 8)
    return [(-b, a), (b, a), (a, b), (a, -b), (b, -a), (-b, -a), (-a, -b), (-a, b)]


def corner_tower(m: Model, x: float, height, openings: dict[int, list], seed: int, solid: bool = False) -> None:
    """Square below and eight-sided above, with a pyramid spur on each river corner."""
    half = TOWER / 2
    thick = 1.35
    side = TOWER * math.tan(math.pi / 8)
    shoulder = 0.3
    z = -half + 1.2
    with m.at(x, 0, z):
        # The foot, which leans a little.
        lean = 0.25
        low, high = rect(-half - lean, half + lean, -half - lean, half + lean), rect(-half, half, -half, half)
        m.prism(FOOT, low, FOUNDATION, TIDE, top=False, taper=high)
        m.prism(STONE, high, TIDE, shoulder, top=not solid)
        if solid:
            m.prism(STONE, high, shoulder - 0.01, shoulder)
        for k in range(8):
            # Face 0 looks at the river, and the others follow to the right.
            turn = 45 * k
            holes = openings.get(k, [])
            tops = ragged(m, -side / 2, side / 2, lambda u, k=k: height(k, u), 0.8, 0.22)
            tops[0], tops[-1] = (side / 2, tops[0][1]), (-side / 2, tops[-1][1])
            outline = [(-side / 2, shoulder), (side / 2, shoulder), *tops]
            shrink = 1 - 2 * thick * math.tan(math.pi / 8) / side
            with m.at(0, 0, 0, turn):
                m.panel(STONE, outline, [hole for hole, _ in holes], half, half - thick, reveal=PALE if m.near else STONE, inside=CORE, edge=lambda p: (p[0] * shrink, p[1]), splay=1.0)
                if solid:
                    continue
                for hole, lights in holes:
                    window(m, hole, half, 0.17, lights)
                bands(m, -side / 2 + 0.7, side / 2 - 0.7, shoulder + 0.2, min(p[1] for p in tops) - 0.3, [hole for hole, _ in holes], half)
                crown(m, tops, half, half - thick)
                quoins(m, side / 2, half, shoulder + (2.6 if k in (0, 1, 6, 7) else 0), min(tops[0][1], height((k + 1) % 8, -side / 2)) - 0.5, 0, 45)
        # The spurs stand on the square's corners and lean back against the slanted faces.
        for sx in (-1, 1):
            for sz, rise in ((1, 4.6), (-1, 2.4)):
                cut = half - side / 2
                corner = [(sx * half, sz * half), (sx * (half - cut), sz * half), (sx * half, sz * (half - cut))]
                tip = (sx * (half - cut / 2), sz * (half - cut / 2))
                m.prism(STONE, corner, shoulder, shoulder + rise, top=False, taper=[tip] * 3)
                if sz > 0 and not solid and not m.far:
                    # Pale stones up its three edges, and here and there on its faces.
                    count = 11 if m.near else 4
                    for x0, z0 in corner:
                        for i in range(count):
                            if m.near and m.random.random() < 0.15:
                                continue
                            t, u = i / count, (i + 0.92) / count
                            a = Vector((x0 + (tip[0] - x0) * t, shoulder + rise * t, z0 + (tip[1] - z0) * t))
                            b = Vector((x0 + (tip[0] - x0) * u, shoulder + rise * u, z0 + (tip[1] - z0) * u))
                            m.bar(PALE, tuple(a), tuple(b), m.random.uniform(0.2, 0.42) * (1.1 - t * 0.5))
        if not solid and not m.far:
            # What is left of the floors inside.
            inner = octagon(TOWER - 2 * thick)
            m.prism(CORE, inner, shoulder - 0.2, shoulder + 0.05)
            for k in range(0, 8, 2):
                with m.at(0, 0, 0, 45 * k):
                    m.box(PALE, -0.18, 0.18, 4.2, 4.6, half - thick - 0.4, half - thick + 0.02, skip="f")
        elif solid:
            m.prism(CORE, octagon(TOWER - 2 * thick), shoulder - 0.2, shoulder + 0.05)


def curtain(m: Model, x0: float, x1: float, height: float, holes, solid: bool, thick: float = 1.6) -> None:
    """The wall between two towers. Its front is at z = 0."""
    dip = m.random.uniform(0.2, 0.5)
    tops = ragged(m, x0, x1, lambda u: height - dip * math.sin((u - x0) * 0.8) * 0.6, 1.0, 0.2)
    m.panel(STONE, [(x0, TIDE), (x1, TIDE), *tops], [hole for hole, _ in holes], 0, -thick, reveal=STONE, inside=CORE, splay=1.35)
    m.box(FOOT, x0, x1, FOUNDATION, TIDE, -thick, 0.06, skip="lrb")
    if solid:
        return
    for hole, lights in holes:
        window(m, hole, 0, 0.16, lights)
    bands(m, x0 + 0.3, x1 - 0.3, 0, height - 0.8, [hole for hole, _ in holes], 0)
    crown(m, tops, 0, -thick)
    if m.near:
        # Holes that once held beams.
        x = x0 + 0.8
        while x < x1 - 0.6:
            m.box(PALE, x, x + 0.22, height * 0.62, height * 0.62 + 0.24, -thick - 0.12, -thick + 0.02, skip="f")
            x += 1.7


def central_tower(m: Model, solid: bool) -> None:
    half, out, deep, thick = CENTRAL / 2, 7.2, 9.6, 1.5
    top, course = 10.8, 3.0
    turret = 2.3
    with m.at(CENTRE, 0, 0):
        # The water gate goes through the foot.
        gate = arch(0, FOUNDATION + 0.01, 3.4, course - 0.75 - FOUNDATION, 1.5, 4 if m.far else 8, pointed=True)
        big = arch(0, course + 0.9, 2.5, 4.5, 1.9, 4 if m.far else 8, pointed=True)
        front_top = ragged(m, -half + turret, half - turret, top - 0.35, 0.9, 0.25)
        outline = [(-half + turret, FOUNDATION), (half - turret, FOUNDATION), *front_top]
        with m.at(0, 0, out):
            m.panel(STONE, outline, [gate, big], -0.7, -0.7 - thick, reveal=PALE, inside=CORE, splay=1.12)
            if not solid:
                window(m, big, -0.7, 0.24, 2)
                if not m.far:
                    m.frame(PALE, gate, 0.3, -0.95, -0.62, sill=False)
                bands(m, -half + turret + 0.1, half - turret - 0.1, course + 0.3, top - 1.2, [big], -0.7)
                crown(m, front_top, -0.7, -0.7 - thick)
        # Turrets on the river corners, square below and eight-sided above.
        for side in (-1, 1):
            cx, cz = side * (half - turret / 2), out - turret / 2
            foot = [(cx + a * (turret / 2 + 0.2), cz + b * (turret / 2 + 0.2)) for a, b in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
            square = [(cx + a * turret / 2, cz + b * turret / 2) for a, b in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
            m.prism(FOOT, foot, FOUNDATION, TIDE, top=False, taper=square)
            m.prism(PALE, square, TIDE, course - 0.5)
            shape = [(cx + a, cz + b) for a, b in octagon(turret)]
            heights = [top + m.random.uniform(-0.35, 0.45) for _ in shape]
            m.prism(STONE, shape, course - 0.5, heights)
            if not solid and not m.far:
                rise = 1.6
                m.prism(PALE, square, course - 0.5, course - 0.5 + rise, top=False, taper=[(cx + a * 0.99, cz + b * 0.99) for a, b in ((-turret / 2.9, turret / 2.9), (turret / 2.9, turret / 2.9), (turret / 2.9, -turret / 2.9), (-turret / 2.9, -turret / 2.9))])
                tuft(m, cx, top - 0.1, cz, 0.9, 0.8)
                if m.near:
                    corners = octagon(turret)
                    for k in (7, 0, 1, 2) if side > 0 else (6, 7, 0, 1):
                        a, b = corners[k]
                        quoins(m, cx + a, cz + b, course + 1.4, top - 0.5, 45 * ((k - 1) % 8 if k != 0 else 7), 45)
                    m.box("glass-none", cx - 0.12, cx + 0.12, course + 3, course + 4.2, cz + turret / 2 - 0.02, cz + turret / 2 + 0.012, skip="k")
        # The sides, each with a pointed window.
        side_window = arch(0, course + 1.2, 1.5, 3.5, 1.2, 3 if m.far else 6, pointed=True)
        for turn, side in ((90, 1), (-90, -1)):
            with m.at(side * half, 0, out - turret - (deep - turret) / 2, turn):
                span = (deep - turret) / 2
                # Falls away in steps towards the town, where the walls were torn off.
                def fall(u: float, side=side) -> float:
                    inland = u * side / span
                    return top - 0.4 - max(0, inland - 0.35) * 3.2
                tops = ragged(m, -span, span, fall, 0.8, 0.3)
                hole = [(x - side * 0.8, y) for x, y in side_window]
                m.panel(STONE, [(-span, TIDE), (span, TIDE), *tops], [hole], 0, -thick, reveal=PALE, inside=CORE, splay=1.15)
                m.box(FOOT, -span, span, FOUNDATION, TIDE, -thick, 0.06, skip="b")
                if not solid:
                    window(m, hole, 0, 0.18, 2)
                    bands(m, -span + 0.2, span - 0.4, 0, top - 2.6, [hole], 0)
                    crown(m, tops, 0, -thick)
        # The string course, on small corbels.
        if not solid and not m.far:
            for x0, x1, z0, z1 in ((-half + turret, half - turret, out - 0.72, out - 0.5), (half - 0.02, half + 0.16, out - deep + 0.6, out - turret), (-half - 0.16, -half + 0.02, out - deep + 0.6, out - turret)):
                m.box(PALE, x0, x1, course, course + 0.2, z0, z1)
            if m.near:
                for i in range(14):
                    z = out - turret - 0.3 - i * 0.48
                    for s in (-1, 1):
                        m.box(PALE, min(s * half, s * (half + 0.13)), max(s * half, s * (half + 0.13)), course - 0.18, course, z - 0.09, z + 0.09, skip="t")
                for i in range(13):
                    x = -half + turret + 0.25 + i * 0.49
                    m.box(PALE, x - 0.09, x + 0.09, course - 0.18, course, out - 0.72, out - 0.55, skip="tk")
        # The wall towards the town, with the great arch of the audience chamber.
        inland = out - deep
        great = arch(0, 0.9, 5.2, 6.4, 2.6, 5 if m.far else 10)
        with m.at(0, 0, inland, 180):
            tops = ragged(m, -half, half, lambda u: top - 0.5 - abs(u) * 0.12, 0.9, 0.35)
            m.panel(STONE, [(-half, FOUNDATION), (half, FOUNDATION), *tops], [great], 0, -1.1, reveal=PALE, inside=CORE)
            if not solid:
                if not m.far:
                    m.frame(PALE, great, 0.42, -0.3, 0.07, sill=False)
                bands(m, -half + 0.3, half - 0.3, 0.4, top - 1.6, [grown(great, 0.4)], 0)
                crown(m, tops, 0, -1.1)
                # The scar of the vestibule's roof.
                if m.near:
                    for s in (-1, 1):
                        m.bar(PALE, (s * 4.3, 7.9, 0.06), (0, 9.5, 0.06), 0.16, 0.14)
        # The stair turret in the north-west corner.
        shape = [(half - 1.1 + a, inland - 0.4 + b) for a, b in octagon(3.0)]
        m.prism(STONE, shape, FOUNDATION, [top + 0.2 + m.random.uniform(-0.3, 0.3) for _ in shape])
        # The chamber's floor, and the steps up to it from the green.
        m.box(CORE, -half + 1, half - 1, 0.55, 0.9, inland + 0.3, out - 2, skip="b")
        for i in range(4):
            m.box(PALE, -1.6, 1.6, -0.5, 0.9 - 0.18 * (i + 1) + 0.0, inland - 0.32 * (i + 1), inland - 0.32 * i + 0.01, skip="bf")
        if m.near and not solid:
            # Springers of the vanished vault.
            for sx in (-1, 1):
                for sz in (inland + 1.6, out - 3.0):
                    base = Vector((sx * (half - thick), 5.4, sz))
                    for dx, dz in ((-sx * 1.2, 0.0), (-sx * 0.9, 0.9), (-sx * 0.9, -0.9)):
                        m.sweep(PALE, [tuple(base + Vector((dx * t, 1.5 * math.sqrt(t), dz * t))) for t in (0, 0.2, 0.5, 0.9)], [(-0.09, -0.09), (0.09, -0.09), (0.09, 0.09), (-0.09, 0.09)])
        # The gate below is dark and choked with silt.
        m.box("river-mud", -2.4, 2.4, FOUNDATION, -1.2, out - 5.5, out - 0.75, skip="b")


def stubs(m: Model, solid: bool) -> None:
    """Low remains of the hall and of the curtain wall, on the green."""
    for x0, x1, z, high in ((8.6, 16.4, -7.6, 0.75), (-26.4, -26.4 + 7.5, -14, 1.1), (18.6, 26.2, -15.5, 0.9)):
        tops = ragged(m, x0, x1, high, 0.8, 0.22)
        with m.at(0, 0, z):
            m.panel(STONE, [(x0, -0.6), (x1, -0.6), *tops], [], 0.55, -0.55, inside=CORE)
            if not solid:
                crown(m, tops, 0.55, -0.55)
    # The south wall still stands high where it leaves the tower.
    with m.at(SOUTH - 2.2, 0, -TOWER + 1.2, -90):
        tops = ragged(m, -7.2, 0.2, lambda u: 4.6 + (u + 1) * 0.5, 0.8, 0.3)
        m.panel(STONE, [(-7.2, -0.8), (0.2, -0.8), *tops], [], 0.7, -0.7, inside=CORE)
        if not solid:
            crown(m, tops, 0.7, -0.7)


def castle(m: Model, solid: bool = False) -> None:
    round_steps = 3 if m.far else 6

    def tall(k: int, u: float) -> float:
        # The seventh face has lost its top.
        return 12.9 + 0.25 * math.sin(k * 2.1 + u) - (1.3 if k == 5 else 0)

    def short(k: int, u: float) -> float:
        return 7.4 + 0.5 * math.sin(k * 1.7 + u * 0.7) - (1.7 if k in (3, 4) else 0)

    slit = lambda y, h=1.4: (arch(0, y, 0.55, h, 0.2, 2), 1)  # noqa: E731
    pointed = lambda y, w=1.1, h=2.5: (arch(0, y, w, h, 0.65, round_steps // 2 + 1), 2)  # noqa: E731
    door = (arch(0, 0.32, 1.3, 2.3, 0.6, round_steps), 1)
    corner_tower(m, SOUTH, tall, {0: [(rect(-0.6, 0.55, 1.4, 3.3), 1), pointed(5.2, 1.2, 3.1), slit(9.6)], 7: [pointed(6, 0.9, 1.9)], 6: [pointed(8.6), slit(4.6), slit(1.3, 1.2)], 1: [slit(9.4)], 2: [slit(6.8)], 4: [door, pointed(5.6)]}, 1, solid)
    curtain(m, SOUTH + TOWER / 2 - 0.3, CENTRE - CENTRAL / 2 + 0.2, 5.5, [(rect(x - 0.3, x + 0.3, 2.3, 3.9), 1) for x in (-15.2, -11.2, -7.4)], solid)
    central_tower(m, solid)
    curtain(m, CENTRE + CENTRAL / 2 - 0.2, NORTH - TOWER / 2 + 0.3, 5.9, [(arch(8.4, 1.9, 0.75, 2.6, 0.6, round_steps // 2, pointed=True), 1), (arch(11.0, 1.7, 1.25, 2.9, 0.95, round_steps, pointed=True), 2), (arch(15.0, 1.7, 1.25, 2.9, 0.95, round_steps, pointed=True), 2)], solid)
    corner_tower(m, NORTH, short, {0: [pointed(2.6, 1.0, 2.0)], 7: [slit(4.6)], 1: [(rect(-0.8, 0.8, 5.0, 6.1), 1)], 2: [pointed(2.8, 0.9, 1.8)], 4: [door], 6: [slit(4.4)]}, 2, solid)
    stubs(m, solid)


def build(_params: dict) -> None:
    build_levels(castle, lambda m: castle(m, solid=True), seed=26)
