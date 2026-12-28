"""What stands about in the yards of the steelworks and out on the levels. y 0 is the ground.

`part` is "shed", a clad shed (`long`, `wide`, `high`, `colour`, `bays` of gables or 0 for a flat top); "coils", a field of
steel coils; "goliath", the crane that spans it; "siding", 40 m of track along x; "slabs", three wagons with steel slabs;
"loco", a works shunter; "pipes", the pipe bridge over the road, along x; "mast"; "slag", the bank where the conveyor jump
lands, which falls away towards +z; "office", the curved one by the gate; "pylon", with wires as long as `span` towards +x;
"melt", the tall steel plant; "flare"; or "culvert", where a ditch goes below a road.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from mill import coil  # noqa: E402
from shared import *  # noqa: E402, F403

CREAM = "steel-cladding #c9bfa4"
BASE = "brown-brick #4b4541"
RUST = "rust"
PIPE = "rust #7d553c"
YELLOW = "painted-metal #c7921c"
BALLAST = "concrete-ground #6a645c"


def shed(m: Model, params: dict, solid: bool = False) -> None:
    x, z, high = params["long"] / 2, params["wide"] / 2, params["high"]
    colour, bays = params["colour"], params["bays"]
    clad = f"steel-cladding {colour}"
    roof = f"steel-cladding {params.get('roof', '#7f8584')}"
    if solid:
        m.box("solid", -x, x, FOOT, high, -z, z, skip="b")
        return
    for sx, sz, along, turn in ((0, 1, x, 0), (0, -1, x, 180), (1, 0, z, 90), (-1, 0, z, -90)):
        with m.at(sx * x, 0, sz * z, turn):
            facing(m, BASE, [(-along, FOOT, 0), (along, FOOT, 0), (along, 1.6, 0), (-along, 1.6, 0)], (0, 0, 1))
            facing(m, clad, [(-along, 1.6, 0), (along, 1.6, 0), (along, high, 0), (-along, high, 0)], (0, 0, 1))
            if not bays:
                m.box(CREAM, -along - 0.15, along + 0.15, high - 1.0, high + 0.4, -0.2, 0.18, skip="b")
            ribs(m, clad, -along, along, 1.6, high - (0 if bays else 1.0), 0, 1.2)
            if m.far:
                continue
            count = max(2, round(along / 7))
            for i in range(count):
                xx = -along + 2 * along * (i + 0.5) / count
                if i % 3 == 1:
                    m.box("roller-shutter #7d8587", xx - 2.4, xx + 2.4, 0, 4.8, 0, 0.08, skip="kb")
                    for s in (-2.8, 2.8):
                        m.box(YELLOW, xx + s - 0.12, xx + s + 0.12, 0, 1.2, 0.3, 0.55, skip="b")
                elif i % 3 == 2:
                    m.box("painted-metal #3b4a52", xx - 0.55, xx + 0.55, 0, 2.2, 0, 0.06, skip="kb")
                    m.box("light-lantern", xx - 0.18, xx + 0.18, 2.6, 2.8, 0, 0.3)
                m.box(DARK, xx - along / count - 0.08, xx - along / count + 0.08, 0, high - 0.2, 0, 0.16, skip="kb")
    if not bays:
        flat(m, "roofing-felt #585b5c", [(-x, -z), (x, -z), (x, z), (-x, z)], high)
        return
    # Gables side by side, with their ridges along x.
    wide = 2 * z / bays
    rise = wide * 0.17
    for i in range(bays):
        z0 = -z + wide * i
        for za, zb, ya, yb in ((z0, z0 + wide / 2, high, high + rise), (z0 + wide / 2, z0 + wide, high + rise, high)):
            facing(m, roof, [(-x - 0.4, ya, za), (x + 0.4, ya, za), (x + 0.4, yb, zb), (-x - 0.4, yb, zb)], (0, 1, 0))
        for s in (-1, 1):
            facing(m, clad, [(s * x, high, z0), (s * x, high, z0 + wide), (s * x, high + rise, z0 + wide / 2)], (s, 0, 0))
            m.bar(CREAM, (s * (x + 0.4), high, z0), (s * (x + 0.4), high + rise, z0 + wide / 2), 0.3, caps=False)
            m.bar(CREAM, (s * (x + 0.4), high + rise, z0 + wide / 2), (s * (x + 0.4), high, z0 + wide), 0.3, caps=False)
        if not m.far:
            for k in range(round(x / 6)):
                xx = -x + 4 + k * 12
                za, zb = z0 + wide * 0.12, z0 + wide * 0.38
                facing(m, "glass-roof", [(xx, high + rise * 0.24 + 0.06, za), (xx + 1.4, high + rise * 0.24 + 0.06, za), (xx + 1.4, high + rise * 0.76 + 0.06, zb), (xx, high + rise * 0.76 + 0.06, zb)], (0, 1, 0))


def coils(m: Model, solid: bool = False) -> None:
    """Four rows along x, some two high, on sleepers. The ways between are wide enough for a car."""
    shades = ("painted-metal #76787a", "painted-metal #6a6664", "rust #7a4a36", "painted-metal #83817c", "rust #6b4a3c")
    for k in range(4):
        z = -13.5 + k * 9
        for i in range(15):
            x = -21 + i * 3.0
            gap = (i * 7 + k * 5) % 11 == 0
            r = 1.05 + 0.32 * ((i * 13 + k * 7) % 5) / 5
            two = not gap and (i + k * 3) % 4 == 1 and i < 14
            if gap:
                continue
            if solid:
                m.box("solid", x - r * 0.95, x + r * 0.95, 0, 2 * r, z - 1.0, z + 1.0, skip="b")
                if two:
                    m.box("solid", x + 0.6, x + 2.4, 2 * r - 0.3, 3.6 + r * 0.4, z - 0.9, z + 0.9)
                continue
            coil(m, x, z, r, shades[(i * 3 + k) % 5], 1.9, 0.12)
            if two:
                coil(m, x + 1.5, z, 1.05, shades[(i + k) % 5], 1.8, 0.12 + 1.95)
            if m.near:
                for s in (-0.6, 0.6):
                    m.box("timber-weathered #5b4c3c", x - 1.3, x + 1.3, 0, 0.14, z + s - 0.1, z + s + 0.1, skip="b")
                m.box("painted-metal #e4e2d8", x - 0.25, x + 0.25, r + 0.7, r + 1.0, z + 0.96, z + 0.975)


SPAN = 22.0


def goliath(m: Model, solid: bool = False) -> None:
    """A gantry crane on rails that run along x. It spans z and reaches out past its legs."""
    slot = "solid" if solid else YELLOW
    for s in (-1, 1):
        for x in (-4.5, 4.5):
            if solid:
                m.box("solid", x - 0.5, x + 0.5, 0, 14, s * SPAN - 0.5, s * SPAN + 0.5, skip="b")
            else:
                m.bar(slot, (x, 0.9, s * SPAN), (x * 0.35, 14.2, s * (SPAN - 1.0)), 0.7, 0.9)
        m.box(slot, -5.6, 5.6, 0.5, 1.4, s * SPAN - 0.5, s * SPAN + 0.5)
        if not solid:
            m.box("painted-metal #6f665c", -40, 40, -0.05, 0.1, s * SPAN - 0.06, s * SPAN + 0.06, skip="b")
            m.bar(slot, (-3.4, 5.5, s * (SPAN - 0.3)), (3.4, 5.5, s * (SPAN - 0.3)), 0.4)
    for x in (-1.7, 1.7):
        m.box(slot, x - 0.5, x + 0.5, 14.0, 16.0, -SPAN - 7, SPAN + 7)
    if solid:
        return
    m.box("painted-metal #8f9694", -2.6, 2.6, 16.0, 18.2, 3, 8, chamfer=0.1)
    m.box(DARK, 1.0, 3.4, 11.2, 13.6, 9.0, 11.6, chamfer=0.1)
    if m.far:
        return
    for dx in (-0.8, 0.8):
        m.rod(DARK, [(dx, 14, 5.5), (dx, 6.0, 5.5)], 0.05, 4, up=(0, 0, 1))
    m.box(YELLOW, -1.4, 1.4, 5.2, 6.0, 4.9, 6.1, chamfer=0.1)
    m.bar(DARK, (-1.0, 5.2, 5.5), (-1.0, 3.6, 5.5), 0.22)
    m.bar(DARK, (1.0, 5.2, 5.5), (1.0, 3.6, 5.5), 0.22)
    for x in (-2.35, 2.35):
        handrail(m, (x, 16, -SPAN - 7), (x, 16, SPAN + 7), DARK, 1.0, 3.0)
    for s, turn in ((1, 90), (-1, -90)):
        with m.at(s * 2.2, 0, 0, turn):
            m.text(DARK, "GWENT STEEL   35 T", 1.2, 0, 14.4, 0, 0.03)
    for z in (-SPAN - 6.8, SPAN + 6.8):
        m.box("light-lantern #ff4030", -0.2, 0.2, 16.1, 16.5, z - 0.2, z + 0.2)


def siding(m: Model, solid: bool = False) -> None:
    """Track that wheels can cross: its ballast slopes up to the rails."""
    points = [(-2.4, -0.05), (-1.35, 0.16), (1.35, 0.16), (2.4, -0.05)]
    slot = "solid" if solid else BALLAST
    for (za, ya), (zb, yb) in zip(points, points[1:]):
        facing(m, slot, [(-20, ya, za), (20, ya, za), (20, yb, zb), (-20, yb, zb)], (0, 1, 0))
    if solid:
        return
    count = 62 if m.near else 0 if m.far else 21
    for i in range(count):
        x = -19.7 + i * 40 / count
        m.box("timber-weathered #4d4238", x - 0.13, x + 0.13, 0.1, 0.2, -1.25, 1.25, skip="b")
    for z in (-0.75, 0.75):
        m.box("painted-metal #7d6a5c", -20, 20, 0.16, 0.3 if not m.far else 0.28, z - 0.04, z + 0.04, skip="b")


def bogie(m: Model, x: float) -> None:
    sides = 14 if m.near else 8 if not m.far else 6
    m.box(DARK, x - 1.4, x + 1.4, 0.55, 1.15, -0.98, 0.98)
    for w in (-0.95, 0.95):
        for z in (-0.77, 0.77):
            with m.at(x + w, 0.72, z):
                ring = [(0.46 * math.cos(math.tau * i / sides), 0.46 * math.sin(math.tau * i / sides)) for i in range(sides)]
                m.loft("painted-metal #6f665c", [ring, ring], [-0.07, 0.07])


def slabs(m: Model, solid: bool = False) -> None:
    for i in range(3):
        x = -15.2 + i * 15.2
        if solid:
            m.box("solid", x - 7.2, x + 7.2, 0.3, 2.35, -1.35, 1.35)
            continue
        m.box("painted-metal #5a3a30", x - 7.2, x + 7.2, 1.15, 1.55, -1.3, 1.3)
        for s in (-4.8, 4.8):
            bogie(m, x + s)
        for k, (a, b) in enumerate(((-6.6, -0.4), (0.4, 6.6))):
            layers = (3, 2, 3, 1, 3, 2)[i * 2 + k]
            for j in range(layers):
                shift = m.random.uniform(-0.15, 0.15)
                m.box("rust #6d4a3c" if (i + j) % 2 else "rust #59423a", x + a + shift, x + b + shift, 1.6 + j * 0.27, 1.84 + j * 0.27, -0.95, 0.95)
        if not m.far:
            for s in (-7.5, 7.5):
                for z in (-0.86, 0.86):
                    m.box(DARK, x + s - 0.3, x + s + 0.3, 1.1, 1.4, z - 0.2, z + 0.2)
            for k in range(6):
                for z in (-1.3, 1.24):
                    m.box("painted-metal #5a3a30", x - 6.5 + k * 2.6 - 0.08, x - 6.5 + k * 2.6 + 0.08, 1.5, 2.3, z, z + 0.06, skip="b")


def loco(m: Model, solid: bool = False) -> None:
    if solid:
        m.box("solid", -5.4, 5.4, 0.3, 2.9, -1.35, 1.35)
        m.box("solid", -5.0, -2.4, 2.9, 3.9, -1.35, 1.35)
        return
    body = "painted-metal #1f4f7c"
    m.box(DARK, -5.4, 5.4, 0.9, 1.35, -1.3, 1.3)
    for x in (-3, 3):
        bogie(m, x)
    m.box(body, -2.4, 4.9, 1.35, 2.85, -0.95, 0.95, chamfer=0.12)
    m.box(body, -5.0, -2.4, 1.35, 3.9, -1.3, 1.3, chamfer=0.1)
    m.box("painted-metal #d9dad5", -5.1, -2.3, 3.85, 4.0, -1.4, 1.4)
    if m.far:
        return
    for turn, along in ((0, 1.3), (180, 1.3)):
        with m.at(-3.7, 0, 0, turn):
            m.box(DARK, -1.0, 1.0, 2.7, 3.6, along, along + 0.02, skip="k")
            m.box(YELLOW, -1.3, 1.3, 1.9, 2.2, along, along + 0.015, skip="k")
    for i in (0, 1, 2, 7, 8):
        for z in (-0.97, 0.95):
            m.box(DARK, -1.8 + i * 0.7, -1.4 + i * 0.7, 1.6, 2.5, z, z + 0.02)
    for s, turn in ((5.4, 90), (-5.4, -90)):
        with m.at(s, 0, 0, turn):
            for i in range(6):
                m.box(YELLOW if i % 2 else BLACK, -1.3 + i * 0.433, -0.867 + i * 0.433, 0.6, 1.35, 0, 0.05, skip="k")
            for x in (-0.86, 0.86):
                m.box(DARK, x - 0.2, x + 0.2, 0.95, 1.3, 0.05, 0.55)
    m.box("light-lantern", 4.9, 5.0, 2.2, 2.45, -0.15, 0.15)
    m.turned(DARK, [(0.16, 2.8), (0.16, 3.5)], 8, 2.6, 0)
    with m.at(1.4, 0, 0.95):
        lettering(m, YELLOW, "DUR 7", 0.55, 2.4, 0.4, 1.95, 0.03, 0.01)


def pipes(m: Model, solid: bool = False) -> None:
    """Fat rusty pipes on trestles that rise to cross the road, 7.5 m clear, on a truss."""
    legs = (-58, -44, -30, -17.5, 17.5, 30, 44, 58)
    low, high = 5.2, 9.2

    def top(x: float) -> float:
        return high if abs(x) < 20 else low

    if solid:
        for x in legs:
            m.box("solid", x - 0.4, x + 0.4, -0.8, top(x), -1.9, 1.9, skip="b")
        m.box("solid", -20, 20, high - 0.8, high + 2.6, -1.8, 1.8)
        for s in (-1, 1):
            m.box("solid", *sorted((s * 20, s * 60)), low, low + 1.4, -1.6, 1.6)
        return
    n = 10 if m.near else 7 if not m.far else 4
    for z, r, slot in ((-0.95, 0.6, PIPE), (0.45, 0.42, "rust #6a5a4c"), (1.35, 0.28, "painted-metal #8f8a7c")):
        way = [(-60, low + r, z), (-21.5, low + r, z), (-20.2, low + r + 0.8, z), (-20.2, high + r - 0.8, z), (-19, high + r, z), (19, high + r, z), (20.2, high + r - 0.8, z), (20.2, low + r + 0.8, z), (21.5, low + r, z), (60, low + r, z)]
        m.rod(slot, way, r, n, up=(0, 0, 1))
        if m.near:
            for i in range(20):
                x = -57 + i * 6
                if abs(abs(x) - 20) > 2:
                    y = top(x) + r
                    with m.at(x, y, z, 90):
                        ring = [((r + 0.08) * math.cos(math.tau * k / n), (r + 0.08) * math.sin(math.tau * k / n)) for k in range(n)]
                        m.loft(DARK, [ring, ring], [-0.07, 0.07])
    for x in legs:
        y = top(x)
        for s in (-1, 1):
            m.bar(RUST, (x, -0.8, s * 2.1), (x, y, s * 1.5), 0.3, caps=False)
            m.box(CONCRETE, x - 0.5, x + 0.5, -0.8, 0.3, s * 2.1 - 0.5, s * 2.1 + 0.5, skip="b")
        m.bar(RUST, (x, y - 0.1, -1.9), (x, y - 0.1, 1.9), 0.3)
        if not m.far:
            m.bar(RUST, (x, 0.3, -2.1), (x, y - 0.3, 1.5), 0.14, caps=False)
            m.bar(RUST, (x, 0.3, 2.1), (x, y - 0.3, -1.5), 0.14, caps=False)
    # The truss over the road.
    bays = 10 if not m.far else 4
    xs = [-20 + 40 * i / bays for i in range(bays + 1)]
    for z in (-1.75, 1.75):
        for y in (high - 0.6, high + 2.3):
            m.bar(RUST, (-20, y, z), (20, y, z), 0.24, caps=False)
        for i, (a, b) in enumerate(zip(xs, xs[1:])):
            m.bar(RUST, (a, high - 0.6 if i % 2 else high + 2.3, z), (b, high + 2.3 if i % 2 else high - 0.6, z), 0.16, caps=False)
            if not m.far:
                m.bar(RUST, (a, high - 0.6, z), (a, high + 2.3, z), 0.12, caps=False)
    if m.far:
        return
    for s, turn in ((1, 0), (-1, 180)):
        with m.at(0, 0, s * 1.75, turn):
            # Height signs.
            m.box("painted-metal #d8b72a", -1.5, 1.5, high - 1.0, high - 0.2, 0.1, 0.16, skip="k")
            lettering(m, BLACK, "7.5 m   24'-6\"", 0.34, 2.7, 0, high - 0.76, 0.16, 0.01)


def mast(m: Model, solid: bool = False) -> None:
    """62 m of angle iron with red lamps: the works' own radio mast."""
    if solid:
        m.box("solid", -2.2, 2.2, -0.6, 12, -2.2, 2.2, skip="b")
        m.box("solid", -1.2, 1.2, 12, 58, -1.2, 1.2, skip="b")
        return
    slot = "painted-metal #8a8f8d"
    lattice(m, slot, 2.4, 0.7, -0.6, 58, 18, 0.2)
    m.box(slot, -0.05, 0.05, 58, 63, -0.05, 0.05, skip="b")
    for y in (30.0, 56.0):
        w = 2.0 if y > 40 else 2.6
        m.box(GRATE, -w, w, y, y + 0.12, -w, w)
        if not m.far:
            for a, b in (((-w, -w), (w, -w)), ((w, -w), (w, w)), ((w, w), (-w, w)), ((-w, w), (-w, -w))):
                handrail(m, (a[0], y + 0.1, a[1]), (b[0], y + 0.1, b[1]), slot)
            for x, z, turn in ((w, 0, 90), (0, w, 0), (-w, 0.6, -90)):
                with m.at(x, y + 1.6, z, turn):
                    m.loft(WHITE, [[(0.9 * math.cos(math.tau * k / 14), 0.9 * math.sin(math.tau * k / 14)) for k in range(14)]] * 2, [0.15, 0.5])
        m.box("light-lantern #ff4030", -0.25, 0.25, y + 2.6, y + 3.1, -0.25, 0.25)
    m.box("light-lantern #ff4030", -0.2, 0.2, 63, 63.5, -0.2, 0.2)


def bank(x: float, z: float) -> float:
    """The slag bank: steep at -z, flat on top, and a long way down to +z that is smooth where cars land."""
    def ease(t: float) -> float:
        t = max(0.0, min(1.0, t))
        return t * t * (3 - 2 * t)

    # Up behind a steep face, level for a moment, then down at one in eleven.
    along = 3.5 * ease(z / 5) * max(0.0, min(1.0, 1 - (z - 12) / 40))
    side = ease((24 + 4 * math.sin(z * 0.09) - abs(x)) / 13)
    rough = 0.35 * (math.sin(x * 0.9 + z * 0.5) + math.sin(z * 1.1 - x * 0.6)) * ease((abs(x) - 8) / 5) * side
    return along * side + rough * min(1.0, along / 2)


def slag(m: Model, solid: bool = False) -> None:
    nx, nz = (28, 48) if m.near or solid else (16, 24) if not m.far else (10, 10)
    points, faces = [], []
    for j in range(nz + 1):
        for i in range(nx + 1):
            x, z = -28 + 56 * i / nx, 96 * j / nz
            edge = i in (0, nx) or j in (0, nz)
            points.append((x, bank(x, z) - (0.5 if edge else 0.0), z))
    for j in range(nz):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + nx + 1, a + nx + 2, a + 1))
    if solid:
        m.add("solid", points, faces)
        return
    track, rough = [], []
    for k, face in enumerate(faces):
        i = k % nx
        middle = abs(-28 + 56 * (i + 0.5) / nx) < 6.5
        (track if middle else rough).append(face)
    m.add("concrete-ground #6d675f", points, track)
    m.add("concrete-ground #544c46", points, rough)
    if m.far:
        return
    for _ in range(160 if m.near else 50):
        x, z = m.random.uniform(-26, 26), m.random.uniform(2, 92)
        if abs(x) < 7.5 or bank(x, z) < 0.3:
            continue
        s = m.random.uniform(0.2, 0.75)
        with m.at(x, bank(x, z), z, m.random.uniform(0, 360)):
            p = [(-s, -0.2, -s * 0.7), (s, -0.2, -s), (s * 0.8, -0.2, s), (-s * 0.9, -0.2, s * 0.8), (0.1 * s, s * m.random.uniform(0.5, 0.9), 0)]
            m.add(m.random.choice(("concrete-ground #6f665e", "rust #6a4a3a", "concrete-ground #3f3a37")), p, [(1, 0, 4), (2, 1, 4), (3, 2, 4), (0, 3, 4)])


def office(m: Model, solid: bool = False) -> None:
    """Three storeys in a curve, dark grey, with a roof that tips up. It stands by the gate."""
    r0, r1, a0, a1 = 22.0, 34.0, math.radians(58), math.radians(122)
    n = 14 if m.near else 9 if not m.far else 4
    high = 11.4
    cz = -30.0

    def arc(r: float) -> list[Point]:
        return [(r * math.cos(a1 + (a0 - a1) * i / n), cz + r * math.sin(a1 + (a0 - a1) * i / n)) for i in range(n + 1)]

    outer, inner = arc(r1), arc(r0)
    grey, pale = "steel-cladding #5d6468", "steel-cladding #a2a8aa"
    plan = [*outer, *inner[::-1]]
    if solid:
        m.prism("solid", plan, FOOT, high)
        return
    m.prism(grey, plan, FOOT, high, top=True)
    for face, sign_ in ((outer, 1), (inner, -1)):
        for (ax, az), (bx, bz) in zip(face, face[1:]):
            wide = math.dist((ax, az), (bx, bz))
            turn = math.degrees(math.atan2(-(bz - az), bx - ax)) + (0 if sign_ > 0 else 180)
            with m.at((ax + bx) / 2, 0, (az + bz) / 2, turn):
                for k in range(3):
                    y = 0.9 + k * 3.6
                    m.glass("office", -wide / 2 + 0.25, wide / 2 - 0.25, y, y + 1.9, 0.03, y - 0.8)
                    m.box(pale, -wide / 2, wide / 2, y + 2.05, y + 2.5, 0, 0.12, skip="k")
                    if m.near:
                        for x in (-wide / 6, wide / 6):
                            m.box(DARK, x - 0.03, x + 0.03, y, y + 1.9, 0.03, 0.08, skip="kbt")
    # The roof overhangs the front and rises to one end.
    lift = [high + 0.3 + 1.8 * i / n for i in range(n + 1)]
    over, under = arc(r1 + 1.8), arc(r0 - 0.4)
    for i in range(n):
        for way in (1, -1):
            d = 0.3 if way > 0 else 0.0
            facing(m, "painted-metal #2f3436", [(over[i][0], lift[i] + d, over[i][1]), (over[i + 1][0], lift[i + 1] + d, over[i + 1][1]), (under[i + 1][0], lift[i + 1] + d, under[i + 1][1]), (under[i][0], lift[i] + d, under[i][1])], (0, way, 0))
        for line, out in ((over, 1), (under, -1)):
            (ax, az), (bx, bz) = line[i], line[i + 1]
            facing(m, pale, [(ax, lift[i], az), (bx, lift[i + 1], bz), (bx, lift[i + 1] + 0.3, bz), (ax, lift[i] + 0.3, az)], ((ax + bx) * out, 0, ((az + bz) / 2 - cz) * out))
        for line, out in ((outer, 1), (inner, -1)):
            (ax, az), (bx, bz) = line[i], line[i + 1]
            facing(m, grey, [(ax, high, az), (bx, high, bz), (bx, lift[i + 1], bz), (ax, lift[i], az)], ((ax + bx) * out, 0, ((az + bz) / 2 - cz) * out))
    m.box(DARK, -2.2, 2.2, 0, 2.7, cz + r1 - 0.2, cz + r1 + 0.25, skip="b")
    m.box("light-sign", -4, 4, 2.9, 3.6, cz + r1 + 0.1, cz + r1 + 0.3)
    if not m.far:
        lettering(m, "painted-metal #1f3f7a", "GWAITH DUR LLAN-WERN", 0.36, 7.4, 0, 3.07, cz + r1 + 0.3, 0.02)
    # The name on a low wall, as at the real gate.
    m.box("blue-brick", -7, 7, -0.6, 1.9, 9.6, 10.0, skip="b")
    m.box(WHITE, -6.4, 6.4, 0.5, 1.6, 10.0, 10.05, skip="k")
    if not m.far:
        lettering(m, "painted-metal #1f3f7a", "LLAN-WERN STEELWORKS", 0.62, 11.8, 0, 0.75, 10.05, 0.02)


ARMS = ((27.0, 6.4), (33.5, 8.2), (40.0, 5.6))


def melt(m: Model, solid: bool = False) -> None:
    """The steel plant, where iron from the furnace became steel: the tallest shed of the works, with a glow in its door."""
    x, z, high = 16.0, 42.0, 41.0
    grey, tan = "steel-cladding #5f6666", "steel-cladding #b39a6c"
    if solid:
        m.box("solid", -x, x, FOOT, high, -z, z, skip="b")
        m.box("solid", x, x + 13, FOOT, 19, -z + 6, z - 14, skip="b")
        return
    for sx, sz, along, turn in ((0, 1, x, 0), (0, -1, x, 180), (1, 0, z, 90), (-1, 0, z, -90)):
        with m.at(sx * x, 0, sz * z, turn):
            facing(m, BASE, [(-along, FOOT, 0), (along, FOOT, 0), (along, 3, 0), (-along, 3, 0)], (0, 0, 1))
            facing(m, grey, [(-along, 3, 0), (along, 3, 0), (along, 33, 0), (-along, 33, 0)], (0, 0, 1))
            facing(m, tan, [(-along, 33, 0), (along, 33, 0), (along, high, 0), (-along, high, 0)], (0, 0, 1))
            m.box(DARK, -along, along, 20.6, 23.0, 0, 0.1, skip="kb")
            for i in range(round(along / 3)):
                if (i * 5 + round(along)) % 7 in (0, 2, 3, 5):
                    m.box("light-sign #ffb45c", -along + 2 + i * 6, -along + 4.6 + i * 6, 21.1, 22.5, 0.1, 0.14, skip="kb")
            ribs(m, grey, -along, along, 3, 33, 0, 1.6)
            if not m.far:
                for i in range(round(along / 6) + 1):
                    xx = -along + 2 * along * i / round(along / 6)
                    m.box(DARK, xx - 0.2, xx + 0.2, 0, high, 0, 0.25, skip="kb")
    flat(m, "roofing-felt #4b4e4f", [(-x, -z), (x, -z), (x, z), (-x, z)], high)
    # The lean-to for scrap, a ventilator along the roof and three stacks through it.
    x1, z0, z1 = x + 13, -z + 6, z - 14
    for corners, out in (([(x, z0), (x1, z0)], (0, 0, -1)), ([(x, z1), (x1, z1)], (0, 0, 1)), ([(x1, z0), (x1, z1)], (1, 0, 0))):
        (ax, az), (bx, bz) = corners
        facing(m, grey, [(ax, FOOT, az), (bx, FOOT, bz), (bx, 15 if bx == x1 else 19, bz), (ax, 15 if ax == x1 else 19, az)], out)
    facing(m, "steel-cladding #7f8584", [(x, 19, z0), (x1, 15, z0), (x1, 15, z1), (x, 19, z1)], (0.3, 1, 0))
    m.box(DARK, -5, 5, high, high + 2.4, -z + 5, z - 5, skip="b")
    m.box(tan, -6, 6, high + 2.4, high + 3.2, -z + 4, z - 4)
    for zz in (-24, -4, 16):
        m.turned("rust #4a3a33", [(1.7, high - 1), (1.7, 58), (1.95, 58.2), (1.95, 60), (1.5, 60), (1.5, 58.5)], 14 if m.near else 9 if not m.far else 6, -10.5, zz)
    m.box("light-lantern #ff4030", -10.8, -10.2, 60.0, 60.5, -4.3, -3.7)
    # The door that the ladles go through.
    with m.at(0, 0, z):
        m.box("painted-metal #2a1a12", -5, 5, 0, 9, 0, 0.12, skip="kb")
        m.box("light-lantern #ff7a2a", -4.4, 4.4, 0.4, 2.4, 0.12, 0.16, skip="kb")
        if not m.far:
            for sx in (-5.4, 5.0):
                m.box(YELLOW, sx, sx + 0.4, 0, 9.4, 0, 0.35, skip="kb")
            m.text(WHITE, "SEREN 4", 2.2, 0, 26.4, 0.1, 0.05)


def flare(m: Model, solid: bool = False) -> None:
    """A flare: waste gas burns at its tip by day and night."""
    if solid:
        m.box("solid", -0.6, 0.6, -0.6, 48, -0.6, 0.6, skip="b")
        return
    lattice(m, "painted-metal #8a8f8d", 2.6, 0.8, -0.6, 45, 11, 0.2)
    m.turned(RUST, [(0.45, -0.5), (0.45, 48), (0.7, 48.2), (0.7, 50), (0.4, 50)], 8 if not m.far else 5)
    m.turned("light-lantern #ff8a32", [(0.0, 49.6), (1.2, 51.2), (1.5, 53.2), (0.8, 56.8), (0.0, 60.0)], 7 if not m.far else 5, 0.2, 0)


def pylon(m: Model, params: dict, solid: bool = False) -> None:
    """The big ones that march over the levels to the power station at Uskmouth. Wires run along x."""
    span = params["span"]
    if solid:
        for sx in (-1, 1):
            for sz in (-1, 1):
                m.bar("solid", (sx * 3.9, -0.8, sz * 3.9), (sx * 1.3, 24, sz * 1.3), 0.4)
        m.box("solid", -1, 1, 24, 46, -1, 1)
        return
    slot = "painted-metal #7d8587"
    lattice(m, slot, 4.0, 1.3, -0.8, 24, 5, 0.26)
    lattice(m, slot, 1.3, 0.35, 24, 47, 9, 0.17)
    for y, wide in ARMS:
        for s in (-1, 1):
            tip = (0, y + 0.3, s * wide)
            for x in (-0.9, 0.9):
                m.bar(slot, (x, y, s * 0.9), tip, 0.14, caps=False)
                m.bar(slot, (x, y + 2.0, s * 0.8), tip, 0.12, caps=False)
            if not m.far:
                m.turned("painted-metal #6d5a4a", [(0.05, y - 2.2), (0.17, y - 1.9), (0.17, y - 0.2), (0.05, y + 0.2)], 6 if m.near else 4, 0, s * wide)
    if m.near:
        with m.at(0, 0, 3.75):
            m.box("painted-metal #d8b72a", -0.3, 0.3, 2.2, 2.8, 0, 0.03)
    if not span:
        return
    steps = 14 if m.near else 7 if not m.far else 3
    wires = [(y - 2.2, s * wide) for y, wide in ARMS for s in (-1, 1)] + [(47.0, 0.0)]
    for y, z in wires:
        points = [(span * i / steps, y - 5.0 * 4 * (i / steps) * (1 - i / steps), z) for i in range(steps + 1)]
        for a, b in zip(points, points[1:]):
            m.sweep(BLACK, [a, b], [(-0.045, -0.03), (0.045, -0.03), (0.0, 0.05)], caps=False)


def culvert(m: Model, solid: bool = False) -> None:
    """A brick headwall with a round pipe, a rail on top and an iron paddle. The water is at +z."""
    slot = "solid" if solid else "blue-brick"
    m.box(slot, -5.5, 5.5, -2.4, 0.35, -0.5, 0.0, skip="b")
    for s in (-1, 1):
        m.box(slot, *sorted((s * 5.0, s * 5.5)), -2.4, 0.15, 0, 2.6, skip="bk")
    if solid:
        m.box("solid", -5.5, 5.5, 0.35, 1.4, -0.3, -0.2)
        return
    m.box(CONCRETE, -5.7, 5.7, 0.35, 0.5, -0.62, 0.12)
    if m.far:
        return
    ring = [(1.0 * math.cos(math.tau * i / 18), -1.2 + 1.0 * math.sin(math.tau * i / 18)) for i in range(18)]
    m.add(BLACK, [(x, y, 0.03) for x, y in ring], [tuple(range(18))])
    m.frame("brown-brick", ring, 0.24, 0.0, 0.09)
    handrail(m, (-5.4, 0.5, -0.25), (5.4, 0.5, -0.25), STEEL, 1.0, 1.8)
    for x in (-0.75, 0.75):
        m.box(DARK, x - 0.05, x + 0.05, -0.4, 1.9, 0.12, 0.22, skip="b")
    m.box(DARK, -0.8, 0.8, 1.8, 1.92, 0.1, 0.24)
    m.box("rust", -0.7, 0.7, -0.6, 0.5, 0.13, 0.2)
    m.rod(DARK, [(0, 0.5, 0.17), (0, 2.3, 0.17)], 0.035, 5, up=(0, 0, 1))


PLAIN = {"coils": coils, "goliath": goliath, "siding": siding, "slabs": slabs, "loco": loco, "pipes": pipes, "mast": mast, "slag": slag, "office": office, "culvert": culvert, "melt": melt, "flare": flare}
WITH = {"shed": shed, "pylon": pylon}


def build(params: dict) -> None:
    name = params["part"]
    if name in WITH:
        part = WITH[name]
        build_levels(lambda m: part(m, params), lambda m: part(m, params, True), 3, seed=8)
    else:
        part = PLAIN[name]
        build_levels(part, lambda m: part(m, True), 3, seed=8)
