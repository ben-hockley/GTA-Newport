"""The motorbike. Nothing on it is cut out of a skin, as cars are: it is put together from bars, blocks and soft shapes."""

import numpy as np

from fittings import facing
from parts import blob, box, pitch, placed, quads, shaded, soft_box, tube, turned
from surface import smooth_min

RADIUS = 0.31
SPEC = {"length": 2.1, "wheelbase": 1.42, "wheel_radius": RADIUS, "track": 0.0, "clearance": 0.16, "height": 1.12}
FRONT, REAR = -0.71, 0.71


def arch(mesh, part, centre, radius, start, stop, half, slot, detail):
    """A mudguard: a bent sheet, a little lower at its edges."""
    count = (16, 9, 5)[detail]
    turn = np.radians(np.linspace(start, stop, count))
    across = [(-1, 0.03), (-0.72, 0.004), (0, 0.0), (0.72, 0.004), (1, 0.03)] if detail < 2 else [(-1, 0.012), (1, 0.012)]
    points = np.array([(x * half, centre[1] + (radius - down) * np.sin(a), centre[0] - (radius - down) * np.cos(a)) for a in turn for x, down in across])
    faces = np.array(quads((count, len(across))))
    middle = np.array([0, centre[1], centre[0]])
    tri = points[faces]
    out = np.einsum("ij,ij->i", np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), tri.mean(axis=1) - middle)
    faces = np.where((out < 0)[:, None], faces[:, ::-1], faces)
    mesh.add(part, *shaded(points, faces, 50), slot)
    # Seen from below too.
    inner = points - 0.004 * (points - middle) / radius
    mesh.add(part, *shaded(inner, faces[:, ::-1], 50), "trim")


def bike_wheel(mesh, detail):
    """Round tyre, cast spokes and a disc on each side. The same from the left and the right."""
    radius, half = RADIUS, 0.068
    segments, bends = (40, 22, 12)[detail], (9, 6, 4)[detail]
    rim = 0.222
    bow = np.linspace(-1, 1, bends)
    crown = [(b * half, rim + 0.012 + (radius - rim - 0.012) * np.sqrt(max(0.0, 1 - abs(b) ** 2.6))) for b in bow]
    points, normals, faces = turned([(-half * 0.72, rim - 0.006), *crown, (half * 0.72, rim - 0.006)], segments, 50)
    away = np.hypot(points[:, 1], points[:, 2])
    tri = points[faces]
    ring = tri.mean(axis=1) * (0, 1, 1)
    ring *= (0.255 / np.linalg.norm(ring, axis=1))[:, None]
    if np.einsum("ij,ij->", np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), tri.mean(axis=1) - ring) < 0:
        faces, normals = faces[:, ::-1], -normals
    around = np.arctan2(points[:, 2], points[:, 1]) * radius
    mesh.add("wheel", points, normals, faces, "tyre", uv=np.column_stack([around, np.where(away > radius - 0.02, points[:, 0], 1 + away)]))

    edge = turned([(-0.05, rim), (-0.05, rim - 0.022), (-0.02, rim - 0.034), (0.02, rim - 0.034), (0.05, rim - 0.022), (0.05, rim)], segments, 30)
    points, normals, faces = edge
    tri = points[faces]
    if np.einsum("ij,ij->", np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), tri.mean(axis=1) * (0, 1, 1)) > 0:
        faces, normals = faces[:, ::-1], -normals
    mesh.add("wheel", points, normals, faces, "black")
    mesh.add("wheel", *turned([(-0.075, 0), (-0.075, 0.03), (-0.05, 0.048), (0.05, 0.048), (0.075, 0.03), (0.075, 0)][::-1], (14, 8, 6)[detail], 40), "steel")
    for i in range(5):
        for off in (-0.13, 0.13):
            a, b = 2 * np.pi * i / 5 + off * 0.9, 2 * np.pi * i / 5 + off * 2
            inner, outer = np.array([0, 0.04 * np.cos(a), 0.04 * np.sin(a)]), np.array([0, (rim - 0.028) * np.cos(b), (rim - 0.028) * np.sin(b)])
            if detail < 2:
                mesh.add("wheel", *tube([inner, outer], [0.017, 0.011], (6, 4)[detail]), "black")
    if detail == 2:
        for sign in (-1, 1):
            mesh.add("wheel", *turned([(sign * 0.012, 0.0), (sign * 0.012, rim * 0.62)][::-sign], 8, 30), "disc")
        return
    for sign in (-1, 1):
        x = sign * 0.062
        ring = [(x - 0.0025, 0.075), (x - 0.0025, 0.15), (x + 0.0025, 0.15), (x + 0.0025, 0.075), (x - 0.0025, 0.075)]
        points, normals, faces = turned(ring, segments, 30)
        tri = points[faces]
        middle = tri.mean(axis=1)
        core = middle * (0, 1, 1)
        core = core / np.linalg.norm(core, axis=1)[:, None] * 0.1125 + (x, 0, 0)
        if np.einsum("ij,ij->", np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), middle - core) < 0:
            faces, normals = faces[:, ::-1], -normals
        mesh.add("wheel", points, normals, faces, "disc")


def motorbike(mesh, detail):
    """Ebbw Kestrel: a roadster of 600 cc with twin cylinders and everything on show."""
    fine = (0.0085, 0.02, 0.05)[detail]
    round_ = lambda n: (n, max(5, n // 2 + 1), 4)[detail]
    add = lambda shape, slot, lamp="none": mesh.add("body", *shape, slot, lamp)
    # Whatever turns with the handlebars. Further away it is part of the body.
    front = "steer" if detail < 2 else "body"
    turns = lambda shape, slot, lamp="none": mesh.add(front, *shape, slot, lamp)

    # Tank, seat, side panels and tail.
    def tank(p):
        wide = soft_box(p, (0, 0.885, -0.13), (0.15, 0.105, 0.2), 0.085, pitch(6))
        narrow = soft_box(p, (0, 0.85, 0.08), (0.1, 0.075, 0.13), 0.06, pitch(-4))
        knees = np.minimum(soft_box(p, (0.2, 0.84, 0.03), (0.055, 0.09, 0.16), 0.05), soft_box(p, (-0.2, 0.84, 0.03), (0.055, 0.09, 0.16), 0.05))
        shape = smooth_min(wide, narrow, 0.08)
        return -smooth_min(-shape, knees, 0.05)
    add(blob(tank, (-0.22, 0.7, -0.42), (0.22, 1.05, 0.28), fine), "paint")
    add(blob(lambda p: smooth_min(soft_box(p, (0, 0.83, 0.3), (0.12, 0.045, 0.17), 0.04, pitch(-5)), soft_box(p, (0, 0.862, 0.58), (0.105, 0.045, 0.17), 0.04, pitch(-4)), 0.05), (-0.18, 0.74, 0.08), (0.18, 0.96, 0.8), fine), "dash")
    add(blob(lambda p: soft_box(p, (0, 0.845, 0.8), (0.085, 0.042, 0.13), 0.04, pitch(-10)), (-0.13, 0.75, 0.62), (0.13, 0.95, 0.97), fine), "paint")
    for sign in (-1, 1):
        add(blob(lambda p, s=sign: soft_box(p, (s * 0.115, 0.69, 0.3), (0.022, 0.085, 0.13), 0.02, pitch(-12)), (sign * 0.115 - 0.05, 0.54, 0.1), (sign * 0.115 + 0.05, 0.84, 0.5), fine), "paint")

    # Frame, swinging arm and springs.
    bar = lambda path, thick, slot="trim", n=8: add(tube(path, thick, round_(n)), slot)
    for sign in (-1, 1):
        s = sign
        bar([(s * 0.03, 0.88, -0.4), (s * 0.13, 0.76, -0.2), (s * 0.15, 0.64, 0.08), (s * 0.13, 0.42, 0.2)], 0.024)
        bar([(s * 0.03, 0.82, -0.41), (s * 0.12, 0.55, -0.3), (s * 0.12, 0.26, -0.18), (s * 0.12, 0.24, 0.12), (s * 0.13, 0.42, 0.2)], 0.018)
        bar([(s * 0.13, 0.655, 0.08), (s * 0.072, 0.7, 0.18), (s * 0.072, 0.77, 0.4), (s * 0.07, 0.8, 0.82)], 0.016)
        bar([(s * 0.12, 0.44, 0.2), (s * 0.115, 0.36, 0.48), (s * 0.105, RADIUS, REAR)], 0.026, "steel")
        bar([(s * 0.14, 0.38, 0.56), (s * 0.13, 0.76, 0.46)], 0.014, "chrome")
        if detail < 2:
            for k in np.linspace(0.18, 0.78, 8 if detail == 0 else 4):
                at = np.array([s * 0.14, 0.38, 0.56]) * (1 - k) + np.array([s * 0.13, 0.76, 0.46]) * k
                add(placed(turned([(-0.007, 0.018), (0, 0.031), (0.007, 0.018)], (12, 7)[detail], 60, "y"), at, pitch(-15)), "strip-red")
        # Pegs for the feet.
        bar([(s * 0.13, 0.36, 0.2), (s * 0.26, 0.355, 0.2)], 0.013, "rubber", 6)

    # The engine: case, two barrels with fins, head and covers.
    add(blob(lambda p: smooth_min(soft_box(p, (0, 0.38, 0.02), (0.15, 0.115, 0.2), 0.05), soft_box(p, (0, 0.43, 0.13), (0.14, 0.11, 0.1), 0.05), 0.05), (-0.2, 0.22, -0.24), (0.2, 0.6, 0.3), fine * 1.3), "steel")
    tilt = pitch(-14)
    up = tilt @ np.array([0, 1, 0])
    base = np.array([0, 0.48, -0.08])
    add(box(base + up * 0.12, (0.27, 0.24, 0.15), 0.01, tilt), "trim")
    for k in np.linspace(0.035, 0.2, (9, 5, 0)[detail]):
        add(box(base + up * k, (0.32, 0.0075, 0.2), 0.0, tilt), "alloy")
    add(box(base + up * 0.255, (0.3, 0.07, 0.17), 0.025, tilt), "steel")
    for sign, at, size in ((1, (0.15, 0.38, 0.05), 0.105), (-1, (-0.15, 0.38, 0.05), 0.095), (1, (0.15, 0.4, -0.1), 0.06), (-1, (-0.15, 0.42, 0.16), 0.055)):
        cover = turned([(0.0, size), (0.022, size * 0.96), (0.034, size * 0.78), (0.036, 0)], round_(24), 40)
        add(placed(cover, at, flip=sign < 0), "alloy")
    add(box((0, 0.6, -0.345), (0.3, 0.27, 0.035), 0.008, pitch(-8)), "trim")

    # Exhausts, which meet under the engine and leave on the right.
    for x in (-0.075, 0.075):
        bar([(x, 0.64, -0.2), (x, 0.62, -0.29), (x, 0.53, -0.335), (x, 0.36, -0.31), (x * 1.1, 0.22, -0.2), (x + 0.03, 0.19, 0.0), (0.14, 0.22, 0.24)], 0.021, "chrome", 10)
    bar([(0.14, 0.22, 0.22), (0.18, 0.27, 0.36), (0.2, 0.32, 0.46)], 0.024, "chrome", 10)
    add(tube([(0.2, 0.31, 0.44), (0.203, 0.335, 0.5), (0.215, 0.43, 0.9), (0.217, 0.445, 0.95)], [0.027, 0.047, 0.05, 0.035], round_(14)), "steel")

    # The back: mudguard, number plate and lamps.
    arch(mesh, "body", (REAR, RADIUS), 0.352, 70, 158, 0.075, "trim", detail)
    add(box((0, 0.715, 0.935), (0.05, 0.22, 0.03), 0.006, pitch(-20)), "trim")
    add(box((0, 0.845, 0.935), (0.13, 0.05, 0.03), 0.012, pitch(-10)), "red", "tail")
    add(box((0, 0.845, 0.952), (0.075, 0.034, 0.012), 0.004, pitch(-10)), "red", "brake")
    for sign, lamp in ((1, "right"), (-1, "left")):
        bar([(sign * 0.05, 0.77, 0.9), (sign * 0.15, 0.77, 0.91)], 0.007, "trim", 5)
        add(blob(lambda p, s=sign: soft_box(p, (s * 0.165, 0.77, 0.91), (0.03, 0.02, 0.028), 0.018), (sign * 0.165 - 0.05, 0.73, 0.86), (sign * 0.165 + 0.05, 0.81, 0.96), fine * 1.3), "amber", lamp)
    # The stand, folded away.
    bar([(-0.13, 0.24, 0.1), (-0.16, 0.2, 0.36)], 0.012, "steel", 6)
    # The chain, inside its guard.
    add(box((-0.115, 0.415, 0.44), (0.014, 0.045, 0.5), 0.006, pitch(-13)), "trim")

    # The front: fork, lamps, bars, mirrors and mudguard.
    for sign in (-1, 1):
        s = sign
        turns(tube([(s * 0.098, 1.0, -0.375), (s * 0.098, 0.62, -0.555)], 0.0195, round_(12)), "chrome")
        turns(tube([(s * 0.098, 0.64, -0.545), (s * 0.098, RADIUS - 0.015, FRONT)], 0.029, round_(12)), "steel")
        turns(tube([(s * 0.37, 1.06, -0.185), (s * 0.27, 1.063, -0.215), (s * 0.18, 1.055, -0.29), (s * 0.09, 1.024, -0.372), (0, 1.018, -0.388)], 0.011, round_(8)), "trim")
        turns(tube([(s * 0.385, 1.058, -0.18), (s * 0.255, 1.063, -0.22)], 0.0175, round_(10)), "rubber")
        turns(tube([(s * 0.37, 1.06, -0.235), (s * 0.29, 1.06, -0.27), (s * 0.24, 1.06, -0.245)], 0.006, round_(6)), "steel")
        turns(tube([(s * 0.235, 1.06, -0.24), (s * 0.27, 1.14, -0.28), (s * 0.33, 1.18, -0.265)], 0.006, round_(6)), "trim")
        glass = blob(lambda p, s=s: soft_box(p, (s * 0.36, 1.19, -0.255), (0.062, 0.04, 0.014), 0.013), (s * 0.36 - 0.08, 1.13, -0.29), (s * 0.36 + 0.08, 1.25, -0.22), fine * 1.2)
        turns(glass, "trim")
        turns(box((s * 0.36, 1.19, -0.2405), (0.105, 0.062, 0.002)), "reflector")
        turns(tube([(s * 0.1, 0.83, -0.46), (s * 0.18, 0.83, -0.47)], 0.007, round_(6)), "trim")
        turns(blob(lambda p, s=s: soft_box(p, (s * 0.195, 0.83, -0.47), (0.03, 0.02, 0.028), 0.018), (s * 0.195 - 0.05, 0.79, -0.52), (s * 0.195 + 0.05, 0.87, -0.42), fine * 1.3), "amber", "right" if s > 0 else "left")
        if detail < 2:
            turns(box((s * 0.075, 0.4, -0.61), (0.035, 0.1, 0.06), 0.012, pitch(-25)), "strip-red")
    for at in ((0, 0.985, -0.382), (0, 0.76, -0.49)):
        turns(box(at, (0.25, 0.032, 0.075), 0.01, pitch(-25)), "trim")
    turns(tube([(-0.115, RADIUS, FRONT), (0.115, RADIUS, FRONT)], 0.013, round_(8)), "steel")
    arch(mesh, front, (FRONT, RADIUS), 0.35, 38, 128, 0.066, "paint", detail)
    # A round lamp in a chrome ring.
    centre = (0, 0.875, -0.54)
    bowl = turned([(0.1, 0.0), (0.095, 0.04), (0.06, 0.075), (0.0, 0.094), (-0.03, 0.097)], round_(28), 50, "z", centre)
    turns(outward(bowl, np.array(centre) + (0, 0, 0.02)), "black")
    ring = turned([(-0.03, 0.098), (-0.045, 0.096), (-0.045, 0.084)], round_(28), 30, "z", centre)
    turns(outward(ring, np.array(centre)), "chrome")
    dish = turned([(-0.04, 0.086), (-0.052, 0.05), (-0.056, 0.0)], round_(24), 60, "z", centre)
    turns(outward(dish, np.array(centre)), "clear", "head")
    # Two dials.
    for x in (-0.055, 0.055):
        pod = turned([(-0.03, 0.0), (-0.03, 0.03), (0.0, 0.043), (0.014, 0.043), (0.014, 0.0)], round_(20), 30, "z")
        turns(outward(placed(pod, (x, 1.07, -0.44), pitch(-38)), (x, 1.07, -0.44)), "trim")
        if detail < 2:
            turns(placed(outward(turned([(0.0155, 0.037), (0.0155, 0.0)], round_(20), 30, "z"), (0, 0, -1)), (x, 1.07, -0.44), pitch(-38)), "gauge", "dash")
    number(mesh)
    bike_wheel(mesh, detail)
    return SPEC


def number(mesh):
    """Motorbikes only have a number at the back."""
    place, lean = (0, 0.62, 0.985), pitch(-16)
    mesh.add("body", *placed(box((0, 0, 0), (0.312, 0.092, 0.01), 0.003), place, lean), "trim")
    points = np.array([(-0.15, -0.04, 0.0065), (0.15, -0.04, 0.0065), (0.15, 0.04, 0.0065), (-0.15, 0.04, 0.0065)])
    sheet = placed((points, np.tile((0.0, 0.0, 1.0), (4, 1)), np.array([(0, 1, 2), (0, 2, 3)])), place, lean)
    mesh.add("body", *facing(sheet, sheet[1][0]), "plate-rear", uv=np.array([(1, 0), (0, 0), (0, 1), (1, 1)], float))


def outward(shape, middle):
    points, normals, faces = shape
    tri = points[faces]
    if np.einsum("ij,ij->", np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), tri.mean(axis=1) - np.array(middle)) < 0:
        return points, -normals, faces[:, ::-1]
    return points, normals, faces
