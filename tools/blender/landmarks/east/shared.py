"""What the landmarks of Spytty and the steelworks share. As in `parts.py`, x runs to the right, y up and z towards the viewer."""

import math
import sys
from collections.abc import Sequence
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).parent.parent))
sys.path.insert(0, str(Path(__file__).parent.parent / "riverfront"))

from parts import Model, Point, Point3, build_levels, rect  # noqa: E402
from stair_solid import solid_steps  # noqa: E402

CONCRETE = "concrete-cast #8d8a81"
STEEL = "painted-metal #6b7072"
DARK = "painted-metal #26292b"
BLACK = "painted-metal #1b1c1d"
WHITE = "painted-metal #d9dad5"
RAIL = "painted-metal #c9a227"
GRATE = "painted-metal #54595b"
TEAL = "painted-metal #2f8f8c"
FOOT = -1.2


def facing(m: Model, slot: str, corners: Sequence[Point3], towards: Point3, uvs=None) -> None:
    """One flat face, whichever way round its corners are given, that looks `towards` a direction."""
    n = [0.0, 0.0, 0.0]
    for a, b in zip(corners, [*corners[1:], corners[0]]):
        n = [n[0] + a[1] * b[2] - a[2] * b[1], n[1] + a[2] * b[0] - a[0] * b[2], n[2] + a[0] * b[1] - a[1] * b[0]]
    order = list(range(len(corners)))
    if sum(p * q for p, q in zip(n, towards)) < 0:
        order.reverse()
    m.add(slot, corners, [order], [[uvs[i] for i in order]] if uvs else None)


def flat(m: Model, slot: str, plan: Sequence[Point], y: float) -> None:
    facing(m, slot, [(x, y, z) for x, z in plan], (0, 1, 0))


def ellipse(rx: float, rz: float, count: int, x: float = 0, z: float = 0) -> list[Point]:
    return [(x + rx * math.cos(math.tau * i / count), z + rz * math.sin(math.tau * i / count)) for i in range(count)]


def lettering(m: Model, slot: str, words: str, height: float, room: float, x: float, y: float, z: float, depth: float = 0.02) -> None:
    """Raised letters like `Model.text`, made smaller if they would be wider than `room`. Their middle stays at the same height."""
    curve = bpy.data.curves.new("width", "FONT")
    curve.body, curve.size = words, height / 0.7
    holder = bpy.data.objects.new("width", curve)
    bpy.context.scene.collection.objects.link(holder)
    bpy.context.view_layer.update()
    wide = holder.dimensions.x
    bpy.data.objects.remove(holder)
    bpy.data.curves.remove(curve)
    size = height * min(1.0, room / wide)
    m.text(slot, words, size, x, y + (height - size) / 2, z, depth)


def handrail(m: Model, a: Point3, b: Point3, slot: str = RAIL, high: float = 1.05, every: float = 2.0) -> None:
    if m.far:
        return
    for k in (1, 0.52) if m.near else (1,):
        m.bar(slot, (a[0], a[1] + high * k, a[2]), (b[0], b[1] + high * k, b[2]), 0.05, caps=False)
    if m.near:
        count = max(1, round(math.dist(a, b) / every))
        for i in range(count + 1):
            x, y, z = (p + (q - p) * i / count for p, q in zip(a, b))
            m.box(slot, x - 0.025, x + 0.025, y, y + high, z - 0.025, z + 0.025, skip="bt")


def catwalk(m: Model, a: Point3, b: Point3, wide: float = 1.6, solid: bool = False, left: bool = True, right: bool = True) -> None:
    """A walkway of grating between two points, with rails. In the collider the rails are thin walls."""
    dx, dz = b[0] - a[0], b[2] - a[2]
    long = math.hypot(dx, dz)
    nx, nz = -dz / long * wide / 2, dx / long * wide / 2
    deck = [(a[0] + nx, a[1], a[2] + nz), (b[0] + nx, b[1], b[2] + nz), (b[0] - nx, b[1], b[2] - nz), (a[0] - nx, a[1], a[2] - nz)]
    facing(m, GRATE, deck, (0, 1, 0))
    facing(m, GRATE, [(x, y - 0.12, z) for x, y, z in deck], (0, -1, 0))
    for s, wanted in ((1, left), (-1, right)):
        p, q = (a[0] + s * nx, a[1], a[2] + s * nz), (b[0] + s * nx, b[1], b[2] + s * nz)
        if solid:
            if wanted:
                for side in (1, -1):
                    facing(m, "solid", [p, q, (q[0], q[1] + 1.05, q[2]), (p[0], p[1] + 1.05, p[2])], (nx * side, 0, nz * side))
            continue
        if not m.far:
            m.bar(STEEL, (p[0], p[1] - 0.1, p[2]), (q[0], q[1] - 0.1, q[2]), 0.08, 0.24)
        if wanted:
            handrail(m, p, q)


def stairs(m: Model, x: float, z: float, y0: float, y1: float, turn: float, solid: bool = False, run: float = 4.4, wide: float = 1.3) -> None:
    """A tower of steel flights that go to and fro along its own x, from y0 up to a landing at y1. Its first flight starts at the
    origin and climbs towards +x; the second comes back beside it, at -z. There is an even number of flights, so the last one ends
    above the start, on a landing that reaches 1.5 m out to -x, open at that end."""
    flights = 2 * max(1, round((y1 - y0) / 6.4))
    rise = (y1 - y0) / flights
    deep = 1.4
    with m.at(x, 0, z, turn):
        for i in range(flights):
            low = y0 + rise * i
            back = i % 2
            zz = -back * (wide + 0.2)
            a, b = (run, 0) if back else (0, run)
            deck = [(a, low, zz - wide / 2), (a, low, zz + wide / 2), (b, low + rise, zz + wide / 2), (b, low + rise, zz - wide / 2)]
            if solid:
                solid_steps(m, (a, low, zz), (b, low + rise, zz), round(rise / 0.2), (0, wide / 2))
            elif m.far:
                facing(m, GRATE, deck, (0, 1, 0))
                facing(m, GRATE, deck, (0, -1, 0))
            else:
                steps = round(rise / 0.2) if m.near else 6
                for k in range(steps):
                    xa, xb = a + (b - a) * k / steps, a + (b - a) * (k + 1) / steps
                    y = low + rise * (k + 1) / steps
                    m.box(GRATE, min(xa, xb), max(xa, xb), y - 0.05, y, zz - wide / 2, zz + wide / 2)
                for s in (-1, 1):
                    m.bar(STEEL, (a, low + 0.02, zz + s * wide / 2), (b, low + rise + 0.02, zz + s * wide / 2), 0.05, 0.26, caps=False)
                    handrail(m, (a, low, zz + s * wide / 2), (b, low + rise, zz + s * wide / 2))
            # The landing at the end of the flight.
            top = low + rise
            x0, x1 = (-deep, 0) if back else (run, run + deep)
            z0, z1 = -wide * 1.5 - 0.2, wide / 2
            facing(m, GRATE, [(x0, top, z0), (x1, top, z0), (x1, top, z1), (x0, top, z1)], (0, 1, 0))
            facing(m, GRATE, [(x0, top - 0.1, z0), (x1, top - 0.1, z0), (x1, top - 0.1, z1), (x0, top - 0.1, z1)], (0, -1, 0))
            last = i == flights - 1
            edges = [((x0, z0), (x1, z0)), ((x0, z1), (x1, z1))]
            if not last:
                edges.append(((x0, z0), (x0, z1)) if back else ((x1, z0), (x1, z1)))
            for p, q in edges:
                if solid:
                    for side in (1, -1):
                        facing(m, "solid", [(p[0], top, p[1]), (q[0], top, q[1]), (q[0], top + 1.05, q[1]), (p[0], top + 1.05, p[1])], ((q[1] - p[1]) * side, 0, (p[0] - q[0]) * side))
                else:
                    handrail(m, (p[0], top, p[1]), (q[0], top, q[1]))
            if solid:
                for zi in (zz - wide / 2, zz + wide / 2):
                    for side in (1, -1):
                        facing(m, "solid", [(a, low, zi), (b, low + rise, zi), (b, low + rise + 1.05, zi), (a, low + 1.05, zi)], (0, 0, side))
        if not solid:
            for px in (-deep, run + deep):
                for pz in (-wide * 1.5 - 0.2, wide / 2):
                    m.box(STEEL, px - 0.08, px + 0.08, y0 - 0.8, y1, pz - 0.08, pz + 0.08, skip="b")


def lattice(m: Model, slot: str, base: float, top: float, y0: float, y1: float, bays: int, bar: float, x: float = 0, z: float = 0) -> None:
    """A square mast of angle iron that tapers. `base` and `top` are half its widths."""
    if m.far:
        bays = max(2, bays // 3)
    elif not m.near:
        bays = max(3, bays // 2)
    size = [base + (top - base) * i / bays for i in range(bays + 1)]
    high = [y0 + (y1 - y0) * i / bays for i in range(bays + 1)]
    corners = ((-1, -1), (1, -1), (1, 1), (-1, 1))
    for sx, sz in corners:
        m.bar(slot, (x + sx * base, y0, z + sz * base), (x + sx * top, y1, z + sz * top), bar, caps=False)
    for i in range(bays):
        for k in range(4):
            (ax, az), (bx, bz) = corners[k], corners[(k + 1) % 4]
            a, b = size[i], size[i + 1]
            m.bar(slot, (x + ax * a, high[i], z + az * a), (x + bx * b, high[i + 1], z + bz * b), bar * 0.6, caps=False)
            if not m.far:
                m.bar(slot, (x + bx * a, high[i], z + bz * a), (x + ax * b, high[i + 1], z + az * b), bar * 0.6, caps=False)
                m.bar(slot, (x + ax * a, high[i], z + az * a), (x + bx * a, high[i], z + bz * a), bar * 0.6, caps=False)


def ribs(m: Model, slot: str, x0: float, x1: float, y0: float, y1: float, z: float, every: float, out: float = 0.05) -> None:
    """Upright ribs of a clad wall that looks to +z. Only close by."""
    if not m.near:
        return
    count = max(1, round((x1 - x0) / every))
    for i in range(count):
        x = x0 + (x1 - x0) * (i + 0.5) / count
        w = (x1 - x0) / count * 0.22
        m.add(slot, [(x - w, y0, z), (x + w, y0, z), (x + w * 0.6, y0, z + out), (x - w * 0.6, y0, z + out), (x - w, y1, z), (x + w, y1, z), (x + w * 0.6, y1, z + out), (x - w * 0.6, y1, z + out)],
              [(3, 2, 6, 7), (2, 1, 5, 6), (0, 3, 7, 4)])


__all__ = [name for name in globals() if name.isupper()] + [
    "Model", "Point", "Point3", "build_levels", "catwalk", "ellipse", "facing", "flat", "handrail", "lattice", "lettering", "math", "rect", "ribs", "solid_steps", "stairs",
]
