"""Homes, shops and a school of the estates west of the river. `params["place"]` says which:

- `duffryn`: one length of the ribbon of terraces that winds round courts at Duffryn (1976 to 1979). Lengths join end to end, 60 m apart.
- `gaer`: six flat-roofed houses of the Gaer estate (1951), each a step back from its neighbour and washed in another colour.
  `params["fall"]` is how far each one stands below the one to its left.
- `parade`: six shops with flats above them, of the same years.
- `school`: a primary school in the holidays.

The front looks towards +z and y 0 is the ground.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from manor import Model, Opening, Point, build_levels, front, light, math, rect, shopfront, side, solid_box, spread  # noqa: E402

FOOT = -1.6
WHITE = "painted-metal #d6d5cd"
DARK = "painted-metal #2b2d2f"
TIMBER = "painted-metal #4b392b"
TILE = "concrete-tile-roof #5b4032"
SLABS = "concrete-cast #aaa79d"
FELT = "roofing-felt #55565a"

# --- Duffryn ------------------------------------------------------------------------------------------

LINE: list[Point] = [
    (-9, 0), (-17, -8), (-17, -29.6), (-9, -37.6), (9, -37.6), (17, -29.6), (17, -8), (9, 0), (9, 5.66), (13, 9.66), (47, 9.66), (51, 5.66), (51, 0),
]  # fmt: skip
"""The fronts of the houses, from left to right as seen from the court or the street."""
AROUND: list[Point] = [(-9, 5.66), *LINE, (43, -8)]
"""With the neighbours' corners, so that lengths meet without a gap."""
DEEP = 7.2
SHADES = ("brown-brick #7b5a47", "brown-brick #8f6a50", "brown-brick #665047")
CREAM = "render #cbbf9f"
DOORS = ("painted-metal #7a3b2a", "painted-metal #33503f", "painted-metal #2f4460", "painted-metal #a07c35")


def behind(k: int, far: float) -> Point:
    """The corner of the line that runs `far` behind the fronts, at LINE[k]."""
    a, b, c = AROUND[k], AROUND[k + 1], AROUND[k + 2]

    def back(p: Point, q: Point) -> Point:
        dx, dz = q[0] - p[0], q[1] - p[1]
        long = math.hypot(dx, dz)
        return dz / long, -dx / long

    (ax, az), (bx, bz) = back(a, b), back(b, c)
    share = 1 + ax * bx + az * bz
    return b[0] + (ax + bx) / share * far, b[1] + (az + bz) / share * far


def strip(m: Model, slot: str, k: int, a: tuple[float, float], b: tuple[float, float]) -> None:
    """A band along one side of the line, between two (depth, height) edges. It faces up, or out at the back."""
    (za, ya), (zb, yb) = a, b
    p, q, r, s = behind(k, za), behind(k + 1, za), behind(k + 1, zb), behind(k, zb)
    m.add(slot, [(p[0], ya, p[1]), (q[0], ya, q[1]), (r[0], yb, r[1]), (s[0], yb, s[1])], [(0, 1, 2, 3)])


def duffryn(m: Model) -> None:
    for k in range(len(LINE) - 1):
        a, b = LINE[k], LINE[k + 1]
        shade = SHADES[(k // 2) % 3]
        with side(m, a, b) as long:
            h = long / 2
            count = max(1, round(long / 5.5))
            middles = spread(count, long)
            low, high = [], []
            for i, x in enumerate(middles):
                # Neighbours mirror each other, so that doors stand in pairs.
                s = 1 if i % 2 else -1
                room = long / count
                low.append(Opening(x + s * room * 0.2, 1.0, min(1.9, room * 0.4), 1.2, "home", 0.1, lights=2, bar=None, head="none"))
                low.append(Opening(x - s * room * 0.27, 0.12, 0.95, 2.1, "none"))
                high.append(Opening(x + s * room * 0.2, 3.65, min(1.9, room * 0.4), 1.15, "home", 2.75, lights=2, bar=None, head="none"))
                high.append(Opening(x - s * room * 0.27, 3.65, 0.9, 1.15, "home", 2.75, bar=None, head="none"))
            doors = [o for o in low if o.glass == "none"]
            front(m, shade, WHITE, WHITE, rect(-h, h, FOOT, 2.6), [o for o in low if o.glass != "none"], 0.12, 0)
            front(m, CREAM, WHITE, WHITE, rect(-h, h, 2.6, 5.3), high, 0.12, 0)
            for i, o in enumerate(doors):
                m.box(DOORS[(i + k) % 4], o.x - 0.46, o.x + 0.46, 0.05, 2.12, -0.05, 0.05, skip="kb")
                if m.near:
                    m.box(WHITE, o.x - 0.54, o.x + 0.54, 0.05, 2.2, -0.05, 0.03, skip="kb")
                    m.box(DARK, o.x - 0.2, o.x + 0.2, 1.35, 1.9, 0, 0.06, skip="k")
            if long > 5 and not m.far:
                trellis(m, h, count)
        # Slabs along the fronts lead to every door.
        strip(m, SLABS, k, (-1.35, 0.05), (0, 0.05))
        strip(m, SLABS, k, (-1.35, FOOT), (-1.35, 0.05))
        # Tiles hang down the back, over brick.
        strip(m, shade, k, (DEEP, 2.4), (DEEP, FOOT))
        strip(m, TILE, k, (DEEP + 0.05, 5.0), (DEEP + 0.05, 2.4))
        strip(m, TILE, k, (-0.4, 5.22), (4.3, 7.3))
        strip(m, WHITE, k, (4.3, 7.3), (4.3, 6.35))
        strip(m, TILE, k, (4.3, 6.35), (DEEP + 0.4, 4.95))
        if not m.far:
            strip(m, TIMBER, k, (0.02, 5.1), (-0.4, 5.1))
        p, q = behind(k, DEEP), behind(k + 1, DEEP)
        with side(m, q, p) as long:
            count = max(1, round(long / 5.5))
            for x in spread(count, long):
                for x1, y, w, high in ((x - 1.2, 3.4, 1.2, 1.1), (x + 1.2, 3.4, 0.8, 1.1), (x - 1.0, 0.95, 1.5, 1.15)):
                    light(m, "home", rect(x1 - w / 2, x1 + w / 2, y, y + high), WHITE, -0.1, y - 0.9, bars=(0.5,) if w > 1 else ())
                m.box(DOORS[count % 4], x + 0.8, x + 1.65, 0.05, 2.1, 0, 0.08, skip="kb")
    for k in (0, len(LINE) - 1):
        # The ends. Where another length goes on, nobody sees them.
        profile = [(0.0, 5.3), (4.3, 7.3), (4.3, 6.35), (DEEP, 5.0)]
        low = [behind(k, 0), behind(k, DEEP)]
        points = [(low[0][0], FOOT, low[0][1]), (low[1][0], FOOT, low[1][1]), *((behind(k, z)[0], y, behind(k, z)[1]) for z, y in reversed(profile))]
        faces = [(0, 1, 2, 3), (0, 3, 4, 5)]
        m.add(SHADES[0], points, faces if k else [f[::-1] for f in faces])


def trellis(m: Model, h: float, count: int) -> None:
    """The timber frame outside, for plants to climb."""
    out = 0.55
    xs = [-h + 0.25, *(-h + 2 * h * i / count for i in range(1, count)), h - 0.25]
    for x in xs:
        m.box(TIMBER, x - 0.06, x + 0.06, FOOT, 5.1, out - 0.06, out + 0.06, skip="bt")
        m.box(TIMBER, x - 0.05, x + 0.05, 2.62, 2.76, 0, out, skip="kf")
        if m.near and round(x) % 2 == 0:
            # Ivy on some of the posts.
            m.box("painted-metal #46553a", x - 0.2, x + 0.2, 0, 2.9 + (x % 1.7), out - 0.1, out + 0.17, chamfer=0.1)
    m.box(TIMBER, -h + 0.2, h - 0.2, 2.62, 2.78, out - 0.05, out + 0.05)
    m.box(TIMBER, -h + 0.2, h - 0.2, 4.98, 5.1, out - 0.05, out + 0.05)


def duffryn_solid(m: Model) -> None:
    for k in range(len(LINE) - 1):
        m.prism("solid", [behind(k, 0), behind(k + 1, 0), behind(k + 1, DEEP), behind(k, DEEP)], FOOT, 6.4)
        m.prism("solid", [behind(k, -1.35), behind(k + 1, -1.35), behind(k + 1, 0), behind(k, 0)], FOOT, 0.05)


# --- The Gaer -----------------------------------------------------------------------------------------

WASH = ("render #c9b27a", "render #b98d78", "render #a9b6a0", "render #cfc6b0", "render #94a7b3", "render #c4a98a")
GAER_BRICK = "red-brick #8a5a46"
UNIT = 6.2
SHIFT = 0.9


def gaer(m: Model, fall: float) -> None:
    for i in range(6):
        with m.at((i - 2.5) * UNIT, -i * fall, -i * SHIFT):
            h, deep, top = UNIT / 2, 8.2, 5.5
            s = -1 if i % 2 else 1
            wash = WASH[i]
            # A wide window over a brick foot, and the door under a slab of its own.
            openings = [Opening(s * 0.9, 0.95, 2.6, 1.45, "home", 0.1, lights=3, bar=None, head="none"), Opening(s * 1.0, 3.5, 2.4, 1.3, "home", 2.7, lights=3, bar=None, head="none"), Opening(-s * 1.75, 3.75, 0.95, 1.05, "home", 2.7, bar=None, head="none")]
            front(m, wash, WHITE, WHITE, rect(-h, h, 0.7, top), openings, 0.14, 0.07)
            m.box(GAER_BRICK, -h, h, FOOT, 0.7, -0.2, 0.06, skip="kb")
            m.box(DOORS[i % 4], -s * 1.75 - 0.46, -s * 1.75 + 0.46, 0.08, 2.15, 0, 0.09, skip="kb")
            if not m.far:
                m.box(WHITE, *sorted((-s * 1.0, -s * 2.75)), 2.35, 2.47, 0, 1.0, skip="k")
                m.box(DARK, -s * 1.02 - 0.03, -s * 1.02 + 0.03, FOOT, 2.35, 0.86, 0.92, skip="tb")
                m.box("concrete-cast", -s * 1.75 - 0.75, -s * 1.75 + 0.75, FOOT, 0.08, 0, 1.0, skip="kb")
            if m.near:
                m.box(DARK, -s * 1.75 - 0.2, -s * 1.75 + 0.2, 1.4, 1.95, 0.05, 0.1, skip="k")
                m.box(WHITE, -s * 2.62 - 0.04, -s * 2.62 + 0.04, 0.4, top - 0.1, 0, 0.1, skip="kbt")
            # The walls between the houses stand proud, in brick.
            for x, skip in ((-h, "b"), (h, "b")):
                m.box(GAER_BRICK, x - 0.13, x + 0.13, FOOT - 0.5, top, -deep, 0.14, skip=skip + "t")
            if i in (0, 5):
                # The ends of the row: washed above the brick, with a window on the stairs.
                x = (-h - 0.13) if i == 0 else (h + 0.13)
                with side(m, *(((x, -deep), (x, 0)) if i == 0 else ((x, 0), (x, -deep)))) as long:
                    m.panel(wash, rect(-long / 2 + 0.35, long / 2 - 0.35, 2.75, top), [], 0.04)
                    for x1, y, w, high in ((0.0, 3.1, 0.9, 1.7), (-2.2, 1.0, 1.2, 1.2)):
                        hole = rect(x1 - w / 2, x1 + w / 2, y, y + high)
                        light(m, "home", hole, WHITE, -0.07, y - 0.9, rails=(0.5,))
                        if not m.far:
                            m.frame(WHITE, hole, 0.07, 0, 0.09)
            m.box(WHITE, -h - 0.16, h + 0.16, top, top + 0.24, -deep - 0.25, 0.5)
            m.add(FELT, [(-h, top + 0.25, 0.4), (h, top + 0.25, 0.4), (h, top + 0.25, -deep), (-h, top + 0.25, -deep)], [(0, 1, 2, 3)])
            if i % 2 == 0:
                m.box(GAER_BRICK, h - 0.7, h + 0.7, top, top + 1.4, -deep * 0.55, -deep * 0.55 + 0.7, skip="b")
                if not m.far:
                    for x in (h - 0.35, h + 0.35):
                        m.turned("painted-metal #8a5844", [(0.13, top + 1.4), (0.11, top + 1.8), (0, top + 1.8)], 8, x, -deep * 0.55 + 0.35)
            with m.at(0, 0, -deep, 180):
                m.panel(wash, rect(-h, h, FOOT - 0.5, top))
                for x, y, w, high in ((-1.4, 3.6, 1.6, 1.1), (1.6, 3.6, 0.9, 1.1), (-1.2, 1.0, 1.8, 1.2)):
                    light(m, "home", rect(x - w / 2, x + w / 2, y, y + high), WHITE, -0.05, y - 0.9, bars=(0.5,) if w > 1 else ())
                m.box(DOORS[(i + 1) % 4], 1.15, 2.05, 0.05, 2.1, 0, 0.06, skip="kb")


def gaer_solid(m: Model, fall: float) -> None:
    for i in range(6):
        with m.at((i - 2.5) * UNIT, -i * fall, -i * SHIFT):
            solid_box(m, -UNIT / 2, UNIT / 2, FOOT, 5.7, -8.2, 0.05)


# --- Shops --------------------------------------------------------------------------------------------

SHOPS = (
    ("GAER BAKERY  POPTY", "painted-metal #7a3b2a"), ("THE FERN FISH BAR", "painted-metal #2f5a78"), ("GOLCHDY  LAUNDERETTE", "painted-metal #56756c"),
    ("SIOP Y BRYN", "painted-metal #2f5a37"), ("CLIPPERS  BARBWR", "painted-metal #38343a"), ("RIDGE ROAD CHEMIST", "painted-metal #3a6b4a"),
)  # fmt: skip
BAY = 6.4
PINK = "red-brick-modern #96705c"


def parade(m: Model) -> None:
    half, deep, top = 3 * BAY, 10.0, 9.2
    for i, (name, paint) in enumerate(SHOPS):
        x = (i - 2.5) * BAY
        with m.at(x):
            shopfront(m, -BAY / 2 + 0.14, BAY / 2 - 0.14, 3.3, paint, WHITE, name, door=0.2 if i % 2 else 0.8, fascia=0.72, out=-0.05)
            # The flats: a balcony each, beside a panel of tiles as at the Festival of Britain.
            s = 1 if i % 2 else -1
            hue = ("painted-metal #b9a552", "painted-metal #5f8794", "painted-metal #a8604a")[i % 3]
            for y in (3.7, 6.5):
                front(m, PINK, WHITE, WHITE, rect(-BAY / 2, BAY / 2, y - 0.4 if y < 4 else y - 0.15, y + 2.65), [Opening(-s * 1.55, y + 0.8, 2.1, 1.35, "home", y, lights=3, bar=None, head="none"), Opening(s * 1.1, y + 0.05, 1.9, 2.1, "home", y, lights=2, bar=None, head="none")], 0.14, 0.06)
                if m.far:
                    m.box(hue, *sorted((s * 0.0, s * 2.7)), y + 0.1, y + 0.95, 0.9, 1.0, skip="b")
                    continue
                a, b = sorted((s * 0.0, s * 2.7))
                m.box("concrete-cast #b3b0a6", a, b, y - 0.15, y + 0.02, 0, 1.15, skip="k")
                m.box(hue, a + 0.05, b - 0.05, y + 0.12, y + 0.82, 1.06, 1.1)
                for x1 in (a + 0.04, b - 0.04):
                    m.box(WHITE, x1 - 0.025, x1 + 0.025, y, y + 1.05, 1.04, 1.12, skip="b")
                    m.box(WHITE, x1 - 0.02, x1 + 0.02, y + 1.0, y + 1.05, 0, 1.1, skip="k")
                m.box(WHITE, a, b, y + 1.0, y + 1.06, 1.04, 1.12)
            m.box(WHITE, -BAY / 2 - 0.13, -BAY / 2 + 0.13, FOOT, top, -0.2, 0.2, skip="kbt")
    m.box(WHITE, half - 0.13, half + 0.13, FOOT, top, -0.2, 0.2, skip="kbt")
    # A zigzag canopy on slanting posts.
    for i in range(12):
        x0 = -half + i * BAY / 2
        up = i % 2 == 0
        y0, y1 = (3.42, 3.78) if up else (3.78, 3.42)
        m.add(WHITE, [(x0, y0, 0.05), (x0 + BAY / 2, y1, 0.05), (x0 + BAY / 2, y1, 2.7), (x0, y0, 2.7), (x0, y0 + 0.12, 0.05), (x0 + BAY / 2, y1 + 0.12, 0.05), (x0 + BAY / 2, y1 + 0.12, 2.7), (x0, y0 + 0.12, 2.7)], [(0, 1, 2, 3), (7, 6, 5, 4), (3, 2, 6, 7)])
    for i in range(7):
        x = -half + i * BAY
        m.bar(DARK, (x, FOOT, 2.2), (x, 3.45, 2.5), 0.1, caps=False)
    m.box(WHITE, -half - 0.3, half + 0.3, top, top + 0.3, -deep - 0.2, 0.7)
    m.add(FELT, [(-half, top + 0.31, 0.5), (half, top + 0.31, 0.5), (half, top + 0.31, -deep), (-half, top + 0.31, -deep)], [(0, 1, 2, 3)])
    # A tower for the stairs, with the estate's own clock, at the left end.
    m.box("rubble-stone", -half - 2.6, -half, FOOT, 11.2, -4.4, 0.8, skip="b")
    m.box(WHITE, -half - 2.8, -half + 0.2, 11.2, 11.42, -4.6, 1.0)
    if not m.far:
        n = 20 if m.near else 10
        disc = [(-half - 1.3 + 0.8 * math.cos(math.tau * i / n), 9.7 + 0.8 * math.sin(math.tau * i / n)) for i in range(n)]
        with m.at(0, 0, 0.8):
            m.panel(WHITE, disc, [], 0.08, 0)
            m.bar(DARK, (-half - 1.3, 9.7, 0.1), (-half - 1.3, 10.3, 0.1), 0.05, 0.02)
            m.bar(DARK, (-half - 1.3, 9.7, 0.1), (-half - 0.9, 9.55, 0.1), 0.06, 0.02)
            m.box(DARK, -half - 1.8, -half - 0.8, 0.05, 2.2, 0, 0.05, skip="kb")
        for i, letter in enumerate("GAER"):
            m.text(WHITE, letter, 0.75, -half - 1.3, 7.6 - i * 1.05, 0.8, 0.08)
    for a, b in (((half, 0), (half, -deep)), ((-half, -deep), (-half, 0))):
        with side(m, a, b) as long:
            m.panel(PINK, rect(-long / 2, long / 2, FOOT, top))
    with m.at(0, 0, -deep, 180):
        m.panel(PINK, rect(-half, half, FOOT, top))
        for x in spread(6, 2 * half):
            for y in (4.4, 7.1):
                for dx in (-1.5, 1.5):
                    light(m, "home", rect(x + dx - 0.7, x + dx + 0.7, y, y + 1.2), WHITE, -0.05, y - 0.9, bars=(0.5,))
            m.box("roller-shutter #7f8486", x - 1.9, x + 0.5, 0.05, 2.6, 0, 0.06, skip="kb")
            m.box(DARK, x + 1.2, x + 2.2, 0.05, 2.15, 0, 0.06, skip="kb")


def parade_solid(m: Model) -> None:
    solid_box(m, -3 * BAY, 3 * BAY, FOOT, 9.5, -10.0, 0)
    solid_box(m, -3 * BAY - 2.6, -3 * BAY, FOOT, 11.4, -4.4, 0.8)
    m.box("solid", -3 * BAY, 3 * BAY, 3.45, 3.9, 0, 2.7)


# --- School -------------------------------------------------------------------------------------------

BUFF = "yellow-brick #a48d68"
RED = "red-brick-modern #8c5a48"
BLUE = "painted-metal #2f5f86"
SHEET = "steel-cladding #7d8a90"


def gabled(m: Model, x0: float, x1: float, z0: float, z1: float, eaves: float, top: float, over: float = 0.7) -> None:
    """A roof with its ridge front to back, and boards on its gables."""
    cx, z0, z1 = (x0 + x1) / 2, z0 - over, z1 + over
    a, b = x0 - over, x1 + over
    low = eaves - (top - eaves) * over / ((x1 - x0) / 2)
    m.add(SHEET, [(a, low, z1), (cx, top, z1), (cx, top, z0), (a, low, z0), (b, low, z1), (b, low, z0)], [(0, 1, 2, 3), (1, 4, 5, 2)])
    m.add(WHITE, [(a, low - 0.12, z1), (cx, top - 0.12, z1), (cx, top - 0.12, z0), (a, low - 0.12, z0), (b, low - 0.12, z1), (b, low - 0.12, z0)], [(3, 2, 1, 0), (2, 5, 4, 1)])
    for z in (z0, z1):
        for x in (a, b):
            m.bar(BLUE, (x, low, z), (cx, top, z), 0.08, 0.3)


def school(m: Model) -> None:
    half, top = 26.0, 6.4
    # Two long wings of classrooms.
    for s in (-1, 1):
        a, b = sorted((s * 7.5, s * half))
        mid, h = (a + b) / 2, (b - a) / 2
        for z, turn in ((0.0, 0), (-11.0, 180)):
            with m.at(mid, 0, z, turn):
                rooms = spread(4, 2 * h)
                openings = [Opening(x, y, 3.3, 1.6, "office", y - 0.8, lights=3, bar=0.7, head="none") for x in rooms for y in (0.9, 4.1)]
                front(m, BUFF, BLUE, BLUE, rect(-h, h, FOOT, top), openings, 0.18, 0.05)
                m.box(RED, -h, h, FOOT, 0.75, -0.1, 0.06, skip="kb")
                m.box(RED, -h, h, 3.05, 3.35, -0.1, 0.05, skip="k")
                if m.near and turn == 0:
                    # What pupils have stuck to their windows: suns, fish and flowers.
                    for i, x in enumerate(rooms):
                        for j in range(3):
                            hue = ("#c9a13b", "#b5503d", "#4c8a5a", "#5a86b5")[(i + j) % 4]
                            m.box(f"painted-metal {hue}", x - 1.2 + j * 1.1, x - 0.9 + j * 1.1, 1.2, 1.5, -0.12, -0.1, chamfer=0.08)
        end = s * half
        with side(m, *(((end, 0), (end, -11)) if s > 0 else ((end, -11), (end, 0)))) as long:
            m.panel(BUFF, [(-long / 2, FOOT), (long / 2, FOOT), (long / 2, top), (0, top + 2.6), (-long / 2, top)])
            light(m, "office", rect(-0.8, 0.8, 3.9, 6.6), BLUE, -0.05, 3.3, bars=(0.5,), rails=(0.4,))
            m.box(BLUE, -0.8, 0.8, 0.05, 2.2, 0, 0.07, skip="kb")
        # Roofs whose ridge runs along the wing, with a band of windows on top.
        a0, b0 = (a, b + 0.6) if s > 0 else (a - 0.6, b)
        low, ridge = top - 0.35, top + 2.6
        m.add(SHEET, [(a0, low, 0.7), (b0, low, 0.7), (b0, ridge, -5.5), (a0, ridge, -5.5), (b0, low, -11.7), (a0, low, -11.7)], [(0, 1, 2, 3), (3, 2, 4, 5)])
        m.box(BLUE, a0, b0, low - 0.18, low + 0.04, 0.55, 0.78)
        m.box(BLUE, a0, b0, low - 0.18, low + 0.04, -11.78, -11.55)
        if not m.far:
            m.box(WHITE, a + 3, b - 3, ridge - 0.4, ridge + 0.7, -6.4, -4.6, skip="b")
            for z, turn in ((-4.58, 0), (-6.42, 180)):
                with m.at(mid, 0, z, turn):
                    m.glass("office", -h + 3.2, h - 3.2, ridge - 0.1, ridge + 0.55, 0.0)
            m.box(SHEET, a + 2.7, b - 2.7, ridge + 0.7, ridge + 0.82, -6.8, -4.2)
    # The hall in the middle, with a glass gable over the way in.
    out = 5.0
    gable = [(-7.5, FOOT), (7.5, FOOT), (7.5, 6.8), (0, 11.0), (-7.5, 6.8)]
    pane = [(-4.4, 3.5), (4.4, 3.5), (4.4, 7.3), (0, 9.7), (-4.4, 7.3)]
    with m.at(0, 0, out):
        if m.far:
            m.panel(RED, gable)
            m.glass("office", -4.2, 4.2, 3.5, 7.6, 0.03)
        else:
            m.panel(RED, gable, [pane, rect(-2.2, 2.2, 0.05, 2.6)], 0, -0.3, reveal=BLUE, inside="", rim=False)
            m.add("glass-office", [(x, y, -0.2) for x, y in pane], [(0, 1, 2, 3, 4)], [[(x + 5, y - 3.2) for x, y in pane]])
            m.glass("office", -2.2, 2.2, 0.05, 2.6, -0.24, 0.0)
            for i in range(-3, 4):
                x = i * 1.1
                m.box(BLUE, x - 0.05, x + 0.05, 3.5, 9.7 - abs(x) * 0.545, -0.22, -0.06, skip="kb")
            for y in (5.2, 6.9):
                m.box(BLUE, -4.4, 4.4, y - 0.05, y + 0.05, -0.22, -0.08, skip="klr")
            for x in (-2.2, -1.1, 0, 1.1, 2.2):
                m.box(BLUE, x - 0.05, x + 0.05, 0.05, 2.6, -0.24, -0.1, skip="kb")
        m.box(BLUE, -5.6, 5.6, 2.75, 3.3, 0, 1.7, skip="k")
        for x in (-5.3, 5.3):
            m.turned(BLUE, [(0.1, FOOT), (0.1, 2.75)], 8 if m.near else 5, x, 1.5)
        m.text(WHITE, "YSGOL COED Y LLYN", 0.26, 0, 2.89, 1.7, 0.03)
        if not m.far:
            # The badge: a tree beside a lake.
            m.box(WHITE, 5.3, 6.9, 3.9, 5.5, 0, 0.08, skip="k", chamfer=0.05)
            m.box("painted-metal #3f7a4e", 5.75, 6.45, 4.6, 5.3, 0.08, 0.12, skip="k", chamfer=0.03)
            m.box(TIMBER, 6.04, 6.16, 4.25, 4.6, 0.08, 0.12, skip="k")
            m.box("painted-metal #4b83b0", 5.45, 6.75, 4.05, 4.25, 0.08, 0.12, skip="k")
    for a, b in (((7.5, out), (7.5, 0)), ((-7.5, 0), (-7.5, out)), ((7.5, -11), (7.5, -16)), ((-7.5, -16), (-7.5, -11))):
        with side(m, a, b) as long:
            m.panel(RED, rect(-long / 2, long / 2, FOOT, 6.8))
            light(m, "office", rect(-0.7, 0.7, 1.0, 2.6), BLUE, -0.05, 0.1)
    with m.at(0, 0, -16, 180):
        m.panel(RED, gable)
        light(m, "office", rect(-3.4, 3.4, 3.5, 6.4), BLUE, -0.05, 0.1, bars=(0.25, 0.5, 0.75), rails=(0.5,))
        m.box(BLUE, -1.0, 1.0, 0.05, 2.2, 0, 0.07, skip="kb")
    gabled(m, -7.5, 7.5, -16, out, 6.8, 11.0)


def school_solid(m: Model) -> None:
    solid_box(m, -26, 26, FOOT, 7.6, -11, 0)
    solid_box(m, -7.5, 7.5, FOOT, 9.0, -16, 5)
    m.box("solid", -5.6, 5.6, 2.75, 3.3, 5, 6.7)
    for x in (-5.3, 5.3):
        solid_box(m, x - 0.1, x + 0.1, FOOT, 2.75, 6.4, 6.6)


def notice(m: Model) -> None:
    """The board at the school's gates."""
    for x in (-1.3, 1.3):
        m.box(BLUE, x - 0.05, x + 0.05, FOOT, 2.5, -0.05, 0.05, skip="b")
    m.box(BLUE, -1.4, 1.4, 0.7, 2.4, -0.04, 0.04)
    m.box(WHITE, -1.32, 1.32, 1.42, 2.32, 0.04, 0.06, skip="k")
    m.box("painted-metal #c9a13b", -1.32, 1.32, 0.78, 1.36, 0.04, 0.06, skip="k")
    if m.far:
        return
    for words, high, y, slot in (("YSGOL COED Y LLYN", 0.17, 2.02, BLUE), ("LAKEWOOD PRIMARY SCHOOL", 0.12, 1.78, BLUE), ("Croeso  Welcome", 0.12, 1.52, BLUE), ("AR GAU  CLOSED", 0.17, 1.13, DARK), ("Gwyliau hapus  Happy holidays", 0.085, 0.9, DARK)):
        m.text(slot, words, high, 0, y, 0.06, 0.01)


def notice_solid(m: Model) -> None:
    solid_box(m, -1.4, 1.4, FOOT, 2.4, -0.05, 0.05)


def build(params: dict) -> None:
    place, fall = params["place"], params.get("fall", 0.0)
    shape, solid = {
        "duffryn": (duffryn, duffryn_solid), "gaer": (lambda m: gaer(m, fall), lambda m: gaer_solid(m, fall)), "parade": (parade, parade_solid),
        "school": (school, school_solid), "notice": (notice, notice_solid),
    }[place]
    build_levels(shape, solid, seed=53)
