"""The crest of Port City Wyverns and the badge of Port City Town, cut out along their own edges.

Their pictures share `assets/landmarks/riverfront/mural.ktx2`, which `tools/landmarks/badges.ts` makes: the crest on the
left half and the badge on the right.
"""

from common import Model, math

CREST = ((0.5, 0.035), (0.093, 0.087), (0.043, 0.28), (0.052, 0.45), (0.1, 0.6), (0.18, 0.745), (0.3, 0.875), (0.487, 0.988), (0.68, 0.875), (0.81, 0.745), (0.9, 0.6), (0.95, 0.45), (0.956, 0.28), (0.905, 0.087))
"""Across and down, as shares of the picture, anticlockwise."""


def picture(m: Model, points, start: float, x: float, y: float, z: float, size: float, back: str) -> None:
    corners = [(x + (u - 0.5) * size, y + (0.5 - v) * size) for u, v in points]
    if m.far:
        m.panel(back, corners, [], z)
        return
    m.add("mural", [(px, py, z) for px, py in corners], [tuple(range(len(corners)))], [[(start + u / 2, v) for u, v in points]])


def crest(m: Model, x: float, y: float, z: float, size: float) -> None:
    """The dragon on its shield, with its middle at x and y."""
    picture(m, CREST, 0.0, x, y, z, size, "painted-metal #26272a")


def badge(m: Model, x: float, y: float, z: float, size: float) -> None:
    n = 28 if m.near else 14
    ring = [(0.497 + 0.49 * math.cos(math.tau * i / n), 0.497 - 0.49 * math.sin(math.tau * i / n)) for i in range(n)]
    picture(m, ring, 0.5, x, y, z, size, "painted-metal #26272a")


def flag(m: Model, x: float, z: float, foot: float, high: float, wide: float = 2.4) -> None:
    """The crest on amber cloth, at the top of a pole. It flies towards +x."""
    m.turned("painted-metal #c9cbca", [(0.06, foot), (0.035, foot + high), (0, foot + high + 0.1)], 6 if m.near else 4, x, z)
    tall = wide * 0.66
    top = foot + high - 0.15
    n = 8 if m.near else 4 if not m.far else 1
    wave = lambda s: 0.16 * math.sin(s * 5.2) * s  # noqa: E731
    for i in range(n):
        a, b = i / n, (i + 1) / n
        p = [(x + wide * a, top - tall - 0.12 * a, z + wave(a)), (x + wide * b, top - tall - 0.12 * b, z + wave(b)), (x + wide * b, top - 0.12 * b, z + wave(b)), (x + wide * a, top - 0.12 * a, z + wave(a))]
        m.add("painted-metal #d99a1f", p, [(0, 1, 2, 3), (3, 2, 1, 0)])
    if m.far:
        return
    size = tall * 0.86
    # The shield follows the cloth on both sides.
    for face in (1, -1):
        points = [(x + wide / 2 + face * (u - 0.5) * size, top - tall / 2 - 0.06 + (0.5 - v) * size) for u, v in CREST]
        cloth = [(px, py, z + wave((px - x) / wide) + face * 0.03) for px, py in points]
        middle = (x + wide / 2, top - tall / 2 - 0.06, z + wave(0.5) + face * 0.03)
        count = len(cloth)
        fan = [(count, i, (i + 1) % count) for i in range(count)]
        uv = [*((u / 2, v) for u, v in CREST), (0.25, 0.5)]
        m.add("mural", [*cloth, middle], fan, [[uv[i] for i in f] for f in fan])
