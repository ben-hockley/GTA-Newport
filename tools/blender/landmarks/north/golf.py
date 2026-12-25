"""A hole of the golf course at Celtic Manor: mown grass, sand, a flag, and the markers of the tee.

It is draped over the ground, whose heights are in course.json (`node tools/districts/slopes.ts`). `params` gives
places in world metres, and `at` is the model's own zero.
"""

import json
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from parts import Model, build_levels  # noqa: E402

FAIRWAY = ("render #64883a", "render #557a33")
GREEN = ("render #6f9a45", "render #668f40")
FRINGE = "render #4e7030"
ROUGH = "render #56652f"
TEE = ("render #688f40", "render #5b8339")
SAND = "render #cdbd95"
LIP = "render #5d7a38"
WHITE = "painted-metal #dcdbd4"
FLAG = "painted-metal #b8262c"
BLACK = "painted-metal #17181a"
BLUE = "painted-metal #2c5ba8"
OAK = "painted-metal #7d6a4c"

LIFT = (0.08, 0.03, 0.42)
"""Above the ground, by level. Far away the ground itself is drawn with less care. The second casts the
shadows of the first, so it must not be the higher one."""
SWATH = 4.0
"""Width of a mown stripe."""


class Ground:
    def __init__(self, name: str, at: list[float]):
        grid = json.loads((Path(__file__).parent / "course.json").read_text())[name]
        self.x, self.z, self.step, self.rows = grid["x"], grid["z"], grid["step"], grid["rows"]
        self.at = at

    def height(self, x: float, z: float) -> float:
        """In the model's metres, on the same triangles as the terrain."""
        u, v = (x - self.x) / self.step, (z - self.z) / self.step
        i = min(max(int(u), 0), len(self.rows[0]) - 2)
        j = min(max(int(v), 0), len(self.rows) - 2)
        u, v = u - i, v - j
        nw, ne, sw, se = self.rows[j][i], self.rows[j][i + 1], self.rows[j + 1][i], self.rows[j + 1][i + 1]
        y = nw + u * (ne - nw) + v * (sw - nw) if u + v <= 1 else se + (1 - u) * (sw - se) + (1 - v) * (ne - se)
        return y / 100 - self.at[1]


def oval(x: float, z: float, rx: float, rz: float, turn: float, wobble: float = 0.0, count: int = 40) -> list:
    """An outline round (x, z). `turn` is in degrees. `wobble` makes it less regular."""
    points = []
    for i in range(count):
        a = math.tau * i / count
        r = 1 + wobble * (math.sin(2 * a + x) + 0.6 * math.sin(3 * a + z))
        px, pz = rx * r * math.cos(a), rz * r * math.sin(a)
        c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
        points.append((x + px * c - pz * s, z + px * s + pz * c))
    return points


def ribbon(line: list, width: float) -> list:
    """An outline round a line of (x, z) points, with soft ends and edges that swing in and out."""
    path = []
    for k in range(len(line) - 1):
        a, b = line[max(0, k - 1)], line[k]
        c, d = line[k + 1], line[min(len(line) - 1, k + 2)]
        for i in range(8):
            t = i / 8
            path.append(tuple(0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t**3) for n in (0, 1)))
    path.append(tuple(line[-1]))
    left, right = [], []
    for k, (x, z) in enumerate(path):
        (ax, az), (bx, bz) = path[max(0, k - 1)], path[min(len(path) - 1, k + 1)]
        size = math.hypot(bx - ax, bz - az)
        nx, nz = -(bz - az) / size, (bx - ax) / size
        end = min(k, len(path) - 1 - k) / 5
        half = width / 2 * math.sqrt(1 - (1 - min(1, 0.06 + end)) ** 2)
        left.append((x + nx * half * (1 + 0.14 * math.sin(k * 0.9)), z + nz * half * (1 + 0.14 * math.sin(k * 0.9))))
        right.append((x - nx * half * (1 + 0.14 * math.sin(k * 0.7 + 2)), z - nz * half * (1 + 0.14 * math.sin(k * 0.7 + 2))))
    return left + right[::-1]


def clip(polygon: list, nx: float, nz: float, limit: float) -> list:
    """The part where nx x + nz z is at most `limit`."""
    result = []
    for (ax, az), (bx, bz) in zip(polygon, [*polygon[1:], polygon[0]]):
        a, b = nx * ax + nz * az - limit, nx * bx + nz * bz - limit
        if a <= 0:
            result.append((ax, az))
        if (a < 0 < b) or (b < 0 < a):
            t = a / (a - b)
            result.append((ax + (bx - ax) * t, az + (bz - az) * t))
    return result


def bands(polygon: list, nx: float, nz: float, start: float, step: float) -> list[tuple[int, list]]:
    """Cuts a shape into strips, each with its number."""
    along = [nx * x + nz * z for x, z in polygon]
    first, last = math.floor((min(along) - start) / step), math.floor((max(along) - start) / step)
    result = []
    for i in range(first, last + 1):
        piece = clip(clip(polygon, nx, nz, start + (i + 1) * step), -nx, -nz, -(start + i * step))
        if len(piece) > 2 and abs(area(piece)) > 1e-4:
            result.append((i, piece))
    return result


def area(polygon: list) -> float:
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(polygon, [*polygon[1:], polygon[0]])) / 2


def drape(m: Model, ground: Ground, slots: tuple[str, ...], outline: list, lift: float = 0.0, stripes: float | None = None) -> None:
    """Lays a shape on the ground. `stripes` is the direction in which it was mown, in degrees from north."""
    if area(outline) > 0:
        outline = outline[::-1]
    step = ground.step if m.level < 2 else ground.step * 3
    up = LIFT[m.level] + lift
    if stripes is None:
        pieces = [(0, outline)]
    else:
        a = math.radians(stripes)
        pieces = bands(outline, math.cos(a), math.sin(a), 0, SWATH if not m.far else SWATH * 2)
    # Corners are shared, so that light runs smoothly over the folds.
    meshes: dict[str, tuple[dict, list]] = {slot: ({}, []) for slot in slots}
    for number, piece in pieces:
        known, faces = meshes[slots[number % len(slots)]]
        for _, row in bands(piece, 0, 1, ground.z, step):
            for _, cell in bands(row, 1, 0, ground.x, step):
                halves = bands(cell, 1, 1, ground.x + ground.z, step) if not m.far else [(0, cell)]
                for _, part in halves:
                    face = []
                    for x, z in part:
                        corner = known.setdefault((round(x, 3), round(z, 3)), len(known))
                        if corner not in face:
                            face.append(corner)
                    if len(face) > 2:
                        faces.append(tuple(face))
    for slot, (known, faces) in meshes.items():
        m.add(slot, [(x - ground.at[0], ground.height(x, z) + up, z - ground.at[2]) for x, z in known], faces)


def bunker(m: Model, ground: Ground, x: float, z: float, rx: float, rz: float, turn: float) -> None:
    """Sand behind a raised lip of turf. The ground cannot be dug, so the lip makes the hollow."""
    count = 26 if m.near else 16 if not m.far else 9
    inner = oval(x, z, rx, rz, turn, 0.09, count)
    drape(m, ground, (SAND,), inner, 0.01)
    if m.far:
        return
    rings = []
    for grow, up in ((1.0, 0.0), (1.05, 0.3), (1.16, 0.38), (1.5, 0.0)):
        ring = []
        for i, (px, pz) in enumerate(inner):
            wx, wz = x + (px - x) * grow, z + (pz - z) * grow
            # Highest on the far side, as greenkeepers build them.
            rise = up * (0.75 + 0.45 * math.sin(math.tau * i / count + x))
            ring.append((wx - ground.at[0], ground.height(wx, wz) + LIFT[m.level] + rise - (0.05 if grow > 1.4 else 0), wz - ground.at[2]))
        rings.append(ring)
    points = [p for ring in rings for p in ring]
    faces = [(k * count + i, k * count + (i + 1) % count, (k + 1) * count + (i + 1) % count, (k + 1) * count + i) for k in range(3) for i in range(count)]
    m.add(LIP, points, faces)


def flag(m: Model, ground: Ground, x: float, z: float, number: str) -> None:
    y = ground.height(x, z) + LIFT[m.level]
    with m.at(x - ground.at[0], y, z - ground.at[2], 25):
        high = 2.3
        m.turned(WHITE, [(0.03 if m.far else 0.016, -0.1), (0.03 if m.far else 0.013, high)], 3 if m.far else 6)
        w, h = 0.72, 0.46
        points = [(0.01, high - h, 0), (w * 0.5, high - h * 0.94, 0.06), (w, high - h * 0.98, -0.04), (0.01, high, 0), (w * 0.5, high - 0.02, 0.06), (w, high - 0.05, -0.04)]
        faces = [(0, 1, 4, 3), (1, 2, 5, 4)]
        m.add(FLAG, points, faces + [face[::-1] for face in faces])
        if m.near:
            m.text(WHITE, number, 0.24, 0.3, high - 0.35, 0.06, 0.012)
            m.turned(BLACK, [(0.054, 0.004), (0, 0.004)], 10)


def platform(ground: Ground, x: float, z: float, faces: float) -> tuple[list, float]:
    """The corners of a tee in the model's metres, and its level."""
    a = math.radians(faces)
    corners = [(x + px * math.cos(a) - pz * math.sin(a), z + px * math.sin(a) + pz * math.cos(a)) for px, pz in ((-3.6, -5.2), (3.6, -5.2), (3.6, 5.2), (-3.6, 5.2))]
    top = max(ground.height(*corner) for corner in corners) + 0.12
    return [(px - ground.at[0], pz - ground.at[2]) for px, pz in corners], top


def tee(m: Model, ground: Ground, x: float, z: float, faces: float, number: str, metres: str) -> None:
    """A level platform with grass banks and two markers, and a board that says how far it is."""
    corners, top = platform(ground, x, z, faces)
    cx, cz = x - ground.at[0], z - ground.at[2]
    foot = [(cx + (px - cx) * 1.35, cz + (pz - cz) * 1.25) for px, pz in corners]
    low = min(ground.height(px + ground.at[0], pz + ground.at[2]) for px, pz in foot) - 0.3
    m.prism(LIP, foot, low, top, top=False, taper=corners)
    with m.at(cx, top, cz, -faces):
        for i in range(3):
            m.add(TEE[i % 2], [(-3.6 + 2.4 * i, 0, 5.2), (-1.2 + 2.4 * i, 0, 5.2), (-1.2 + 2.4 * i, 0, -5.2), (-3.6 + 2.4 * i, 0, -5.2)], [(0, 1, 2, 3)])
        if m.far:
            return
        for s in (-1, 1):
            m.turned(BLUE, [(0.04, 0), (0.11, 0.1), (0, 0.2)], 8 if m.near else 5, s * 2.6, -1.5)
        with m.at(3.1, 0, 3.6):
            for dx in (-0.42, 0.42):
                m.box(OAK, dx - 0.05, dx + 0.05, -0.1, 1.3, -0.05, 0.05, skip="b")
            m.box("painted-metal #1f3d2c", -0.6, 0.6, 0.6, 1.24, 0.05, 0.1)
            if m.near:
                m.text(WHITE, number, 0.26, -0.3, 0.8, 0.1, 0.01)
                m.text(WHITE, metres, 0.16, 0.22, 0.84, 0.1, 0.01)


def hole(m: Model, params: dict) -> None:
    ground = Ground(params["ground"], params["at"])
    for f in params.get("fairways", []):
        outline = ribbon(f["line"], f["width"])
        if not m.far:
            drape(m, ground, (FRINGE,), ribbon(f["line"], f["width"] + 3), -0.012)
        drape(m, ground, (ROUGH,), ribbon(f["line"], f["width"] + 11), -0.02 if not m.far else -0.1)
        drape(m, ground, FAIRWAY, outline, 0.0, f["mown"])
    for g in params["greens"]:
        x, z = g["at"]
        drape(m, ground, (FRINGE,), oval(x, z, g["rx"] + 1.6, g["rz"] + 1.6, g["turn"], 0.05), 0.012)
        drape(m, ground, GREEN, oval(x, z, g["rx"], g["rz"], g["turn"], 0.05), 0.026, g["turn"])
        for fx, fz, number in g["flags"]:
            flag(m, ground, fx, fz, number)
    for b in params["bunkers"]:
        bunker(m, ground, *b)
    for t in params.get("tees", []):
        tee(m, ground, *t["at"], t["faces"], t["number"], t["metres"])


def build(params: dict) -> None:
    ground = Ground(params["ground"], params["at"])

    def solid(m: Model) -> None:
        for g in params["greens"]:
            for x, z, _ in g["flags"]:
                y = ground.height(x, z)
                m.box("solid", x - ground.at[0] - 0.03, x - ground.at[0] + 0.03, y, y + 2.3, z - ground.at[2] - 0.03, z - ground.at[2] + 0.03, skip="b")

        for t in params.get("tees", []):
            corners, top = platform(ground, *t["at"], t["faces"])
            cx, cz = t["at"][0] - ground.at[0], t["at"][1] - ground.at[2]
            m.prism("solid", [(cx + (px - cx) * 1.35, cz + (pz - cz) * 1.25) for px, pz in corners], top - 1.6, top, taper=corners)

    build_levels(lambda m: hole(m, params), solid, seed=18)
