"""A railway bridge over a street in Maindee: blue-grey plate girders on dark brick abutments, which the street passes under in
a dip. The rails belong to the railway's own issue: this ends at the ballast.

x runs along the railway and y 0 is the ballast in the middle. `params`: `skew` is the angle from the railway round to the
street, in degrees, anticlockwise from above; `long` is the length of the deck; `rise` and `bend` say how the
rails climb, as rise x + bend x²; and `width` is that across the tracks.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from shared import Model, build_levels, math, side  # noqa: E402

GIRDER = "painted-metal #6e7f8b"
FLANGE = "painted-metal #5d6d79"
RUST = "painted-metal #6b5446"
BRICK = "brown-brick #4b413c"
COPING = "concrete-cast #77736b"
BALLAST = "rubble-stone #6b6358"
YELLOW = "painted-metal #d9a520"
BLACK = "painted-metal #1f2122"
CLEAR = 7.0
"""From the middle of the street to an abutment."""
FOOT = -9.0


def crossing(skew: float, z: float, away: float) -> float:
    """Where a line beside the street, `away` metres from its middle, meets a line along the railway at z."""
    a = math.radians(skew)
    # The street runs along (cos a, -sin a) in x and z.
    return (away - z * math.cos(a)) / math.sin(a)


def level(p: dict, x: float) -> float:
    return p["rise"] * x + p["bend"] * x * x


def abutment(m: Model, p: dict, s: int, slot: str = BRICK) -> None:
    half, end = p["width"] / 2 + 0.7, p["long"] / 2
    under = -1.25
    plan = [(crossing(p["skew"], -half, s * CLEAR), -half), (crossing(p["skew"], half, s * CLEAR), half), (s * end, half), (s * end, -half)]
    tops = [low + level(p, x) for low, (x, _) in zip((under, under, -0.4, -0.4), plan)]
    m.prism(slot, plan, FOOT, tops)
    if m.far or slot == "solid":
        return
    # Wing walls rise to the girders, with a coping.
    for z, k in ((-half, 0), (half, 1)):
        a = (plan[k][0], z)
        b = (s * end, z)
        ya, yb = level(p, a[0]), level(p, b[0])
        top = 1.15
        z0, z1 = z - 0.35, z + 0.35
        points = [(a[0], ya - 1.3, z0), (b[0], yb - 1.3, z0), (b[0], yb + top, z0), (a[0], ya + top, z0), (a[0], ya - 1.3, z1), (b[0], yb - 1.3, z1), (b[0], yb + top, z1), (a[0], ya + top, z1)]
        faces = [(4, 5, 6, 7), (1, 0, 3, 2), (0, 1, 5, 4), (3, 7, 6, 2), (0, 4, 7, 3), (5, 1, 2, 6)]
        m.add(BRICK, points, faces if s > 0 else [f[::-1] for f in faces])
        m.bar(COPING, (a[0], ya + top + 0.08, z), (b[0], yb + top + 0.08, z), 0.95, 0.18)
    if m.near:
        # Courses of the brick face along the street.
        with side(m, plan[0], plan[1]) if s < 0 else side(m, plan[1], plan[0]) as long:
            for y in (-2.0, -3.6):
                m.box(COPING, -long / 2, long / 2, y, y + 0.16, 0, 0.05, skip="k")


def girder(m: Model, p: dict, z: float, out: int) -> None:
    """A plate with ribs. `out` is the side that one sees from the street."""
    a, b = sorted((crossing(p["skew"], z, -CLEAR), crossing(p["skew"], z, CLEAR)))
    a, b = a - 0.8, b + 0.8
    low, high = -1.15, 1.35

    def y(x: float) -> float:
        return level(p, x)

    def beam(slot: str, z0: float, z1: float, y0: float, y1: float) -> None:
        points = [(a, y(a) + y0, z0), (b, y(b) + y0, z0), (b, y(b) + y1, z0), (a, y(a) + y1, z0), (a, y(a) + y0, z1), (b, y(b) + y0, z1), (b, y(b) + y1, z1), (a, y(a) + y1, z1)]
        m.add(slot, points, [(4, 5, 6, 7), (1, 0, 3, 2), (0, 1, 5, 4), (3, 7, 6, 2), (0, 4, 7, 3), (5, 1, 2, 6)])

    beam(GIRDER, z - 0.05, z + 0.05, low, high)
    beam(FLANGE, z - 0.26, z + 0.26, high, high + 0.09)
    beam(RUST, z - 0.26, z + 0.26, low - 0.09, low)
    if m.far:
        return
    count = round((b - a) / (1.15 if m.near else 3.4))
    for i in range(count + 1):
        x = a + 0.1 + (b - a - 0.2) * i / count
        m.box(GIRDER, x - 0.045, x + 0.045, y(x) + low, y(x) + high, *sorted((z, z + out * 0.24)), skip="tb" + ("k" if out > 0 else "f"))
    # A strip of black and yellow, and a round sign with the height.
    mid = (a + b) / 2
    zs = sorted((z + out * 0.24, z + out * 0.3))
    if m.near:
        n = 18
        for i in range(n):
            x0 = mid - 4.5 + i * 0.5
            m.box(YELLOW if i % 2 else BLACK, x0, x0 + 0.5, y(mid) + low - 0.02, y(mid) + low + 0.24, *zs, skip="k" if out > 0 else "f")
    m.box(YELLOW, mid - 0.75, mid + 0.75, y(mid) + low + 0.45, y(mid) + high - 0.25, *zs)
    if m.near:
        with m.at(mid, 0, z + out * 0.3, 0 if out > 0 else 180):
            m.text(BLACK, "15'-9\"", 0.42, 0, y(mid) + 0.42, 0, 0.015)
            m.text(BLACK, "4.8 m", 0.42, 0, y(mid) - 0.25, 0, 0.015)


def deck(m: Model, p: dict, slot: str = BALLAST) -> None:
    half, end = p["width"] / 2, p["long"] / 2
    count = 2 if m.far else 6
    xs = [-end + 2 * end * i / count for i in range(count + 1)]
    line = [(x, level(p, x)) for x in xs]
    m.loft(slot, [[(x, y - 1.0) for x, y in line] + [(x, y) for x, y in reversed(line)]] * 2, [-half, half])


def shape(m: Model, p: dict) -> None:
    deck(m, p)
    for s in (-1, 1):
        abutment(m, p, s)
        girder(m, p, s * (p["width"] / 2 + 0.25), s)
    if m.near:
        # Cross beams, seen from below.
        for i in range(13):
            x = (i - 6) * 1.6
            z0 = -p["width"] / 2
            lean = -math.cos(math.radians(p["skew"])) / math.sin(math.radians(p["skew"]))
            a, b = x + lean * z0, x - lean * z0
            m.bar(RUST, (a, level(p, a) - 1.1, z0), (b, level(p, b) - 1.1, -z0), 0.3, 0.3)


def solid(m: Model, p: dict) -> None:
    deck(m, p, "solid")
    for s in (-1, 1):
        abutment(m, p, s, "solid")
        z = s * (p["width"] / 2 + 0.25)
        a, b = -p["long"] / 2, p["long"] / 2
        ends = [(a, level(p, a)), (0, 0), (b, level(p, b))]
        outline = [(x, y - 1.2) for x, y in ends] + [(x, y + 1.4) for x, y in reversed(ends)]
        m.loft("solid", [outline, outline], [z - 0.25, z + 0.25])


def build(params: dict) -> None:
    build_levels(lambda m: shape(m, params), lambda m: solid(m, params), seed=50)
