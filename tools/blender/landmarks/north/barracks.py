"""The footings of the Roman barracks at Caerleon: low walls of rubble round rows of small rooms.

The walls lie on the ground, whose heights are in barracks.json (`node tools/districts/slopes.ts`). The model's axes
are the world's, and `at` is its zero. Sizes are in docs/reference/north.md.
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from parts import Model, build_levels  # noqa: E402

STONE = ("rubble-stone #857a6c", "rubble-stone #756a5e", "rubble-stone #91877a")
FLOOR = "render-rough #8a7a60"
BRICK = "red-brick-old #8f5a44"
BOARD = "painted-metal #7d2f2a"
WHITE = "painted-metal #d8d6cc"
IRON = "painted-metal #2c3a40"


class Ground:
    def __init__(self, at: list[float]):
        grid = json.loads((Path(__file__).parent / "barracks.json").read_text())["barracks"]
        self.x, self.z, self.step, self.rows = grid["x"], grid["z"], grid["step"], grid["rows"]
        self.at = at

    def __call__(self, x: float, z: float) -> float:
        """The height under a place of the model, in its own metres."""
        u, v = (x + self.at[0] - self.x) / self.step, (z + self.at[2] - self.z) / self.step
        i, j = min(max(int(u), 0), len(self.rows[0]) - 2), min(max(int(v), 0), len(self.rows) - 2)
        u, v = u - i, v - j
        nw, ne, sw, se = self.rows[j][i], self.rows[j][i + 1], self.rows[j + 1][i], self.rows[j + 1][i + 1]
        y = nw + u * (ne - nw) + v * (sw - nw) if u + v <= 1 else se + (1 - u) * (sw - se) + (1 - v) * (ne - se)
        return y / 100 - self.at[1]


class Site:
    """One model's walls. `flat` draws the plain shapes for collisions."""

    def __init__(self, m: Model, ground: Ground, flat: bool):
        self.m, self.ground, self.flat = m, ground, flat

    def wall(self, x0: float, z0: float, x1: float, z1: float, high: float = 0.55, wide: float = 0.6) -> None:
        """A broken wall between two points on one axis."""
        m = self.m
        length = abs(x1 - x0) + abs(z1 - z0)
        step = 12.0 if m.far else 4.0 if self.flat else 2.4 if not m.near else 0.95
        count = max(1, round(length / step))
        dx, dz = (1, 0) if z0 == z1 else (0, 1)
        half = wide / 2
        for i in range(count):
            a, b = i / count, (i + 1) / count
            ax, az, bx, bz = x0 + (x1 - x0) * a, z0 + (z1 - z0) * a, x0 + (x1 - x0) * b, z0 + (z1 - z0) * b
            loose = 0 if self.flat or m.far else 1
            rise = 0.85 * high + loose * m.random.uniform(-0.06, 0.05)
            swell = half + loose * m.random.uniform(-0.03, 0.03)
            ends = [self.ground(ax, az), self.ground(bx, bz)]
            tops = [ends[0] + rise + loose * m.random.uniform(-0.04, 0.04), ends[1] + rise + loose * m.random.uniform(-0.04, 0.04)]
            plan = [(ax - dz * swell, az - dx * swell), (bx - dz * swell, bz - dx * swell), (bx + dz * swell, bz + dx * swell), (ax + dz * swell, az + dx * swell)]
            slot = STONE[0] if m.far or self.flat else m.random.choice(STONE)
            m.prism(slot, plan, min(ends) - 0.5, [tops[0], tops[1], tops[1], tops[0]])

    def floor(self, x0: float, z0: float, x1: float, z1: float) -> None:
        if self.flat:
            return
        nx, nz = (1, 1) if self.m.far else (max(1, round((x1 - x0) / 2)), max(1, round((z1 - z0) / 2)))
        lift = (0.05, 0.03, 0.2)[self.m.level]
        points = [(x, self.ground(x, z) + lift, z) for j in range(nz + 1) for i in range(nx + 1) for x, z in [(x0 + (x1 - x0) * i / nx, z0 + (z1 - z0) * j / nz)]]
        n = nx + 1
        self.m.add(FLOOR, points, [(j * n + i, (j + 1) * n + i, (j + 1) * n + i + 1, j * n + i + 1) for j in range(nz) for i in range(nx)])


def block(s: Site, x0: float, z0: float, rooms: int, front: int) -> None:
    """One long barrack: pairs of rooms, a walk in front of them, and the centurion's larger rooms at its end."""
    room, back, fore, walk = 3.9, 3.9, 3.0, 2.0
    long = rooms * room

    def z(d: float) -> float:
        return z0 + front * d

    x1 = x0 + long
    deep = back + fore
    s.wall(x0, z(0), x1, z(0), 0.62)
    s.wall(x0, z(back), x1, z(back), 0.45, 0.5)
    for i in range(rooms):
        # The gaps are the doors.
        a = x0 + i * room
        s.wall(a + 0.3, z(deep), a + 1.3, z(deep), 0.5)
        s.wall(a + 2.4, z(deep), a + room - 0.3, z(deep), 0.5)
    for i in range(rooms + 1):
        x = x0 + i * room
        s.wall(x, *sorted_z(z(0.3), x, z(deep)), 0.5 if 0 < i < rooms else 0.62, 0.5)
    s.wall(x0, z(deep + walk), x1, z(deep + walk), 0.16, 0.45)
    s.floor(x0, min(z(0), z(deep)), x1, max(z(0), z(deep)))
    # The centurion's rooms stand a little apart.
    c0, c1 = x1 + 1.2, x1 + 9.6
    for d in (0, deep + walk):
        s.wall(c0, z(d), c1, z(d), 0.72)
    for x in (c0, c0 + 4.2, c1):
        s.wall(x, *sorted_z(z(0.3), x, z(deep + walk - 0.3)), 0.66)
    s.wall(c0 + 0.3, z(4.4), c0 + 3.0, z(4.4), 0.5, 0.5)
    s.floor(c0, min(z(0), z(deep + walk)), c1, max(z(0), z(deep + walk)))


def sorted_z(a: float, x: float, b: float) -> tuple[float, float, float]:
    return min(a, b), x, max(a, b)


def ovens(s: Site) -> None:
    """Round cookhouse ovens against the bank."""
    m = s.m
    for x, z in ((-22.5, -1.6), (-19.0, -1.2), (-15.6, -1.7)):
        y = s.ground(x, z)
        if s.flat or m.far:
            m.turned(STONE[0], [(1.45, y - 0.4), (1.4, y + 0.55), (0, y + 0.55)], 8, x, z)
            continue
        sides = 18 if m.near else 10
        m.turned(STONE[1], [(1.5, y - 0.4), (1.42, y + 0.6), (0.85, y + 0.62), (0.8, y + 0.2)], sides, x, z)
        m.turned(BRICK, [(0.82, y + 0.2), (0, y + 0.22)], sides, x, z)


def board(s: Site, x: float, z: float) -> None:
    m, y = s.m, s.ground(x, z)
    if s.flat:
        m.box("solid", x - 0.8, x + 0.8, y - 0.3, y + 1.2, z - 0.2, z + 0.2, skip="b")
        return
    for dx in (-0.6, 0.6):
        m.box(IRON, x + dx - 0.04, x + dx + 0.04, y - 0.3, y + 0.95, z - 0.04, z + 0.04, skip="b")
    m.add(BOARD, [(x - 0.8, y + 0.85, z + 0.25), (x + 0.8, y + 0.85, z + 0.25), (x + 0.8, y + 1.25, z - 0.25), (x - 0.8, y + 1.25, z - 0.25)], [(0, 1, 2, 3), (3, 2, 1, 0)])
    if m.near:
        with m.at(x, y, z):
            m.box(WHITE, -0.8, 0.8, 0.8, 0.85, 0.22, 0.27, skip="b")


def barracks(m: Model, ground: Ground, flat: bool = False) -> None:
    s = Site(m, ground, flat)
    # Two blocks face each other over a street, with a third behind.
    block(s, -24.0, -17.5, 9, 1)
    block(s, -24.0, 11.5, 9, -1)
    block(s, -24.0, 13.8, 9, 1)
    ovens(s)
    board(s, 6.0, -4.0)


def build(params: dict) -> None:
    ground = Ground(params["at"])
    build_levels(lambda m: barracks(m, ground), lambda m: barracks(m, ground, flat=True), seed=75)
