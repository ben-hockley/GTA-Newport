"""A small boat that lies on a mooring in the Usk. y 0 is its water line, and its bow points to +z. `cabin` adds a wheelhouse."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from common import Model, build_levels, math  # noqa: E402

PALE = "painted-metal #d2d0c6"
KEEL = "painted-metal #6e2a22"
WOOD = "timber-weathered"
DARK = "painted-metal #24272a"


def build(params: dict) -> None:
    hull = f"painted-metal {params['colour']}"
    cabin = bool(params.get("cabin"))
    long, wide = params["length"] / 2, params["length"] * 0.17

    def section(t: float, steps: int) -> list[tuple[float, float]]:
        """The hull's outline at a share of its length from stern to bow, from one gunwale round the keel to the other."""
        full = 1 - max(0.0, (t - 0.45) / 0.55) ** 2.2
        full = max(0.02, full * (0.82 + 0.18 * min(1, t / 0.4)))
        sheer = 0.62 + 0.36 * max(0.0, t - 0.3) ** 1.5
        keel = -0.34 + 0.3 * max(0.0, (t - 0.75) / 0.25) ** 2
        points = []
        for i in range(steps + 1):
            a = math.pi * i / steps
            points.append((wide * full * math.copysign(abs(math.cos(a)) ** 0.55, math.cos(a)), sheer + (keel - sheer) * math.sin(a) ** 0.8))
        return points

    def shape(m: Model) -> None:
        steps, rows = (10, 12) if m.near else (6, 6) if not m.far else (4, 3)
        rings = [section(k / rows, steps) for k in range(rows + 1)]
        depth = [-long + 2 * long * k / rows for k in range(rows + 1)]
        n = steps + 1
        points = [(x, y, z) for ring, z in zip(rings, depth) for x, y in ring]
        for slot, chosen in ((hull, lambda i: i in (0, 1, steps - 1, steps - 2)), (KEEL, lambda i: not (i in (0, 1, steps - 1, steps - 2)))):
            faces = [(k * n + i, (k + 1) * n + i, (k + 1) * n + i + 1, k * n + i + 1) for k in range(rows) for i in range(steps) if chosen(i)]
            if faces:
                m.add(slot, points, faces)
        m.add(hull, [(x, y, -long) for x, y in rings[0]], [tuple(range(n))])
        # The deck lies a little below the gunwale.
        deck = [(ring[0][0] * 0.96, ring[0][1] - 0.13, z) for ring, z in zip(rings, depth)] + [(ring[-1][0] * 0.96, ring[-1][1] - 0.13, z) for ring, z in zip(rings, depth)]
        r = rows + 1
        m.add(WOOD, deck, [(k, k + r, k + r + 1, k + 1)[::-1] for k in range(rows)])
        if not m.far:
            for s in (0, -1):
                m.sweep(PALE, [(ring[s][0], ring[s][1], z) for ring, z in zip(rings, depth)], [(-0.05, -0.04), (0.05, -0.04), (0.05, 0.05), (-0.05, 0.05)])
        if cabin:
            w = wide * 0.62
            y = 0.5
            m.box(PALE, -w, w, y, y + 0.55, -long * 0.25, long * 0.52, skip="b")
            m.box(PALE, -w * 0.9, w * 0.9, y + 0.55, y + 1.45, -long * 0.22, long * 0.2, skip="b")
            m.box(hull, -w, w, y + 1.45, y + 1.54, -long * 0.3, long * 0.26)
            if not m.far:
                m.box(DARK, -w * 0.8, w * 0.8, y + 0.85, y + 1.3, long * 0.2, long * 0.2 + 0.02, skip="k")
                for s in (-1, 1):
                    m.box(DARK, *sorted((s * w * 0.9, s * (w * 0.9 + 0.02))), y + 0.85, y + 1.3, -long * 0.16, long * 0.14)
                m.bar(PALE, (0, y + 1.5, -long * 0.1), (0, y + 3.0, -long * 0.1), 0.05)
        elif not m.far:
            for z in (-0.55, 0.0, 0.45):
                k = section((z + 1) / 2, 4)[0]
                m.box(WOOD, -k[0] * 0.95, k[0] * 0.95, k[1] - 0.14, k[1] - 0.08, z * long - 0.13, z * long + 0.13)
        if not m.far:
            m.box(DARK, -0.14, 0.14, 0.15, 0.95, -long - 0.28, -long - 0.02, chamfer=0.05)

    build_levels(shape, lambda m: m.box("solid", -wide, wide, -0.3, 0.6, -long, long * 0.8), seed=56)
