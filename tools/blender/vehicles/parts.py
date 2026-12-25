"""Collects triangles for the parts of a vehicle, and makes everything that is not cut out of its skin."""

import numpy as np

from surface import nets, unit

# What a triangle is made of. The order is the number stored in the file: see `src/vehicles/visual/model.ts`.
SLOTS = [
    "paint", "trim", "rubber", "chrome", "alloy", "steel", "tyre", "under", "cloth", "dash", "lining", "reflector",
    "red", "amber", "clear", "plate-front", "plate-rear", "badge", "disc", "window", "gauge", "cap", "vinyl",
    # Paint that is the same on every car, and strips that reflect headlights.
    "white", "cream", "black", "strip-blue", "strip-yellow", "strip-green", "strip-red", "beacon",
    # Lettering from `SIGNS`: blue on the car's paint, white on blue, dark on yellow, in the car's paint on white, white on its paint, dark on a lit panel, and lit on a dark one.
    "sign-white", "sign-blue", "sign-yellow", "sign-paint", "sign-band", "sign-lit", "led",
    "glass", "lens",
]
# What makes it shine.
LAMPS = ["none", "head", "tail", "brake", "reverse", "left", "right", "dash", "beacon-a", "beacon-b"]
# Words, in the order of `SIGNS` in `src/vehicles/visual/plates.ts`. Those with a number at the end differ from vehicle to vehicle.
SIGNS = [
    "heddlu", "police", "taxi", "tacsi", "taxi-door", "ambulance", "ambiwlans", "usk-line",
    "route-0", "route-1", "route-2", "route-3", "number-0", "number-1", "number-2", "number-3",
    "haulage", "logistics", "scaffolding", "emergency",
]


class Mesh:
    """Triangles with a normal, a slot and a lamp for each corner, sorted by the part of the car they belong to."""

    def __init__(self):
        self.parts: dict[str, list] = {}

    def add(self, part, points, normals, faces, slot, lamp="none", uv=None):
        points, faces = np.asarray(points, float), np.asarray(faces, int)
        if len(faces) == 0:
            return
        count = len(points)
        kind = np.full(count, SLOTS.index(slot)) if isinstance(slot, str) else np.asarray(slot)
        light = np.full(count, LAMPS.index(lamp)) if isinstance(lamp, str) else np.asarray(lamp)
        place = np.zeros((count, 2)) if uv is None else np.asarray(uv, float)
        self.parts.setdefault(part, []).append((points, np.asarray(normals, float), faces, kind, light, place))

    def part(self, name):
        """One part as single arrays, without the vertices that nothing uses, and with equal ones joined."""
        pieces = self.parts[name]
        starts = np.cumsum([0] + [len(p[0]) for p in pieces])
        points, normals = (np.concatenate([p[i] for p in pieces]) for i in (0, 1))
        faces = np.concatenate([p[2] + start for p, start in zip(pieces, starts)])
        kind, light, place = (np.concatenate([p[i] for p in pieces]) for i in (3, 4, 5))
        key = np.concatenate([np.round(points * 20000), np.round(normals * 100), kind[:, None], light[:, None], np.round(place * 1000)], axis=1).astype(np.int64)
        _, first, inverse = np.unique(key, axis=0, return_index=True, return_inverse=True)
        faces = inverse.ravel()[faces]
        faces = faces[(faces[:, 0] != faces[:, 1]) & (faces[:, 1] != faces[:, 2]) & (faces[:, 2] != faces[:, 0])]
        used, faces = np.unique(faces, return_inverse=True)
        first = first[used]
        return points[first], normals[first], faces.reshape(-1, 3), kind[first], light[first], place[first]


def pick(points, faces, *others):
    """Only the vertices that these faces use."""
    used, index = np.unique(faces, return_inverse=True)
    return (points[used], index.reshape(-1, 3), *(other[used] for other in others))


def border(points, normals, faces):
    """The open edges, and for each vertex the way out of the sheet along the surface."""
    edges = np.stack([faces, np.roll(faces, -1, axis=1)], axis=2).reshape(-1, 2)
    code = edges[:, 0] * len(points) + edges[:, 1]
    back = edges[:, 1] * len(points) + edges[:, 0]
    edges = edges[~np.isin(code, back)]
    along = unit(points[edges[:, 1]] - points[edges[:, 0]])
    out = np.zeros_like(points)
    for corner in (0, 1):
        np.add.at(out, edges[:, corner], unit(np.cross(along, normals[edges[:, corner]])))
    return edges, unit(out)


def rim(mesh, part, points, normals, faces, slot, depth, edge=0.0015, inner_slot=None):
    """Folds the open edges of a sheet inwards, with a small round edge that catches the light.

    `slot` is a name, or a function that names one for each of the points it is given.
    """
    edges, out = border(points, normals, faces)
    if len(edges) == 0 or depth <= 0:
        return
    used, index = np.unique(edges, return_inverse=True)
    index = index.reshape(-1, 2)
    p, n, o = points[used], normals[used], out[used]
    rings = [(p, n)]
    if edge > 0:
        rings.append((p + o * edge * 0.7 - n * edge * 0.3, unit(n + o)))
    rings.append((p + o * edge - n * edge, o if edge == 0 else unit(o + n * 0.15)))
    if edge == 0:
        rings = [(p, o)]
    fold = [(p + o * edge - n * edge, o), (p + o * edge - n * depth, o)]
    for strip, kind in ((rings, slot), (fold, inner_slot or slot)):
        for (p0, n0), (p1, n1) in zip(strip, strip[1:]):
            count = len(used)
            names = kind(p[index].mean(axis=1)) if callable(kind) else np.full(len(index), kind)
            for name in np.unique(names):
                a, b = index[names == name].T
                quads = np.concatenate([np.stack([b, a, a + count], 1), np.stack([b, a + count, b + count], 1)])
                q, g, m = pick(np.concatenate([p0, p1]), quads, np.concatenate([n0, n1]))
                mesh.add(part, q, m, g, str(name))


# --- Simple shapes ------------------------------------------------------------------------------------------


def shaded(points, faces, angle=35.0):
    """Gives every corner a normal: smooth across gentle bends and sharp across others."""
    points, faces = np.asarray(points, float), np.asarray(faces, int)
    corners = points[faces]
    flat = np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0])
    area = np.linalg.norm(flat, axis=1)
    keep = area > 1e-12
    faces, flat = faces[keep], flat[keep]
    way = unit(flat)
    _, same = np.unique(np.round(points * 1e5).astype(np.int64), axis=0, return_inverse=True)
    same = same.ravel()[faces]
    limit = np.cos(np.radians(angle))
    owners: dict[int, list] = {}
    for f, trio in enumerate(same):
        for v in trio:
            owners.setdefault(int(v), []).append(f)
    normals = np.empty((len(faces), 3, 3))
    for f, trio in enumerate(same):
        for c, v in enumerate(trio):
            around = owners[int(v)]
            near = [g for g in around if way[g] @ way[f] > limit]
            normals[f, c] = flat[near].sum(axis=0)
    return points[faces].reshape(-1, 3), unit(normals.reshape(-1, 3)), np.arange(len(faces) * 3).reshape(-1, 3)


def quads(rows, close_u=False, close_v=False):
    """Faces for a grid of points with this many rows and columns."""
    count, width = rows
    faces = []
    for i in range(count - (not close_u)):
        for j in range(width - (not close_v)):
            a, b = i * width + j, i * width + (j + 1) % width
            c, d = (i + 1) % count * width + (j + 1) % width, (i + 1) % count * width + j
            faces += [(a, b, c), (a, c, d)]
    return faces


def turned(profile, segments, angle=35.0, axis="x", centre=(0, 0, 0), start=0.0):
    """Spins (along, radius) points about an axis. Listed so that the outside is on the left of the way it goes."""
    profile = np.array(profile, float)
    turn = np.linspace(0, 2 * np.pi, segments, endpoint=False) + start
    along, radius = profile[:, 0, None], profile[:, 1, None]
    a, b = radius * np.cos(turn), radius * np.sin(turn)
    along = np.broadcast_to(along, a.shape)
    order = {"x": (along, a, b), "y": (b, along, a), "z": (a, b, along)}[axis]
    points = np.stack(order, axis=2).reshape(-1, 3) + np.array(centre)
    return shaded(points, quads((len(profile), segments), close_v=True), angle)


def box(centre, size, bevel=0.0, turn=None):
    """A block. `turn` is a 3x3 matrix whose columns are its own axes."""
    half = np.array(size, float) / 2
    bevel = min(bevel, *(half * 0.9))
    if bevel <= 0:
        corners = np.array([(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]) * half
        faces = [(0, 1, 3), (0, 3, 2), (4, 6, 7), (4, 7, 5), (0, 4, 5), (0, 5, 1), (2, 3, 7), (2, 7, 6), (0, 2, 6), (0, 6, 4), (1, 5, 7), (1, 7, 3)]
        points, normals, faces = shaded(corners, faces, 10)
    else:
        points, faces = [], []
        # Every corner becomes three points, one on each face.
        for x in (-1, 1):
            for y in (-1, 1):
                for z in (-1, 1):
                    s = np.array([x, y, z])
                    for axis in range(3):
                        offset = np.full(3, bevel)
                        offset[axis] = 0
                        points.append(s * (half - offset))
        def at(x, y, z, axis):
            return ((x > 0) * 4 + (y > 0) * 2 + (z > 0)) * 3 + axis
        def add(*ring):
            p = np.array([points[i] for i in ring])
            normal = np.cross(p[1] - p[0], p[2] - p[0])
            if normal @ p.mean(axis=0) < 0:
                ring = ring[::-1]
            faces.extend((ring[0], ring[i], ring[i + 1]) for i in range(1, len(ring) - 1))
        for s in (-1, 1):
            for axis in range(3):
                u, v = (axis + 1) % 3, (axis + 2) % 3
                ring = []
                for du, dv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    c = [0, 0, 0]
                    c[axis], c[u], c[v] = s, du, dv
                    ring.append(at(*c, axis))
                add(*ring)
                for t in (-1, 1):  # the edge between this face and the next
                    ends = []
                    for w in (-1, 1):
                        c = [0, 0, 0]
                        c[axis], c[u], c[v] = s, t, w
                        ends.append(c)
                    add(at(*ends[0], axis), at(*ends[1], axis), at(*ends[1], u), at(*ends[0], u))
        for x in (-1, 1):
            for y in (-1, 1):
                for z in (-1, 1):
                    add(at(x, y, z, 0), at(x, y, z, 1), at(x, y, z, 2))
        points, normals, faces = shaded(points, faces, 50)
    if turn is not None:
        points, normals = points @ np.asarray(turn).T, normals @ np.asarray(turn).T
    return points + np.array(centre), normals, faces


def tube(path, radius, sides=8, closed=False, angle=70):
    """A round bar along points. `radius` may differ from point to point."""
    path = np.array(path, float)
    radii = np.broadcast_to(radius, len(path))
    if closed:
        ways = unit(np.roll(path, -1, axis=0) - np.roll(path, 1, axis=0))
    else:
        ways = unit(np.gradient(path, axis=0))
    up = np.array([0, 1, 0.02]) if abs(ways[0][1]) < 0.9 else np.array([1, 0, 0.02])
    points = []
    turn = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    for p, w, r in zip(path, ways, radii):
        u = unit(np.cross(w, up))
        v = np.cross(w, u)
        up = np.cross(u, w)
        points.append(p + r * (np.cos(turn)[:, None] * u + np.sin(turn)[:, None] * v))
    faces = quads((len(path), sides), close_u=closed, close_v=True)
    points = np.concatenate(points)
    if not closed:
        for ring, flip in ((0, True), ((len(path) - 1) * sides, False)):
            faces += [(ring, ring + i + 1, ring + i) if flip else (ring, ring + i, ring + i + 1) for i in range(1, sides - 1)]
    result = shaded(points, [(a, c, b) for a, b, c in faces], angle)
    return result


def extruded(outline, half, bevel=0.0, angle=30.0):
    """A side view, listed as (z, y) points clockwise as seen from the right, drawn out from -half to half."""
    outline = np.array(outline, float)
    middle = outline.mean(axis=0)
    layers = [(-half, bevel), (-half + bevel, 0), (half - bevel, 0), (half, bevel)] if bevel > 0 else [(-half, 0), (half, 0)]
    points = []
    for x, inset in layers:
        way = middle - outline
        shrunk = outline + way * (inset / np.maximum(np.linalg.norm(way, axis=1), 1e-6))[:, None]
        points.append(np.stack([np.full(len(outline), x), shrunk[:, 1], shrunk[:, 0]], axis=1))
    count = len(outline)
    faces = quads((len(layers), count), close_v=True)
    from mathutils.geometry import tessellate_polygon
    from mathutils import Vector
    caps = tessellate_polygon([[Vector((z, y, 0)) for z, y in outline]])
    last = (len(layers) - 1) * count
    faces = np.array([*faces, *caps, *[(a + last, b + last, c + last) for a, b, c in caps]])
    points = np.concatenate(points)
    # The caller need not think about the direction of the outline.
    tri = points[faces]
    flat = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    sides = len(faces) - 2 * len(caps)
    if np.einsum("ij,ij->", tri[:sides, 0], flat[:sides]) < 0:
        faces[:sides] = faces[:sides][:, ::-1]
    for start, way in ((sides, -1), (sides + len(caps), 1)):
        block = slice(start, start + len(caps))
        wrong = flat[block][:, 0] * way < 0
        faces[block] = np.where(wrong[:, None], faces[block][:, ::-1], faces[block])
    return shaded(points, faces, angle)


def blob(field, low, high, size):
    """A soft shape given by a formula."""
    from surface import gradient
    points, faces = nets(field, low, high, size)
    return points, unit(gradient(field, points)), faces


def soft_box(points, centre, half, radius, turn=None):
    """Distance to a block with round edges, for use in `blob`."""
    p = points - np.array(centre)
    if turn is not None:
        p = p @ np.asarray(turn)
    q = np.abs(p) - (np.array(half) - radius)
    return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(axis=1), 0) - radius


def pitch(degrees):
    """Tips the top backwards, for seats and screens."""
    a = np.radians(degrees)
    return np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])


def yaw(degrees):
    """Turns clockwise as seen from above."""
    a = np.radians(degrees)
    return np.array([[np.cos(a), 0, -np.sin(a)], [0, 1, 0], [np.sin(a), 0, np.cos(a)]])


def placed(shape, offset=(0, 0, 0), turn=None, flip=False):
    points, normals, faces = shape
    if turn is not None:
        points, normals = points @ np.asarray(turn).T, normals @ np.asarray(turn).T
    if flip:
        points, normals, faces = points * (-1, 1, 1), normals * (-1, 1, 1), faces[:, ::-1]
    return points + np.array(offset), normals, faces
