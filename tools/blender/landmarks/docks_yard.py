"""What lies about in the yards of Alexandra Docks. y 0 is the ground.

`part` is "scrap", a heap of crushed cars and girders; "timber", stacks of sawn wood under wraps; "containers", two
stacks with an alley between; "silos", the red and white cement silos; "ramp", a loading bank that makes a good jump;
"track", rails sunk in the quay for 30 m; "wagons", two steel wagons; or "turbine", one of the pair at the dock's end.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from parts import Model, build_levels  # noqa: E402

CONCRETE = "concrete-cast"
DARK = "painted-metal #212527"
WHITE = "painted-metal #d6d4ca"
RED = "painted-metal #a83428"
RAIL = "painted-metal #6f665c"
RUST = ("rust", "painted-metal #6b4531", "painted-metal #7d5238", "painted-metal #57402f")
PAINT = ("#7d2b24", "#345a72", "#8b8c84", "#a98a33", "#3f5d44", "#b9b7ac", "#5a3f63", "#29313a")
BOXES = ("#8c3a2c", "#2f5d79", "#4c6b4f", "#b0702a", "#8f9391", "#6d2f3a", "#2f6d6a", "#a99a3a")


def heap(x: float, z: float) -> float:
    """Height of the scrap: two peaks that run into each other."""
    a = 7.0 * math.exp(-((x + 5.5) ** 2 / 46 + z**2 / 30))
    b = 5.2 * math.exp(-((x - 7) ** 2 / 40 + (z + 1.2) ** 2 / 26))
    return max(a, b) + 0.35 * min(a, b) - 0.35


def scrap(m: Model) -> None:
    # A lumpy body, which odd pieces stick out of.
    nx, nz = (8, 5) if m.far else (16, 9) if not m.near else (26, 16)
    points, faces = [], []
    for j in range(nz + 1):
        for i in range(nx + 1):
            x, z = -16 + 32 * i / nx, -9.5 + 19 * j / nz
            y = heap(x, z)
            rough = (math.sin(x * 2.3 + z * 1.7) + math.sin(z * 3.1 - x * 1.3)) * 0.28 if y > 0.3 else 0
            points.append((x, y + rough, z))
    for j in range(nz):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces += [(a, a + nx + 1, a + nx + 2), (a, a + nx + 2, a + 1)]
    m.add("rust", points, faces)
    count = 40 if m.far else 150 if not m.near else 420
    for _ in range(count):
        for _ in range(20):
            x, z = m.random.uniform(-14, 14), m.random.uniform(-8.5, 8.5)
            y = heap(x, z)
            if y > 0.35:
                break
        slot = m.random.choice(RUST) if m.random.random() < 0.72 else f"painted-metal {m.random.choice(PAINT)}"
        kind = m.random.random()
        big = 1.7 if m.far else 1.25 if not m.near else 1
        with m.at(x, y, z, m.random.uniform(0, 360)):
            tip = m.random.uniform(-0.7, 0.7)
            if kind < 0.45:
                # A crumpled sheet.
                w, d = m.random.uniform(0.5, 1.5) * big, m.random.uniform(0.4, 1.2) * big
                h = m.random.uniform(-0.3, 0.5)
                p = [(-w, tip * w, -d), (w, -tip * w, -d), (w, -tip * w + h, d), (-w, tip * w + h * 0.4, d), (0, h + 0.35, 0)]
                m.add(slot, p, [(3, 2, 4), (2, 1, 4), (1, 0, 4), (0, 3, 4)])
            elif kind < 0.8:
                long = m.random.uniform(0.9, 2.6) * big
                m.bar(slot, (-long, -tip * long * 0.6, 0), (long, tip * long * 0.6, 0), m.random.uniform(0.1, 0.32), m.random.uniform(0.08, 0.25))
            else:
                s = m.random.uniform(0.35, 0.8) * big
                m.box(slot, -s * 1.5, s * 1.5, -s * 0.4, s * 0.8, -s, s)
    # Bales of crushed cars in front.
    for i in range(7):
        x = -11 + i * 1.75
        m.box(f"painted-metal {PAINT[i % 8]}", x, x + 1.6, 0, 0.75, 8.1, 9.3, skip="b", chamfer=0.08)
        if i % 2 == 0:
            m.box(f"painted-metal {PAINT[(i + 3) % 8]}", x + 0.3, x + 1.9, 0.75, 1.45, 8.15, 9.25, skip="b", chamfer=0.08)


def timber(m: Model) -> None:
    """Three rows of packs, some in the blue and white wraps of a sawmill nobody has heard of."""
    for row, z in enumerate((-4.2, 0, 4.2)):
        for i in range(4):
            high = m.random.choice((3, 4, 4, 5)) - (1 if row == 2 else 0)
            x = -10.6 + i * 5.4
            long = 4.9
            wrapped = m.random.random() < 0.35
            if m.far:
                slot = "painted-metal #b9bfc0" if wrapped else "painted-metal #a5875a"
                m.box(slot, x, x + long, 0.1, high * 1.22, z - 1.25, z + 1.25, skip="b")
                continue
            for k in range(high):
                y = 0.12 + k * 1.22
                m.box(DARK, x + 0.5, x + 0.62, y - 0.12, y, z - 1.2, z + 1.2, skip="tb")
                m.box(DARK, x + long - 0.62, x + long - 0.5, y - 0.12, y, z - 1.2, z + 1.2, skip="tb")
                shift = m.random.uniform(-0.08, 0.08)
                if wrapped:
                    m.box("painted-metal #c6cac6", x + shift, x + long + shift, y, y + 1.1, z - 1.2, z + 1.2, chamfer=0.03)
                    m.box("painted-metal #2f5f7d", x + 1.2 + shift, x + 2.6 + shift, y + 0.25, y + 0.8, z - 1.21, z + 1.21, skip="lrtb")
                    continue
                shade = m.random.choice(("#a5875a", "#b0946a", "#97794e"))
                m.box(f"painted-metal {shade}", x + shift, x + long + shift, y, y + 1.1, z - 1.2, z + 1.2)
                if m.near:
                    for n in range(1, 6):
                        # Gaps between the boards.
                        m.box("painted-metal #5d4a30", x + shift - 0.004, x + long + shift + 0.004, y + n * 0.183 - 0.01, y + n * 0.183 + 0.01, z - 1.204, z + 1.204, skip="tb")
                    for n in range(1, 8):
                        m.box("painted-metal #5d4a30", x + shift - 0.006, x + long + shift + 0.006, y, y + 1.1, z - 1.2 + n * 0.3 - 0.01, z - 1.2 + n * 0.3 + 0.01, skip="tbfk")
                    m.box(DARK, x + 1.4, x + 1.44, y - 0.005, y + 1.106, z - 1.206, z + 1.206, skip="")
                    m.box(DARK, x + 3.4, x + 3.44, y - 0.005, y + 1.106, z - 1.206, z + 1.206, skip="")


def container(m: Model, colour: str, long: float, name: str) -> None:
    """8 ft wide, with its corner at the origin and its doors to -x."""
    slot = f"painted-metal {colour}"
    m.box(slot, 0.04, long - 0.04, 0.12, 2.55, 0.05, 2.39, skip="b")
    if m.far:
        return
    for x in (0, long - 0.16):
        for z in (0, 2.28):
            m.box(slot, x, x + 0.16, 0, 2.59, z, z + 0.16, skip="b")
    for y0, y1 in ((0, 0.16), (2.47, 2.59)):
        for z in (0, 2.34):
            m.box(slot, 0, long, y0, y1, z, z + 0.1)
    if m.near:
        for z, face in ((-0.0, "f"), (2.39, "k")):
            count = int(long / 0.42)
            for i in range(count):
                x = 0.25 + i * 0.42
                m.box(slot, x, x + 0.2, 0.16, 2.47, z, z + 0.05, skip="tb" + face)
        for z in (0.55, 1.0, 1.45, 1.9):
            m.rod(WHITE, [(-0.02, 0.2, z), (-0.02, 2.45, z)], 0.025, 5, up=(0, 0, 1))
    if name:
        m.text(WHITE, name, 0.62, long / 2, 1.0, 2.44, 0.02)


def containers(m: Model) -> None:
    names = ("USKLINE", "", "HAFREN", "", "GWENT CARGO", "MÔR", "", "USKLINE")
    n = 0
    for z in (-7.2, -4.7, 2.6, 5.1):
        for i in range(2):
            high = m.random.choice((1, 2, 3, 3)) if z != 5.1 else m.random.choice((1, 2))
            for k in range(high):
                colour = m.random.choice(BOXES)
                with m.at(-12.4 + i * 12.5 + m.random.uniform(-0.05, 0.05), k * 2.59, z + m.random.uniform(-0.04, 0.04)):
                    if (i + k) % 3 == 0:
                        for half in (0, 6.12):
                            with m.at(half, 0, 0):
                                container(m, m.random.choice(BOXES), 6.06, "")
                    else:
                        container(m, colour, 12.19, names[n % 8])
                n += 1


def silos(m: Model) -> None:
    sides = 10 if m.far else 24 if m.near else 14
    for i in range(4):
        x = -10.5 + i * 7
        for k in range(6):
            slot = "painted-metal #a83428" if k % 2 else WHITE
            m.turned(slot, [(3.2, 4.5 + k * 3), (3.2, 7.5 + k * 3)], sides, x)
        m.turned(WHITE, [(3.2, 22.5), (0.6, 24.2), (0, 24.2)], sides, x)
        m.turned(DARK, [(0.5, 2.0), (3.2, 4.5)], sides, x)
        for a in range(6):
            t = a * math.tau / 6
            m.box(CONCRETE, x + 2.7 * math.cos(t) - 0.25, x + 2.7 * math.cos(t) + 0.25, -0.5, 4.6, 2.7 * math.sin(t) - 0.25, 2.7 * math.sin(t) + 0.25, skip="b")
    m.box(DARK, -12.5, 12.5, 24.2, 24.4, -1.1, 1.1)
    if not m.far:
        for z in (-1.1, 1.1):
            m.rod(WHITE, [(-12.5, 25.4, z), (12.5, 25.4, z)], 0.04, 4)
            for i in range(11):
                m.box(WHITE, -12.5 + i * 2.5 - 0.03, -12.5 + i * 2.5 + 0.03, 24.4, 25.4, z - 0.03, z + 0.03, skip="bt")
    # The leg that lifts the cement, with a stair round it.
    m.box("painted-metal #8f9592", 14.3, 16.7, -0.5, 27.5, -1.2, 1.2, skip="b")
    m.box(RED, 14.1, 16.9, 27.5, 28.2, -1.4, 1.4)
    if not m.far:
        for i in range(8):
            y = i * 3.3
            z0, z1 = (-1.6, 1.6) if i % 2 == 0 else (1.6, -1.6)
            m.bar(DARK, (17.1, y, z0), (17.1, y + 3.3, z1), 0.7, 0.08)
    m.text(WHITE, "CEMENT", 1.5, -7, 14.4, 3.25, 0.05) if not m.far else None


def ramp(m: Model) -> None:
    """A bank of concrete, 1.5 m high, that lorries back up to. The slope points to +z."""
    side = [(-7, 0), (5, 0), (5, 0.02), (-2.0, 1.5), (-7, 1.5)]
    for x, turn in ((2.4, -1), (-2.4, 1)):
        p = [(x, y - (0.4 if y == 0 else 0), z) for z, y in side]
        m.add(CONCRETE, p, [tuple(range(5)) if turn > 0 else tuple(range(4, -1, -1))])
    m.add(CONCRETE, [(-2.4, 0.02, 5), (2.4, 0.02, 5), (2.4, 1.5, -2), (-2.4, 1.5, -2)], [(0, 1, 2, 3)])
    m.add(CONCRETE, [(-2.4, 1.5, -2), (2.4, 1.5, -2), (2.4, 1.5, -7), (-2.4, 1.5, -7)], [(0, 1, 2, 3)])
    if m.near:
        # Grooves across the slope, for grip.
        for i in range(12):
            y, z = 0.2 + i * 0.105, 4.15 - i * 0.497
            m.box(DARK, -2.2, 2.2, y - 0.02, y + 0.012, z - 0.03, z + 0.03, skip="blr")
    m.add(CONCRETE, [(2.4, -0.4, -7), (-2.4, -0.4, -7), (-2.4, 1.5, -7), (2.4, 1.5, -7)], [(0, 1, 2, 3)])
    for i in range(0 if m.far else 6):
        m.box("painted-metal #c79a1e" if i % 2 else DARK, -2.4 + i * 0.8, -1.6 + i * 0.8, 1.2, 1.51, -7.06, -7.0, skip="f")


def track(m: Model) -> None:
    for i in range(16 if m.near else 0):
        # Drains between the rails.
        m.box(DARK, -14.7 + i * 1.95, -14.45 + i * 1.95, -0.05, 0.02, -0.5, 0.5, skip="b")
    for z in (-0.77, 0.77):
        m.box(RAIL, -15, 15, -0.05, 0.035, z - 0.06, z + 0.06, skip="b")
        if not m.far:
            m.box(DARK, -15, 15, -0.05, 0.022, *sorted((z - math.copysign(0.06, z), z - math.copysign(0.14, z))), skip="b")


def moorings(m: Model) -> None:
    """30 m of quay edge: a fat black bollard at each end, and the chain between posts that the docks are known for."""
    for x in (-13.5, 13.5):
        m.turned(DARK, [(0.34, -0.1), (0.3, 0.12), (0.2, 0.2), (0.2, 0.42), (0.33, 0.5), (0.34, 0.6), (0.24, 0.68), (0, 0.7)], 14 if m.near else 7 if not m.far else 5, x, 0)
    posts = [-11.4 + i * 2.85 for i in range(9)]
    for x in posts:
        m.box("rust", x - 0.05, x + 0.05, -0.1, 0.78, -0.05, 0.05, skip="b")
        m.box(WHITE, x - 0.065, x + 0.065, 0.78, 1.02, -0.065, 0.065, skip="b")
    if m.far:
        return
    links = 8 if m.near else 3
    for a, b in zip(posts, posts[1:]):
        for y, sag in ((0.88, 0.16), (0.46, 0.14)):
            m.rod("rust", [(a + (b - a) * i / links, y - sag * 4 * (i / links) * (1 - i / links), 0) for i in range(links + 1)], 0.022, 4 if m.near else 3, up=(0, 0, 1))


def wagons(m: Model) -> None:
    sides = 14 if m.near else 9 if not m.far else 6
    for x0, colour in ((-13.4, "#6d4a38"), (0.4, "#4a5a52")):
        slot = f"painted-metal {colour}"
        with m.at(x0 + 6.5, 0, 0):
            m.box(DARK, -6.3, 6.3, 0.95, 1.25, -1.2, 1.2)
            m.box(slot, -6.3, 6.3, 1.25, 1.4, -1.35, 1.35)
            for z in (-1.35, 1.27):
                m.box(slot, -6.3, 6.3, 1.4, 2.9, z, z + 0.08, skip="b")
            for x in (-6.3, 6.22):
                m.box(slot, x, x + 0.08, 1.4, 2.9, -1.35, 1.35, skip="b")
            if not m.far:
                for i in range(10):
                    x = -6.1 + i * 1.34
                    for z0, z1 in ((-1.47, -1.35), (1.35, 1.47)):
                        m.box(slot, x, x + 0.14, 1.25, 2.95, z0, z1, skip="b")
            m.box("rust", -6.2, 6.2, 1.4, 2.3, -1.25, 1.25, skip="blrfk")
            for bogie in (-4.4, 4.4):
                m.box(DARK, bogie - 1.3, bogie + 1.3, 0.35, 0.95, -0.98, 0.98)
                for w in (-0.9, 0.9):
                    for z in (-0.77, 0.77):
                        with m.at(bogie + w, 0.48, z):
                            m.loft(RAIL, [[(0.46 * math.cos(a), 0.46 * math.sin(a)) for a in (i * math.tau / sides for i in range(sides))]] * 2, [-0.07, 0.07])
            for x in (-6.6, 6.6):
                for z in (-0.85, 0.85):
                    m.box(DARK, x - 0.3, x + 0.3, 0.95, 1.25, z - 0.18, z + 0.18)


def turbine(m: Model) -> None:
    """84 m to the hub. It stands still, for want of a system to turn it."""
    sides = 10 if m.far else 24 if m.near else 14
    m.turned(CONCRETE, [(5, -1), (5, 0.3), (2.4, 0.5)], sides)
    m.turned("painted-metal #d9dad5", [(2.1, 0.3), (1.9, 28), (1.6, 56), (1.25, 83)], sides)
    m.box("painted-metal #d9dad5", -1.7, 1.7, 82.6, 86.2, -7, 3.2, chamfer=0.5)
    with m.at(0, 84.5, 4.4):
        m.loft("painted-metal #d9dad5", [[(r * math.cos(a), r * math.sin(a)) for a in (i * math.tau / 10 for i in range(10))] for r in (1.5, 1.7, 1.1, 0.2)], [-1.2, 0, 1.4, 2.1])
        for i in range(3):
            a = math.radians(18 + 120 * i)
            ca, sa = math.cos(a), math.sin(a)
            steps = 4 if m.far else 9
            rings, points, faces = [], [], []
            for k in range(steps + 1):
                t = k / steps
                r = 1.2 + 39 * t
                chord = (1.0 + 2.0 * min(1, t / 0.2)) * (1 - 0.82 * max(0, t - 0.2) / 0.8)
                twist = 0.5 * (1 - t) ** 2
                thick = 0.26 * chord * (1 - 0.6 * t)
                for u, v in ((-0.3, 0), (0.05, 0.5), (0.7, 0), (0.05, -0.5)):
                    along, out = u * chord, v * thick
                    side, deep = along * math.cos(twist) - out * math.sin(twist), along * math.sin(twist) + out * math.cos(twist)
                    points.append((r * ca - side * sa, r * sa + side * ca, deep))
            for k in range(steps):
                for n in range(4):
                    p, q = k * 4 + n, k * 4 + (n + 1) % 4
                    faces.append((p, p + 4, q + 4, q))
            faces.append(tuple(steps * 4 + n for n in range(4)))
            m.add("painted-metal #d9dad5", points, faces)
    if not m.far:
        m.box("painted-metal #5a6e6a", -0.6, 0.6, 0.5, 2.7, 2.0, 2.2)


def solid(m: Model, part: str) -> None:
    if part == "scrap":
        nx, nz = 8, 5
        points = [(-16 + 32 * i / nx, heap(-16 + 32 * i / nx, -9.5 + 19 * j / nz), -9.5 + 19 * j / nz) for j in range(nz + 1) for i in range(nx + 1)]
        faces = []
        for j in range(nz):
            for i in range(nx):
                a = j * (nx + 1) + i
                faces += [(a, a + nx + 1, a + nx + 2), (a, a + nx + 2, a + 1)]
        m.add("solid", points, faces)
        m.box("solid", -11, 1.2, 0, 1.3, 8.1, 9.3, skip="b")
    elif part == "timber":
        for z in (-4.2, 0, 4.2):
            m.box("solid", -10.6, 10.5, 0, 4.2 if z < 4 else 3.0, z - 1.25, z + 1.25, skip="b")
    elif part == "containers":
        containers(m)
        m.slots = ["solid"] * len(m.slots)
    elif part == "silos":
        for i in range(4):
            m.turned("solid", [(3.2, -0.5), (3.2, 24)], 10, -10.5 + i * 7)
        m.box("solid", 14.3, 17.4, -0.5, 27.5, -1.6, 1.6, skip="b")
    elif part == "ramp":
        ramp(m)
    elif part == "track":
        m.box("solid", -15, 15, -0.3, 0.0, -0.9, 0.9, skip="b")
    elif part == "moorings":
        for x in (-13.5, 13.5):
            m.box("solid", x - 0.3, x + 0.3, -0.1, 0.7, -0.3, 0.3, skip="b")
        m.box("solid", -11.45, 11.45, 0, 0.95, -0.05, 0.05, skip="b")
    elif part == "wagons":
        for x in (-13.4, 0.4):
            m.box("solid", x, x + 13, 0.2, 2.9, -1.4, 1.4)
    else:
        m.turned("solid", [(5, -1), (5, 0.3), (2.4, 0.5), (2.1, 0.5), (1.3, 83)], 12)


PARTS = {"scrap": scrap, "timber": timber, "containers": containers, "silos": silos, "ramp": ramp, "track": track, "wagons": wagons, "moorings": moorings, "turbine": turbine}


def build(params: dict) -> None:
    part = params["part"]
    build_levels(PARTS[part], lambda m: solid(m, part), 3, params.get("seed", 41))
