"""The footbridge between Devon Place and Queensway (2023): two dark ribbed girders like leaves over the tracks, an orange floor,
and white ramps that wind down to the street with stairs in their middle.

`params`: `line` as in line.py, `at` where it crosses it, `deck` the height of its floor there, `top` and `ring` the middle of the
ramps as a rounded rectangle [x0, x1, z0, z1] in the world, `street` where they end, [x, y, z], and `hill` the way at the north end.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from line import CONCRETE, DARK, NAVY, ORANGE, ORIGIN, SIGN, STEEL, TUBE, WHITE, Line, Model, build_levels, flight, math, words  # noqa: E402

GIRDER = "painted-metal #38414b"
HALF = 1.65
"""From the middle of the way to its parapets."""
NORTH, SOUTH = -13.2, 20.0
JOINT = 9.0
"""The two girders meet on the island's south side, as in the real one."""


def spread(points, step: float):
    """Points `step` apart along a line."""
    out, left = [points[0]], step
    for a, b in zip(points, points[1:]):
        long = math.dist(a, b)
        at = left
        while at < long - 1e-6:
            out.append(tuple(a[i] + (b[i] - a[i]) * at / long for i in range(len(a))))
            at += step
        left = at - long
    if math.dist(out[-1], points[-1]) > step * 0.3:
        out.append(points[-1])
    else:
        out[-1] = points[-1]
    return out


def rounded_path(corners, radius: float):
    """A line through corners in (x, z), with arcs in place of the corners."""
    out = [corners[0]]
    for before, here, after in zip(corners, corners[1:], corners[2:]):
        a = [(before[i] - here[i]) for i in (0, 1)]
        b = [(after[i] - here[i]) for i in (0, 1)]
        la, lb = math.hypot(*a), math.hypot(*b)
        a, b = [v / la for v in a], [v / lb for v in b]
        turn = math.pi - math.acos(max(-1, min(1, a[0] * b[0] + a[1] * b[1])))
        cut = min(radius * math.tan(turn / 2), la * 0.49, lb * 0.49)
        p, q = [here[i] + a[i] * cut for i in (0, 1)], [here[i] + b[i] * cut for i in (0, 1)]
        for k in range(7):
            t = k / 6
            out.append(tuple((1 - t) ** 2 * p[i] + 2 * t * (1 - t) * here[i] + t * t * q[i] for i in (0, 1)))
    out.append(corners[-1])
    return out


def sloped(points, y0: float, y1: float, level: float = 0.0, step: float = 1.0):
    """Heights along a way in (x, z): `level` metres flat, then an even slope."""
    points = spread(points, step)
    along = [0.0]
    for a, b in zip(points, points[1:]):
        along.append(along[-1] + math.dist(a, b))
    long = along[-1]
    return [(x, y0 + (y1 - y0) * max(0.0, (s - level) / (long - level)), z) for (x, z), s in zip(points, along)]


def parapet(m: Model, path, side: int, solid: bool, gap=None) -> None:
    """Upright white fins close together, a rail and lights. `gap(x, y, z)` says where it is open."""
    edge = []
    for k, (x, y, z) in enumerate(path):
        a, b = path[max(0, k - 1)], path[min(len(path) - 1, k + 1)]
        tx, tz = b[0] - a[0], b[2] - a[2]
        long = math.hypot(tx, tz) or 1
        edge.append((x - tz / long * side * HALF, y, z + tx / long * side * HALF))
    runs, run = [], []
    for p in edge:
        if gap and gap(*p):
            if len(run) > 1:
                runs.append(run)
            run = []
        else:
            run.append(p)
    if len(run) > 1:
        runs.append(run)
    for run in runs:
        if solid:
            m.sweep("solid", run, [(-0.06, -0.4), (0.06, -0.4), (0.06, 1.35), (-0.06, 1.35)])
            continue
        m.sweep(WHITE, run, [(-0.05, -0.42), (0.05, -0.42), (0.05, 0.1), (-0.05, 0.1)])
        if m.far:
            m.sweep(WHITE, run, [(-0.02, 0.1), (0.02, 0.1), (0.02, 1.2), (-0.02, 1.2)], caps=False)
            continue
        m.sweep(STEEL, run, [(-side * 0.12 - 0.025, 0.95), (-side * 0.12 + 0.025, 0.95), (-side * 0.12 + 0.025, 1.0), (-side * 0.12 - 0.025, 1.0)], caps=False)
        for a, b in zip(run, run[1:]):
            long = math.dist(a, b)
            turn = math.degrees(math.atan2(-(b[2] - a[2]), b[0] - a[0]))
            count = max(1, round(long / (0.17 if m.near else 0.8)))
            wide = 0.02 if m.near else 0.13
            for i in range(count):
                t = (i + 0.5) / count
                with m.at(*(a[j] + (b[j] - a[j]) * t for j in range(3)), turn):
                    if m.near:
                        m.add(WHITE, [(-wide, 0.08, 0.05), (wide, 0.08, 0.05), (wide, 1.3, 0.05), (-wide, 1.3, 0.05), (-wide, 0.08, -0.05), (wide, 0.08, -0.05), (wide, 1.3, -0.05), (-wide, 1.3, -0.05)],
                              [(0, 1, 2, 3), (5, 4, 7, 6), (1, 5, 6, 2), (4, 0, 3, 7)])
                    else:
                        m.add(WHITE, [(-wide, 0.08, 0), (wide, 0.08, 0), (wide, 1.3, 0), (-wide, 1.3, 0)], [(0, 1, 2, 3), (3, 2, 1, 0)])
        if m.near:
            for x, y, z in run[2::4]:
                m.box("light-tube", x - 0.05, x + 0.05, y + 0.86, y + 0.9, z - 0.05, z + 0.05)


def way(m: Model, path, solid: bool) -> None:
    """The orange floor on its white box."""
    if solid:
        m.sweep("solid", path, [(-HALF, -0.4), (HALF, -0.4), (HALF, 0), (-HALF, 0)])
        return
    m.sweep(ORANGE, path, [(-HALF, -0.05), (HALF, -0.05), (HALF, 0), (-HALF, 0)])
    m.sweep(WHITE, path, [(-1.0, -0.62), (1.0, -0.62), (HALF, -0.36), (HALF, -0.06), (-HALF, -0.06), (-HALF, -0.36)])


def girder(m: Model, line: Line, p: dict, n0: float, n1: float, rise: float, side: int, solid: bool) -> None:
    """One plate from support to support, high in the middle, that leans out. It has ribs on its outside."""
    count = 6 if m.far else round((n1 - n0) / 1.4)
    foot, top = [], []
    for i in range(count + 1):
        t = i / count
        high = 0.95 + rise * (4 * t * (1 - t)) ** 0.8
        n = n0 + (n1 - n0) * t
        x, _, z = line.at(p["at"] + side * HALF, n)
        u, _, w = line.at(p["at"] + side * (HALF + 0.12 + high * 0.16), n)
        foot.append((x, p["deck"] - 0.55, z))
        top.append((u, p["deck"] + high, w))
    slot = "solid" if solid else GIRDER
    points = [*foot, *top]
    size = count + 1
    front = [(i, i + 1, size + i + 1, size + i) for i in range(count)]
    m.add(slot, points, [*front, *(f[::-1] for f in front)])
    if solid:
        return
    m.sweep(GIRDER, top, [(-0.17, -0.04), (0.17, -0.04), (0.17, 0.05), (-0.17, 0.05)])
    m.sweep(GIRDER, foot, [(-0.12, -0.12), (0.2, -0.12), (0.2, 0.05), (-0.12, 0.05)])
    if m.far:
        return
    for low, high in zip(foot, top):
        out = (line.at(p["at"] + side)[0] - line.at(p["at"])[0], line.at(p["at"] + side)[2] - line.at(p["at"])[2])
        for k in (1, -1):
            # Deeper on the side towards the trains than on that of the walkers.
            deep = 0.24 if k > 0 else 0.07
            a = (low[0] + out[0] * k * deep, low[1], low[2] + out[1] * k * deep)
            b = (high[0] + out[0] * k * deep, high[1], high[2] + out[1] * k * deep)
            if k > 0 or m.near:
                m.add(GIRDER, [low, a, b, high], [(0, 1, 2, 3), (3, 2, 1, 0)])


def pier(m: Model, x: float, y: float, z: float, foot: float, solid: bool, radius: float = 0.28) -> None:
    if solid:
        m.box("solid", x - radius, x + radius, foot, y, z - radius, z + radius)
        return
    m.turned(WHITE, [(radius, foot - 1), (radius, y - 0.35), (radius + 0.14, y - 0.3), (radius + 0.14, y)], 14 if m.near else 7, x, z)


def local(points):
    return [(x - ORIGIN[0], z - ORIGIN[1]) for x, z in points]


def footbridge(m: Model, p: dict, solid: bool = False) -> None:
    line = Line(p["line"])
    deck = p["deck"]
    # Over the tracks.
    ends = [line.at(p["at"], NORTH), line.at(p["at"], SOUTH)]
    middle = [(x, deck, z) for x, _, z in spread(ends, 2.0)]
    if solid:
        m.sweep("solid", middle, [(-HALF, -0.4), (HALF, -0.4), (HALF, 0), (-HALF, 0)])
    else:
        m.sweep(ORANGE, middle, [(-HALF, -0.05), (HALF, -0.05), (HALF, 0), (-HALF, 0)])
        m.sweep(GIRDER, middle, [(-HALF, -0.6), (HALF, -0.6), (HALF, -0.06), (-HALF, -0.06)])
        if not m.far:
            # A handrail with lights below it on both sides.
            for side in (-1, 1):
                rail = [line.at(p["at"] + side * (HALF - 0.09), n)[::2] for n in (NORTH + 0.3, SOUTH - 0.3)]
                m.bar(STEEL, *((x, deck + 1.0, z) for x, z in rail), 0.05)
                m.bar(TUBE, *((x, deck + 0.93, z) for x, z in rail), 0.03)
    for side in (-1, 1):
        girder(m, line, p, NORTH, JOINT, 2.5, side, solid)
        girder(m, line, p, JOINT, SOUTH, 1.35, side, solid)
    # On the back of platform 4, between the southern tracks' platform and the island, and south of the wall.
    for n, foot in ((NORTH + 0.4, 9.0), (4.9, 9.5), (SOUTH - 0.6, 5.0)):
        for side in (-0.9, 0.9):
            x, _, z = line.at(p["at"] + side, n)
            pier(m, x, deck - 0.6, z, foot, solid, 0.24)
    # South: on to the ring.
    x0, x1, z0, z1 = p["ring"]
    sx, _, sz = ends[1]
    start = (sx + ORIGIN[0], sz + ORIGIN[1])
    ex, ey, ez = p["street"]
    around = [start, (p["turn"], z0), (x1, z0), (x1, z1), (x0, z1), (x0, z0), (x1, z0), (x1, z1 - 1), (ex, ez)]
    ring = sloped(rounded_path(local(around), 3.4), deck, ey, 7.5, 1.0 if not m.far else 3.0)
    # Its end runs on into the ground, so that no edge is left to step over.
    (ax, _, az), (bx, by, bz) = ring[-2:]
    long = math.hypot(bx - ax, bz - az)
    way(m, [*ring, (bx + (bx - ax) / long * 1.8, by - 0.3, bz + (bz - az) / long * 1.8)], solid)
    # The stairs leave the ring's first stretch, on its inside.
    tx, tz = local([(p["turn"], z0)])[0]
    stair_x = tx - 1.0
    top_z = tz + HALF

    def at_stairs(x: float, y: float, z: float) -> bool:
        return y > deck - 0.8 and abs(x - stair_x) < 1.35 and abs(z - top_z) < 1.2

    parapet(m, ring, 1, solid, at_stairs)
    parapet(m, ring, -1, solid)
    stairs(m, p, stair_x, top_z - 0.2, solid)
    every = 9 if not m.far else 6
    for k in range(5, len(ring) - 1):
        x, y, z = ring[k]
        if k % every == 0 and y - p["ground"] > 2.3:
            # Not through the lower turn of the ramp, nor in its way.
            if any(math.hypot(q[0] - x, q[2] - z) < HALF + 0.4 and q[1] < y - 2 for q in ring):
                a, b = ring[k - 1], ring[k + 1]
                long = math.hypot(b[0] - a[0], b[2] - a[2])
                nx, nz = -(b[2] - a[2]) / long, (b[0] - a[0]) / long
                for side in (-1, 1):
                    px, pz = x + nx * side * (HALF + 0.45), z + nz * side * (HALF + 0.45)
                    pier(m, px, y - 0.1, pz, p["ground"] - 1, solid, 0.2)
                if not solid:
                    m.bar(WHITE, (x - nx * (HALF + 0.5), y - 0.5, z - nz * (HALF + 0.5)), (x + nx * (HALF + 0.5), y - 0.5, z + nz * (HALF + 0.5)), 0.3)
            else:
                pier(m, x, y - 0.5, z, p["ground"] - 1, solid)
    # Below 2.3 m the ramp is solid, so that nobody gets stuck under it.
    low = [q for q in ring if q[1] - p["ground"] < 2.6]
    if len(low) > 1:
        m.sweep("solid" if solid else CONCRETE, low, [(-HALF + 0.1, -4), (HALF - 0.1, -4), (HALF - 0.1, -0.3), (-HALF + 0.1, -0.3)])
    # North: round to the hill.
    nx, _, nz = ends[0]
    hill = sloped(rounded_path([(nx, nz), *local([(q[0], q[1]) for q in p["hill"]["way"]])], 6.0), deck, p["hill"]["y"], 2, 1.0 if not m.far else 3.0)
    way(m, hill, solid)
    for side in (-1, 1):
        parapet(m, hill, side, solid)
    for k in range(9, len(hill) - 4, 9):
        x, y, z = hill[k]
        if math.dist(hill[k], hill[-1]) < p["hill"]["bank"]:
            break
        pier(m, x, y - 0.5, z, y - 9, solid)
    # Earth and a wall below its last metres, where the hill comes up to it.
    low = [q for q in hill if math.dist(q, hill[-1]) < p["hill"]["bank"]]
    m.sweep("solid" if solid else CONCRETE, low, [(-HALF + 0.1, -5), (HALF - 0.1, -5), (HALF - 0.1, -0.3), (-HALF + 0.1, -0.3)])
    if not solid:
        sign(m, ring[-1], hill[-1])


def stairs(m: Model, p: dict, x: float, z: float, solid: bool) -> None:
    """Four flights in two columns, from the ramps' top down to the ground in the middle."""
    deck, ground, flights = p["deck"], p["ground"], 4
    drop, run, wide, land = (deck - ground) / flights, 4.7, 2.0, 1.7
    slot = "solid" if solid else ORANGE
    apart = 2.5
    z0, z1 = z + 1.5, z + 1.5 + run
    # From the ramp to the first step.
    m.box(slot, x - wide / 2, x + wide / 2, deck - 0.3, deck, z - 0.3, z0)
    for i in range(flights):
        y0 = deck - drop * (i + 1)
        cx = x - apart * (i % 2)
        # flight() climbs towards +x, so turn it: southward flights climb to the north.
        if i % 2 == 0:
            with m.at(cx, y0, z1, 90):
                flight(m, slot if solid else ORANGE, WHITE, run, drop, wide, solid, WHITE)
        else:
            with m.at(cx, y0, z0, -90):
                flight(m, slot if solid else ORANGE, WHITE, run, drop, wide, solid, WHITE)
        if i == flights - 1:
            break
        a, b = (z1, z1 + land) if i % 2 == 0 else (z0 - land, z0)
        x0, x1 = x - apart - wide / 2, x + wide / 2
        m.box(slot, x0, x1, y0 - 0.25, y0, a, b)
        far = b if i % 2 == 0 else a
        path = [(x1, y0, a if i % 2 == 0 else b), (x1, y0, far), (x0, y0, far), (x0, y0, a if i % 2 == 0 else b)]
        if solid:
            m.sweep("solid", path, [(-0.05, -0.2), (0.05, -0.2), (0.05, 1.1), (-0.05, 1.1)])
        else:
            for up in (0.5, 1.0):
                m.sweep(WHITE, path, [(-0.025, up), (0.025, up), (0.025, up + 0.05), (-0.025, up + 0.05)])
        for px in (x0 + 0.2, x1 - 0.2):
            pier(m, px, y0 - 0.2, far - math.copysign(0.25, far - (a + b) / 2), ground - 0.5, solid, 0.11)
    # Between the way in and the wall of the first landing.
    for side in (-1, 1):
        path = [(x + side * wide / 2, deck, z + 0.1), (x + side * wide / 2, deck, z0)]
        if solid:
            m.sweep("solid", path, [(-0.05, -0.2), (0.05, -0.2), (0.05, 1.1), (-0.05, 1.1)])
        else:
            m.sweep(WHITE, path, [(-0.03, 0), (0.03, 0), (0.03, 1.05), (-0.03, 1.05)])


def sign(m: Model, south, north) -> None:
    """Where the bridge goes, at both ends."""
    for (x, y, z), turn, text in ((south, 0, "Devon Place ↑"), (north, 180, "Queensway ↑")):
        with m.at(x + (2.2 if turn == 0 else -2.6), y - 0.1, z - (0.4 if turn == 0 else 1.9), turn):
            m.box(DARK, -0.05, 0.05, 0, 2.2, -0.05, 0.05, skip="b")
            m.box(NAVY, -0.95, 0.95, 2.2, 2.75, -0.03, 0.03)
            for side in (0, 180):
                with m.at(0, 0, 0, side):
                    words(m, SIGN, text.replace(" ↑", ""), 0.17, 0, 2.5, 0.03)
                    words(m, SIGN, "Pont droed · Footbridge", 0.095, 0, 2.29, 0.03)


def build(params: dict) -> None:
    build_levels(lambda m: footbridge(m, params), lambda m: footbridge(m, params, True), seed=23)
