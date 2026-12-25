"""Ships in Alexandra Docks. They are moored for good, because the dock's gates keep its water level.

`kind` is "coaster", a general cargo ship of 88 m with her hatches, or "tug". `hull` and `below` are her colours, `name`
what stands on her bow and stern, and `cargo` what lies on deck: "timber" or nothing. All ships are made up. The bow
points to +x and y 0 is the water.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from parts import Model, build_levels  # noqa: E402

WHITE = "painted-metal #d8d6cc"
BUFF = "painted-metal #b98a4a"
GREY = "painted-metal #6f7672"
DARK = "painted-metal #24282a"
DECK = "painted-metal #6b3a2e"
HATCH = "painted-metal #4d6157"
RUST = "painted-metal #6e4732"
YELLOW = "painted-metal #c79a1e"
WOOD = "painted-metal #a98a5c"
ORANGE = "painted-metal #c65a1c"
WINDOW = "painted-metal #11181c"

Ring = list[tuple[float, float]]


def hull(m: Model, slot: str, below: str, length: float, beam: float, sheer, flare: float, keel: float, line: float):
    """Skins from the keel to the deck. `sheer` gives the height of the deck at each x and `line` where the paint changes.

    Returns where the top of the side is, from the stern at 0 to the bow at 1."""
    count = 7 if m.far else 13 if not m.near else 22
    half, long = beam / 2, length / 2

    def width(t: float, up: float) -> float:
        """Half the beam at t, from the stern at 0 to the bow at 1. `up` is 0 at the keel and 1 at the deck."""
        bow = max(0.0, (t - 0.8) / 0.2)
        stern = max(0.0, (0.12 - t) / 0.12)
        sharp = 1.7 + flare * up
        return half * max(0.012, (1 - bow**sharp)) * (1 - stern**2 * (0.62 - 0.45 * up)) * (0.9 + 0.1 * min(1, up * 3))

    def spot(t: float, up: float, y: float) -> tuple[float, float]:
        rake = 3.6 * max(0.0, (t - 0.8) / 0.2) * up
        return -long + (length - 3.6) * t + rake, y

    stations = [i / count for i in range(count + 1)]
    levels = ((keel, 0.0), (line - 0.01, 0.45), (None, 1.0))
    for (y0, u0), (y1, u1), paint in ((levels[0], levels[1], below), (levels[1], levels[2], slot)):
        for side in (-1, 1):
            points, faces = [], []
            for t in stations:
                for y, u in ((y0, u0), (y1, u1)):
                    x, _ = spot(t, u, 0)
                    points.append((x, sheer(x) if y is None else y, side * width(t, u)))
            for i in range(count):
                a = i * 2
                faces.append((a, a + 2, a + 3, a + 1) if side > 0 else (a, a + 1, a + 3, a + 2))
            m.add(paint, points, faces)
    # The transom, and the deck.
    for (y0, u0), (y1, u1), paint in ((levels[0], levels[1], below), (levels[1], levels[2], slot)):
        x0, x1 = spot(0, u0, 0)[0], spot(0, u1, 0)[0]
        w0, w1, top = width(0, u0), width(0, u1), sheer(x1) if y1 is None else y1
        m.add(paint, [(x0, y0, -w0), (x0, y0, w0), (x1, top, w1), (x1, top, -w1)], [(0, 1, 2, 3)])
    points, faces = [], []
    for t in stations:
        x, _ = spot(t, 1, 0)
        w = width(t, 1)
        points += [(x, sheer(x) - 0.9, -w), (x, sheer(x) - 0.9, w)]
    for i in range(count):
        faces.append((i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2))
    m.add(DECK, points, faces)
    # The inside of the bulwark, which one sees from the quay.
    if not m.far:
        for side in (-1, 1):
            points, faces = [], []
            for t in stations:
                x, _ = spot(t, 1, 0)
                w = max(0.02, width(t, 1) - 0.1)
                points += [(x, sheer(x) - 0.9, side * w), (x, sheer(x), side * w), (x, sheer(x), side * (w + 0.1))]
            for i in range(count):
                a = i * 3
                for k in (0, 1):
                    face = (a + k, a + k + 1, a + k + 4, a + k + 3)
                    faces.append(face if side > 0 else face[::-1])
            m.add(GREY, points, faces)

    def gunwale(t: float) -> tuple[float, float, float]:
        x = spot(t, 1, 0)[0]
        return x, sheer(x), width(t, 1)

    return gunwale


def rail(m: Model, points: list[tuple[float, float, float]]) -> None:
    if m.far:
        return
    for high in (0.5, 1.0) if m.near else (1.0,):
        m.rod(WHITE, [(x, y + high, z) for x, y, z in points], 0.025, 4 if m.near else 3)
    for (ax, ay, az), (bx, by, bz) in zip(points, points[1:]):
        count = max(1, round(math.dist((ax, az), (bx, bz)) / 1.8))
        for i in range(count + 1):
            t = i / count
            x, y, z = ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t
            m.box(WHITE, x - 0.02, x + 0.02, y, y + 1.0, z - 0.02, z + 0.02, skip="bt")


def deckhouse(m: Model, x0: float, x1: float, half: float, y0: float, y1: float, windows: float = 0.9, slot: str = WHITE) -> None:
    m.box(slot, x0, x1, y0, y1, -half, half, skip="b")
    y = y0 + (y1 - y0) * 0.52
    for side, long, turn in ((half, x1 - x0, 0), (half, x1 - x0, 180), (x1, 2 * half, 90), (-x0, 2 * half, -90)):
        middle = (x0 + x1) / 2 if turn in (0, 180) else 0
        with m.at(middle if turn in (0, 180) else 0, 0, 0, turn):
            count = max(1, int(long / 1.9))
            if m.far:
                continue
            for i in range(count):
                x = -long / 2 + long * (i + 0.5) / count
                m.box(WINDOW, x - windows / 2, x + windows / 2, y - 0.1, y + 0.6, side, side + 0.02, skip="k")


def mast(m: Model, x: float, y: float, high: float) -> None:
    m.box(BUFF, x - 0.12, x + 0.12, y, y + high, -0.12, 0.12, skip="b")
    if not m.far:
        m.box(BUFF, x - 0.08, x + 0.08, y + high * 0.72, y + high * 0.72 + 0.12, -1.6, 1.6)
        m.box(WHITE, x - 0.12, x + 0.12, y + high * 0.82, y + high * 0.82 + 0.16, -1.1, 1.1)
        m.box("light-lantern", x - 0.1, x + 0.1, y + high, y + high + 0.2, -0.1, 0.1)


def coaster(m: Model, params: dict) -> None:
    length, beam = 88.0, 12.6
    deck = 3.4

    def sheer(x: float) -> float:
        # A raised bow and stern.
        bow = max(0.0, min(1.0, (x - 32) / 2.0))
        stern = max(0.0, min(1.0, (-31 - x) / 1.5))
        return deck + 2.3 * bow + 1.0 * stern

    gunwale = hull(m, params["hull"], params["below"], length, beam, sheer, 0.9, -3.4, 0.7)
    # Two holds with folding hatches.
    for x0, x1 in ((-29.5, -1.0), (1.0, 30.5)):
        m.box(RUST, x0, x1, deck - 0.9, deck + 1.0, -4.7, 4.7, skip="b")
        panels = 2 if m.far else 6
        for i in range(panels):
            a, b = x0 + (x1 - x0) * i / panels, x0 + (x1 - x0) * (i + 1) / panels
            m.box(HATCH, a + 0.05, b - 0.05, deck + 1.0, deck + 1.45, -4.9, 4.9, skip="b", chamfer=0.08)
        if m.near:
            for i in range(14):
                x = x0 + (x1 - x0) * (i + 0.5) / 14
                for side in (-1, 1):
                    m.box(RUST, x - 0.06, x + 0.06, deck - 0.9, deck + 1.0, *sorted((side * 4.7, side * 4.95)), skip="bt")
    if params.get("cargo") == "timber":
        spots = [(-26, -4), (4, 27)]
        for a, b in spots:
            rows = 2 if m.far else 5
            for i in range(rows):
                x0, x1 = a + (b - a) * i / rows, a + (b - a) * (i + 1) / rows
                for k in range(3):
                    for z0, z1 in ((-4.6, -1.6), (-1.5, 1.5), (1.6, 4.6)) if not m.far else ((-4.6, 4.6),):
                        shade = m.random.choice(("#a98a5c", "#b4966a", "#9c7e50", "#3e6f86", "#d8d4c4"))
                        m.box(f"painted-metal {shade}", x0 + 0.1, x1 - 0.15, deck + 1.5 + k * 1.15, deck + 2.58 + k * 1.15, z0, z1, skip="b")
    # The house aft: four decks, with the bridge on top and its wings out to the sides.
    base = deck + 0.1
    deckhouse(m, -42.5, -31.5, 5.4, base, base + 2.7)
    deckhouse(m, -41.5, -32.0, 4.8, base + 2.7, base + 5.2)
    deckhouse(m, -40.5, -32.4, 4.4, base + 5.2, base + 7.7)
    m.box(GREY, -42.4, -31.2, base + 2.68, base + 2.78, -6.0, 6.0)
    m.box(GREY, -41.4, -31.4, base + 5.18, base + 5.28, -5.6, 5.6)
    top = base + 7.7
    m.box(WHITE, -39.6, -31.6, top, top + 1.0, -4.0, 4.0, skip="b")
    m.box(WINDOW, -39.5, -31.7, top + 1.0, top + 1.85, -3.9, 3.9, skip="bt")
    m.box(WHITE, -39.9, -31.2, top + 1.85, top + 2.2, -4.2, 4.2)
    m.box(WHITE, -34.6, -31.8, top - 0.1, top + 1.0, -6.3, 6.3, skip="")
    if m.near:
        for i in range(9):
            z = -3.9 + i * 7.8 / 8
            m.box(WHITE, -31.72, -31.62, top + 1.0, top + 1.85, z - 0.05, z + 0.05, skip="bt")
    # The funnel in her owner's colours: made up, like the ship.
    m.box(params["hull"], -42.2, -39.7, base + 5.2, base + 11.0, -1.5, 1.5, skip="b", chamfer=0.25)
    m.box(BUFF, -42.23, -39.67, base + 8.1, base + 9.4, -1.53, 1.53, skip="b")
    for z in (-0.5, 0.5):
        m.turned(DARK, [(0.22, base + 11.0), (0.22, base + 11.8)], 7, -41, z)
    mast(m, -36, top + 2.2, 5.2)
    mast(m, 38.0, deck + 1.4, 8.5)
    # Bow: windlass, hatch and rails.
    y = deck + 1.4
    m.box(GREY, 35.0, 36.4, y, y + 1.0, -1.6, 1.6, skip="b", chamfer=0.1)
    for side in (-1, 1):
        m.turned(DARK, [(0.2, y), (0.16, y + 0.5), (0.26, y + 0.62), (0, y + 0.65)], 7, 33.6, side * 3.0)
        rail(m, [(-43.4, deck + 1.0, side * 4.6), (-32, deck + 1.0, side * 6.1)])
        rail(m, [(-32.0, base + 2.78, side * 5.9), (-42.2, base + 2.78, side * 5.9)])
        rail(m, [(-29.5, deck, side * 6.2), (31, deck, side * 6.2)])
        # An orange lifeboat on each side.
        with m.at(-38.4, base + 3.6, side * 5.6):
            m.loft(ORANGE, [[(0.7 * k * math.cos(a), 0.75 * math.sin(a) * k) for a in (i * math.tau / 8 for i in range(8))] for k in (0.3, 0.9, 0.9, 0.3)], [-0.6, -0.3, 0.3, 0.6])
            m.box(ORANGE, -2.2, 2.2, -0.55, 0.6, -0.72, 0.72, chamfer=0.3)
        # Her name on the bow, the marks on her side and a tyre or two.
        with m.at(0, 0, 0, 0 if side > 0 else 180):
            m.text(WHITE, params["name"], 0.85, 27.5 * side, 2.1, 6.32, 0.03)
    with m.at(-44.0, 0, 0, -90):
        m.text(WHITE, params["name"], 0.7, 0, 2.7, 0.06, 0.05)
        m.text(WHITE, "CASNEWYDD", 0.42, 0, 1.9, 0.08, 0.05)
    # The gangway hangs from a boom on the side of the quay.
    if not m.far:
        with m.at(-28.5, 0, 6.0):
            m.bar(GREY, (0, 3.3, 0), (6.5, 1.75, 1.9), 0.8, 0.1)
            for off in (-0.4, 0.4):
                m.bar(WHITE, (0, 4.3, off), (6.5, 2.75, 1.9 + off), 0.05, 0.05)
    # Ropes from her side to the bollards of `moorings` on the quay, when she lies as the docks' plan has her.
    for t, bollard in ((0.955, 48.5), (0.86, 21.5), (0.12, -38.5), (0.02, -41.5)):
        a, b = gunwale(t), (bollard, 1.82, 7.95)
        slack = 0.35 if abs(a[0] - b[0]) > 5 else 0.05
        m.rod(WOOD, [(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - slack * math.sin(math.pi * u), a[2] + (b[2] - a[2]) * u) for u in (0, 0.25, 0.5, 0.75, 1)], 0.05, 4 if m.near else 3)
        if not m.far:
            m.turned(WOOD, [(0.24, 1.72), (0.27, 1.8), (0.24, 1.9)], 8, bollard, 8.1)


def tug(m: Model, params: dict) -> None:
    def sheer(x: float) -> float:
        return 1.9 + 1.5 * max(0.0, (x + 1) / 12) ** 1.6

    hull(m, params["hull"], params["below"], 23.0, 7.6, sheer, 1.6, -2.6, 0.4)
    # Tyres all round.
    for side in (-1, 1):
        for i in range(0 if m.far else 8):
            x = -9.5 + i * 2.2
            with m.at(x, sheer(x) - 0.75, side * (3.86 if x < 5 else 3.5), 0):
                m.rod(DARK, [(0.42 * math.cos(a * math.tau / 10), 0.42 * math.sin(a * math.tau / 10), 0) for a in range(10)], 0.13, 6 if m.near else 4, up=(0, 0, 1), closed=True)
    deckhouse(m, -4.5, 4.6, 2.3, 1.0, 3.5, 0.7)
    m.box(ORANGE, -4.7, 4.8, 3.5, 3.62, -2.5, 2.5)
    deckhouse(m, -0.6, 3.6, 1.8, 3.6, 4.5, 0.1)
    m.box(WINDOW, -0.5, 3.5, 4.5, 5.4, -1.7, 1.7, skip="bt")
    m.box(WHITE, -0.8, 3.9, 5.4, 5.65, -2.0, 2.0)
    for z in (-1.4, 1.4):
        m.box(params["hull"], -3.6, -2.4, 3.6, 6.2, z - 0.45, z + 0.45, skip="b", chamfer=0.12)
        m.box(DARK, -3.62, -2.38, 5.7, 6.22, z - 0.47, z + 0.47, skip="b")
    mast(m, 0.2, 5.6, 3.6)
    m.box(GREY, -7.0, -5.6, 1.0, 2.1, -0.9, 0.9, skip="b", chamfer=0.1)
    m.box(YELLOW, -8.6, -8.4, 1.0, 2.7, -1.9, 1.9)
    m.box(GREY, 6.4, 7.4, 1.6, 2.7, -0.8, 0.8, skip="b", chamfer=0.1)
    for side in (-1, 1):
        with m.at(0, 0, 0, 0 if side > 0 else 180):
            m.text(WHITE, params["name"], 0.42, side * 1.0, 2.95, 2.31, 0.03)


def solid(m: Model, kind: str) -> None:
    if kind == "tug":
        m.prism("solid", [(-11.4, -3.4), (4, -3.8), (11.5, 0), (4, 3.8), (-11.4, 3.4)], -2.6, 1.3)
        m.box("solid", -4.5, 4.6, 1.3, 3.6, -2.3, 2.3, skip="b")
        m.box("solid", -0.6, 3.6, 3.6, 5.6, -1.8, 1.8, skip="b")
        return
    m.prism("solid", [(-44, -5), (-33, -6.3), (28, -6.3), (38, -3.6), (44.3, 0), (38, 3.6), (28, 6.3), (-33, 6.3), (-44, 5)], -3.4, 2.5)
    for side in (-1, 1):
        m.box("solid", -43, 31, 2.5, 3.4, *sorted((side * 6.2, side * 6.32)), skip="b")
    m.box("solid", 32.5, 40, 2.5, 4.8, -3.4, 3.4, skip="b")
    for x0, x1 in ((-29.5, -1.0), (1.0, 30.5)):
        m.box("solid", x0, x1, 2.5, 4.85, -4.9, 4.9, skip="b")
    m.box("solid", -42.5, -31.5, 2.5, 11.2, -4.9, 4.9, skip="b")
    m.box("solid", -39.6, -31.6, 11.2, 13.4, -4, 4, skip="b")


def build(params: dict) -> None:
    kind = params["kind"]
    shape = tug if kind == "tug" else coaster
    build_levels(lambda m: shape(m, params), lambda m: solid(m, kind), seed=88)
