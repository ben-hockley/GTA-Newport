"""The market place on Upper Dock Street: six striped stalls round a bronze pig, in front of the market hall.

The pig is a new design. The real street has a bronze pig that carries market baskets, and this one copies nothing from it.
The street lies towards +z. y 0 is the paving at the middle.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from mathutils import Matrix  # noqa: E402
from parts import Model, build_levels  # noqa: E402

POLE = "painted-metal #8d9396"
CLOTH = "painted-metal #e6e1d3"
WOOD = "timber-weathered"
CRATE = "timber-painted #9a7a50"
BRONZE = "painted-metal #8d6c4a"
WORN = "painted-metal #e0bd72"
STONE = "dressed-stone"
CHALK = "painted-metal #23282a"
SIGN = "light-sign"
WIDE, DEEP = 3.0, 2.2
STALLS = (
    # x, z, turn, colour, name, what lies on it
    (-9.6, 1.6, 0, "#a52f2c", "FRUIT & VEG", ("#b5382c", "#6f8f34", "#d08a2c", "#c9b43a")),
    (-5.6, 1.6, 0, "#2f6a45", "WELSH CAKES", ("#c49a5a", "#a87840", "#c49a5a", "#8a5a30")),
    (5.6, 1.6, 0, "#2c4f86", "FRESH FISH", ("#b9c4c8", "#8fa3ab", "#c98a78", "#b9c4c8")),
    (9.6, 1.6, 0, "#c08a26", "CHEESE", ("#d9b85a", "#e3d3a0", "#c98a3a", "#d9b85a")),
    (-7.6, -4.2, 180, "#6b3a6e", "FLOWERS", ("#c04a7a", "#d9c23a", "#7a4a9a", "#d86a4a")),
    (7.6, -4.2, 180, "#a52f2c", "OLD RECORDS", ("#3a4a5a", "#8a3a3a", "#4a6a4a", "#b08a3a")),
)


def ground(x: float, z: float) -> float:
    """The street falls towards the river."""
    return x * 0.0165 - z * 0.0125


def stall(m: Model, colour: str, name: str, goods) -> None:
    w, d, eaves, ridge = WIDE / 2, DEEP / 2, 2.25, 2.95
    tint = f"painted-metal {colour}"
    stripes = 10 if not m.far else 1
    for i in range(stripes):
        a, b = (-w - 0.15 + (WIDE + 0.3) * k / stripes for k in (i, i + 1))
        slot = tint if i % 2 == 0 else CLOTH
        for side in (1, -1):
            points = [(a, eaves, side * (d + 0.35)), (b, eaves, side * (d + 0.35)), (b, ridge, 0), (a, ridge, 0), (a, eaves - 0.26, side * (d + 0.36)), (b, eaves - 0.26, side * (d + 0.36))]
            if side < 0:
                points = [points[k] for k in (1, 0, 3, 2, 5, 4)]
            m.add(slot, points, [(0, 1, 2, 3), (3, 2, 1, 0), (4, 5, 1, 0), (0, 1, 5, 4)])
    # Gable ends.
    for side in (-1, 1):
        x = side * (w + 0.15)
        face = [(x, eaves, side * (d + 0.35)), (x, eaves, -side * (d + 0.35)), (x, ridge, 0)]
        m.add(tint, face, [(0, 1, 2), (2, 1, 0)])
    m.box(WOOD, -w, w, 0.72, 0.82, -d + 0.5, d, skip="")
    m.box(tint, -w, w, 0.12, 0.74, d - 0.06, d - 0.01, skip="")
    for side in (-1, 1):
        m.box(tint, *sorted((side * w, side * (w - 0.05))), 0.12, 0.74, -d + 0.5, d - 0.03)
    if m.far:
        return
    for x in (-w, w):
        for z in (-d, d):
            m.box(POLE, x - 0.025, x + 0.025, -0.3, eaves, z - 0.025, z + 0.025, skip="bt")
        m.bar(POLE, (x, eaves, -d), (x, eaves, d), 0.04)
    m.bar(POLE, (-w, ridge - 0.04, 0), (w, ridge - 0.04, 0), 0.04)
    m.box(CHALK, -1.05, 1.05, eaves - 0.62, eaves - 0.28, d + 0.12, d + 0.16)
    m.text(SIGN, name, 0.19, 0, eaves - 0.55, d + 0.16, 0.012)
    # Tilted crates with what is for sale.
    rows = 2
    for r in range(rows):
        for i in range(5):
            x, z, y = -w + 0.32 + i * (WIDE - 0.64) / 4, d - 0.3 - r * 0.55, 0.86 + r * 0.16
            slot = f"painted-metal {goods[(i + r * 2) % len(goods)]}"
            m.box(CRATE, x - 0.25, x + 0.25, y - 0.04, y + 0.13, z - 0.24, z + 0.24, skip="b" if m.near else "bk")
            if m.near:
                for px in range(4):
                    for pz in range(3):
                        cx, cz = x - 0.17 + px * 0.113, z - 0.15 + pz * 0.15
                        top = y + 0.13 + 0.05 * m.random.random()
                        m.turned(slot, [(0.068, y + 0.1), (0.05, top + 0.03), (0, top + 0.055)], 5, cx, cz, start=m.random.random() * 6)
            else:
                m.box(slot, x - 0.21, x + 0.21, y + 0.1, y + 0.18, z - 0.2, z + 0.2, skip="b")
    # A pile of empty crates behind, and a lamp under the ridge.
    for i in range(3):
        m.box(CRATE, w - 0.62 + i * 0.03, w - 0.1 + i * 0.03, i * 0.24, i * 0.24 + 0.22, -d + 0.02, -d + 0.4)
    m.turned("light-lantern", [(0, ridge - 0.55), (0.09, ridge - 0.46), (0.07, ridge - 0.34), (0, ridge - 0.3)], 6, 0, 0)


def tube(m: Model, slot: str, rings, segments: int) -> None:
    """Joins ovals into a body. Each ring is (x, y, z, half width, half height, turn), and x runs along the body."""
    n = segments
    points = []
    for x, y, z, wide, high, tilt in rings:
        for i in range(n):
            a = math.tau * i / n
            up = high * math.cos(a)
            points.append((x - up * math.sin(tilt), y + up * math.cos(tilt), z + wide * math.sin(a)))
    faces, uvs = [], []
    for r in range(len(rings) - 1):
        for i in range(n):
            j = (i + 1) % n
            faces.append((r * n + i, r * n + j, (r + 1) * n + j, (r + 1) * n + i))
    faces.append(tuple(range(n - 1, -1, -1)))
    faces.append(tuple((len(rings) - 1) * n + i for i in range(n)))
    uvs = [[(points[k][0] + points[k][2] * 0.7, 20 + points[k][1]) for k in face] for face in faces]
    m.add(slot, points, faces, uvs)


def pig(m: Model) -> None:
    """A round sow with lop ears and a garland. She looks along +x."""
    n = 22 if m.near else 10 if not m.far else 6
    body = [
        (-1.0, 0.66, 0, 0.05, 0.06, 0), (-0.98, 0.65, 0, 0.2, 0.22, 0), (-0.9, 0.63, 0, 0.33, 0.35, 0), (-0.72, 0.61, 0, 0.42, 0.44, 0), (-0.45, 0.57, 0, 0.47, 0.47, 0), (-0.1, 0.54, 0, 0.49, 0.47, 0),
        (0.22, 0.56, 0, 0.47, 0.46, 0), (0.48, 0.61, 0, 0.42, 0.44, 0), (0.68, 0.66, 0, 0.36, 0.38, 0.08), (0.84, 0.67, 0, 0.31, 0.32, 0.2), (0.97, 0.65, 0, 0.27, 0.27, 0.3),
        (1.07, 0.6, 0, 0.2, 0.19, 0.3), (1.15, 0.57, 0, 0.145, 0.135, 0.2), (1.25, 0.56, 0, 0.125, 0.115, 0.1), (1.29, 0.565, 0, 0.145, 0.135, 0.05), (1.32, 0.565, 0, 0.135, 0.125, 0.05),
    ]
    tube(m, BRONZE, body if not m.far else body[1::3], n)
    for x, z, ahead in ((-0.64, 0.27, 0.07), (-0.6, -0.27, -0.1), (0.42, 0.26, 0.1), (0.48, -0.26, -0.03)):
        leg = [(x, 0.5, 0.2), (x + ahead * 0.2, 0.34, 0.15), (x + ahead * 0.5 - (0.03 if x < 0 else 0), 0.2, 0.088), (x + ahead, 0.09, 0.072), (x + ahead + 0.02, 0.05, 0.088), (x + ahead + 0.03, 0.0, 0.095)]
        points = []
        k = 10 if m.near else 5
        for px, py, r in leg:
            points += [(px + r * math.sin(math.tau * i / k), py, z + r * 0.9 * math.cos(math.tau * i / k)) for i in range(k)]
        faces = [((r + 1) * k + i, (r + 1) * k + (i + 1) % k, r * k + (i + 1) % k, r * k + i) for r in range(len(leg) - 1) for i in range(k)]
        m.add(BRONZE, points, faces)
    if m.far:
        return
    for side in (-1, 1):
        # Ears that hang over the eyes, thick enough to catch the light.
        ear = [(0.78, 0.98, side * 0.09), (0.8, 0.9, side * 0.3), (0.96, 0.7, side * 0.37), (1.1, 0.62, side * 0.3), (1.03, 0.84, side * 0.16)]
        under = [(x - 0.03, y - 0.035, z) for x, y, z in ear]
        m.add(BRONZE, [*ear, *under], [(0, 1, 2, 3, 4), (4, 3, 2, 1, 0), (5, 6, 7, 8, 9), (9, 8, 7, 6, 5), *((i, (i + 1) % 5, (i + 1) % 5 + 5, i + 5) for i in range(5)), *((i + 5, (i + 1) % 5 + 5, (i + 1) % 5, i) for i in range(5))])
        if m.near:
            m.rod(CHALK, [(1.31, 0.575, side * 0.05), (1.328, 0.575, side * 0.05)], 0.026, 8)
            m.turned(CHALK, [(0, 0.655), (0.02, 0.675), (0, 0.695)], 6, 1.08, side * 0.165)
    m.rod(BRONZE, [(-0.98, 0.8, 0), (-1.07, 0.86, 0.03), (-1.13, 0.81, 0.07), (-1.09, 0.74, 0.05), (-1.05, 0.8, 0.0), (-1.11, 0.88, -0.03)], 0.022, 6 if m.near else 3)
    # A garland of leaves and flowers.
    count = 26 if m.near else 8
    for i in range(count):
        a = math.tau * i / count
        x, y, z = 0.6 - 0.1 * math.cos(a), 0.63 + 0.42 * math.cos(a), 0.41 * math.sin(a)
        m.turned(WORN, [(0, y - 0.05), (0.055, y - 0.02), (0.055, y + 0.02), (0, y + 0.05)], 6 if m.near else 4, x, z)


def place(m: Model) -> None:
    for x, z, turn, colour, name, goods in STALLS:
        with m.at(x, ground(x, z) + 0.01, z, turn):
            stall(m, colour, name, goods)
    # The pig on her drum, turned so that the street sees her side.
    m.turned(STONE, [(1.75, -0.6), (1.75, 0.18), (1.72, 0.2), (1.4, 0.2), (1.4, 0.38), (1.37, 0.4), (1.15, 0.4), (1.15, 0.92), (1.22, 0.95), (1.22, 1.05), (0, 1.05)], 28 if m.near else 14 if not m.far else 8, 0, 1.4)
    # A piglet trots beside her.
    for x, z, turn, size in ((0.0, 1.25, 18, 1.12), (0.42, 2.2, 32, 0.34)):
        with m.at(x, 1.05, z, turn):
            with m.tilted(Matrix.Scale(size, 4)):
                pig(m)
    if m.near:
        m.box(BRONZE, -0.62, 0.62, 0.5, 0.82, 2.4, 2.58, chamfer=0.015)
        m.text(WORN, "MARKET DAY", 0.14, 0, 0.595, 2.58, 0.012)
    if m.far:
        return
    # Bulbs on wires between four posts.
    posts = [(-11.6, 3.2), (11.6, 3.2), (11.6, -5.8), (-11.6, -5.8)]
    for x, z in posts:
        m.turned(POLE, [(0.12, -0.3), (0.12, 0.3), (0.06, 0.4), (0.05, 4.6), (0.09, 4.65), (0, 4.75)], 8 if m.near else 5, x, z)
    for (ax, az), (bx, bz), spans in ((posts[0], posts[1], 24), (posts[3], posts[2], 24), (posts[0], posts[2], 26), (posts[3], posts[1], 26)):
        path = []
        for i in range(spans + 1):
            s = i / spans
            path.append((ax + (bx - ax) * s, 4.6 - 0.85 * 4 * s * (1 - s), az + (bz - az) * s))
        m.rod(CHALK, path[:: 1 if m.near else 3], 0.012, 3)
        for i in range(1, spans):
            if m.near or i % 2:
                x, y, z = path[i]
                m.turned("light-lantern", [(0, y - 0.17), (0.05, y - 0.11), (0.03, y - 0.03), (0, y)], 5 if m.near else 3, x, z)


def solid(m: Model) -> None:
    for x, z, turn, *_ in STALLS:
        with m.at(x, ground(x, z), z, turn):
            m.box("solid", -WIDE / 2, WIDE / 2, -0.3, 0.95, -DEEP / 2 + 0.5, DEEP / 2)
    m.box("solid", -1.2, 1.2, -0.6, 2.9, 0.2, 2.6)
    for x, z in ((-11.6, 3.2), (11.6, 3.2), (11.6, -5.8), (-11.6, -5.8)):
        m.box("solid", x - 0.1, x + 0.1, -0.3, 4.6, z - 0.1, z + 0.1)


def build(_params: dict) -> None:
    build_levels(place, solid, seed=1889)
