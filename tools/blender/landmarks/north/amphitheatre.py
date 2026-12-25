"""The Roman amphitheatre at Caerleon (about AD 90): grass banks behind walls of red sandstone, with eight ways in.

y 0 is the level of the arena, which is the ground itself. x runs along the longer axis. Sizes are in
docs/reference/north.md.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from castle import tuft  # noqa: E402
from parts import Model, arch, build_levels, rect  # noqa: E402

STONE = "rubble-stone #8b7b6b"
DARK = "rubble-stone #75675b"
TINTS = ("rubble-stone #988775", "rubble-stone #7c6d60", "rubble-stone #87796f")
BRICK = "red-brick-old #6d4a3d"
GRASS = "grass-rough"
EARTH = "render-rough #7f6a52"

LONG, SHORT = 20.0, 15.0
"""Half the axes of the arena."""
CREST = 8.6
FOOT = 15.6
"""From the wall of the arena to the top of the bank, and to where it meets the ground."""
WALL = 1.75
PROFILE = [(0.7, 1.35), (2.4, 1.95), (4.6, 2.7), (6.8, 3.3), (CREST, 3.5), (9.5, 3.45), (11.5, 2.5), (13.6, 1.2), (FOOT, -0.25)]
"""Height of the grass, by distance from the wall of the arena."""
WAYS = [(0, 4.6), (47, 2.3), (133, 2.3), (180, 4.6), (227, 2.3), (313, 2.3)]
"""Where each passage lies, in degrees, and its width."""
SHRINES = (90, 270)
"""Two chambers in the middle of the long sides, closed at the back."""
CHAMBER = (3.4, 3.4)
SOLID = -1
"""The level that stands for the collider."""


def place(t: float, out: float) -> tuple[float, float]:
    """A point at an angle, `out` metres outside the arena's wall. Returns x and z."""
    x, z = LONG * math.cos(t), SHORT * math.sin(t)
    nx, nz = math.cos(t) / LONG, math.sin(t) / SHORT
    size = math.hypot(nx, nz)
    return x + nx / size * out, z + nz / size * out


def height(out: float) -> float:
    for (a, ya), (b, yb) in zip(PROFILE, PROFILE[1:]):
        if out <= b:
            return ya + (yb - ya) * max(0, out - a) / (b - a)
    return PROFILE[-1][1]


def edge(way: tuple[float, float], side: int, out: float) -> tuple[float, float]:
    """A point on the side of a passage, which runs straight out."""
    t = math.radians(way[0])
    (x0, z0), (x1, z1) = place(t, 0), place(t, 1)
    dx, dz = x1 - x0, z1 - z0
    # A passage is straight, and the arena's wall is not: start it where the wall is.
    return x0 + dx * out - dz * side * way[1] / 2, z0 + dz * out + dx * side * way[1] / 2


def bank(m: Model, first: tuple[float, float], last: tuple[float, float]) -> None:
    """The grass and the wall of the arena between two passages."""
    count = 3 if m.far else 9 if not m.near else 16
    profile = PROFILE[::2] if m.far else PROFILE
    t0, t1 = math.radians(first[0]), math.radians(last[0] if last[0] > first[0] else last[0] + 360)
    random = m.random

    def point(i: int, out: float) -> tuple[float, float]:
        if i == 0:
            return edge(first, 1, out)
        if i == count:
            return edge(last, -1, out)
        lead = first[1] / 2 / 18
        trail = last[1] / 2 / 18
        return place(t0 + lead + (t1 - t0 - lead - trail) * i / count, out)

    rows = []
    for i in range(count + 1):
        row = []
        for out, y in profile:
            x, z = point(i, out)
            rough = 0 if out in (PROFILE[0][0], FOOT) or m.far else random.uniform(-0.1, 0.1)
            row.append((x, y + rough, z))
        rows.append(row)
    n = len(profile)
    points = [p for row in rows for p in row]
    m.add(GRASS, points, [((i + 1) * n + k, (i + 1) * n + k + 1, i * n + k + 1, i * n + k) for i in range(count) for k in range(n - 1)])
    # The wall round the arena, with a broken top.
    steps = count if m.far else count * 2 if not m.near else count * 5

    def at(j: int, out: float) -> tuple[float, float]:
        u = j / steps * count
        k = min(count - 1, int(u))
        (ax, az), (bx, bz) = point(k, out), point(k + 1, out)
        return ax + (bx - ax) * (u - k), az + (bz - az) * (u - k)

    wall(m, [at(j, 0) for j in range(steps + 1)], [at(j, 0.8) for j in range(steps + 1)], [WALL] * (steps + 1), 0.09)
    if m.near:
        for _ in range(int(count * 0.8)):
            x, z = at(random.randrange(1, steps), 0.95)
            tuft(m, x, WALL - 0.22, z, random.uniform(0.25, 0.5), random.uniform(0.25, 0.5))
    for way, side in ((first, 1), (last, -1)):
        passage_wall(m, way, side)


def wall(m: Model, face: list[tuple[float, float]], rear: list[tuple[float, float]], tops: list[float], rough: float) -> None:
    """One unbroken wall along two lines on the plan. Its stones run on from end to end."""
    if m.level == SOLID:
        for a, b, c, d, y0, y1 in zip(face, face[1:], rear[1:], rear, tops, tops[1:]):
            m.prism("solid", [a, b, c, d], -0.4, [y0, y1, y1, y0], bottom=True)
        return
    n = len(face)
    along = [0.0]
    for (ax, az), (bx, bz) in zip(face, face[1:]):
        along.append(along[-1] + math.hypot(bx - ax, bz - az))
    # Broken in long, gentle steps, not stone by stone.
    knots = [m.random.uniform(-rough, rough) for _ in range(n // 5 + 3)]
    high = [y + (0 if m.far else knots[i // 5] + (knots[i // 5 + 1] - knots[i // 5]) * max(0, i % 5 - 2) / 3 + m.random.uniform(-0.012, 0.012)) for i, y in enumerate(tops)]
    points = [(x, -0.4, z) for x, z in face] + [(x, y, z) for (x, z), y in zip(face, high)] + [(x, y - 0.03, z) for (x, z), y in zip(rear, high)] + [(x, -0.4, z) for x, z in rear]
    # Which way round the faces go depends on the side that the wall's face looks to.
    (ax, az), (bx, bz), (cx, cz) = face[0], face[1], rear[0]
    right = (bx - ax) * (cz - az) - (bz - az) * (cx - ax) < 0
    faces, uvs = [], []
    for i in range(n - 1):
        for row, (v0, v1) in enumerate((((-0.4, -0.4), (high[i], high[i + 1])), ((0.0, 0.0), (0.8, 0.8)), ((high[i], high[i + 1]), (-0.4, -0.4)))):
            quad = [row * n + i, row * n + i + 1, (row + 1) * n + i + 1, (row + 1) * n + i]
            uv = [(along[i], v0[0]), (along[i + 1], v0[1]), (along[i + 1], v1[1]), (along[i], v1[0])]
            faces.append(quad if right else quad[::-1])
            uvs.append(uv if right else uv[::-1])
    m.add(STONE, points, faces, uvs)
    for i in (0, n - 1):
        end = [i, n + i, 2 * n + i, 3 * n + i]
        m.add(STONE, [points[k] for k in end], [(0, 1, 2, 3) if (i == 0) == right else (3, 2, 1, 0)])
    if m.near:
        courses(m, face, rear, high)


def courses(m: Model, face: list[tuple[float, float]], rear: list[tuple[float, float]], high: list[float]) -> None:
    """Stones of other shades in level courses, which still show as masonry from across the arena."""
    for row in range(12):
        y = 0.05 + row * 0.27
        i = m.random.randrange(0, 3)
        while i < len(face) - 1:
            j = min(len(face) - 1, i + m.random.randint(1, 3))
            if y + 0.25 < min(high[i : j + 1]) - 0.04:
                line = []
                for k in range(i, j + 1):
                    (fx, fz), (rx, rz) = face[k], rear[k]
                    size = math.hypot(rx - fx, rz - fz)
                    line.append((fx - (rx - fx) / size * 0.02, fz - (rz - fz) / size * 0.02))
                n = len(line)
                points = [(x, y, z) for x, z in line] + [(x, y + 0.25, z) for x, z in line]
                quads = [(k, k + 1, n + k + 1, n + k) for k in range(n - 1)]
                (ax, az), (bx, bz), (cx, cz) = face[i], face[j], rear[i]
                right = (bx - ax) * (cz - az) - (bz - az) * (cx - ax) < 0
                m.add(m.random.choice(TINTS), points, quads if right else [quad[::-1] for quad in quads])
            i = j + m.random.randint(0, 3)


def passage_wall(m: Model, way: tuple[float, float], side: int) -> None:
    """The stone side of a passage, which slopes with the bank behind it."""
    steps = 4 if m.far else 10 if not m.near else 26
    end = 15.0
    outs = [end * i / steps - (0.04 if i == 0 else 0) for i in range(steps + 1)]
    wide = (way[0], way[1] + 1.1)
    # Its face stands just in front of the end of the arena's wall.
    near = (way[0], way[1] - 0.06)
    wall(m, [edge(near, side, out) for out in outs], [edge(wide, side, out) for out in outs], [max(0.15, height(out) + 0.14) for out in outs], 0.07)


def shrine(m: Model, degrees: float) -> None:
    """A small chamber of brick behind the arena's wall, with steps up behind it."""
    t = math.radians(degrees)
    x, z = place(t, 0)
    width, deep = CHAMBER
    # Its front looks at the arena.
    with m.at(x, 0, z, 0 if z < 0 else 180):
        half = width / 2
        for s in (-1, 1):
            m.box(STONE, *sorted((s * half, s * (half + 0.9))), -0.4, 2.45, -deep, 0.55, skip="b")
            m.box(BRICK, *sorted((s * (half - 0.32), s * half)), -0.4, 1.9, -deep, -0.35, skip="b")
        niche = arch(0, 0.25, 1.3, 1.5, 0.65, 6 if m.near else 3)
        m.panel(BRICK, rect(-half, half, -0.4, 2.7), [] if m.far else [niche], -deep + 0.7, -deep, inside="", reveal=DARK)
        if not m.far:
            m.panel(DARK, rect(-0.7, 0.7, 0.2, 1.8), [], -deep + 0.12)
            m.frame("red-brick-old #87563f", niche, 0.24, -deep + 0.68, -deep + 0.78, sill=False)
        m.box(DARK, -half - 0.9, half + 0.9, -0.4, 2.75, -deep - 0.9, -deep, skip="b")
        for i in range(2 if m.far else 5):
            m.box(STONE, -1.1, 1.1, 1.5, 2.95 + i * 0.14, -deep - 1.5 - i * 0.55, -deep - 0.95 - i * 0.55, skip="b")


def amphitheatre(m: Model) -> None:
    for first, last in zip(WAYS, [*WAYS[1:], WAYS[0]]):
        middle = (first[0] + (last[0] if last[0] > first[0] else last[0] + 360)) / 2
        if middle in SHRINES:
            half = (middle, CHAMBER[0] + 1.8)
            bank(m, first, half)
            bank(m, half, last)
            backfill(m, half)
            shrine(m, middle)
        else:
            bank(m, first, last)
    if not m.far:
        # The arena is worn where people come in.
        for t in (0, 180):
            x, z = place(math.radians(t), -1.2)
            count = 14
            m.add(EARTH, [(x + (3.4 + m.random.uniform(-0.6, 0.6)) * math.cos(math.tau * i / count), 0.045, z - (1.7 + m.random.uniform(-0.3, 0.3)) * math.sin(math.tau * i / count)) for i in range(count)], [tuple(range(count))])


def backfill(m: Model, way: tuple[float, float]) -> None:
    """Grass behind a chamber, which has no way through."""
    outs = [CHAMBER[1] + 0.9, *(out for out, _ in PROFILE if out > CHAMBER[1] + 1)]
    points = [(p[0], height(out), p[1]) for out in outs for p in (edge(way, -1, out), edge(way, 1, out))]
    m.add(GRASS, points, [(2 * i + 1, 2 * i + 3, 2 * i + 2, 2 * i) for i in range(len(outs) - 1)])


def solid(m: Model) -> None:
    m.level = SOLID
    amphitheatre(m)


def build(_params: dict) -> None:
    build_levels(amphitheatre, solid, seed=90)
