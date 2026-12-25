"""Everything that is fitted to a body: wheels, lamps, grilles, seats, mirrors, wipers and plates."""

import numpy as np

from parts import SIGNS, blob, border, box, extruded, pick, pitch, placed, quads, rim, shaded, soft_box, tube, turned, yaw
from surface import Skin, distance_to, rounded, smooth_max, smooth_min, unit


def facing(shape, way):
    """Turns a sheet so that it is seen from this side."""
    points, normals, faces = shape
    tri = points[faces]
    flat = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    if (flat @ np.array(way, float)).sum() < 0:
        faces = faces[:, ::-1]
        if (normals @ np.array(way, float)).sum() < 0:
            normals = -normals
    return points, normals, faces


def strip(path, normals, width, height, edge=0.004, lift=0.0, caps=True):
    """A flat bar that follows the body along a path. `width` lies along the surface."""
    path, normals = np.asarray(path), unit(np.asarray(normals))
    along = unit(np.gradient(path, axis=0))
    across = unit(np.cross(normals, along))
    e = min(edge, width / 3, height)
    shape = [(-width / 2, -0.004), (-width / 2, height - e), (-width / 2 + e, height), (width / 2 - e, height), (width / 2, height - e), (width / 2, -0.004)]
    points = np.stack([path + across * u + normals * (v + lift) for u, v in shape], axis=1)
    count, k = len(path), len(shape)
    faces = []
    for i in range(count - 1):
        for j in range(k - 1):
            a, b = i * k + j, i * k + j + 1
            faces += [(a, a + k, b + k), (a, b + k, b)]
    if caps:
        for start, flip in ((0, False), ((count - 1) * k, True)):
            faces += [(start, start + j, start + j + 1) if not flip else (start, start + j + 1, start + j) for j in range(1, k - 1)]
    faces = np.array(faces)
    flat = points.reshape(-1, 3)
    tri = flat[faces[2 * 2]]  # the top of the first piece
    if np.cross(tri[1] - tri[0], tri[2] - tri[0]) @ normals[0] < 0:
        faces = faces[:, ::-1]
    return shaded(flat, faces, 40)


def along_side(shape, points, count=24):
    """A path on the right side through (z, y) points, with its normals."""
    points = np.array(points, float)
    lengths = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))])
    at = np.linspace(0, lengths[-1], count)
    found = [shape.on_side(np.interp(t, lengths, points[:, 0]), np.interp(t, lengths, points[:, 1])) for t in at]
    return np.array([f[0] for f in found]), np.array([f[1] for f in found])


def along_end(shape, points, count=24, front=True):
    points = np.array(points, float)
    lengths = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))])
    at = np.linspace(0, lengths[-1], count)
    found = [shape.on_end(np.interp(t, lengths, points[:, 0]), np.interp(t, lengths, points[:, 1]), front) for t in at]
    return np.array([f[0] for f in found]), np.array([f[1] for f in found])


def along_top(shape, points, count=24):
    points = np.array(points, float)
    lengths = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))])
    at = np.linspace(0, lengths[-1], count)
    found = [shape.on_top(np.interp(t, lengths, points[:, 0]), np.interp(t, lengths, points[:, 1])) for t in at]
    return np.array([f[0] for f in found]), np.array([f[1] for f in found])


def around(shape, y, start, front=True, count=40):
    """A path round one end at this height, from `start` degrees on the right to the same place on the left."""
    # Closer together at the corners, where the body bends.
    found = [shape.round_end(y, a, front) for a in np.linspace(start, 180 - start, count)]
    return np.array([f[0] for f in found]), np.array([f[1] for f in found])


def twice(mesh, part, shape, slot, lamp="none"):
    """Adds a shape and its mirror image."""
    mesh.add(part.replace("*", "right"), *shape, slot, lamp)
    mesh.add(part.replace("*", "left"), *placed(shape, flip=True), slot, lamp)


# --- Lamps and grilles --------------------------------------------------------------------------------------


def bowl(centre, radius, depth, segments, front=True):
    """The mirror behind a bulb."""
    s = 1 if front else -1
    profile = [(0, radius), (0.25, radius * 0.93), (0.6, radius * 0.72), (0.88, radius * 0.42), (1, radius * 0.16), (1, 0)]
    shape = turned([(a * depth * s, r) for a, r in profile], segments, 50, "z", centre)
    return facing(shape, (0, 0, -s))


def cavity(mesh, part, points, faces, normals, depth, slot="trim", back="trim", way=(0, 0, 1)):
    """A box behind an opening: its walls and its back."""
    way = np.array(way, float)
    edges, _ = border(points, normals, faces)
    used, index = np.unique(edges, return_inverse=True)
    index = index.reshape(-1, 2)
    p = points[used]
    middle = p.mean(axis=0)
    inward = unit((middle - p) * (1 - np.abs(way)))
    count = len(used)
    quads = np.concatenate([np.stack([index[:, 0], index[:, 1], index[:, 1] + count], 1), np.stack([index[:, 0], index[:, 1] + count, index[:, 0] + count], 1)])
    rear = p + way * depth
    walls = np.concatenate([p, rear])
    tri = walls[quads]
    flat = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    if np.einsum("ij,ij->", flat, np.concatenate([inward, inward])[quads[:, 0]]) < 0:
        quads = quads[:, ::-1]
    mesh.add(part, walls, np.concatenate([inward, inward]), quads, slot)
    mesh.add(part, points + way * depth, np.tile(-way, (len(points), 1)), faces, back)


def headlamp(shape, bowls, depth=0.12):
    """A clear cover over a dark box with mirrors in it. `bowls` lists (x, y, radius, lamp) for the right side."""

    def make(mesh, part, points, faces, normals, detail):
        mesh.add(part, points, normals, faces, "lens")
        for sign, indicator in ((1, "right"), (-1, "left")):
            own = np.sign(points[faces].mean(axis=1)[:, 0]) == sign
            p, f, n = pick(points, faces[own], normals)
            cavity(mesh, part, p, f, n, depth, "reflector" if detail else "trim", "trim")
            for x, y, radius, lamp in bowls:
                around = [shape.on_end(x + radius * np.cos(a), y + radius * np.sin(a))[0][2] for a in np.radians((0, 45, 90, 135, 180, 270))]
                at = np.array([x * sign, y, max(around) + 0.016])
                light = indicator if lamp == "turn" else lamp
                segments = (20, 10)[detail]
                mesh.add(part, *bowl(at, radius, radius * 0.8, segments), "reflector", light)
                bulb = turned([(-0.012, 0.0), (-0.009, 0.007), (0.0, 0.0105), (radius * 0.4, 0.0105)], (10, 6)[detail], 60, "z", at + (0, 0, radius * 0.35))
                mesh.add(part, *facing(bulb, (0, 0, -1)), "amber" if lamp == "turn" else "clear", light)
                ring = turned([(0.004, radius), (-0.004, radius + 0.002), (-0.004, radius + 0.007), (0.006, radius + 0.009)], segments, 50, "z", at)
                mesh.add(part, *facing(ring, (0, 0, -1)), "chrome")

    return make


def grille(shape, line, rows, bar=0.012, slot="trim", depth=0.05, columns=(), front=True):
    """An opening with bars across it. `rows` holds the height of each bar and `columns` the place of upright ones."""
    s = 1 if front else -1

    def make(mesh, part, points, faces, normals, detail):
        cavity(mesh, part, points, faces, normals, depth, "trim", "rubber", (0, 0, s))
        for y in rows:
            xs = np.linspace(-0.9, 0.9, 73)
            guess = np.column_stack([xs, np.full(len(xs), y), np.full(len(xs), -s * (1.5 if shape.spec["length"] < 6 else shape.spec["length"] / 2))])
            keep = xs[line(guess) < 0.004]
            if len(keep) < 2:
                continue
            count = (24, 8)[detail]
            found = [shape.on_end(x, y, front) for x in np.linspace(keep[0], keep[-1], count)]
            path = np.array([f[0] for f in found]) + (0, 0, 0.012 * s)
            mesh.add(part, *strip(path, [(0, 0.12, -s)] * count, bar, 0.008, 0.003), slot)
        for x in columns:
            ys = np.linspace(0.1, 1.2, 111)
            keep = ys[line(np.column_stack([np.full(len(ys), x), ys, np.full(len(ys), -1.5 * s)])) < 0.004]
            if len(keep) < 2:
                continue
            found = [shape.on_end(x, y, front) for y in np.linspace(keep[0], keep[-1], 6)]
            path = np.array([f[0] for f in found]) + (0, 0, 0.013 * s)
            mesh.add(part, *strip(path, [(0, 0, -s)] * 6, bar * 0.6, 0.007, 0.002), slot)

    return make


def plate(mesh, part, shape, y, front, lean=None, x=0.0, detail=0):
    """A British number plate: 520 by 111 mm. `uv` runs over its face, from the lower left as it is read."""
    at, normal = shape.on_end(x, y, front)
    ends = [shape.on_end(x + d, y + e, front)[0][2] for d in (-0.2, 0, 0.2) for e in (-0.045, 0, 0.045)]
    s = -1 if front else 1
    z = (min(ends) if front else max(ends)) + s * 0.004
    tip = pitch(lean if lean is not None else 0)
    width, height = 0.52, 0.111
    mesh.add(part, *box((x, y, z), (width + 0.012, height + 0.012, 0.012), 0.003, tip), "trim")
    corners = np.array([(-width / 2, -height / 2), (width / 2, -height / 2), (width / 2, height / 2), (-width / 2, height / 2)])
    points = np.column_stack([corners[:, 0] * -s, corners[:, 1], np.full(4, s * 0.0065)])
    points = points @ tip.T + (x, y, z)
    normals = np.tile(tip @ (0, 0, s), (4, 1))
    # As it is read, left is the car's right at the front and its left at the back.
    points = points[[0, 1, 2, 3]] if front else points
    faces = facing((points, normals, np.array([(0, 1, 2), (0, 2, 3)])), normals[0])[2]
    uv = np.array([(0, 0), (1, 0), (1, 1), (0, 1)], float)
    mesh.add(part, points, normals, faces, "plate-front" if front else "plate-rear", uv=uv)


def lettering(mesh, part, name, slot, place, size, count=(8, 2), lift=0.005, mirrored=False, lamp="none"):
    """Words from `SIGNS` on a sheet that follows a surface.

    `place` turns (right, up), in metres from the middle as it is read, into a point and a normal. `mirrored` is for
    ambulances, whose bonnet is read in mirrors.
    """
    across, up = (np.linspace(-half / 2, half / 2, n + 1) for half, n in zip(size, count))
    found = [place(u, v) for v in up for u in across]
    points = np.array([at + unit(np.asarray(normal, float)) * lift for at, normal in found])
    normals = np.array([unit(np.asarray(normal, float)) for _, normal in found])
    faces = np.array(quads((len(up), len(across))))
    u, v = np.meshgrid(np.linspace(0, 1, len(across)), np.linspace(0, 1, len(up)))
    u = 1 - u if mirrored else u
    uv = np.column_stack([SIGNS.index(name) + 0.004 + 0.992 * u.ravel(), v.ravel()])
    mesh.add(part, *facing((points, normals, faces), normals[len(normals) // 2]), slot, lamp, uv=uv)


def on_flank(shape, z, y, sign):
    """For `lettering`: a place on the right side, or on the left for a `sign` of -1. It reads from left to right on both."""
    def place(u, v):
        at, normal = shape.on_side(z - u * sign, y + v)
        return at * (sign, 1, 1), normal * (sign, 1, 1)
    return place


def on_bonnet(shape, x, z):
    """Read by someone in front of the car."""
    return lambda u, v: shape.on_top(x - u, z + v)


def on_nose(shape, x, y):
    return lambda u, v: shape.on_end(x - u, y + v)


def on_tail(shape, x, y):
    return lambda u, v: shape.on_end(x + u, y + v, False)


def on_plane(at, right, up):
    """A flat one, whose own directions are these."""
    at, right, up = (np.array(way, float) for way in (at, right, up))
    return lambda u, v: (at + right * u + up * v, np.cross(right, up))


# --- Wheels -------------------------------------------------------------------------------------------------


def tyre_profile(radius, width, rim, detail):
    w = width / 2
    side = radius - rim
    outer = [(w * 0.84, rim - 0.004), (w * 0.93, rim + side * 0.12), (w * 1.0, rim + side * 0.42), (w * 0.985, rim + side * 0.68), (w * 0.9, radius - 0.012), (w * 0.8, radius - 0.002)]
    if detail > 0:
        outer = [outer[0], outer[2], outer[5]]
        return [(-x, r) for x, r in outer] + outer[::-1]
    tread = []
    for x in (0.55, 0.18, -0.18, -0.55):
        g = 0.0045
        tread += [(w * x + g, radius), (w * x + g * 0.6, radius - 0.007), (w * x - g * 0.6, radius - 0.007), (w * x - g, radius)]
    return [(x, r) for x, r in outer] + tread + [(-x, r) for x, r in outer[::-1]]


def disc_grid(radius, rings, segments, height):
    """A round sheet that follows x = height(r)."""
    radii = np.linspace(0, radius, rings + 1)[1:]
    turn = np.linspace(0, 2 * np.pi, segments, endpoint=False)
    points = [(height(np.zeros(1))[0], 0, 0)]
    for i, r in enumerate(radii):
        a = turn + (i % 2) * np.pi / segments
        points += np.column_stack([np.full(segments, height(np.array([r]))[0]), r * np.cos(a), r * np.sin(a)]).tolist()
    faces = [(0, 1 + j, 1 + (j + 1) % segments) for j in range(segments)]
    for i in range(rings - 1):
        for j in range(segments):
            k = (j + 1) % segments
            a, b, c, d = (1 + i * segments + j, 1 + i * segments + k, 1 + (i + 1) * segments + j, 1 + (i + 1) * segments + k)
            faces += [(a, c, b), (b, c, d)] if i % 2 == 0 else [(a, c, d), (a, d, b)]
    return np.array(points, float), np.array(faces)


def folded(count, outline, turn=0.0):
    """An outline that comes back `count` times around the wheel. Drawn as (outwards, along the edge)."""

    def field(p):
        r, a = np.hypot(p[:, 1], p[:, 2]), np.arctan2(p[:, 2], p[:, 1]) + turn
        step = 2 * np.pi / count
        a = (a + step / 2) % step - step / 2
        return distance_to(outline, np.column_stack([r * np.cos(a), r * np.sin(a)]))

    return field


def wheel(mesh, part, style, radius, width, detail):
    """A wheel around the origin whose outside faces +x."""
    segments = (44, 22, 14)[detail]
    rim_radius = style["rim"]
    shape = turned(tyre_profile(radius, width, rim_radius, detail), segments, 32)
    points, normals, faces = shape
    middle = points * (0, 1, 1)
    away = unit(middle) * (radius - 0.03) - middle
    tri = points[faces]
    flat = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    ring = unit(tri.mean(axis=1) * (0, 1, 1)) * (radius + rim_radius) / 2
    if np.einsum("ij,ij->", flat, tri.mean(axis=1) - ring) < 0:
        faces, normals = faces[:, ::-1], -normals if np.einsum("ij,ij->", normals, points - unit(middle) * (radius + rim_radius) / 2) < 0 else normals
    # u runs along the tread and v from the middle of the tread down the sidewall, both in metres.
    turn = np.arctan2(points[:, 2], points[:, 1]) * radius
    uv = np.column_stack([turn, np.where(np.hypot(points[:, 1], points[:, 2]) > radius - 0.009, points[:, 0], 1 + np.hypot(points[:, 1], points[:, 2]))])
    mesh.add(part, points, normals, faces, "tyre", uv=uv)

    w = width / 2
    knots = np.array(style["face"], float)
    from surface import Curve
    curve = Curve([(r * rim_radius, x * w) for r, x in knots], 0.006)
    if detail == 2:
        p, f = disc_grid(rim_radius, 2, 12, curve)
        mesh.add(part, *facing(shaded(p, f, 60), (1, 0, 0)), style["slot"])
        p, f = disc_grid(rim_radius, 1, 10, lambda r: -w * 0.8 + r * 0)
        mesh.add(part, *facing(shaded(p, f, 60), (-1, 0, 0)), "under")
        return
    surface = lambda p: p[:, 0] - curve(np.hypot(p[:, 1], p[:, 2]))
    size = (0.011, 0.026)[detail]
    p, f = disc_grid(rim_radius, int(rim_radius / size), int(2 * np.pi * rim_radius / size), curve)
    p, _, f = facing((p, p * 0 + (1, 0, 0), f), (1, 0, 0))
    skin = Skin(surface, None, None, size, ready=(p, f))
    holes = [folded(count, rounded(outline, soft), at) for count, outline, soft, at in style["holes"]]
    for hole in holes:
        skin.cut(hole)
    centres = skin.centres()
    solid = np.all([hole(centres) > 0 for hole in holes], axis=0)
    q, g, m = pick(skin.points, skin.faces[solid], skin.normals())
    mesh.add(part, q, m, g, style["slot"])
    rim(mesh, part, q, m, g, style["slot"], style.get("depth", 0.02) if detail == 0 else 0.012, 0.0012 if detail == 0 else 0)
    # The barrel, the brake and the back.
    lip = curve(np.array([rim_radius]))[0]
    barrel = turned([(lip - 0.004, rim_radius - 0.002), (lip - 0.03, rim_radius - 0.014), (-w * 0.85, rim_radius - 0.016)], segments // 2, 50)
    points, normals, faces = barrel
    tri = points[faces]
    if np.einsum("ij,ij->", np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), tri.mean(axis=1) * (0, 1, 1)) > 0:
        faces, normals = faces[:, ::-1], -normals
    mesh.add(part, points, normals, faces, "steel")
    p, f = disc_grid(rim_radius - 0.01, 1, segments // 2, lambda r: -w * 0.3 + r * 0)
    mesh.add(part, *facing(shaded(p, f), (1, 0, 0)), "under")
    p, f = disc_grid(rim_radius - 0.004, 1, segments // 2, lambda r: -w * 0.84 + r * 0)
    mesh.add(part, *facing(shaded(p, f), (-1, 0, 0)), "under")
    disc = turned([(-w * 0.22, rim_radius * 0.78), (-w * 0.1, rim_radius * 0.78), (-w * 0.1, rim_radius * 0.42), (w * 0.05, rim_radius * 0.4), (w * 0.05, 0)], segments // 2, 30)
    mesh.add(part, *facing(disc, (1, 0, 0)), "disc")
    if detail == 0:
        for i in range(style.get("nuts", 0)):
            a = 2 * np.pi * i / style["nuts"]
            r = style["nut_ring"] * rim_radius
            nut = turned([(0.0, 0.009), (0.012, 0.008), (0.014, 0)], 6, 20)
            mesh.add(part, *placed(facing(nut, (1, 0, 0)), (curve(np.array([r]))[0] - 0.002, r * np.cos(a), r * np.sin(a))), "steel")
        cap = style.get("cap", 0) * rim_radius
        if cap:
            dome = turned([(0.0, cap), (0.005, cap * 0.93), (0.008, cap * 0.6), (0.009, 0)], 20, 60)
            mesh.add(part, *placed(facing(dome, (1, 0, 0)), (curve(np.array([cap]))[0] - 0.001, 0, 0)), style.get("cap_slot", "chrome"))


# --- Inside -------------------------------------------------------------------------------------------------


def seat(width=0.5, height=0.6, lean=20, bench=False, headrests=(0,), size=0.03):
    """A seat whose cushion ends at the origin: the crease between cushion and back, facing -z. The top leans back, to +z."""
    half = width / 2
    back = pitch(lean)
    rise, half_rise = (0.12, 0.07) if bench else (0.18, 0.1)
    up = back @ np.array([0, 1, 0])

    def field(p):
        cushion = soft_box(p, (0, 0.0, -0.25), (half, 0.085, 0.28), 0.06, pitch(6))
        rest = soft_box(p, up * height * 0.5 + (0, 0, 0.03), (half * (0.98 if bench else 0.94), height * 0.54, 0.065), 0.055, back)
        shape = smooth_min(cushion, rest, 0.05)
        if not bench:
            for s in (-1, 1):
                shape = smooth_min(shape, soft_box(p, up * height * 0.42 + (s * half * 0.86, 0, 0.0), (0.045, height * 0.36, 0.085), 0.04, back), 0.05)
                shape = smooth_min(shape, soft_box(p, (s * half * 0.88, 0.05, -0.26), (0.05, 0.07, 0.25), 0.04), 0.05)
        for x in headrests:
            shape = np.minimum(shape, soft_box(p, up * (height + rise) + (x, 0, 0 if bench else -0.085), (0.125, half_rise, 0.05), 0.045, back))
        return shape

    return blob(field, (-half - 0.1, -0.15, -0.6), (half + 0.1, height + 0.4, 0.45), size)


def steering_wheel(mesh, part, centre, tilt, radius=0.185, detail=0):
    turn = pitch(-tilt)
    count = (32, 14)[detail]
    a = np.linspace(0, 2 * np.pi, count, endpoint=False)
    ring = np.column_stack([np.cos(a) * radius, np.sin(a) * radius, np.zeros(count)])
    add = lambda shape, slot: mesh.add(part, *placed(shape, centre, turn), slot)
    add(tube(ring, 0.0145, (8, 5)[detail], closed=True), "rubber")
    add(blob(lambda p: soft_box(p, (0, -0.005, -0.005), (0.075, 0.06, 0.028), 0.025), (-0.12, -0.1, -0.07), (0.12, 0.1, 0.06), (0.014, 0.03)[detail]), "dash")
    for angle in (0, 180, 270):
        c, s = np.cos(np.radians(angle)), np.sin(np.radians(angle))
        add(tube([(c * 0.05, s * 0.05, -0.008), (c * radius, s * radius, 0)], [0.016, 0.011], 6), "dash")
    if detail == 0:
        mesh.add("body", *placed(tube([(0, 0, -0.03), (0, 0, -0.35)], 0.03, 8), centre, turn), "dash")
        for s in (-1, 1):
            mesh.add("body", *placed(tube([(s * 0.02, 0.0, -0.05), (s * 0.17, 0.02, -0.045)], [0.009, 0.006], 6), centre, turn), "dash")


def dashboard(mesh, spec, detail):
    """The dash across the car, the dials in front of the driver, the middle console and the floor."""
    half, front, y = spec["half"], spec["front"], spec["y"]
    depth = spec.get("depth", 0.42)
    # (z, y), from the windscreen over the top and down to the knees.
    outline = [(front, y), (front + depth * 0.62, y + 0.015), (front + depth * 0.9, y - 0.015), (front + depth, y - 0.07), (front + depth * 0.93, y - 0.2), (front + depth * 0.7, y - 0.3), (front + depth * 0.2, y - 0.34), (front, y - 0.34)]
    mesh.add("body", *extruded(outline, half, 0, 45), "dash")
    seat_x = spec["driver_x"]
    z = front + depth * 0.86
    hood = extruded([(z - 0.2, y), (z - 0.16, y + 0.065), (z - 0.05, y + 0.078), (z + 0.01, y + 0.06), (z - 0.01, y)], 0.17, 0.03, 50)
    mesh.add("body", *placed(hood, (seat_x, 0, 0)), "dash")
    if detail == 0:
        face = box((seat_x, y - 0.005, z + 0.018), (0.28, 0.085, 0.012), 0.004, pitch(-15))
        mesh.add("body", *face, "gauge")
        for x in (-0.07, 0.07):
            ring = turned([(0, 0.036), (0.004, 0.037), (0.004, 0.039), (0, 0.04)], 18, 60, "z", (0, 0, 0))
            mesh.add("body", *placed(facing(ring, (0, 0, 1)), (seat_x + x, y - 0.003, z + 0.026), pitch(-15)), "clear", "dash")
        for x in (-half * 0.88, -0.09, 0.09, half * 0.88):
            mesh.add("body", *box((x, y - 0.045, front + depth * 0.965), (0.12, 0.05, 0.02), 0.005, pitch(-25)), "rubber")
        mesh.add("body", *box((0, y - 0.13, front + depth * 0.98), (0.19, 0.055, 0.02), 0.004, pitch(12)), "gauge", "dash")
        for x in (-0.06, 0, 0.06):
            mesh.add("body", *turned([(0, 0.0), (0, 0.018), (-0.02, 0.02)], 10, 40, "z", (x, y - 0.205, front + depth * 0.97)), "trim")
    low = spec["floor"]
    console = extruded([(front + 0.2, low), (front + 0.25, y - 0.3), (front + depth + 0.05, y - 0.36), (front + depth + 0.3, low + 0.2), (spec["seat_z"], low + 0.2), (spec["seat_z"], low)], 0.09, 0.02, 40)
    mesh.add("body", *console, "dash")
    lever = front + depth + 0.2
    mesh.add("body", *tube([(0, low + 0.2, lever), (0, low + 0.36, lever + 0.03)], [0.022, 0.009], 6), "rubber")
    mesh.add("body", *turned([(-0.02, 0.0), (-0.015, 0.018), (0.01, 0.024), (0.03, 0.016), (0.034, 0)], 8, 80, "y", (0, low + 0.375, lever + 0.032)), "dash")
    # A tub that stops the eye below the windows.
    rear = spec["rear"]
    x, top = spec["tub"], spec["tub_top"]
    corners = np.array([(sx * x, h, d) for sx in (-1, 1) for h in (low, top) for d in (front - 0.02, rear)], float)
    faces = np.array([(0, 1, 5), (0, 5, 4), (0, 2, 3), (0, 3, 1), (4, 5, 7), (4, 7, 6), (0, 4, 6), (0, 6, 2), (1, 3, 7), (1, 7, 5)])
    tri = corners[faces]
    inward = np.array([0, (low + top) / 2 + 0.2, (front + rear) / 2]) - tri.mean(axis=1)
    wrong = np.einsum("ij,ij->i", np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), inward) < 0
    faces[wrong] = faces[wrong][:, ::-1]
    mesh.add("body", *shaded(corners, faces, 10), "dash")


# --- Small things outside -----------------------------------------------------------------------------------


def mirror(mesh, shape, z, y, size=(0.2, 0.135, 0.1), slot="paint", out=0.09, detail=0, arm=None):
    """A door mirror whose housing stands `out` from the door."""
    at, _ = shape.on_side(z, y)
    centre = at + (out + size[0] / 2 - 0.02, 0.035, 0.0)
    w, h, d = size
    fine = (0.012, 0.03)[detail]

    def field(p):
        q = p - centre
        # Rounder towards the front and cut off flat at the back.
        shell = soft_box(p, centre, (w / 2, h / 2, d / 2), min(w, h) * 0.32)
        nose = np.sqrt((q[:, 0] / (w * 0.56)) ** 2 + (q[:, 1] / (h * 0.6)) ** 2 + ((q[:, 2] - d * 0.4) / (d * 0.95)) ** 2 + 1e-9) - 1
        return smooth_max(shell, nose * min(w, h) * 0.5, 0.02)

    twice(mesh, "door-front-*", blob(field, centre - np.array([w, h, d]), centre + np.array([w, h, d]), fine), slot)
    glass = extruded(rounded([(-w * 0.41, -h * 0.38), (w * 0.41, -h * 0.38), (w * 0.41, h * 0.38), (-w * 0.41, h * 0.38)], h * 0.2), 0.004, 0, 20)
    turned_glass = placed(glass, (0, 0, 0), np.array([[0, 0, 1], [0, 1, 0], [-1, 0, 0]]))
    twice(mesh, "door-front-*", placed(turned_glass, centre + (0, 0, d / 2 + 0.001)), "badge" if detail else "chrome")
    for dy in arm or (0,):
        root = at + (-0.01, dy - 0.015, -0.01)
        twice(mesh, "door-front-*", tube([root, centre + (-w * 0.3, dy * 0.8, 0)], [0.026, 0.018] if not arm else 0.011, (8, 5)[detail]), "trim")
        if not arm:
            twice(mesh, "door-front-*", box(at + (0.0, -0.01, -0.005), (0.03, 0.085, 0.11), 0.012), "trim")


def handle(mesh, part, shape, z, y, slot="trim", length=0.17, both_sides=True):
    """A pull handle over a shallow dish."""
    spots = [shape.on_side(z + d * length / 2, y) for d in (-1, 0, 1)]
    normal = unit(spots[1][1])
    path = [spots[0][0] + normal * 0.004, spots[0][0] * 0.8 + spots[1][0] * 0.2 + normal * 0.024, spots[1][0] + normal * 0.029, spots[2][0] * 0.8 + spots[1][0] * 0.2 + normal * 0.024, spots[2][0] + normal * 0.004]
    bar = tube(path, [0.009, 0.0115, 0.0125, 0.0115, 0.009], 8)
    dish_path = [shape.on_side(z + d * length * 0.36, y) for d in np.linspace(-1, 1, 7)]
    dish = strip([p for p, _ in dish_path], [n for _, n in dish_path], 0.045, 0.0012, 0.001)
    lock = turned([(0, 0.0), (0, 0.011), (-0.006, 0.013)], 12, 40, "x", spots[2][0] + normal * 0.004 + (0, 0, 0.03))
    for shape_, kind in ((bar, slot), (dish, "rubber"), (facing(lock, (1, 0, 0)), "chrome")):
        if both_sides:
            twice(mesh, part, shape_, kind)
        else:
            mesh.add(part, *shape_, kind)


def wiper(mesh, shape, pivot, tip, blade, front=True, detail=0):
    """An arm from its pivot to the middle of a blade that lies on the glass. Points are (x, y) on the end view."""
    on = lambda x, y, lift: shape.on_end(x, y, front)[0] + shape.on_end(x, y, front)[1] * lift
    a, b = np.array(pivot, float), np.array(tip, float)
    arm = [on(*a, 0.004), on(*(a * 0.85 + b * 0.15), 0.026), on(*(a * 0.4 + b * 0.6), 0.03), on(*b, 0.022)]
    mesh.add("body" if front else "boot", *tube(arm, [0.011, 0.009, 0.006, 0.005], (6, 4)[detail]), "trim")
    c, d = np.array(blade[0], float), np.array(blade[1], float)
    path = [on(*(c + (d - c) * t), 0.012) for t in np.linspace(0, 1, 9)]
    mesh.add("body" if front else "boot", *tube(path, 0.006, (5, 4)[detail]), "rubber")


def badge(mesh, part, at, normal, size, kind="pip"):
    """The invented makers' marks: a disc in a ring, a crown of three bars, and a bar in a square frame."""
    normal = unit(np.asarray(normal, float))
    side = unit(np.cross((0, 1, 0), normal))
    up = np.cross(normal, side)
    turn = np.column_stack([side, up, normal])
    add = lambda shape: mesh.add(part, *placed(shape, at, turn), "chrome")
    if kind == "pip":
        ring = turned([(0, size), (0.004, size * 0.97), (0.004, size * 0.84), (0, size * 0.8)], 28, 40, "z")
        add(facing(ring, (0, 0, 1)))
        add(facing(turned([(0.006, 0.0), (0.005, size * 0.3), (0, size * 0.36)], 20, 40, "z"), (0, 0, 1)))
    elif kind == "bars":
        for x, h in ((-0.6, 0.75), (0, 1.1), (0.6, 0.75)):
            add(box((x * size, (h - 1) * size * 0.4, 0.002), (size * 0.34, size * 1.5 * h, 0.007), 0.002))
        add(box((0, -size * 0.85, 0.002), (size * 1.7, size * 0.22, 0.007), 0.002))
    else:
        for y in (-0.75, 0, 0.75):
            add(box((0, y * size, 0.002), (size * (1.1 if y == 0 else 2.0), size * 0.26, 0.007), 0.002))
        for x in (-0.87, 0.87):
            add(box((x * size, 0, 0.002), (size * 0.26, size * 1.76, 0.007), 0.002))
