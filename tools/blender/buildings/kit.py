"""The kit of parts that src/world/buildings/ puts buildings together from.

Every part is a small mesh with its own origin, seen from the street: u runs to the viewer's right,
v up and w out of the wall, which lies at w = 0. Faces against the wall are left out.

An object's name says how the generator may stretch it, in millimetres: `win-sash_w1000_h1600_m200`
is 1 m wide and 1.6 m tall, and only its middle, more than 0.2 m from each edge, changes length. So
frames keep their thickness. A size of 0 means that the part cannot be stretched that way.

Materials have no textures. Their names are slots, such as `frame` or `stone`, and the generator
decides per building what each slot is made of. It also makes the texture coordinates, in metres.
"""

import colorsys
import math

import bpy

from lib.mesh import mesh_object


class Part:
    """Collects shapes. At detail 1, seen from 35 m or more, chamfers and small shapes are left out."""

    def __init__(self, detail: int):
        self.near = detail == 0
        self.vertices: list[tuple[float, float, float]] = []
        self.faces: list[tuple[int, ...]] = []
        self.slots: list[str] = []

    def add(self, slot, points, faces):
        first = len(self.vertices)
        self.vertices += points
        for face in faces:
            self.faces.append(tuple(first + i for i in face))
            self.slots.append(slot)

    def box(self, slot, u0, u1, v0, v1, w0, w1, chamfer=0.0, ends="uv"):
        """A block on the wall, open at the back. `ends` names the directions whose sides show."""
        c = min(chamfer, (u1 - u0) / 3, (v1 - v0) / 3, w1 - w0) if self.near else 0
        back = [(u0, v0, w0), (u1, v0, w0), (u1, v1, w0), (u0, v1, w0)]
        edge = [(u0, v0, w1 - c), (u1, v0, w1 - c), (u1, v1, w1 - c), (u0, v1, w1 - c)]
        sides = [i for i in range(4) if ("v", "u")[i % 2] in ends]
        faces = [(i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4) for i in sides]
        if c > 0:
            cu, cv = (c if "u" in ends else 0), (c if "v" in ends else 0)
            front = [(u0 + cu, v0 + cv, w1), (u1 - cu, v0 + cv, w1), (u1 - cu, v1 - cv, w1), (u0 + cu, v1 - cv, w1)]
            faces += [(i + 4, (i + 1) % 4 + 4, (i + 1) % 4 + 8, i + 8) for i in sides]
            self.add(slot, back + edge + front, [*faces, (8, 9, 10, 11)])
        else:
            self.add(slot, back + edge, [*faces, (4, 5, 6, 7)])

    def solid(self, slot, u0, u1, v0, v1, w0, w1):
        """A block that is seen from behind too."""
        self.box(slot, u0, u1, v0, v1, w0, w1)
        self.add(slot, [(u1, v0, w0), (u0, v0, w0), (u0, v1, w0), (u1, v1, w0)], [(0, 1, 2, 3)])

    def run(self, slot, profile, u0, u1, caps=True):
        """Draws a moulding along u. `profile` lists (w, v) from the bottom to the top."""
        n = len(profile)
        points = [(u, v, w) for u in (u0, u1) for w, v in profile]
        self.add(slot, points, [(i, i + n, i + n + 1, i + 1) for i in range(n - 1)])
        if caps:
            self.add(slot, points, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))])

    def fan(self, slot, inner, outer, w0, w1):
        """A flat band between two curves with as many points each, listed from left to right."""
        n = len(inner)
        points = [(u, v, w) for w in (w1, w0) for u, v in [*inner, *outer]]
        faces = [(i, i + 1, i + 1 + n, i + n) for i in range(n - 1)]
        faces += [(i + 1, i, i + 2 * n, i + 1 + 2 * n) for i in range(n - 1)]
        faces += [(i + n, i + 1 + n, i + 1 + 3 * n, i + 3 * n) for i in range(n - 1)]
        faces += [(0, n, 3 * n, 2 * n), (2 * n - 1, n - 1, 3 * n - 1, 4 * n - 1)]
        self.add(slot, points, faces)

    def turned(self, slot, profile, segments, u=0.0, w=0.0, sweep=1.0, start=0.0, squash=1.0):
        """Spins (radius, v) points, listed from the bottom, about an upright axis."""
        full = sweep == 1.0
        count = segments if full else segments + 1
        points = []
        for r, v in profile:
            for i in range(count):
                a = start + 2 * math.pi * sweep * i / segments
                points.append((u + r * math.cos(a), v, w - r * math.sin(a) * squash))
        faces = []
        for row in range(len(profile) - 1):
            for i in range(segments):
                j = (i + 1) % count
                a, b = row * count + i, row * count + j
                if profile[row][0] == 0:
                    faces.append((a, b + count, a + count))
                elif profile[row + 1][0] == 0:
                    faces.append((a, b, a + count))
                else:
                    faces.append((a, b, b + count, a + count))
        self.add(slot, points, faces)

    def pipe(self, slot, path, radius, segments=6):
        """A round bar through (u, v, w) points."""
        from mathutils import Vector

        points, faces = [], []
        for k, at in enumerate(path):
            ahead = Vector(path[min(k + 1, len(path) - 1)]) - Vector(path[max(k - 1, 0)])
            side = ahead.cross(Vector((0, 1, 0)) if abs(ahead.normalized().y) < 0.9 else Vector((1, 0, 0))).normalized()
            up = side.cross(ahead).normalized()
            for i in range(segments):
                a = 2 * math.pi * i / segments
                points.append(tuple(Vector(at) + radius * (math.cos(a) * side + math.sin(a) * up)))
        for k in range(len(path) - 1):
            for i in range(segments):
                j = (i + 1) % segments
                a, b = k * segments + i, k * segments + j
                faces.append((a, b, b + segments, a + segments))
        self.add(slot, points, faces)

    def finish(self, name, parent):
        # Blender has z up and the front along +y, so the viewer's right is -x.
        vertices = [(-u, w, v) for u, v, w in self.vertices]
        target = mesh_object(name, vertices, self.faces)
        mesh = target.data
        order = sorted(set(self.slots))
        for slot in order:
            mesh.materials.append(slot_material(slot))
        # validate() drops nothing here, so faces still match.
        assert len(mesh.polygons) == len(self.slots), name
        mesh.polygons.foreach_set("material_index", [order.index(slot) for slot in self.slots])
        mesh.set_sharp_from_angle(angle=math.radians(50))
        modifier = target.modifiers.new("normals", "WEIGHTED_NORMAL")
        modifier.keep_sharp = True
        modifier.weight = 100
        target.parent = parent


def slot_material(slot):
    material = bpy.data.materials.get(slot)
    if material is None:
        material = bpy.data.materials.new(slot)
        material.use_backface_culling = True
        # Shown only in the asset viewer. The colours have to differ, or the pipeline merges the slots.
        colour = colorsys.hsv_to_rgb(len(bpy.data.materials) * 0.381 % 1, 0.45, 0.75)
        material.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*colour, 1)
    return material


PARTS = []


def part(name, w=0.0, h=0.0, m=0.0, far=True):
    """Registers a part. `far` is False for small things that vanish beyond about 35 m."""

    def register(build):
        PARTS.append((f"{name}_w{round(w * 1000)}_h{round(h * 1000)}_m{round(m * 1000)}", far, build))
        return build

    return register


def arc(width, rise, n, base=0.0, grow=0.0):
    """Points of a segmental arch from left to right, moved outwards by `grow`."""
    half = width / 2
    radius = (half * half + rise * rise) / (2 * rise)
    centre = base + rise - radius
    limit = math.asin(half / radius)
    return [
        ((radius + grow) * math.sin(a), centre + (radius + grow) * math.cos(a))
        for a in (-limit + 2 * limit * i / n for i in range(n + 1))
    ]


# --- Windows. The opening is 1 m by 1.6 m, and the generator puts the glass at w = -0.15. ---------


def surround(p, u, h, t, w0, w1, slot="frame", chamfer=0.006):
    """Four members just inside an opening that is 2u wide."""
    p.box(slot, -u, -u + t, 0, h, w0, w1, chamfer, "u")
    p.box(slot, u - t, u, 0, h, w0, w1, chamfer, "u")
    p.box(slot, -u + t, u - t, h - t, h, w0, w1, chamfer, "v")
    p.box(slot, -u + t, u - t, 0, t, w0, w1, chamfer, "v")


def sashes(p, bars_u=0, bars_v=0):
    """A box sash window: the upper sash stands in front of the lower one."""
    h, mid = 1.6, 0.8
    p.box("frame", -0.5, -0.455, 0, h, -0.16, -0.075, 0.004, "u")
    p.box("frame", 0.455, 0.5, 0, h, -0.16, -0.075, 0.004, "u")
    p.box("frame", -0.455, 0.455, h - 0.045, h, -0.16, -0.075, 0.004, "v")
    p.run("frame", [(-0.16, 0.0), (-0.055, 0.0), (-0.055, 0.03), (-0.13, 0.05), (-0.16, 0.05)], -0.5, 0.5, False)
    for v0, v1, front, low, high in ((0.045, mid + 0.02, -0.125, 0.075, 0.035), (mid - 0.02, h - 0.045, -0.1, 0.035, 0.05)):
        p.box("frame", -0.455, -0.405, v0, v1, -0.16, front, 0.008, "u")
        p.box("frame", 0.405, 0.455, v0, v1, -0.16, front, 0.008, "u")
        p.box("frame", -0.405, 0.405, v0, v0 + low, -0.16, front, 0.008, "v")
        p.box("frame", -0.405, 0.405, v1 - high, v1, -0.16, front, 0.008, "v")
        if not p.near and bars_u + bars_v == 0:
            continue
        for i in range(bars_u):
            u = -0.405 + 0.81 * (i + 1) / (bars_u + 1)
            p.box("frame", u - 0.011, u + 0.011, v0 + low, v1 - high, -0.16, front - 0.012, 0.005, "u")
        for i in range(bars_v):
            v = v0 + low + (v1 - high - v0 - low) * (i + 1) / (bars_v + 1)
            p.box("frame", -0.405, 0.405, v - 0.011, v + 0.011, -0.16, front - 0.012, 0.005, "v")
    if p.near:  # the horns below the upper sash
        for u in (-0.455, 0.413):
            p.box("frame", u, u + 0.042, mid - 0.075, mid - 0.02, -0.15, -0.104, 0.008)


@part("win-sash", 1.0, 1.6, 0.15)
def _(p):
    sashes(p)


@part("win-sash-two", 1.0, 1.6, 0.15)
def _(p):
    sashes(p, 1)


@part("win-sash-many", 1.0, 1.6, 0.15)
def _(p):
    sashes(p, 2, 1)


@part("win-upvc", 1.0, 1.6, 0.15)
def _(p):
    """A plastic replacement: thick white members and a small top light that opens."""
    surround(p, 0.5, 1.6, 0.065, -0.16, -0.07, chamfer=0.012)
    p.box("frame", -0.435, 0.435, 1.14, 1.205, -0.16, -0.07, 0.012, "v")
    if p.near:
        # Opening lights stand proud of the frame.
        p.box("frame", -0.445, -0.395, 1.195, 1.545, -0.16, -0.05, 0.012, "u")
        p.box("frame", 0.395, 0.445, 1.195, 1.545, -0.16, -0.05, 0.012, "u")
        p.box("frame", -0.395, 0.395, 1.195, 1.245, -0.16, -0.05, 0.012, "v")
        p.box("frame", -0.395, 0.395, 1.495, 1.545, -0.16, -0.05, 0.012, "v")
        p.box("frame", -0.5, 0.5, 0.0, 0.035, -0.07, -0.02, 0.008)


@part("win-upvc-pair", 1.6, 1.3, 0.15)
def _(p):
    """Two lights side by side, for wide openings."""
    surround(p, 0.8, 1.3, 0.065, -0.16, -0.07, chamfer=0.012)
    p.box("frame", -0.04, 0.04, 0.065, 1.235, -0.16, -0.07, 0.012, "u")
    p.box("frame", -0.735, -0.04, 0.88, 0.945, -0.16, -0.07, 0.012, "v")
    if p.near:
        p.box("frame", 0.045, 0.095, 0.06, 1.24, -0.16, -0.05, 0.012, "u")
        p.box("frame", 0.69, 0.74, 0.06, 1.24, -0.16, -0.05, 0.012, "u")
        p.box("frame", 0.095, 0.69, 0.06, 0.11, -0.16, -0.05, 0.012, "v")
        p.box("frame", 0.095, 0.69, 1.19, 1.24, -0.16, -0.05, 0.012, "v")
        p.box("metal", 0.105, 0.12, 0.55, 0.66, -0.05, -0.025)
        p.box("frame", -0.8, 0.8, 0.0, 0.035, -0.07, -0.02, 0.008)


@part("win-steel", 1.5, 1.4, 0.12)
def _(p):
    """Thin steel windows with horizontal bars, from the 1930s to the 1960s."""
    surround(p, 0.75, 1.4, 0.03, -0.16, -0.11, chamfer=0.004)
    for u in (-0.25, 0.25):
        p.box("frame", u - 0.018, u + 0.018, 0.03, 1.37, -0.16, -0.11, 0.004, "u")
    for v in (0.36, 0.7, 1.04):
        p.box("frame", -0.72, 0.72, v - 0.011, v + 0.011, -0.16, -0.122, 0.0, "v")


@part("win-office", 1.5, 1.5, 0.15)
def _(p):
    """Aluminium, with a fixed pane and a slimmer opening one."""
    surround(p, 0.75, 1.5, 0.05, -0.16, -0.08, chamfer=0.004)
    p.box("frame", 0.16, 0.21, 0.05, 1.45, -0.16, -0.08, 0.004, "u")
    if p.near:
        p.box("frame", 0.21, 0.245, 0.05, 1.45, -0.16, -0.065, 0.004, "u")
        p.box("frame", 0.665, 0.7, 0.05, 1.45, -0.16, -0.065, 0.004, "u")
        p.box("frame", 0.245, 0.665, 0.05, 0.085, -0.16, -0.065, 0.004, "v")
        p.box("frame", 0.245, 0.665, 1.415, 1.45, -0.16, -0.065, 0.004, "v")


@part("win-iron", 1.3, 2.0, 0.1)
def _(p):
    """The small panes of a Victorian warehouse."""
    surround(p, 0.65, 2.0, 0.045, -0.17, -0.1, chamfer=0.006)
    for i in range(1, 4):
        u = -0.65 + 1.3 * i / 4
        p.box("frame", u - 0.012, u + 0.012, 0.045, 1.955, -0.17, -0.125, 0.0, "u")
    for i in range(1, 6):
        v = 2.0 * i / 6
        p.box("frame", -0.605, 0.605, v - 0.012, v + 0.012, -0.17, -0.125, 0.0, "v")


# --- Around windows and doors. These sit on the wall, with v = 0 at the bottom of the part. --------


@part("sill", 1.2, 0, 0.1)
def _(p):
    profile = [(-0.16, -0.13), (0.06, -0.13), (0.06, -0.118), (0.075, -0.112), (0.075, -0.022), (0.066, -0.012), (-0.16, 0.012)]
    p.run("stone", profile if p.near else [(0.0, -0.13), (0.075, -0.13), (0.075, -0.015), (-0.16, 0.012)], -0.6, 0.6)


@part("sill-brick", 1.2, 0, 0.1)
def _(p):
    p.run("band", [(0.0, -0.075), (0.045, -0.07), (0.05, -0.06), (0.05, -0.01), (-0.16, 0.02)], -0.6, 0.6)


@part("lintel", 1.3, 0, 0.12)
def _(p):
    p.box("stone", -0.65, 0.65, 0.0, 0.23, 0.0, 0.03, 0.012)
    p.add("stone", [(-0.5, 0, -0.1), (0.5, 0, -0.1), (0.5, 0, 0.0), (-0.5, 0, 0.0)], [(0, 1, 2, 3)])


@part("lintel-wedge", 1.3, 0, 0.12)
def _(p):
    """A flat arch: wider at the top, with a keystone."""
    w = 0.03
    for a, b, c, d, out in ((-0.52, -0.1, -0.13, -0.66, w), (0.1, 0.52, 0.66, 0.13, w), (-0.1, 0.1, 0.13, -0.13, 0.055)):
        front = [(a, 0.0, out), (b, 0.0, out), (c, 0.27, out), (d, 0.27, out)]
        if out > w:
            front = [(a, -0.03, out), (b, -0.03, out), (c, 0.3, out), (d, 0.3, out)]
        back = [(u, v, 0.0) for u, v, _ in front]
        p.add("stone", front + back, [(0, 1, 2, 3), (1, 0, 4, 5), (2, 1, 5, 6), (3, 2, 6, 7), (0, 3, 7, 4)])


@part("head-arch", 1.0, 0, 0.1)
def _(p):
    """A segmental arch of bricks on edge. Hides the square top corners of the opening."""
    n = 10 if p.near else 4
    inner, outer = arc(1.0, 0.13, n, -0.13), arc(1.0, 0.13, n, -0.13, 0.225)
    p.fan("band", inner, outer, -0.08, 0.02)
    p.fan("frame", inner, [(u, 0.0) for u, _ in inner], -0.16, -0.075)


@part("head-round", 1.0, 0, 0.0)
def _(p):
    """A half-round arch 0.5 m high above the opening, with a keystone. The generator adds glass."""
    n = 14 if p.near else 6
    def half(r):
        return [(-r * math.cos(math.pi * i / n), r * math.sin(math.pi * i / n)) for i in range(n + 1)]
    p.fan("stone", half(0.5), half(0.72), -0.1, 0.05)
    if p.near:
        p.fan("stone", half(0.68), half(0.76), 0.0, 0.075)
    p.fan("frame", half(0.44), half(0.5), -0.16, -0.08)
    p.box("frame", -0.02, 0.02, 0, 0.46, -0.16, -0.09, 0, "u")
    p.box("stone", -0.09, 0.09, 0.46, 0.84, 0.0, 0.11, 0.015)


@part("architrave", 1.0, 1.6, 0.25)
def _(p):
    """A moulded stone frame with ears, a frieze and a small cornice above."""
    for s in (-1, 1):
        a, b = sorted((s * 0.5, s * 0.66))
        p.box("stone", a, b, -0.02, 1.6, 0.0, 0.05, 0.012, "u")
        if p.near:
            a, b = sorted((s * 0.6, s * 0.67))
            p.box("stone", a, b, -0.02, 1.6, 0.0, 0.075, 0.012, "u")
            a, b = sorted((s * 0.64, s * 0.71))
            p.box("stone", a, b, 1.46, 1.76, 0.0, 0.06, 0.01)
    p.box("stone", -0.67, 0.67, 1.6, 1.76, 0.0, 0.055, 0.012)
    p.box("stone", -0.64, 0.64, 1.76, 1.88, 0.0, 0.03, 0.0)
    p.run("stone", [(0.0, 1.88), (0.05, 1.88), (0.06, 1.905), (0.1, 1.93), (0.16, 1.935), (0.165, 1.985), (0.145, 2.0), (0.0, 2.03)], -0.78, 0.78)


def pediment(p, round_top):
    base = 1.93
    for s in (-1, 1):
        a, b = sorted((s * 0.5, s * 0.65))
        p.box("stone", a, b, -0.02, 1.62, 0.0, 0.05, 0.012, "u")
        if p.near:  # brackets
            a, b = sorted((s * 0.53, s * 0.69))
            p.box("stone", a, b, 1.62, 1.72, 0.0, 0.07, 0.01)
            p.box("stone", a, b, 1.72, base - 0.02, 0.0, 0.13, 0.02)
    p.box("stone", -0.65, 0.65, 1.6, base - 0.02, 0.0, 0.035)
    cornice = [(0.0, 0.0), (0.07, 0.0), (0.09, 0.03), (0.17, 0.045), (0.175, 0.09), (0.0, 0.1)]
    p.run("stone", [(w, base - 0.02 + v) for w, v in cornice], -0.82, 0.82)
    n = 10 if round_top and p.near else 4 if round_top else 2
    if round_top:
        low, high = arc(1.64, 0.3, n, base + 0.08), arc(1.64, 0.3, n, base + 0.08, 0.1)
    else:
        low = [(-0.82, base + 0.08), (0.0, base + 0.42), (0.82, base + 0.08)]
        high = [(-0.86, base + 0.17), (0.0, base + 0.53), (0.86, base + 0.17)]
    p.fan("stone", low, high, 0.0, 0.18)
    p.add("stone", [(-0.8, base + 0.07, 0.04), (0.8, base + 0.07, 0.04)] + [(u, v, 0.04) for u, v in low[::-1]], [tuple(range(len(low) + 2))])


@part("pediment", 1.0, 1.6, 0.25)
def _(p):
    pediment(p, False)


@part("pediment-round", 1.0, 1.6, 0.25)
def _(p):
    pediment(p, True)


# --- Doors. The opening is 0.95 m by 2.5 m with a light above, or 2.1 m without. --------------------


def door_frame(p, h, transom=None):
    p.box("frame", -0.475, -0.415, 0, h, -0.2, -0.09, 0.008, "u")
    p.box("frame", 0.415, 0.475, 0, h, -0.2, -0.09, 0.008, "u")
    p.box("frame", -0.415, 0.415, h - 0.06, h, -0.2, -0.09, 0.008, "v")
    if transom:
        p.box("frame", -0.415, 0.415, transom, transom + 0.075, -0.2, -0.075, 0.012, "v")
    p.box("stone", -0.475, 0.475, 0.0, 0.05, -0.2, -0.02, 0.01, "v")


def panels(p, rows, top=2.1):
    """A door leaf: raised stiles and rails around sunken panels with a raised middle."""
    face, sunk = -0.13, -0.158
    p.box("door", -0.415, 0.415, 0.05, top, -0.2, sunk, 0, "")
    edges = [(-0.415, -0.31), (-0.05, 0.05), (0.31, 0.415)]
    for u0, u1 in edges:
        p.box("door", u0, u1, 0.05, top, sunk, face, 0.012, "u")
    last = 0.05
    for v0, v1 in [*rows, (top, top)]:
        for u0, u1 in ((-0.31, -0.05), (0.05, 0.31)):
            p.box("door", u0, u1, last, v0, sunk, face, 0.012, "v")
            if p.near and v1 > v0:
                p.box("door", u0 + 0.035, u1 - 0.035, v0 + 0.035, v1 - 0.035, sunk, sunk + 0.016, 0.014)
        last = v1


def furniture(p, letterplate=1.02):
    if not p.near:
        return
    p.box("brass", -0.12, 0.12, letterplate, letterplate + 0.065, -0.13, -0.118, 0.006)
    p.turned("brass", [(0.0, 0.93), (0.028, 0.94), (0.034, 0.965), (0.028, 0.99), (0.0, 1.0)], 8, 0.36, -0.085)
    p.box("brass", 0.35, 0.37, 1.16, 1.19, -0.13, -0.12, 0.004)


@part("door-panel", 0.95, 2.5, 0.2)
def _(p):
    door_frame(p, 2.5, 2.1)
    panels(p, [(0.27, 0.86), (1.12, 1.96)])
    furniture(p, 0.955)


@part("door-half-glass", 0.95, 2.5, 0.2)
def _(p):
    """Panelled below, with two tall panes above."""
    door_frame(p, 2.5, 2.1)
    p.box("door", -0.415, 0.415, 0.05, 1.05, -0.2, -0.158, 0, "")
    for u0, u1 in ((-0.415, -0.31), (-0.045, 0.045), (0.31, 0.415)):
        p.box("door", u0, u1, 0.05, 2.1, -0.2, -0.13, 0.012, "u")
    for v0, v1 in ((0.05, 0.27), (0.84, 1.05), (1.98, 2.1)):
        for u0, u1 in ((-0.31, -0.045), (0.045, 0.31)):
            p.box("door", u0, u1, v0, v1, -0.2, -0.13, 0.012, "v")
    if p.near:
        for u0, u1 in ((-0.31, -0.045), (0.045, 0.31)):
            p.box("door", u0 + 0.035, u1 - 0.035, 0.305, 0.805, -0.158, -0.142, 0.014)
    furniture(p, 0.91)


@part("door-upvc", 0.95, 2.1, 0.2)
def _(p):
    """A plastic door with an arched pane, as fitted to half the terraces in Wales."""
    door_frame(p, 2.1)
    p.box("door", -0.415, 0.415, 0.05, 2.04, -0.2, -0.14, 0, "")
    if p.near:
        for v0, v1 in ((0.2, 0.55), (0.62, 0.95)):
            for u0, u1 in ((-0.32, -0.04), (0.04, 0.32)):
                p.box("door", u0, u1, v0, v1, -0.14, -0.13, 0.01)
                p.box("door", u0 + 0.05, u1 - 0.05, v0 + 0.05, v1 - 0.05, -0.13, -0.122, 0.01)
    n = 8 if p.near else 3
    def half(r, lift):
        return [(-0.3, 1.18), *((-r * math.cos(math.pi * i / n), lift + r * 0.75 * math.sin(math.pi * i / n)) for i in range(n + 1)), (0.3, 1.18)]
    inner = half(0.26, 1.62)
    inner[0], inner[-1] = (-0.26, 1.2), (0.26, 1.2)
    outer = half(0.3, 1.62)
    p.fan("door", inner, outer, -0.14, -0.12)
    p.add("obscure", [(u, v, -0.136) for u, v in inner[::-1]], [tuple(range(len(inner)))])
    if p.near:
        p.box("brass", -0.13, 0.13, 1.05, 1.11, -0.14, -0.128, 0.006)
        p.box("brass", 0.33, 0.36, 0.93, 1.17, -0.14, -0.125, 0.004)
        p.box("brass", 0.25, 0.36, 1.02, 1.04, -0.09, -0.075, 0.004)


@part("door-plank", 0.95, 2.1, 0.2)
def _(p):
    door_frame(p, 2.1)
    p.box("planks", -0.415, 0.415, 0.05, 2.04, -0.2, -0.14, 0, "")
    if p.near:
        for v in (0.35, 1.65):
            p.box("metal", -0.415, 0.1, v, v + 0.045, -0.14, -0.132, 0.003)
        p.box("metal", 0.3, 0.38, 0.95, 1.1, -0.14, -0.128, 0.004)


@part("door-shop", 1.0, 2.5, 0.2)
def _(p):
    """A glazed shop door with a light above it."""
    p.box("shopfront", -0.5, -0.44, 0, 2.5, -0.2, -0.09, 0.008, "u")
    p.box("shopfront", 0.44, 0.5, 0, 2.5, -0.2, -0.09, 0.008, "u")
    p.box("shopfront", -0.44, 0.44, 2.1, 2.17, -0.2, -0.085, 0.01, "v")
    p.box("shopfront", -0.44, 0.44, 2.44, 2.5, -0.2, -0.09, 0.008, "v")
    for u0, u1 in ((-0.44, -0.35), (0.35, 0.44)):
        p.box("shopfront", u0, u1, 0.02, 2.1, -0.2, -0.13, 0.01, "u")
    p.box("shopfront", -0.35, 0.35, 0.02, 0.3, -0.2, -0.13, 0.01, "v")
    p.box("shopfront", -0.35, 0.35, 2.0, 2.1, -0.2, -0.13, 0.01, "v")
    if p.near:
        p.box("brass", -0.4, -0.37, 0.95, 1.35, -0.1, -0.075, 0.006)
        p.box("brass", -0.395, -0.375, 0.98, 1.0, -0.13, -0.1)
        p.box("brass", -0.395, -0.375, 1.3, 1.32, -0.13, -0.1)
        p.box("steel", -0.35, 0.35, 0.04, 0.2, -0.13, -0.127)


@part("step", 1.2, 0, 0.1)
def _(p):
    p.box("stone", -0.6, 0.6, -0.6, 0.02, -0.2, 0.3, 0.015)


@part("door-hood", 1.3, 0, 0.25, far=True)
def _(p):
    """A small slate roof on wooden brackets above a front door."""
    p.add("roof", [(-0.75, 0.0, 0.62), (0.75, 0.0, 0.62), (0.75, 0.38, 0.0), (-0.75, 0.38, 0.0)], [(0, 1, 2, 3)])
    p.box("frame", -0.75, 0.75, -0.07, 0.0, 0.57, 0.62, 0.006)
    p.add("frame", [(-0.75, -0.07, 0.0), (-0.75, -0.07, 0.62), (0.75, -0.07, 0.62), (0.75, -0.07, 0.0)], [(3, 2, 1, 0)])
    for s in (-1, 1):
        u = s * 0.74
        side = [(u, -0.07, 0.0), (u, -0.07, 0.6), (u, 0.0, 0.6), (u, 0.36, 0.0)]
        p.add("frame", side, [(0, 1, 2, 3) if s < 0 else (3, 2, 1, 0)])
        if p.near:
            p.solid("frame", *sorted((s * 0.6, s * 0.67)), -0.5, -0.07, 0.0, 0.06)
            p.solid("frame", *sorted((s * 0.6, s * 0.67)), -0.13, -0.07, 0.06, 0.5)
            p.pipe("frame", [(s * 0.635, -0.45, 0.04), (s * 0.635, -0.3, 0.12), (s * 0.635, -0.12, 0.42)], 0.03, 4)


# --- Mouldings, drawn along u and stretched freely. ----------------------------------------------


@part("gutter", 1.0)
def _(p):
    """A half-round gutter on a fascia board. v = 0 is the top of the wall."""
    p.box("frame", -0.5, 0.5, -0.17, 0.02, 0.0, 0.025, 0.0, "v")
    n = 5 if p.near else 2
    curve = [(0.03 + 0.055 - 0.055 * math.cos(math.pi * i / n), -0.03 - 0.055 * math.sin(math.pi * i / n)) for i in range(n + 1)]
    p.run("gutter", curve, -0.5, 0.5, False)
    p.add("gutter", [(-0.5, -0.035, 0.03), (0.5, -0.035, 0.03), (0.5, -0.035, 0.14), (-0.5, -0.035, 0.14)], [(3, 2, 1, 0)])


@part("ridge", 1.0)
def _(p):
    p.run("ridge", [(0.13, -0.07), (0.06, 0.03), (0.03, 0.06), (-0.03, 0.06), (-0.06, 0.03), (-0.13, -0.07)], -0.5, 0.5, False)


@part("coping", 1.0)
def _(p):
    """Tops a parapet 0.3 m thick whose front is at w = 0. v = 0 is the top of the wall."""
    p.run("stone", [(0.0, -0.02), (0.06, -0.02), (0.06, 0.05), (0.05, 0.065), (-0.35, 0.09), (-0.36, 0.07), (-0.36, -0.02), (-0.3, -0.02)], -0.5, 0.5)


@part("string", 1.0)
def _(p):
    p.run("stone", [(0.0, 0.0), (0.03, 0.0), (0.035, 0.02), (0.07, 0.035), (0.075, 0.1), (0.055, 0.12), (0.0, 0.14)], -0.5, 0.5)


@part("cornice", 1.0)
def _(p):
    """0.55 m tall and 0.4 m deep, for the top of a high-street front."""
    full = [
        (0.0, 0.0), (0.04, 0.0), (0.045, 0.05), (0.06, 0.055), (0.06, 0.18), (0.09, 0.2), (0.12, 0.25),
        (0.13, 0.27), (0.31, 0.275), (0.315, 0.36), (0.33, 0.365), (0.34, 0.41), (0.38, 0.47), (0.4, 0.48),
        (0.4, 0.515), (0.0, 0.55),
    ]
    p.run("stone", full if p.near else [full[i] for i in (0, 4, 7, 8, 9, 12, 14, 15)], -0.5, 0.5)


@part("cornice-small", 1.0)
def _(p):
    p.run("stone", [(0.0, 0.0), (0.03, 0.0), (0.035, 0.06), (0.07, 0.09), (0.15, 0.1), (0.155, 0.16), (0.19, 0.21), (0.19, 0.235), (0.0, 0.26)], -0.5, 0.5)


@part("shop-cornice", 1.0)
def _(p):
    p.run("shopfront", [(0.0, 0.0), (0.05, 0.0), (0.055, 0.025), (0.1, 0.045), (0.16, 0.05), (0.165, 0.085), (0.19, 0.11), (0.19, 0.13), (0.0, 0.17)], -0.5, 0.5)
    if p.near:
        p.run("lead", [(0.195, 0.115), (0.195, 0.135), (0.0, 0.18)], -0.5, 0.5, False)


@part("dentil", far=False)
def _(p):
    p.box("band", -0.055, 0.055, 0.0, 0.075, 0.0, 0.05, 0.0, "u")


@part("modillion", far=False)
def _(p):
    p.run("stone", [(0.0, 0.0), (0.05, 0.0), (0.09, 0.03), (0.13, 0.08), (0.22, 0.09), (0.24, 0.12), (0.24, 0.16), (0.0, 0.16)], -0.05, 0.05)


@part("quoin", 0.45, 0, 0.12, far=False)
def _(p):
    """One corner stone, 0.29 m tall."""
    p.box("stone", -0.225, 0.225, 0.008, 0.282, 0.0, 0.035, 0.02)


@part("console", far=False)
def _(p):
    """The carved bracket at each end of a shop's fascia, 0.24 m wide and 0.62 m tall."""
    curve = [(0.0, 0.0), (0.06, 0.0), (0.09, 0.03), (0.1, 0.09), (0.08, 0.15), (0.08, 0.24), (0.11, 0.33), (0.18, 0.42), (0.23, 0.48), (0.235, 0.54), (0.21, 0.565), (0.0, 0.565)]
    p.run("shopfront", curve, -0.12, 0.12)
    for u in (-0.045, 0.045):  # carved ribs
        p.run("shopfront", [(w + 0.016, v) for w, v in curve[1:-2]], u - 0.02, u + 0.02)
    p.run("shopfront", [(0.0, 0.565), (0.24, 0.565), (0.27, 0.59), (0.27, 0.62), (0.0, 0.64)], -0.15, 0.15)


@part("pilaster-shop", 0.26, 2.5, 0.12)
def _(p):
    p.box("shopfront", -0.13, 0.13, 0.0, 2.5, 0.0, 0.07, 0.01, "u")
    if p.near:
        p.box("shopfront", -0.15, 0.15, 0.0, 0.3, 0.0, 0.1, 0.012)
        for a, b in ((-0.1, -0.065), (0.065, 0.1)):
            p.box("shopfront", a, b, 0.4, 2.3, 0.07, 0.084, 0.008)
        for a, b in ((0.4, 0.435), (2.265, 2.3)):
            p.box("shopfront", -0.065, 0.065, a, b, 0.07, 0.084, 0.008)
        p.box("shopfront", -0.15, 0.15, 2.42, 2.5, 0.0, 0.095, 0.012)


@part("stallriser", 1.2, 0.55, 0.12)
def _(p):
    """The panelled base below a shop window."""
    p.box("shopfront", -0.6, 0.6, 0.0, 0.55, -0.2, -0.02, 0.0, "v")
    p.box("shopfront", -0.6, 0.6, 0.0, 0.12, -0.02, 0.01, 0.01)
    p.run("shopfront", [(-0.02, 0.5), (0.025, 0.51), (0.035, 0.53), (0.035, 0.55), (-0.2, 0.57)], -0.6, 0.6)
    if p.near:
        for a, b, c, d in ((-0.5, 0.5, 0.17, 0.205), (-0.5, 0.5, 0.425, 0.46), (-0.5, -0.465, 0.205, 0.425), (0.465, 0.5, 0.205, 0.425)):
            p.box("shopfront", a, b, c, d, -0.02, -0.004, 0.008)


@part("mullion-shop", 0, 1.9, 0.1)
def _(p):
    p.box("shopfront", -0.03, 0.03, 0.0, 1.9, -0.16, -0.04, 0.012, "u")


@part("transom-shop", 1.0)
def _(p):
    p.box("shopfront", -0.5, 0.5, -0.03, 0.03, -0.16, -0.045, 0.012, "v")


@part("shutter-box", 1.0)
def _(p):
    p.box("steel", -0.5, 0.5, 0.0, 0.26, 0.0, 0.24, 0.012)


@part("awning", 1.0, far=True)
def _(p):
    """A sloping blind with a scalloped edge. The generator stretches it across the shop."""
    n = 8 if p.near else 2
    for i in range(n):
        u0, u1 = -0.5 + i / n, -0.5 + (i + 1) / n
        slot = "awning" if i % 2 == 0 else "white"
        p.add(slot, [(u0, 0.0, 1.0), (u1, 0.0, 1.0), (u1, 0.62, 0.0), (u0, 0.62, 0.0)], [(0, 1, 2, 3)])
        p.add(slot, [(u0, -0.18, 1.0), (u1, -0.18, 1.0), (u1, 0.0, 1.0), (u0, 0.0, 1.0)], [(0, 1, 2, 3)])
        p.add("dark", [(u0, -0.01, 1.0), (u1, -0.01, 1.0), (u1, 0.61, 0.0), (u0, 0.61, 0.0)], [(3, 2, 1, 0)])
        p.add("dark", [(u0, -0.18, 0.995), (u1, -0.18, 0.995), (u1, 0.0, 0.995), (u0, 0.0, 0.995)], [(3, 2, 1, 0)])


# --- Civic stonework. ----------------------------------------------------------------------------


@part("pilaster", 0.6, 5.0, 0.45)
def _(p):
    p.box("stone", -0.25, 0.25, 0.4, 4.6, 0.0, 0.14, 0.015, "u")
    p.box("stone", -0.32, 0.32, 0.0, 0.26, 0.0, 0.21, 0.02)
    p.run("stone", [(0.0, 0.26), (0.2, 0.26), (0.205, 0.31), (0.17, 0.35), (0.14, 0.4), (0.0, 0.4)], -0.29, 0.29)
    p.run("stone", [(0.0, 4.55), (0.16, 4.55), (0.17, 4.6), (0.14, 4.62), (0.14, 4.74), (0.2, 4.84), (0.0, 4.84)], -0.29, 0.29)
    p.box("stone", -0.33, 0.33, 4.84, 5.0, 0.0, 0.23, 0.015)


@part("column", 0, 5.0, 0.55)
def _(p):
    """A Tuscan column 0.6 m across. Its middle stands at w = 0."""
    n = 20 if p.near else 8
    p.solid("stone", -0.4, 0.4, 0.0, 0.18, -0.4, 0.4)
    p.turned("stone", [(0.39, 0.18), (0.41, 0.23), (0.39, 0.29), (0.34, 0.31), (0.33, 0.36), (0.3, 0.4), (0.3, 1.6), (0.285, 3.0), (0.255, 4.5), (0.255, 4.55), (0.29, 4.58), (0.255, 4.61), (0.255, 4.74), (0.35, 4.84)], n)
    p.solid("stone", -0.37, 0.37, 4.84, 5.0, -0.37, 0.37)


@part("baluster", far=False)
def _(p):
    """0.62 m tall. Its middle is at w = 0."""
    p.turned("stone", [(0.075, 0.0), (0.075, 0.06), (0.05, 0.09), (0.085, 0.2), (0.075, 0.28), (0.04, 0.42), (0.045, 0.5), (0.07, 0.54), (0.07, 0.62)], 8)


@part("urn")
def _(p):
    n = 14 if p.near else 6
    p.solid("stone", -0.2, 0.2, 0.0, 0.25, -0.2, 0.2)
    p.turned("stone", [(0.13, 0.25), (0.07, 0.33), (0.08, 0.38), (0.22, 0.55), (0.25, 0.7), (0.2, 0.74), (0.24, 0.78), (0.17, 0.86), (0.05, 0.93), (0.06, 1.0), (0.0, 1.06)], n)


@part("ball")
def _(p):
    n = 14 if p.near else 6
    p.solid("stone", -0.2, 0.2, 0.0, 0.2, -0.2, 0.2)
    r = 0.21
    p.turned("stone", [(0.12, 0.2), (0.08, 0.26), *((r * math.sin(math.pi * k / 6), 0.46 - r * math.cos(math.pi * k / 6)) for k in range(1, 6)), (0.0, 0.67)], n)


# --- On the roof. ----------------------------------------------------------------------------------


def stack(p, half_u, half_w, pots):
    """A brick stack from 1.6 m below v = 0 to 1.35 m above, with stepped courses and pots."""
    p.solid("stack", -half_u, half_u, -1.6, 1.0, -half_w, half_w)
    for step, v0, v1 in ((0.03, 0.93, 1.0), (0.06, 1.0, 1.15), (0.03, 1.15, 1.23)):
        p.solid("band" if step == 0.06 else "stack", -half_u - step, half_u + step, v0, v1, -half_w - step, half_w + step)
    if p.near:
        p.solid("stack", -half_u - 0.025, half_u + 0.025, 0.55, 0.63, -half_w - 0.025, half_w + 0.025)
    a, b = half_u + 0.03, half_w + 0.03
    p.add("mortar", [(-a, 1.23, b), (a, 1.23, b), (a, 1.23, -b), (-a, 1.23, -b), (-a * 0.5, 1.33, b * 0.8), (a * 0.5, 1.33, b * 0.8), (a * 0.5, 1.33, -b * 0.8), (-a * 0.5, 1.33, -b * 0.8)],
          [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)])
    n = 10 if p.near else 5
    for i, (kind, lift) in enumerate(pots):
        w = (i - (len(pots) - 1) / 2) * 0.33
        if kind == 0:
            profile = [(0.125, 1.28), (0.105, 1.5), (0.1, 1.74 + lift), (0.13, 1.76 + lift), (0.13, 1.81 + lift), (0.085, 1.82 + lift), (0.08, 1.6 + lift)]
        else:  # a tall one with a crown
            profile = [(0.14, 1.28), (0.12, 1.4), (0.11, 1.95 + lift), (0.15, 1.99 + lift), (0.15, 2.03 + lift), (0.11, 2.07 + lift), (0.12, 2.16 + lift), (0.085, 2.16 + lift), (0.08, 1.8 + lift)]
        p.turned("pot", profile if p.near else [profile[0], profile[2], profile[-2]], n, 0.0, w)
        if not p.near:
            top = profile[-2]
            p.turned("dark", [(top[0], top[1]), (0.0, top[1])], n, 0.0, w)


@part("chimney-wide")
def _(p):
    stack(p, 0.28, 0.72, [(0, 0.0), (0, 0.04), (1, 0.0), (0, -0.05)])


@part("chimney-tall")
def _(p):
    stack(p, 0.28, 0.72, [(1, 0.0), (0, 0.0), (1, 0.05), (1, 0.0)])


@part("chimney-small")
def _(p):
    stack(p, 0.26, 0.4, [(0, 0.0), (0, 0.05)])


@part("chimney-bare")
def _(p):
    stack(p, 0.27, 0.6, [])


@part("dormer", 1.0, 1.2, 0.1)
def _(p):
    """The front of a dormer whose window opening is 1 m by 1.2 m. The cheeks run back into the roof."""
    for s in (-1, 1):
        p.box("frame", *sorted((s * 0.5, s * 0.64)), -0.05, 1.2, -0.12, 0.02, 0.01, "u")
        u = s * 0.62
        cheek = [(u, -0.4, 0.0), (u, -0.4, -2.6), (u, 1.35, -2.6), (u, 1.35, 0.0)]
        p.add("lead", cheek, [(3, 2, 1, 0) if s > 0 else (0, 1, 2, 3)])
    p.box("frame", -0.64, 0.64, 1.2, 1.36, -0.12, 0.02, 0.01)
    p.box("lead", -0.64, 0.64, -0.17, 0.0, -0.12, 0.05, 0.01)
    peak = 1.95
    p.add("frame", [(-0.64, 1.36, 0.0), (0.64, 1.36, 0.0), (0.0, peak - 0.04, 0.0)], [(0, 1, 2)])
    for s in (-1, 1):
        low, top = (s * 0.8, 1.24), (0.0, peak + 0.05)
        points = [(*low, 0.12), (*top, 0.12), (*top, -3.4), (*low, -3.4)]
        p.add("roof", points, [(0, 1, 2, 3) if s < 0 else (3, 2, 1, 0)])
        board = [(low[0], low[1] - 0.12), (0.0, peak - 0.1), (0.0, peak + 0.05), (low[0], low[1])]
        p.add("frame", [(u, v, 0.12) for u, v in board], [(0, 1, 2, 3) if s < 0 else (3, 2, 1, 0)])


@part("rooflight", far=False)
def _(p):
    """Lies on a slope: v runs up it and w stands out of it. 0.78 m by 1.18 m."""
    p.box("metal", -0.39, 0.39, 0.0, 0.09, 0.0, 0.07, 0.01)
    p.box("metal", -0.39, 0.39, 1.09, 1.18, 0.0, 0.07, 0.01)
    p.box("metal", -0.39, -0.3, 0.09, 1.09, 0.0, 0.07, 0.01, "u")
    p.box("metal", 0.3, 0.39, 0.09, 1.09, 0.0, 0.07, 0.01, "u")
    p.box("glazing", -0.3, 0.3, 0.09, 1.09, 0.0, 0.05, 0.0, "")


@part("aerial", far=False)
def _(p):
    p.pipe("steel", [(0, 0, 0), (0, 1.7, 0)], 0.016, 5)
    p.pipe("steel", [(0, 1.6, -0.55), (0, 1.6, 0.75)], 0.01, 4)
    for i in range(9):
        w = -0.45 + i * 0.14
        p.pipe("steel", [(-0.17, 1.6, w), (0.17, 1.6, w)], 0.005, 3)
    p.add("steel", [(-0.2, 1.42, -0.55), (0.2, 1.42, -0.55), (0.2, 1.78, -0.55), (-0.2, 1.78, -0.55)], [(0, 1, 2, 3)])
    p.add("steel", [(-0.2, 1.42, -0.56), (0.2, 1.42, -0.56), (0.2, 1.78, -0.56), (-0.2, 1.78, -0.56)], [(3, 2, 1, 0)])


@part("cowl")
def _(p):
    """A ventilator for a shed or a flat roof."""
    n = 12 if p.near else 6
    p.turned("steel", [(0.3, 0.0), (0.3, 0.55), (0.5, 0.6), (0.5, 0.95), (0.42, 1.05), (0.0, 1.15)], n)


@part("plant")
def _(p):
    """An air handler for a flat roof, 2.4 m by 1.3 m."""
    p.solid("steel", -1.2, 1.2, 0.15, 1.35, -0.65, 0.65)
    if p.near:
        p.solid("metal", -1.1, -0.95, 0.0, 0.15, -0.6, 0.6)
        p.solid("metal", 0.95, 1.1, 0.0, 0.15, -0.6, 0.6)
        for k in range(9):
            v = 0.32 + k * 0.1
            p.run("metal", [(0.65, v), (0.69, v), (0.65, v + 0.06)], -1.05, 0.1)
        p.box("metal", 0.25, 1.05, 0.3, 1.2, 0.65, 0.67, 0.01)
        p.turned("dark", [(0.42, 1.35), (0.42, 1.45), (0.36, 1.45), (0.36, 1.36), (0.0, 1.36)], 12, -0.5, 0)


# --- On the walls. ----------------------------------------------------------------------------------


@part("downpipe", 0, 3.0, 0.4)
def _(p):
    """From the gutter, with a swan neck, to a shoe near the ground. Its middle is 7 cm off the wall."""
    r, n = 0.036, 8 if p.near else 4
    if p.near:
        p.pipe("gutter", [(0, 2.93, 0.14), (0, 2.87, 0.13), (0, 2.76, 0.07), (0, 0.16, 0.07), (0, 0.1, 0.1), (0, 0.07, 0.16)], r, n)
        for v in (0.32, 1.5, 2.62):
            p.box("gutter", -0.062, 0.062, v, v + 0.05, 0.0, 0.075, 0.006)
            p.pipe("gutter", [(0, v - 0.02, 0.07), (0, v + 0.07, 0.07)], r + 0.009, n)
    else:
        p.pipe("gutter", [(0, 2.93, 0.08), (0, 0.1, 0.08)], r, n)


@part("soil-pipe", 0, 5.0, 0.5)
def _(p):
    p.pipe("gutter", [(0, 0.0, 0.1), (0, 5.0, 0.1)], 0.055, 8 if p.near else 4)
    if p.near:
        p.pipe("gutter", [(0.75, 3.0, 0.1), (0.05, 2.85, 0.1)], 0.045, 6)
        for v in (0.6, 2.4, 4.2):
            p.pipe("gutter", [(0, v, 0.1), (0, v + 0.09, 0.1)], 0.068, 8)


@part("dish", far=False)
def _(p):
    """A satellite dish on an arm. It looks along +w and slightly up."""
    tilt = 0.42
    def aim(u, v, w):
        c, s = math.cos(tilt), math.sin(tilt)
        return (u, 0.18 + v * c + w * s, 0.3 - v * s + w * c)
    rings, n = 4, 16
    for back in (0, 1):
        points = [aim(0, 0, -0.012 * back)]
        for k in range(1, rings + 1):
            r = k / rings
            points += [aim(0.3 * r * math.cos(2 * math.pi * i / n), 0.33 * r * math.sin(2 * math.pi * i / n), 0.075 * r * r - 0.012 * back) for i in range(n)]
        faces = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]
        for k in range(rings - 1):
            a = 1 + k * n
            faces += [(a + i, a + n + i, a + n + (i + 1) % n, a + (i + 1) % n) for i in range(n)]
        p.add("dish", points, faces if not back else [face[::-1] for face in faces])
    p.pipe("steel", [(0, 0.0, 0.0), (0, 0.0, 0.2), (0, 0.18, 0.27)], 0.018, 6)
    p.box("steel", -0.06, 0.06, -0.08, 0.08, 0.0, 0.012, 0.002)
    p.pipe("steel", [aim(0, -0.32, 0.06), aim(0, -0.28, 0.38)], 0.012, 4)
    a, b = aim(0, -0.29, 0.33), aim(0, -0.24, 0.42)
    p.pipe("dark", [a, b], 0.03, 6)


@part("air-con", far=False)
def _(p):
    """An outdoor unit 0.85 m wide on brackets."""
    p.solid("white", -0.42, 0.42, 0.0, 0.62, 0.08, 0.4)
    n = 20
    ring = [(-0.12 + 0.25 * math.cos(2 * math.pi * i / n), 0.31 + 0.25 * math.sin(2 * math.pi * i / n), 0.402) for i in range(n)]
    p.add("dark", ring, [tuple(range(n))])
    for r in (0.06, 0.13, 0.2, 0.26):
        loop = [(-0.12 + r * math.cos(2 * math.pi * i / 16), 0.31 + r * math.sin(2 * math.pi * i / 16), 0.41) for i in range(17)]
        p.pipe("white", loop, 0.006, 3)
    for a in (0.4, 1.97, 3.54, 5.11):
        p.pipe("white", [(-0.12, 0.31, 0.41), (-0.12 + 0.26 * math.cos(a), 0.31 + 0.26 * math.sin(a), 0.41)], 0.006, 3)
    for u in (-0.3, 0.3):
        p.solid("steel", u - 0.02, u + 0.02, -0.04, 0.0, 0.0, 0.42)
        p.box("steel", u - 0.02, u + 0.02, -0.3, 0.0, 0.0, 0.02)
    p.pipe("white", [(0.42, 0.15, 0.2), (0.5, 0.15, 0.15), (0.5, 0.75, 0.04)], 0.025, 5)


@part("alarm", far=False)
def _(p):
    p.box("alarm", -0.13, 0.13, 0.0, 0.3, 0.0, 0.075, 0.02)
    p.box("white", -0.09, 0.09, 0.11, 0.2, 0.075, 0.078)


@part("vent", far=False)
def _(p):
    p.box("dark", -0.15, 0.15, 0.0, 0.2, 0.0, 0.01, 0.0)
    for k in range(5):
        v = 0.02 + k * 0.036
        p.run("steel", [(0.01, v + 0.03), (0.03, v), (0.034, v + 0.004), (0.01, v + 0.036)], -0.14, 0.14)


@part("meter-box", far=False)
def _(p):
    p.box("white", -0.2, 0.2, 0.0, 0.56, 0.0, 0.06, 0.012)
    p.box("white", -0.17, 0.17, 0.03, 0.53, 0.06, 0.07, 0.006)


@part("lamp", far=False)
def _(p):
    """A swan-necked lamp that lights a shop sign from above."""
    path = [(0, 0, 0), (0, 0.12, 0.05), (0, 0.18, 0.2), (0, 0.15, 0.36), (0, 0.06, 0.42)]
    p.pipe("metal", path, 0.012, 5)
    p.turned("metal", [(0.09, -0.02), (0.085, 0.0), (0.03, 0.06), (0.02, 0.09), (0.0, 0.09)], 10, 0, 0.42)
    p.turned("bulb", [(0.0, -0.015), (0.085, -0.015)], 10, 0, 0.42)


@part("bracket-sign", far=False)
def _(p):
    """The arm and board of a hanging sign, 0.75 m by 0.75 m, at right angles to the wall."""
    p.pipe("metal", [(0, 0.86, 0.0), (0, 0.86, 0.95)], 0.016, 5)
    p.pipe("metal", [(0, 0.5, 0.0), (0, 0.66, 0.05), (0, 0.84, 0.32)], 0.01, 4)
    for w in (0.25, 0.8):
        p.pipe("metal", [(0, 0.76, w), (0, 0.86, w)], 0.007, 3)
    p.solid("signboard", -0.025, 0.025, 0.0, 0.76, 0.15, 0.91)


@part("duct", 0, 5.0, 0.6, far=False)
def _(p):
    """The kitchen extractor of a takeaway, up the back wall."""
    p.pipe("steel", [(0, 0.0, 0.05), (0, 0.0, 0.3), (0, 0.22, 0.3), (0, 4.9, 0.3)], 0.17, 10)
    for v in (0.9, 2.2, 3.5, 4.5):
        p.pipe("steel", [(0, v, 0.3), (0, v + 0.05, 0.3)], 0.19, 10)
    p.turned("steel", [(0.17, 4.9), (0.26, 5.0), (0.26, 5.12), (0.0, 5.25)], 10, 0, 0.3)


@part("hoist")
def _(p):
    """The beam and timber hood above a warehouse's loading doors."""
    p.solid("metal", -0.07, 0.07, 0.0, 0.2, 0.0, 1.3)
    p.solid("metal", -0.13, 0.13, -0.2, 0.0, 0.95, 1.15)
    p.add("roof", [(-0.75, 0.35, 1.5), (0.0, 0.85, 1.5), (0.0, 0.85, 0.0), (-0.75, 0.35, 0.0)], [(0, 1, 2, 3)])
    p.add("roof", [(0.75, 0.35, 1.5), (0.0, 0.85, 1.5), (0.0, 0.85, 0.0), (0.75, 0.35, 0.0)], [(3, 2, 1, 0)])
    # The street sees the hood from below.
    p.add("planks", [(-0.75, 0.33, 1.5), (0.0, 0.83, 1.5), (0.0, 0.83, 0.0), (-0.75, 0.33, 0.0)], [(3, 2, 1, 0)])
    p.add("planks", [(0.75, 0.33, 1.5), (0.0, 0.83, 1.5), (0.0, 0.83, 0.0), (0.75, 0.33, 0.0)], [(0, 1, 2, 3)])
    p.add("planks", [(-0.68, 0.38, 1.4), (0.68, 0.38, 1.4), (0.0, 0.83, 1.4)], [(0, 1, 2)])
    p.solid("planks", -0.05, 0.05, 0.2, 0.8, 1.1, 1.2)
    p.solid("planks", -0.7, 0.7, 0.3, 0.4, 0.0, 0.08)
    p.solid("planks", -0.7, 0.7, 0.3, 0.4, 1.32, 1.4)
    for side in (-0.66, 0.6):
        p.solid("planks", side, side + 0.06, -0.5, 0.35, 0.0, 0.08)
    if p.near:
        p.pipe("dark", [(0, -0.2, 1.05), (0, -1.2, 1.05)], 0.012, 4)


@part("tie-plate", far=False)
def _(p):
    """The iron cross at the end of a tie rod that holds an old wall in."""
    p.pipe("metal", [(-0.2, -0.2, 0.02), (0.2, 0.2, 0.02)], 0.028, 4)
    p.pipe("metal", [(-0.2, 0.2, 0.025), (0.2, -0.2, 0.025)], 0.028, 4)


@part("railing", 1.0, 0, 0)
def _(p):
    """1.05 m tall, for balconies and flat roofs. Its middle is at w = 0."""
    p.solid("metal", -0.5, 0.5, 1.0, 1.05, -0.025, 0.025)
    if p.near:
        p.solid("metal", -0.5, 0.5, 0.08, 0.11, -0.012, 0.012)
        for i in range(9):
            u = -0.44 + i * 0.11
            p.solid("metal", u - 0.007, u + 0.007, 0.11, 1.0, -0.007, 0.007)
    else:
        p.solid("metal", -0.5, 0.5, 0.5, 0.53, -0.012, 0.012)


def build(params):
    levels = []
    for level in range(2):
        empty = bpy.data.objects.new(f"LOD{level}", None)
        bpy.context.scene.collection.objects.link(empty)
        levels.append(empty)
    for name, far, make in PARTS:
        for level in range(2 if far else 1):
            p = Part(level)
            make(p)
            p.finish(f"{name}{'_far' if level else ''}", levels[level])
