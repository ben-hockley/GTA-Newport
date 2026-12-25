"""The water garden of Belle Vue Park: pools among rocks that spill down the hill into a pond.

`ground` lists the hill as (z, y) from the top, so that every pool lies in it. +z runs down the hill.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from hill import Model, build_levels, math  # noqa: E402
from park import boulder  # noqa: E402

ROCK = "rubble-stone #7a6d60"
ROCKS = (ROCK, "rubble-stone #6b6257")
WIDE = (0.8, 0.62, 0.95, 0.7)
WATER = "glass-roof #33473f"
FALL = "glass-roof #7f9698"
FOAM = ("painted-metal #dfe7e6", "painted-metal #b9c8c9", "painted-metal #98abad")
BED = "painted-metal #262d24"
FERN = "painted-metal #3f6233"
KERB = "concrete-cast #9b8f7e"
LAST = 2.6


def height(ground, z: float) -> float:
    for (z0, y0), (z1, y1) in zip(ground, ground[1:]):
        if z <= z1:
            return y0 + (y1 - y0) * max(0.0, (z - z0) / (z1 - z0))
    return ground[-1][1]


def pools(ground, count: int):
    """Middle (x, z), level, half width and half length of each pool. They touch, so that the water drops from one to the next."""
    start, end = ground[0][0], ground[-1][0]
    step = (end - start) / count
    result = []
    for i in range(count):
        z, b = start + step * (i + 0.5), step * 0.47
        if i == count - 1:
            # The last one reaches over the kerb of the pond.
            z, b = z + LAST / 2, b + LAST / 2
        result.append((1.3 * math.sin(i * 1.7), z, height(ground, z - b) + 0.05, 2.5 + 0.5 * math.sin(i * 2.6), b))
    return result


def oval(x: float, z: float, a: float, b: float, count: int, seed: float = 0.0):
    return [(x + a * math.cos(math.tau * i / count) * (1 + 0.1 * math.sin(seed + i * 2.1)), z + b * math.sin(math.tau * i / count) * (1 + 0.08 * math.sin(seed * 2 + i * 1.3))) for i in range(count)]


def pool(x: float, z: float, a: float, b: float, count: int):
    """The pond's outline: an oval that swells and narrows gently."""
    turns = [math.tau * i / count for i in range(count)]
    return [(x + a * math.cos(t) * (1 + 0.07 * math.sin(2 * t + 1)), z + b * math.sin(t) * (1 + 0.1 * math.sin(3 * t))) for t in turns]


def fern(m: Model, x: float, y: float, z: float, size: float, seed: int) -> None:
    if m.far:
        return
    count = 9 if m.near else 4
    for i in range(count):
        a = math.tau * i / count + seed
        c, s = math.cos(a), math.sin(a)
        w = 0.1 * size
        leaf = [(x, y, z), (x + 0.5 * size * c - w * s, y + 0.55 * size, z + 0.5 * size * s + w * c), (x + size * c, y + 0.25 * size, z + size * s), (x + 0.5 * size * c + w * s, y + 0.55 * size, z + 0.5 * size * s - w * c)]
        m.add(FERN, leaf, [(0, 1, 2, 3), (3, 2, 1, 0)])


def lip_of(row, i: int, x: float) -> float:
    """Where the lower edge of pool `i` is at `x`."""
    px, pz, _, a, b = row[i]
    return pz + b * math.sqrt(max(0.1, 1 - ((x - px) / a) ** 2))


def spill(m: Model, x: float, y: float, lip: float, ny: float, w: float, seed: int) -> None:
    """Water that slides over the lip of a pool at `y` and falls into the next at `ny`: a thin sheet, and over it white
    strands that start, end and bend where they like."""
    drop = y - ny
    out = 0.55 + 0.14 * drop

    def at(t: float):
        """Height and distance along the fall, from the still water above (0) to the pool below (1)."""
        if t < 0.25:
            return y + 0.03 - 0.05 * (t / 0.25) ** 2, lip - 0.5 + 0.8 * t / 0.25
        u = (t - 0.25) / 0.75
        return y - 0.02 - (drop - 0.01) * u**1.4, lip + 0.3 + (out - 0.3) * math.sqrt(u)

    def ribbon(slot: str, middle, half, t0: float, t1: float, rows: int, lift: float) -> None:
        points = []
        for j in range(rows + 1):
            t = t0 + (t1 - t0) * j / rows
            py, pz = at(t)
            c, h = middle(t), half(j / rows)
            points += [(c - h, py + lift, pz + lift), (c + h, py + lift, pz + lift)]
        m.add(slot, points, [(2 * j + 2, 2 * j + 3, 2 * j + 1, 2 * j) for j in range(rows)])

    rows = 7 if m.near else 4 if not m.far else 2
    ribbon(FALL, lambda t: x + 0.05 * math.sin(seed + 5 * t), lambda u: w * (0.86 + 0.14 * math.sin(seed * 1.7 + 4 * u) + 0.12 * u), 0, 1, rows, 0)
    count = 17 if m.near else 7 if not m.far else 3
    for k in range(count):
        a, b, c = (math.modf(abs(math.sin(seed * 12.9 + k * 78.2 + q * 37.7)) * 437.5)[0] for q in range(3))
        off = w * 0.88 * (2 * (k + a) / count - 1)
        t0, t1 = 0.12 + 0.4 * b * b, 1 - 0.28 * c * c
        thin = w * (0.05 + 0.07 * a) * (1 if m.near else 1.7)
        ribbon(FOAM[k % 3], lambda t: x + off * (1 + 0.12 * t) + 0.035 * math.sin(9 * t + k), lambda u: thin * (0.12 + math.sin(math.pi * min(1, 0.15 + 0.75 * u))), t0, t1, 4 if m.near else 2, 0.02 + 0.012 * (k % 3))
    if m.far:
        return
    # Where it lands, the water is white and spreads in rings that break up.
    for k in range(12 if m.near else 5):
        t = math.pi * (k + 0.5) / (12 if m.near else 5)
        reach = 0.12 + 0.3 * abs(math.sin(k * 2.7 + seed))
        m.prism(FOAM[k % 2], oval(x + (w + reach) * 0.95 * math.cos(t), lip + out + reach * math.sin(t), 0.1 + 0.12 * abs(math.sin(k * 1.9)), 0.07 + 0.05 * abs(math.cos(k)), 6, k), ny, ny + 0.015 + 0.004 * (k % 3))


def cascade(ground, count: int, pond):
    px, pz, py, pa, pb = pond

    def shape(m: Model) -> None:
        n = 14 if m.near else 9 if not m.far else 6
        row = pools(ground, count)
        falls = [(x + row[min(i + 1, count - 1)][0]) / 2 for i, (x, *_) in enumerate(row)]
        for i, (x, z, y, a, b) in enumerate(row):
            ring = oval(x, z, a, b, n, i)
            m.prism(BED, ring, y - 0.5, y - 0.45)
            m.prism(WATER, ring, y - 0.02, y)
            # The dam below, and the water that falls over it.
            foot = height(ground, z + b + 1.2) - 0.8
            m.prism(ROCK, oval(x, z, a + 0.35, b + 0.35, n, i), foot, y - 0.46)
            fall = falls[i]
            # A rim holds the water. It is lower where the water leaves.
            rim = oval(x, z, a + 0.35, b + 0.35, n, i)
            for k in range(n):
                j = (k + 1) % n
                mx, mz = (rim[k][0] + rim[j][0]) / 2, (rim[k][1] + rim[j][1]) / 2
                leaves = mz > z and abs(mx - fall) < WIDE[i % 4] + 0.1
                m.prism(ROCK, [ring[k], ring[j], rim[j], rim[k]], y - 0.5, y - 0.04 if leaves else y + 0.07)
            foot_y = row[i + 1][2] if i + 1 < count else py
            spill(m, fall, y, lip_of(row, i, fall), foot_y, WIDE[i % 4], i)
            # Rocks round the edge, but for where the water comes and goes.
            stones = 12 if m.near else 8 if not m.far else 5
            for k in range(stones):
                t = math.tau * k / stones + 0.3 * math.sin(i * 3 + k)
                sx, sz = x + (a + 0.45) * math.cos(t), z + (b + 0.4) * math.sin(t)
                gate = fall if math.sin(t) > 0 else falls[i - 1] if i else None
                if gate is not None and abs(sx - gate) < 1.55 and abs(math.sin(t)) > 0.3:
                    continue
                low = min(y - 0.3, height(ground, sz) - 0.3)
                with m.at(sx, low, sz, 57 * k + 20 * i):
                    boulder(m, 1.45 + 0.5 * math.sin(k * 2.2 + i), y - low + 0.2 + 0.3 * math.sin(k * 1.4 + i), 1.25, k + 10 * i, ROCKS[(k + i) % 2])
            for k, s in enumerate((-1, 1)):
                fern(m, x + s * (a + 1.1), height(ground, z) - 0.05, z + 0.8 * s, 0.95, i + k)
        # The pond, with a stone kerb and an island.
        ring, outer = pool(px, pz, pa, pb, n * 2), pool(px, pz, pa + 0.55, pb + 0.55, n * 2)
        m.prism(BED, ring, py - 0.6, py - 0.55)
        m.prism(WATER, ring, py - 0.02, py)
        for i in range(len(ring)):
            j = (i + 1) % len(ring)
            quad = [ring[i], ring[j], outer[j], outer[i]]
            m.prism(KERB, quad, py - 2.4, py + 0.16)
        m.prism("painted-metal #4b5b35", oval(px + 3.5, pz + 1, 2.2, 1.5, n, 5), py - 0.6, py + 0.25)
        for k in range(5):
            fern(m, px + 3.5 + 1.2 * math.cos(k * 1.3), py + 0.2, pz + 1 + 0.8 * math.sin(k * 1.3), 1.2, k)
        for k in range(9 if m.near else 0):
            # Water lilies.
            m.prism("painted-metal #4f7a3a", oval(px - 6 + 1.1 * (k % 4) + 0.3 * k, pz - 2 + 1.3 * (k % 3), 0.34, 0.3, 7, k), py, py + 0.02)

    def solid(m: Model) -> None:
        for i, (x, z, y, a, b) in enumerate(pools(ground, count)):
            m.prism("solid", oval(x, z, a + 0.4, b + 0.4, 8, i), height(ground, z + b + 1.2) - 0.8, y - 0.1)
        ring, outer = pool(px, pz, pa, pb, 12), pool(px, pz, pa + 0.55, pb + 0.55, 12)
        m.prism("solid", ring, py - 2.4, py - 0.25)
        for i in range(12):
            j = (i + 1) % 12
            m.prism("solid", [ring[i], ring[j], outer[j], outer[i]], py - 2.4, py + 0.16)

    return shape, solid


def build(params: dict) -> None:
    shape, solid = cascade([tuple(p) for p in params["ground"]], params["pools"], params["pond"])
    build_levels(shape, solid, seed=446)
