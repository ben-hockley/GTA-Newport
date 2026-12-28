"""Newport Arcade (1893) with its neighbours on High Street: pale stone fronts in the French style, a glass-roofed
passage between two rows of blue shops, and a yellow brick end with a great glazed arch.

y 0 is the pavement at the middle of the High Street front, and z 0 that front. `slope` is the rise of the street
to the right, and `rise` how much higher the far end lies.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from fronts import chimney  # noqa: E402
from parts import Model, arch, build_levels, rect  # noqa: E402
from street import balustrade, cornice, finial, light, mansard, pierced, rounded, segment, shopfront  # noqa: E402

STONE = "bath-stone #bba780"
PALE = "bath-stone #cdbd9a"
BUFF = "yellow-brick"
GLAZED = "painted-metal #cfcab8"
PAINT = "painted-metal #dcd9cd"
BLUE = "painted-metal #1d2f7a"
NAVY = "painted-metal #1b2a4a"
GOLD = "painted-metal #c2a45a"
CREAM = "painted-metal #ddd2ac"
IRON = "painted-metal #16191c"
GREEN = "painted-metal #2c4a3c"
SLATE = "slate-roof"
LEAD = "painted-metal #62686b"
CLEAR = "glass-clear"
SIGN = "light-sign"

WAY = 2.1
"""Half the width of the passage."""
MID = 4.2
"""Half the width of the arcade's own front."""
HALF = 11.4
FIRST, SECOND, EAVES, TOP = 4.0, 7.6, 11.0, 14.2
FRONT_BACK = -8.0
END = -36.0
SHOP_TOP, UPPER, ROOF = 3.3, 6.1, 8.1


def make(params: dict):
    slope, rise = params["slope"], params["rise"]
    foot = lambda x: slope * x  # noqa: E731
    floor = lambda z: rise * max(0.0, min(1.0, z / END))  # noqa: E731

    def bay_window(m: Model, x: float, y: float, wide: float, high: float, out: float = 0.55) -> None:
        """A shallow stone bay with slanting sides."""
        plan = [(x - wide / 2, 0), (x - wide / 2 + 0.45, out), (x + wide / 2 - 0.45, out), (x + wide / 2, 0)]
        m.prism(PALE, plan, y - 0.35, y + 0.75, bottom=True)
        m.prism(PALE, plan, y + high - 0.4, y + high, bottom=True)
        for (ax, az), (bx, bz) in zip(plan, plan[1:]):
            size = math.hypot(bx - ax, bz - az)
            m.add("glass-office", [(ax, y + 0.75, az), (bx, y + 0.75, bz), (bx, y + high - 0.4, bz), (ax, y + high - 0.4, az)], [(0, 1, 2, 3)], [[(0.4, 0.75), (0.4 + size, 0.75), (0.4 + size, high - 0.4), (0.4, high - 0.4)]])
        if m.far:
            return
        posts = [*plan, (x - (wide / 2 - 0.45) / 3, out), (x + (wide / 2 - 0.45) / 3, out)]
        for px, pz in posts:
            m.box(PALE, px - 0.09, px + 0.09, y + 0.7, y + high - 0.35, pz - 0.09, pz + 0.07, skip="bt")
        if m.near:
            m.box(PALE, x - wide / 2 + 0.4, x + wide / 2 - 0.4, y + high - 1.05, y + high - 0.97, out - 0.05, out + 0.05, skip="klr")
            for side in (-1, 1):
                m.box(PALE, x + side * (wide / 2 - 0.55) - 0.12, x + side * (wide / 2 - 0.55) + 0.12, y - 0.95, y - 0.3, 0, out - 0.05, skip="k", chamfer=0.14)

    def dormer(m: Model, x: float, wide: float, round_top: bool, lights: int) -> None:
        y = EAVES + 0.5
        half = wide / 2
        high = 2.1
        if m.far:
            m.box(PALE, x - half, x + half, y, y + high + 0.4, -1.4, 0.0, skip="kb")
            m.glass("office", x - half + 0.3, x + half - 0.3, y + 0.4, y + high - 0.1, 0.02, y - 0.5)
            return
        holes = [rounded(m, x + (i - (lights - 1) / 2) * 1.05, y + 0.4, 0.8, 1.5) for i in range(lights)]
        m.panel(PALE, rect(x - half, x + half, y, y + high), holes, 0, -1.6, inside="")
        for hole in holes:
            light(m, "office", hole, PAINT, 0.18, y - 0.5, (0.5,), (0.45,))
        m.box(PALE, x - half - 0.12, x + half + 0.12, y + high, y + high + 0.2, -1.5, 0.18, skip="k")
        if round_top:
            m.panel(PALE, [(x - half, y + high + 0.2), (x + half, y + high + 0.2), *segment(x, y + high + 0.2, wide, wide * 0.3, 8)[1:-1]], [], 0.1, -0.5)
        else:
            m.panel(PALE, [(x - half - 0.1, y + high + 0.2), (x + half + 0.1, y + high + 0.2), (x, y + high + 0.2 + wide * 0.36)], [], 0.1, -0.5)
        finial(m, PALE, x, y + high + 0.15 + wide * 0.33, -0.1, 0.8)

    def neighbour(m: Model, x0: float, x1: float, names, tall: bool) -> None:
        """Two shops with offices above, on one side of the arcade."""
        step = (x1 - x0) / 2
        holes = []
        for i in range(2):
            x = x0 + step * (i + 0.5)
            if tall:
                holes += [rounded(m, x, SECOND + 0.65, 2.0, 2.4)]
            else:
                holes += [rounded(m, x + dx, SECOND + 0.65, 0.85, 2.1) for dx in (-1.1, 0, 1.1)]
        pierced(m, STONE, PALE, rect(x0, x1, FIRST - 0.2, EAVES), holes, 0.24)
        for hole in holes:
            light(m, "office", hole, PAINT, 0.22, SECOND, (0.5,), (0.45,))
            if m.near:
                m.frame(PALE, hole, 0.16, -0.02, 0.07, sill=False)
        for i, (name, paint, door) in enumerate(names):
            a, b = x0 + step * i, x0 + step * (i + 1)
            x = (a + b) / 2
            shopfront(m, a + 0.12, b - 0.12, FIRST - 0.25, paint, CREAM, name, foot=foot, door=door, fascia=0.72)
            bay_window(m, x, FIRST + 0.45, step - 0.7, 2.75)
            if not m.far:
                with m.at(0, 0, 0.3):
                    balustrade(m, PALE, x - step / 2 + 0.55, x + step / 2 - 0.55, FIRST + 3.2, 0, 0.6)
                for px in (a, b)[: i + 1]:
                    m.box(PALE, max(x0, px - 0.22), min(x1, px + 0.22), FIRST - 0.2, EAVES - 0.2, -0.05, 0.13, skip="kbt")
            dormer(m, x, 2.5, i == 0, 2 if not tall else 1)

    def centre(m: Model) -> None:
        """The arcade's own front: a wide archway between two slanting bays."""
        # The shops at both sides fill the wall below.
        crown = segment(0, 3.2, 2 * WAY, 0.75, 8 if m.near else 4)[::-1]
        m.panel(STONE, [(-MID, 2.9), (-WAY, 2.9), *crown, (WAY, 2.9), (MID, 2.9), (MID, FIRST + 0.2), (-MID, FIRST + 0.2)], [], 0, -0.5, inside="")
        for side in (-1, 1):
            m.box(PALE, *sorted((side * WAY, side * (WAY + 0.14))), -0.6, 3.0, -0.5, 0.1, skip="bt")
        holes = [arch(dx, SECOND + 0.6, 0.85, 2.1, 0.22, 3) for dx in (-1.1, 0, 1.1)] + [rounded(m, side * 3.1, SECOND + 0.6, 0.95, 2.25) for side in (-1, 1)]
        pierced(m, STONE, PALE, rect(-MID, MID, FIRST + 0.2, EAVES), holes, 0.24)
        for hole in holes:
            light(m, "office", hole, PAINT, 0.22, SECOND, (0.5,), (0.45,))
            if m.near:
                m.frame(PALE, hole, 0.13, -0.02, 0.07, sill=False)
        for side in (-1, 1):
            shopfront(m, *sorted((side * (WAY + 0.1), side * (MID - 0.05))), 3.3, BLUE, CREAM, foot=foot, fascia=0.6, out=0.06)
            bay_window(m, side * 3.05, FIRST + 0.5, 2.1, 2.7, 0.6)
        m.glass("office", -1.85, 1.85, FIRST + 1.2, FIRST + 2.8, 0.03, FIRST)
        if m.far:
            m.box(BLUE, -WAY, WAY, FIRST + 0.0, FIRST + 0.75, 0, 0.2, skip="k")
            dormer(m, 0, 3.2, True, 2)
            return
        for x in (-1.85, -0.62, 0.62, 1.85):
            m.box(PALE, x - 0.08, x + 0.08, FIRST + 1.1, FIRST + 2.9, 0, 0.12, skip="kbt")
        m.box(PALE, -1.93, 1.93, FIRST + 2.8, FIRST + 2.98, 0, 0.16, skip="k")
        balustrade(m, PALE, -2.0, 2.0, SECOND - 0.1, 0.16, 0.65)
        # The name over the archway.
        m.box(BLUE, -WAY - 0.1, WAY + 0.1, FIRST + 0.12, FIRST + 0.82, 0, 0.16, skip="k")
        m.box(GOLD, -WAY - 0.14, WAY + 0.14, FIRST + 0.8, FIRST + 0.88, 0, 0.22, skip="k")
        m.box(GOLD, -WAY - 0.14, WAY + 0.14, FIRST + 0.06, FIRST + 0.13, 0, 0.2, skip="k")
        m.text(SIGN, "PORT CITY ARCADE", 0.31, 0, FIRST + 0.31, 0.16, 0.04)
        for x in (-MID, MID):
            m.box(PALE, x - 0.2, x + 0.2, -0.6, EAVES - 0.2, -0.05, 0.16, skip="kbt")
        dormer(m, 0, 3.2, True, 2)
        for side in (-1, 1):
            dormer(m, side * 3.1, 1.5, False, 1)

    def front(m: Model) -> None:
        centre(m)
        neighbour(m, -HALF, -MID, (("TŶ TE", GREEN, 0.75), ("HARP & HALE", NAVY, 0.25)), False)
        neighbour(m, MID, HALF, (("USK OPTICS", "painted-metal #6b1f24", 0.75), ("GORWEL", BLUE, 0.25)), True)
        for y, high, out in ((FIRST + 3.35, 0.2, 0.16),):
            m.box(PALE, -HALF, -MID, y, y + high, -0.05, out, skip="k")
            m.box(PALE, MID, HALF, y, y + high, -0.05, out, skip="k")
        cornice(m, PALE, -HALF, HALF, EAVES - 0.2, 0.6, 0.6)
        mansard(m, SLATE, LEAD, -HALF, HALF, FRONT_BACK, EAVES + 0.35, TOP, 1.3)
        for x in (-HALF, HALF):
            with m.at(x, 0, FRONT_BACK / 2, 90 if x > 0 else -90):
                h = -FRONT_BACK / 2
                m.panel(BUFF, rect(-h, h, -0.9, EAVES + 0.4))
        m.box(SLATE, -HALF, HALF, EAVES + 0.4, TOP - 0.02, FRONT_BACK, -1.32, skip="bftk")
        with m.at(0, 0, FRONT_BACK, 180):
            m.panel(BUFF, rect(-HALF, HALF, -0.9, TOP), [rect(-WAY - 0.02, WAY + 0.02, -0.8, 4.0)])
            for x in (-9.4, -6.4, 6.4, 9.4):
                for y in (1.2, FIRST + 0.9, SECOND + 0.8):
                    m.glass("office", x - 0.5, x + 0.5, y, y + 1.6, 0.02, y - 0.9)
        for x, z in ((-MID, -3.4), (MID, -3.4), (-HALF + 0.5, -4.6), (HALF - 0.5, -4.6)):
            chimney(m, BUFF, PALE, x, z, TOP - 0.3, TOP + 2.3, 0.8, 2.2, 3)

    def lane(m: Model) -> None:
        """The passage under the front building, then the long glass roof between the shops."""
        z0, z1 = FRONT_BACK, END
        m.add("paving-slabs", [(-WAY, floor(0), 0.1), (WAY, floor(0), 0.1), (WAY, floor(z1), z1 - 0.1), (-WAY, floor(z1), z1 - 0.1)], [(0, 1, 2, 3)])
        m.add(CREAM, [(-WAY, 4.0, -0.4), (WAY, 4.0, -0.4), (WAY, 4.0, z0), (-WAY, 4.0, z0)], [(3, 2, 1, 0)])
        for side in (-1, 1):
            m.box(CREAM, *sorted((side * WAY, side * (WAY + 0.1))), 3.0, 4.0, z0, -0.4, skip="tfkr" if side > 0 else "tfkl")
        # Eight shops on each side.
        count = 8
        names = [["Y GEMYDD", "TRADING POST", "INKWELL", "MODELS", "CAFFI NEUADD", "BUTTON BOX", "STAMPS", "TEILWRIAID"], ["CLOCKS", "SIOP SIARAD", "TOBACCO JAR", "GUITARS", "RUGBY REBORN", "LLWYAU", "THE BARBERS", "COMICS"]]
        step = (-z1 - 0.6) / count
        for k, side in enumerate((-1, 1)):
            for i in range(count):
                z = -0.5 - step * (i + 0.5)
                paint = (BLUE, NAVY)[i % 2] if k == 0 else (NAVY, BLUE)[i % 2]
                base = floor(z)
                with m.at(side * (WAY + 0.12), base, z, -side * 90):
                    shopfront(m, -step / 2, step / 2, SHOP_TOP - base * 0.6, paint, CREAM, names[k][i], fascia=0.55, door=0.78 if i % 2 else 0.22, out=0.0)
        if m.far:
            for side in (-1, 1):
                m.box(GLAZED, *sorted((side * (WAY + 0.1), side * 7.0)), -0.8, UPPER, z1, z0, skip="bfk")
                m.add(SLATE, [(side * 7.0, UPPER - 0.4, z0), (side * 7.0, UPPER - 0.4, z1), (side * (WAY + 0.1), UPPER + 1.0, z1), (side * (WAY + 0.1), UPPER + 1.0, z0)], [(0, 1, 2, 3) if side > 0 else (3, 2, 1, 0)])
            m.add("glass-roof", [(-WAY - 0.3, UPPER, z0), (0, ROOF, z0), (WAY + 0.3, UPPER, z0), (-WAY - 0.3, UPPER, z1), (0, ROOF, z1), (WAY + 0.3, UPPER, z1)], [(0, 1, 4, 3), (1, 2, 5, 4)])
            return
        # The upper floors stand back on the right behind a gallery, and have bay windows on the left.
        left, right = -WAY - 0.1, WAY + 1.1
        m.box(GLAZED, left - 0.2, left, SHOP_TOP, UPPER, z1, z0, skip="lbtfk")
        m.box(GLAZED, right, right + 0.2, SHOP_TOP, UPPER, z1, z0, skip="rbtfk")
        m.box(CREAM, WAY + 0.1, right, SHOP_TOP + 0.02, SHOP_TOP + 0.12, z1, z0, skip="lrfk")
        bays = count - 2
        for i in range(bays):
            z = z0 - (z0 - z1) * (i + 0.5) / bays
            with m.at(left, 0, z, 90):
                plan = [(-0.95, 0), (-0.6, 0.5), (0.6, 0.5), (0.95, 0)]
                m.prism(CREAM, plan, SHOP_TOP + 0.25, SHOP_TOP + 0.8, bottom=True)
                m.prism(NAVY, plan, UPPER - 0.35, UPPER - 0.1, bottom=True)
                for (ax, az), (bx, bz) in zip(plan, plan[1:]):
                    size = math.hypot(bx - ax, bz - az)
                    m.add("glass-home", [(ax, SHOP_TOP + 0.8, az), (bx, SHOP_TOP + 0.8, bz), (bx, UPPER - 0.35, bz), (ax, UPPER - 0.35, az)], [(0, 1, 2, 3)], [[(0.4, 0.8), (0.4 + size, 0.8), (0.4 + size, 2.4), (0.4, 2.4)]])
                for px, pz in (*plan, (0, 0.5)):
                    m.box(CREAM, px - 0.05, px + 0.05, SHOP_TOP + 0.8, UPPER - 0.35, pz - 0.05, pz + 0.05, skip="bt")
            with m.at(right, 0, z, -90):
                light(m, "home", rect(-0.5, 0.5, SHOP_TOP + 0.85, UPPER - 0.45), CREAM, -0.04, SHOP_TOP, (0.5,), (0.5,))
        # The gallery's iron railing, and two bridges across.
        def rail(a, b) -> None:
            length = math.dist(a, b)
            for y, size in ((0.95, 0.06), (0.14, 0.04)):
                m.bar(NAVY, (a[0], a[1] + y, a[2]), (b[0], b[1] + y, b[2]), size)
            if not m.near:
                m.bar(IRON, (a[0], a[1] + 0.55, a[2]), (b[0], b[1] + 0.55, b[2]), 0.03, 0.1)
                return
            for i in range(round(length / 0.34)):
                t = (i + 0.5) * 0.34 / length
                x, y, z = (a[k] + (b[k] - a[k]) * t for k in range(3))
                m.box(IRON, x - 0.012, x + 0.012, y + 0.14, y + 0.95, z - 0.012, z + 0.012, skip="bt")
                along = (b[0] - a[0]) / length, (b[2] - a[2]) / length
                ring = [(x + along[0] * (0.17 + 0.13 * math.cos(math.tau * q / 8)), y + 0.52 + 0.2 * math.sin(math.tau * q / 8), z + along[1] * (0.17 + 0.13 * math.cos(math.tau * q / 8))) for q in range(8)]
                m.rod(IRON, ring, 0.012, 3, up=(along[1], 0, -along[0]), closed=True)
        rail((WAY + 0.16, SHOP_TOP + 0.12, z0 - 0.1), (WAY + 0.16, SHOP_TOP + 0.12, z1 + 0.2))
        for z in (z0 - 9.2, z0 - 19.6):
            m.box(CREAM, left, right, SHOP_TOP - 0.02, SHOP_TOP + 0.14, z - 0.7, z + 0.7, skip="lr")
            m.box(GOLD, left, WAY + 0.1, SHOP_TOP + 0.0, SHOP_TOP + 0.16, z - 0.74, z - 0.7, skip="lrf")
            m.box(GOLD, left, WAY + 0.1, SHOP_TOP + 0.0, SHOP_TOP + 0.16, z + 0.7, z + 0.74, skip="lrk")
            for dz in (-0.66, 0.66):
                rail((left, SHOP_TOP + 0.14, z + dz), (WAY + 0.1, SHOP_TOP + 0.14, z + dz))
        # King posts under the glass.
        eave0, eave1 = left - 0.1, right + 0.1
        ridge = (eave0 + eave1) / 2
        slope_up = lambda x: UPPER + (ROOF - UPPER) * (1 - abs(x - ridge) / (eave1 - ridge))  # noqa: E731
        for a, b in ((eave0, ridge), (ridge, eave1)):
            m.add(CLEAR, [(a, slope_up(a), z0), (b, slope_up(b), z0), (b, slope_up(b), z1), (a, slope_up(a), z1)], [(0, 1, 2, 3)])
        frames = 12 if m.near else 6
        for i in range(frames + 1):
            z = z0 - 0.1 - (z0 - z1 - 0.2) * i / frames
            m.bar(CREAM, (eave0, UPPER, z), (eave1, UPPER, z), 0.12, 0.16)
            m.bar(CREAM, (ridge, UPPER, z), (ridge, ROOF, z), 0.12)
            for edge in (eave0, eave1):
                m.bar(CREAM, (edge, UPPER - 0.05, z), (ridge, ROOF - 0.05, z), 0.1, 0.16)
                m.bar(CREAM, (ridge, UPPER + 0.1, z), ((ridge + edge) / 2, (UPPER + ROOF) / 2, z), 0.08)
        if m.near:
            bars = 60
            for i in range(bars):
                z = z0 - (z0 - z1) * (i + 0.5) / bars
                for edge in (eave0, eave1):
                    m.bar(PAINT, (edge, UPPER + 0.03, z), (ridge, ROOF + 0.03, z), 0.035, 0.05, caps=False)
        m.box(CREAM, ridge - 0.08, ridge + 0.08, ROOF - 0.1, ROOF + 0.1, z1, z0, skip="fk")
        # Green lanterns down the middle.
        for i in range(6):
            z = -2.4 - i * 6.1
            top = 3.95 if z > z0 else UPPER
            y = 3.0 + floor(z) if z > z0 else 3.9 + floor(z)
            m.rod(IRON, [(0, y + 0.4, z), (0, top, z)], 0.012, 3, up=(0, 0, 1))
            m.turned("light-lantern", [(0.1, y - 0.28), (0.23, y + 0.16)], 6, 0, z)
            m.turned(GREEN, [(0.27, y + 0.16), (0.2, y + 0.26), (0.05, y + 0.42), (0, y + 0.44)], 6, 0, z)
            m.turned(GREEN, [(0, y - 0.36), (0.05, y - 0.34), (0.12, y - 0.27), (0, y - 0.27)], 6, 0, z)
        # The outer walls and the lean-to roofs of the shops, which only the yards see.
        for side, inner in ((-1, left - 0.2), (1, right + 0.2)):
            x = side * 7.0
            with m.at(x, 0, (z0 + z1) / 2, side * 90):
                h = (z0 - z1) / 2
                m.panel(BUFF, rect(-h, h, -0.9, UPPER - 0.6))
                for i in range(6):
                    px = -h + 2.4 + i * 4.6
                    m.glass("store", px - 0.5, px + 0.5, 3.6, 4.9, 0.02, 3)
            m.add(SLATE, [(x + side * 0.2, UPPER - 0.7, z0), (x + side * 0.2, UPPER - 0.7, z1), (inner, UPPER + 0.15, z1), (inner, UPPER + 0.15, z0)], [(0, 1, 2, 3) if side > 0 else (3, 2, 1, 0)])

    def far_end(m: Model) -> None:
        """The yellow brick end, two storeys high, with the stone arch that everybody photographs."""
        half = 7.0
        up = floor(END)
        with m.at(0, up, END, 180):
            top = UPPER + 0.9
            opening = [(-WAY, 3.3), (WAY, 3.3), (WAY, 7.0), *[(p, q) for p, q in segment(0, 7.0, 2 * WAY, 1.5, 12 if m.near else 6)][1:-1], (-WAY, 7.0)]
            holes = [rect(side * x - 0.45, side * x + 0.45, 4.35, 5.95) for side in (-1, 1) for x in (3.6, 4.75, 6.05)]
            # Shops fill the wall below, on both sides of the way in.
            outline = [(-half, 3.3), (-WAY, 3.3), *segment(0, 7.0, 2 * WAY, 1.5, 12 if m.near else 6)[::-1], (WAY, 3.3), (half, 3.3), (half, top), (WAY + 0.9, top), (WAY + 0.9, 9.4), (-WAY - 0.9, 9.4), (-WAY - 0.9, top), (-half, top)]
            m.panel(BUFF, outline, [] if m.far else holes, 0, -0.45, reveal=STONE, inside="")
            for side in (-1, 1):
                m.box(STONE, *sorted((side * WAY, side * (WAY + 0.14))), -0.9, 3.4, -0.45, 0.1, skip="bt")
            for hole in holes:
                light(m, "home", hole, PAINT, 0.2, 3.5, (0.5,), (0.5,))
            # Glass from the shops to the crown of the arch, with a gable of its own.
            if not m.far:
                m.add(CLEAR, [(-WAY, 3.6, -0.3), (WAY, 3.6, -0.3), (WAY, 6.9, -0.3), (0, 8.2, -0.3), (-WAY, 6.9, -0.3)], [(0, 1, 2, 3, 4)])
                for x in (-WAY + 0.04, -1.4, -0.7, 0, 0.7, 1.4, WAY - 0.04):
                    m.box(PAINT, x - 0.035, x + 0.035, 3.6, 6.9 + 1.3 * (1 - abs(x) / WAY), -0.34, -0.24, skip="b")
                for y in (3.6, 4.4, 5.2, 6.0, 6.9):
                    m.box(PAINT, -WAY, WAY, y - 0.04, y + 0.04, -0.34, -0.24, skip="lr")
                for side in (-1, 1):
                    m.bar(PAINT, (side * WAY, 6.9, -0.29), (0, 8.2, -0.29), 0.09)
                # Stone round the arch, its carved corners, and the name in two panels.
                m.frame(STONE, opening, 0.4, -0.02, 0.14, sill=False)
                m.box(STONE, -WAY - 0.95, WAY + 0.95, 8.75, 9.75, -0.5, 0.2, skip="b")
                m.box(STONE, -WAY - 1.15, WAY + 1.15, 9.75, 9.98, -0.6, 0.42)
                m.box(STONE, -WAY - 1.1, WAY + 1.1, 8.6, 8.78, -0.5, 0.34, skip="k")
                for side in (-1, 1):
                    m.box(STONE, *sorted((side * (WAY + 0.35), side * (WAY + 0.95))), 6.6, 8.6, -0.5, 0.2, skip="b")
                    m.panel(STONE, [(side * (WAY + 0.95), 6.6), (side * (WAY + 1.75), 6.95), (side * (WAY + 1.2), 7.5), (side * (WAY + 0.95), 8.4)][:: side], [], 0.1, -0.4)
                m.panel(STONE, [(-0.2, 8.3), (0.2, 8.3), (0.3, 8.95), (-0.3, 8.95)], [], 0.36, 0)
                m.text("painted-metal #7d6c49", "PORT CITY", 0.42, -1.6, 9.02, 0.2, 0.04)
                m.text("painted-metal #7d6c49", "ARCADE", 0.42, 1.6, 9.02, 0.2, 0.04)
                finial(m, STONE, 0, 9.95, -0.1, 1.1)
                for x in (-half, half):
                    m.box(STONE, x - 0.02 - (0.4 if x > 0 else 0), x + 0.02 + (0.4 if x < 0 else 0), 3.9, top, -0.05, 0.08, skip="kbt")
                for x0, x1 in ((-half, -WAY - 0.9), (WAY + 0.9, half)):
                    cornice(m, STONE, x0, x1, top - 0.3, 0.4, 0.35)
                    m.box(STONE, x0, x1, 4.15, 4.33, -0.05, 0.1, skip="k")
            shopfront(m, -half + 0.1, -WAY - 0.1, 3.9, BLUE, CREAM, "Y SIOP GRWTH", fascia=0.7, door=0.8)
            shopfront(m, WAY + 0.1, half - 0.1, 3.9, BLUE, CREAM, "DRAGON PRINTS", fascia=0.7, door=0.2)
            m.box(BLUE, -WAY - 0.1, WAY + 0.1, 3.05, 3.75, -0.3, 0.1)
            if not m.far:
                m.text(SIGN, "PORT CITY ARCADE", 0.29, 0, 3.25, 0.1, 0.03)
                m.box(CREAM, -WAY - 0.1, WAY + 0.1, 3.75, 3.87, -0.3, 0.3)
            chimney(m, BUFF, STONE, 5.6, -3.0, top - 0.6, top + 2.0, 1.4, 0.8, 4)

    def whole(m: Model) -> None:
        front(m)
        lane(m)
        far_end(m)
        # Under the shops, where the ground is lower than the floor.
        m.prism("concrete-cast", [(-7.0, FRONT_BACK), (7.0, FRONT_BACK), (7.0, END), (-7.0, END)], -0.9, 0.0, top=False)

    def solid(m: Model) -> None:
        s = "solid"
        for side in (-1, 1):
            m.box(s, *sorted((side * WAY, side * HALF)), -0.9, 4.0, FRONT_BACK, 0.12, skip="b")
            m.box(s, *sorted((side * (WAY + 0.08), side * 7.0)), -0.9, UPPER + floor(END), END - 0.1, FRONT_BACK, skip="b")
        m.box(s, -HALF, HALF, 4.0, EAVES + 0.4, FRONT_BACK, 0.2)
        m.box(s, -HALF, HALF, EAVES + 0.4, TOP, FRONT_BACK, -1.3, skip="b")
        # The glass and the bridges.
        m.box(s, -WAY - 0.2, WAY + 0.2, UPPER + 0.9, ROOF, END, FRONT_BACK)
        m.box(s, -WAY - 0.95, WAY + 0.95, 3.1 + floor(END), 9.9 + floor(END), END - 0.2, END + 0.45)
        for z in (-9.2, -19.6):
            m.box(s, -WAY - 0.1, WAY + 0.1, SHOP_TOP - 0.02, SHOP_TOP + 1.1, FRONT_BACK + z - 0.7, FRONT_BACK + z + 0.7)
        m.add(s, [(-WAY - 0.1, 0, 0.1), (WAY + 0.1, 0, 0.1), (WAY + 0.1, floor(END), END - 0.1), (-WAY - 0.1, floor(END), END - 0.1)], [(0, 1, 2, 3)])

    return whole, solid


def build(params: dict) -> None:
    build_levels(*make(params), seed=93)
