"""Shapes that the landmarks are put together from.

Everything here uses the game's axes in metres: x to the right, y up and z towards the viewer, who
stands in front of the building. `finish` turns that into Blender's. Lists of points along a wall are
(x, y) pairs as seen from the front.

Materials have no textures. A slot's name says what the game puts there, as in the rest of the city:
a library material, with a colour if not its own ("painted-metal #1f3f8f"), or one of the names in
`src/world/landmarks/centre/looks.ts`, such as "glass-home".
"""

import math
import random
import zlib
from collections.abc import Callable, Sequence
from contextlib import contextmanager

import bpy
from mathutils import Matrix, Vector
from mathutils.geometry import tessellate_polygon

Point = tuple[float, float]
Point3 = tuple[float, float, float]

SMOOTH = math.radians(38)


def rect(x0: float, x1: float, y0: float, y1: float) -> list[Point]:
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def arch(x: float, y: float, width: float, height: float, rise: float, steps: int = 6, pointed: bool = False) -> list[Point]:
    """An opening with its sill's middle at (x, y). `rise` is the height of its arched part."""
    half, spring = width / 2, y + height - rise
    points: list[Point] = [(x - half, y), (x + half, y)]
    if pointed:
        # Two arcs that meet at the top, each from a centre on the springing line.
        radius = (half * half + rise * rise) / (2 * half)
        end = math.atan2(rise, radius - half)
        right = [(x + half - radius + radius * math.cos(end * i / steps), spring + radius * math.sin(end * i / steps)) for i in range(steps + 1)]
        points += right + [(2 * x - px, py) for px, py in reversed(right[:-1])]
    else:
        points += [(x + half * math.cos(math.pi * i / (2 * steps)), spring + rise * math.sin(math.pi * i / (2 * steps))) for i in range(2 * steps + 1)]
    return points


def scaled(points: Sequence[Point], by: float, up: float | None = None) -> list[Point]:
    """The same outline, larger or smaller about its middle."""
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    up = by if up is None else up
    return [(cx + (x - cx) * by, cy + (y - cy) * up) for x, y in points]


def grown(points: Sequence[Point], by: float) -> list[Point]:
    """The outline moved out by a distance. For convex outlines that run anticlockwise."""
    count = len(points)
    result = []
    for i in range(count):
        (ax, ay), (bx, by_), (cx, cy) = points[i - 1], points[i], points[(i + 1) % count]
        n1, n2 = Vector((by_ - ay, ax - bx)).normalized(), Vector((cy - by_, bx - cx)).normalized()
        n = n1 + n2
        size = max(0.35, n.length_squared / 2)
        result.append((bx + n.x * by / size, by_ + n.y * by / size))
    return result


class Model:
    """Collects the faces of one level of detail."""

    def __init__(self, level: int, seed: int = 1):
        self.level = level
        self.random = random.Random(seed)
        self.vertices: list[Vector] = []
        self.faces: list[tuple[int, ...]] = []
        self.uvs: list[Point] = []
        self.slots: list[str] = []
        self._frames = [Matrix.Identity(4)]
        self._override: list[str] = []

    @property
    def near(self) -> bool:
        return self.level == 0

    @property
    def far(self) -> bool:
        return self.level >= 2

    @contextmanager
    def at(self, x: float = 0, y: float = 0, z: float = 0, turn: float = 0, mirror: bool = False):
        """Moves what is built inside. `turn` is in degrees, anticlockwise as seen from above."""
        move = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(turn), 4, "Y")
        if mirror:
            move = move @ Matrix.Diagonal((-1, 1, 1, 1))
        self._frames.append(self._frames[-1] @ move)
        yield self
        self._frames.pop()

    @contextmanager
    def tilted(self, matrix: Matrix):
        self._frames.append(self._frames[-1] @ matrix)
        yield self
        self._frames.pop()

    def add(self, slot: str, points: Sequence[Point3], faces: Sequence[Sequence[int]], uvs: Sequence[Sequence[Point]] | None = None) -> None:
        """Faces run anticlockwise as seen from outside. Without `uvs` they follow the shape in metres."""
        frame = self._frames[-1]
        flipped = frame.determinant() < 0
        first = len(self.vertices)
        placed = [frame @ Vector(p) for p in points]
        self.vertices += placed
        seen: set[frozenset[int]] = set()
        for k, face in enumerate(faces):
            if frozenset(face) in seen:
                # The other side of a sheet needs its own corners, or Blender drops it as a copy.
                self.vertices += [placed[i] for i in face]
                placed += [placed[i] for i in face]
                face = range(len(placed) - len(face), len(placed))
            seen.add(frozenset(face))
            own = list(uvs[k]) if uvs else None
            corners = list(face)
            if flipped:
                corners.reverse()
                if own:
                    own.reverse()
            if own is None:
                own = metres([placed[i] for i in corners])
            self.faces.append(tuple(first + i for i in corners))
            self.uvs += own
            self.slots.append(slot)

    # --- Solid shapes ---------------------------------------------------------------------------------

    def box(self, slot: str, x0, x1, y0, y1, z0, z1, skip: str = "", chamfer: float = 0) -> None:
        """`skip` names faces that nobody sees: l, r, b(ottom), t(op), f(ront, +z) and k (back)."""
        if chamfer and self.near:
            c = min(chamfer, (x1 - x0) / 3, (y1 - y0) / 3, (z1 - z0) / 3)
            self.loft(slot, [rect(x0 + c, x1 - c, y0 + c, y1 - c), rect(x0, x1, y0, y1), rect(x0, x1, y0, y1), rect(x0 + c, x1 - c, y0 + c, y1 - c)], [z0, z0 + c, z1 - c, z1])
            return
        p = [(x, y, z) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
        sides = {"k": (1, 0, 3, 2), "f": (4, 5, 6, 7), "b": (0, 1, 5, 4), "r": (1, 2, 6, 5), "t": (2, 3, 7, 6), "l": (3, 0, 4, 7)}
        self.add(slot, p, [face for name, face in sides.items() if name not in skip])

    def loft(self, slot: str, rings: Sequence[Sequence[Point]], depths: Sequence[float], caps: bool = True) -> None:
        """Joins outlines (x, y) that stand one behind the other, from the back (small z) to the front."""
        n = len(rings[0])
        points = [(x, y, z) for ring, z in zip(rings, depths) for x, y in ring]
        faces = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(rings) - 1) for i in range(n)]
        if caps:
            faces += [tuple(range(n - 1, -1, -1)), tuple(range(len(points) - n, len(points)))]
        self.add(slot, points, faces)

    def prism(self, slot: str, plan: Sequence[Point], y0: float, y1, top: bool = True, bottom: bool = False, taper: Sequence[Point] | None = None) -> None:
        """An upright shape on a plan of (x, z) points. `y1` can be one height or one for each point."""
        plan = list(plan)
        area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(plan, plan[1:] + plan[:1]))
        upper = list(taper) if taper else plan
        heights = [y1] * len(plan) if isinstance(y1, (int, float)) else list(y1)
        if area > 0:  # Clockwise seen from above, because z points towards the viewer.
            plan, upper, heights = plan[::-1], upper[::-1], heights[::-1]
        n = len(plan)
        points = [(x, y0, z) for x, z in plan] + [(x, y, z) for (x, z), y in zip(upper, heights)]
        faces: list[Sequence[int]] = [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
        if top:
            faces.append(tuple(range(n, 2 * n)))
        if bottom:
            faces.append(tuple(range(n - 1, -1, -1)))
        self.add(slot, points, faces)

    def turned(self, slot: str, profile: Sequence[Point], segments: int, x=0.0, z=0.0, start=0.0, sweep=1.0) -> None:
        """Spins (radius, y) points, listed from the bottom, about an upright axis."""
        full = sweep >= 1
        count = segments if full else segments + 1
        points, faces, uvs = [], [], []
        for radius, y in profile:
            for i in range(count):
                a = math.radians(start) + math.tau * sweep * i / segments
                points.append((x + radius * math.cos(a), y, z - radius * math.sin(a)))
        length = [0.0]
        for (r0, y0), (r1, y1) in zip(profile, profile[1:]):
            length.append(length[-1] + math.hypot(r1 - r0, y1 - y0))
        widest = max(r for r, _ in profile)
        for row in range(len(profile) - 1):
            for i in range(segments):
                j = (i + 1) % count
                a, b = row * count + i, row * count + j
                c, d = b + count, a + count
                u0, u1 = math.tau * widest * sweep * i / segments, math.tau * widest * sweep * (i + 1) / segments
                v0, v1 = profile[0][1] + length[row], profile[0][1] + length[row + 1]
                if profile[row][0] == 0:
                    faces.append((a, c, d)), uvs.append([(u0, v0), (u1, v1), (u0, v1)])
                elif profile[row + 1][0] == 0:
                    faces.append((a, b, d)), uvs.append([(u0, v0), (u1, v0), (u0, v1)])
                else:
                    faces.append((a, b, c, d)), uvs.append([(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
        self.add(slot, points, faces, uvs)

    def sweep(self, slot: str, path: Sequence[Point3], section: Sequence[Point], up: Point3 | Sequence[Point3] = (0, 1, 0), closed: bool = False, caps: bool = True, scale: Callable[[float], float] | None = None) -> None:
        """Draws a section along a path. The section is (right, up) as seen looking along the path, anticlockwise."""
        n, count = len(section), len(path)
        way = [Vector(p) for p in path]
        # Not from 0, where materials expect the ground and its splashes.
        points, along = [], [20.0]
        for k, here in enumerate(way):
            before = way[k - 1] if closed or k > 0 else here
            after = way[(k + 1) % count] if closed or k < count - 1 else here
            ahead = (after - before).normalized()
            tilt = Vector(up[k]) if isinstance(up[0], (tuple, Vector)) else Vector(up)
            right = ahead.cross(tilt).normalized()
            above = right.cross(ahead).normalized()
            # Keeps its thickness round a corner.
            stretch = 1.0
            if before is not here and after is not here:
                turn = (here - before).normalized().dot((after - here).normalized())
                stretch = 1 / max(0.5, math.sqrt((1 + max(-1, min(1, turn))) / 2))
            size = scale(k / max(1, count - 1)) if scale else 1.0
            points += [tuple(here + right * (sx * size * stretch) + above * (sy * size)) for sx, sy in section]
            if k > 0:
                along.append(along[-1] + (here - way[k - 1]).length)
        round_ = [0.0]
        for a, b in zip(section, [*section[1:], section[0]]):
            round_.append(round_[-1] + math.dist(a, b))
        faces, uvs = [], []
        for k in range(count if closed else count - 1):
            l = (k + 1) % count
            v0, v1 = along[k], along[k] + (way[l] - way[k]).length
            for i in range(n):
                j = (i + 1) % n
                faces.append((k * n + i, l * n + i, l * n + j, k * n + j))
                uvs.append([(round_[i], v0), (round_[i], v1), (round_[i + 1], v1), (round_[i + 1], v0)])
        if caps and not closed:
            faces += [tuple(range(n)), tuple((count - 1) * n + i for i in range(n - 1, -1, -1))]
            uvs += [[section[i] for i in range(n)], [section[i] for i in range(n - 1, -1, -1)]]
        self.add(slot, points, faces, uvs)

    def bar(self, slot: str, a: Point3, b: Point3, width: float, depth: float | None = None, caps: bool = True) -> None:
        """A straight square bar."""
        w, d = width / 2, (depth or width) / 2
        steep = abs((Vector(b) - Vector(a)).normalized().y) > 0.95
        self.sweep(slot, [a, b], [(-w, -d), (w, -d), (w, d), (-w, d)], up=(0, 0, 1) if steep else (0, 1, 0), caps=caps)

    def rod(self, slot: str, path: Sequence[Point3], radius: float, segments: int = 6, up: Point3 = (0, 1, 0), closed: bool = False) -> None:
        self.sweep(slot, path, [(radius * math.cos(math.tau * i / segments), radius * math.sin(math.tau * i / segments)) for i in range(segments)], up=up, closed=closed)

    # --- Walls ----------------------------------------------------------------------------------------

    def panel(
        self,
        slot: str,
        outline: Sequence[Point],
        holes: Sequence[Sequence[Point]] = (),
        front: float = 0,
        back: float | None = None,
        reveal: str | None = None,
        inside: str | None = None,
        edge: Callable[[Point], Point] | None = None,
        splay: float = 1.0,
        rim: bool = True,
    ) -> None:
        """A flat wall with openings, both anticlockwise from the front. Its front is at z = `front`.

        With `back` it has a rear face there, edges and the sides of its openings. `edge` moves the rear
        outline, for mitred corners, and `splay` widens the openings towards the rear.
        """
        loops = [list(outline), *(list(hole) for hole in holes)]
        flat = [p for loop in loops for p in loop]
        triangles = []
        for a, b, c in tessellate_polygon([[Vector((x, y, 0)) for x, y in loop] for loop in loops]):
            (ax, ay), (bx, by), (cx, cy) = flat[a], flat[b], flat[c]
            turn = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
            if abs(turn) > 1e-7:
                triangles.append((a, b, c) if turn > 0 else (a, c, b))
        self.add(slot, [(x, y, front) for x, y in flat], triangles)
        if back is None:
            return
        rear_loops = [[edge(p) for p in loops[0]] if edge else loops[0], *(scaled(hole, splay, 1 + (splay - 1) / 2) for hole in loops[1:])]
        rear = [p for loop in rear_loops for p in loop]
        if inside != "":
            self.add(inside or slot, [(x, y, back) for x, y in rear], [(a, c, b) for a, b, c in triangles])
        for number, (loop, behind) in enumerate(zip(loops, rear_loops)):
            if number == 0 and not rim:
                continue
            n = len(loop)
            points = [(x, y, front) for x, y in loop] + [(x, y, back) for x, y in behind]
            # The outline looks outwards and the openings inwards.
            faces = [(i, i + n, (i + 1) % n + n, (i + 1) % n) if number == 0 else (i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
            self.add((reveal or slot) if number else slot, points, faces)

    def frame(self, slot: str, inner: Sequence[Point], width: float, z0: float, z1: float, sill: bool = True) -> None:
        """A raised band round an opening. Without `sill` it leaves out the bottom edge, the outline's first."""
        outer = grown(inner, width)
        n = len(inner)
        points = [(x, y, z) for loop, z in ((inner, z0), (inner, z1), (outer, z1), (outer, z0)) for x, y in loop]
        faces = []
        for i in range(0 if sill else 1, n):
            j = (i + 1) % n
            faces += [(i + n, j + n, j, i), (i + n, i + 2 * n, j + 2 * n, j + n), (i + 2 * n, i + 3 * n, j + 3 * n, j + 2 * n)]
        self.add(slot, points, faces)

    def glass(self, kind: str, x0, x1, y0, y1, z, floor: float | None = None) -> None:
        """A window pane. `kind` is home, shop, office or store. `floor` is the height of the room's floor."""
        base = y0 - 0.85 if floor is None else floor
        self.add(f"glass-{kind}", [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [(0, 1, 2, 3)], [[(0.45, y0 - base), (0.45 + x1 - x0, y0 - base), (0.45 + x1 - x0, y1 - base), (0.45, y1 - base)]])

    def text(self, slot: str, words: str, height: float, x: float, y: float, z: float, depth: float = 0.05, bend: float | None = None) -> None:
        """Raised letters, centred on x with their feet at y. `bend` is the radius of an arch to follow, whose middle is at y - bend."""
        curve = bpy.data.curves.new("text", "FONT")
        curve.body, curve.align_x, curve.size = words, "CENTER", height / 0.7
        curve.resolution_u = 2 if self.near else 0
        holder = bpy.data.objects.new("text", curve)
        bpy.context.scene.collection.objects.link(holder)
        shape = holder.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        flat = [(v.co.x, v.co.y) for v in shape.vertices]
        faces = [tuple(p.vertices) for p in shape.polygons]
        up = shape.polygons[0].normal.z > 0 if faces else True
        used: dict[tuple[int, int], int] = {}
        for face in faces:
            for a, b in zip(face, [*face[1:], face[0]]):
                used[a, b] = used.get((a, b), 0) + 1
        outline = [(a, b) for a, b in used if (b, a) not in used]
        holder.to_mesh_clear()
        bpy.data.objects.remove(holder)
        bpy.data.curves.remove(curve)

        def place(px: float, py: float, pz: float) -> Point3:
            if bend is None:
                return (x + px, y + py, pz)
            a = px / bend
            return (x + (bend + py) * math.sin(a), y - bend + (bend + py) * math.cos(a), pz)

        n = len(flat)
        points = [place(px, py, z + depth) for px, py in flat] + [place(px, py, z) for px, py in flat]
        fronts = faces if up else [f[::-1] for f in faces]
        sides = [(a, a + n, b + n, b) if up else (b, b + n, a + n, a) for a, b in outline] if self.near else []
        self.add(slot, points, [*fronts, *sides])

    # --- Result ---------------------------------------------------------------------------------------

    def finish(self, name: str) -> bpy.types.Object:
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([(v.x, -v.z, v.y) for v in self.vertices], [], self.faces)
        layer = mesh.uv_layers.new(name="UVMap")
        layer.data.foreach_set("uv", [value for uv in self.uvs for value in uv])
        order = sorted(set(self.slots))
        for slot in order:
            mesh.materials.append(material(slot))
        mesh.polygons.foreach_set("material_index", [order.index(slot) for slot in self.slots])
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
        mesh.set_sharp_from_angle(angle=SMOOTH)
        count = len(mesh.polygons)
        mesh.validate()
        if len(mesh.polygons) != count:
            print(f"{name}: dropped {count - len(mesh.polygons)} broken faces")
        result = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(result)
        return result


def metres(corners: Sequence[Vector]) -> list[Point]:
    """UVs in metres: to the right and up on a wall, and as on a map on the ground."""
    normal = Vector((0, 0, 0))
    for a, b in zip(corners, [*corners[1:], corners[0]]):
        normal += a.cross(b)
    if normal.length_squared < 1e-14:
        return [(0.0, 0.0)] * len(corners)
    normal.normalize()
    if abs(normal.y) > 0.75:
        return [(p.x, -p.z) for p in corners]
    right = Vector((normal.z, 0, -normal.x)).normalized()
    # Along a slope, so that slates keep their size.
    up = normal.cross(right)
    foot = up.y if abs(up.y) > 1e-6 else 1.0
    return [(p.dot(right), p.y / foot) for p in corners]


def material(slot: str) -> bpy.types.Material:
    found = bpy.data.materials.get(slot)
    if found is None:
        found = bpy.data.materials.new(slot)
        found.use_backface_culling = True
        # The asset pipeline joins materials that look the same, so each name needs a colour of its own.
        colour = slot.partition("#")[2] or f"{zlib.crc32(slot.encode()) & 0x3F3F3F | 0x808080:06x}"
        surface = found.node_tree.nodes["Principled BSDF"]
        surface.inputs["Roughness"].default_value = 0.4 + (zlib.crc32(slot.encode()) % 997) / 2000
        if len(colour) == 6:
            surface.inputs["Base Color"].default_value = (*((int(colour[i : i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)), 1)
    return found


def build_levels(shape: Callable[[Model], None], solid: Callable[[Model], None], levels: int = 3, seed: int = 1) -> None:
    """Builds LOD0, LOD1 and so on, and the collider."""
    for level in range(levels):
        model = Model(level, seed)
        shape(model)
        model.finish(f"LOD{level}")
    model = Model(1, seed)
    solid(model)
    model.slots = ["solid"] * len(model.slots)
    model.finish("COL")
