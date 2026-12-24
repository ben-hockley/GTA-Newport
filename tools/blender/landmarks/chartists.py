"""The Chartists on their way into Westgate Square on 4 November 1839, in bronze.

A new design. It takes its subject from history and copies nothing from the three groups of 1991 that stand in the
real square. y 0 is the paving, and the marchers come towards +z.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from figures import gown, joint, person  # noqa: E402
from parts import Model, build_levels  # noqa: E402

BRONZE = "painted-metal #94784f"
WORN = "painted-metal #f0d8a0"
"""Where hands have rubbed the bronze bright."""
STONE = "dressed-stone"
SCALE = 1.4


def stand(m: Model, x: float, y: float, z: float, turn: float):
    """Someone's own space on the plinth, looking towards the viewer and `turn` degrees to their left."""
    from mathutils import Matrix

    return m.tilted(Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(180 + turn), 4, "Y") @ Matrix.Scale(SCALE, 4))


def ground(x: float, z: float) -> float:
    """The mountain road that they come down."""
    return 0.98 + 0.34 * (0.5 - z / 2.6) + 0.07 * math.sin(3.1 * x + 1.7 * z) * math.cos(2.3 * z)


def plinth(m: Model) -> None:
    for size, y0, y1 in ((0.7, -1.8, 0.16), (0.35, 0.16, 0.32), (0.0, 0.32, 0.86)):
        m.box(STONE, -1.95 - size, 1.95 + size, y0, y1, -1.45 - size, 1.45 + size, skip="b", chamfer=0 if m.far else 0.03)
    n, k = (22, 16) if m.near else (10, 7) if not m.far else (4, 3)
    points = []
    for j in range(k + 1):
        for i in range(n + 1):
            x, z = -1.85 + 3.7 * i / n, 1.35 - 2.7 * j / k
            edge = 0 if i in (0, n) or j in (0, k) else 1
            points.append((x, ground(x, z) if edge else 0.84, z))
    faces = [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(k) for i in range(n)]
    m.add(BRONZE, points, faces)
    if m.far:
        return
    m.box(BRONZE, -1.75, 1.75, 0.36, 0.82, 1.42, 1.475, skip="k", chamfer=0.015)
    m.text(WORN, "THE PEOPLE'S CHARTER 1839", 0.165, 0, 0.61, 1.475, 0.015)
    m.text(WORN, "SIARTER Y BOBL", 0.13, 0, 0.42, 1.475, 0.015)


def banner(m: Model, foot, top) -> None:
    """A great banner that the wind lifts over their heads. It runs back from its pole."""
    n, k = (30, 10) if m.near else (12, 4) if not m.far else (5, 1)
    wide, high = 3.5, 1.45

    def cloth(u: float, v: float):
        x = top[0] - wide * u * 0.98
        wave = 0.24 * math.sin(6.0 * u + 0.8 * v) * min(1.0, u * 3)
        y = top[1] - 0.1 - high * v * (1 - 0.18 * u) - 0.35 * u + 0.16 * math.sin(4.2 * u)
        return (x, y, top[2] - 0.5 * u + wave)

    points = [cloth(i / n, j / k) for j in range(k + 1) for i in range(n + 1)]
    faces = [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(k) for i in range(n)]
    m.add(BRONZE, points, [*faces, *(f[::-1] for f in faces)])
    if m.near:
        for v in (0, 1):
            m.rod(BRONZE, [cloth(i / n, v) for i in range(n + 1)], 0.025, 5)
        m.rod(BRONZE, [cloth(1, j / k) for j in range(k + 1)], 0.025, 5, up=(0, 0, 1))
    if m.far:
        return
    # Letters that lie on the cloth, on both sides.
    for face in (1, -1):
        start = len(m.vertices)
        m.text(WORN, "LIBERTY", 0.72, 0, 0, 0, 0.03)
        for i in range(start, len(m.vertices)):
            px, py, pz = m.vertices[i]
            u = (0.52 - face * px / wide)
            v = 0.72 - py / high
            x, y, z = cloth(u, v)
            m.vertices[i] = type(m.vertices[i])((x, y, z + face * (0.012 + pz)))


def group(m: Model) -> None:
    plinth(m)
    places = {"leader": (0.3, 0.7, -8), "miner": (1.3, -0.1, 14), "woman": (-1.1, 0.4, -22), "bearer": (0.1, -0.85, 4)}
    held = {}
    for name, (x, z, turn) in places.items():
        with stand(m, x, ground(x, z) - 0.03, z, turn):
            person(m, BRONZE, name)
            if name == "woman":
                gown(m, BRONZE, name)
            frame = m._frames[-1]
            from mathutils import Vector

            for side in ("Left", "Right"):
                held[name, side] = frame @ Vector(joint(name, f"{side}HandMiddle1"))
    # The rolled Charter with its ribbon.
    hand = held["leader", "Right"]
    a, b = (hand.x - 0.3, hand.y - 0.02, hand.z + 0.1), (hand.x + 0.34, hand.y + 0.14, hand.z + 0.02)
    m.rod(WORN, [a, b], 0.052, 10 if m.near else 5)
    # The pike goes through both hands.
    low, high = held["miner", "Right"], held["miner", "Left"]
    way = (high - low).normalized()
    if way.y < 0:
        way = -way
    foot, tip = low - way * 0.75, low + way * 2.3
    m.rod(BRONZE, [tuple(foot), tuple(tip)], 0.026, 6 if m.near else 3)
    if not m.far:
        m.sweep(BRONZE, [tuple(tip), tuple(tip + way * 0.16), tuple(tip + way * 0.5)], [(-0.075, 0), (0, -0.018), (0.075, 0), (0, 0.018)], scale=lambda s: (0.4, 1.0, 0.03)[round(s * 2)])
    # The lantern hangs from the woman's hand.
    x, y, z = held["woman", "Left"]
    if not m.far:
        m.rod(BRONZE, [(x, y + 0.02, z), (x, y - 0.12, z)], 0.012, 4, up=(0, 0, 1))
        m.turned(BRONZE, [(0.13, y - 0.24), (0.12, y - 0.2), (0.05, y - 0.14), (0, y - 0.12)], 6, x, z)
        m.turned("light-lantern", [(0.075, y - 0.5), (0.1, y - 0.24)], 6, x, z)
        m.turned(BRONZE, [(0, y - 0.55), (0.12, y - 0.55), (0.12, y - 0.5), (0, y - 0.5)], 6, x, z)
        for i in range(6):
            a = math.tau * (i + 0.5) / 6
            m.bar(BRONZE, (x + 0.09 * math.sin(a), y - 0.5, z + 0.09 * math.cos(a)), (x + 0.115 * math.sin(a), y - 0.22, z + 0.115 * math.cos(a)), 0.016)
    # The pole of the banner.
    hand = held["bearer", "Right"]
    foot, top = (hand.x + 0.05, hand.y - 1.0, hand.z), (hand.x - 0.05, hand.y + 2.5, hand.z - 0.25)
    m.rod(BRONZE, [foot, top], 0.032, 6 if m.near else 3, up=(0, 0, 1))
    if not m.far:
        m.turned(WORN, [(0.03, top[1] - 0.02), (0.08, top[1] + 0.06), (0.03, top[1] + 0.13), (0.05, top[1] + 0.2), (0, top[1] + 0.42)], 8 if m.near else 5, top[0], top[2])
    banner(m, foot, top)


def solid(m: Model) -> None:
    for size, y0, y1 in ((0.7, -1.8, 0.16), (0.35, 0.16, 0.32), (0.0, 0.32, 0.95)):
        m.box("solid", -1.95 - size, 1.95 + size, y0, y1, -1.45 - size, 1.45 + size, skip="b")
    m.box("solid", -1.3, 1.65, 0.95, 3.4, -1.1, 1.1, skip="b")


def build(_params: dict) -> None:
    build_levels(group, solid, seed=1839)
