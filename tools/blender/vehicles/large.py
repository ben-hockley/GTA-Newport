"""Buses and lorries, drawn like the cars in `cars.py`: a box with curved ends, and panels cut out of it.

They have no bonnet and no cabin on top, so `top` is the roof. A bus is one such box, whose sides differ: the driver's
door is on the right, and passengers get on at the left. Of a lorry only the cab is; `cab` draws it, and what is behind
it is made of blocks.
"""

import numpy as np

from body import Panel, Shape, cut_body
from fittings import badge, facing, grille, headlamp, lettering, on_flank, on_nose, on_plane, on_tail, plate, seat, steering_wheel, strip, twice, wheel, wiper
from parts import blob, box, extruded, placed, quads, soft_box, tube
from surface import both, either, end, grown, side

on_right = lambda p: 0.3 - p[:, 0]
on_left = lambda p: 0.3 + p[:, 0]
band = lambda low, high: (lambda p: np.maximum(low - p[:, 1], p[:, 1] - high))


def grid(spec, detail):
    """As for cars, but coarser: the panels are nearly flat, and there are ten times as many of them."""
    x, z = spec["half_width"] + 0.1, spec["length"] / 2 + 0.15
    return ((-x, 0.08, -z), (x, spec["height"] + 0.12, z)), (0.042, 0.065, 0.11)[min(detail, 2)]


def row(stops, low, high, gap=0.05):
    """Windows side by side between these places along the bus."""
    return [side([(a + gap / 2, low), (b - gap / 2, low), (b - gap / 2, high), (a + gap / 2, high)], 0.05) for a, b in zip(stops, stops[1:])]


# Where the green skirt of a bus ends.
WAIST = 0.86

LORRY_WHEEL = {
    "rim": 0.292, "slot": "cap", "face": [(0, 0.3), (0.3, 0.32), (0.42, 0.36), (0.5, 0.2), (0.72, 0.16), (0.86, 0.3), (0.93, 0.9), (1.0, 0.92)],
    "holes": [(8, [(0.196 + 0.024 * np.cos(a), 0.024 * np.sin(a)) for a in np.linspace(0, 6.283, 10, endpoint=False)], 0.004, 0.0)], "depth": 0.02, "cap": 0.24, "cap_slot": "steel", "nuts": 10, "nut_ring": 0.42,
}

BUS = {
    "length": 10.8, "half_width": 1.25, "clearance": 0.27, "wheelbase": 5.6, "wheel_radius": 0.48, "track": 1.07,
    "arch": (0.575, 0.575), "flare": 0.006, "flare_width": 0.05,
    "half": [(-5.5, 1.17), (-5.1, 1.215), (-4.4, 1.25), (4.6, 1.25), (5.5, 1.22)],
    "section": [(0.25, 0.985), (0.5, 1.0), (1.1, 1.0), (2.3, 0.972), (3.0, 0.94)],
    "top": [(-5.6, 2.83), (-5.1, 2.95), (-4.2, 3.0), (4.6, 3.0), (5.6, 2.94)], "crown": 0.05,
    "nose": [(0.2, -5.32), (0.45, -5.395), (0.95, -5.4), (1.2, -5.375), (2.5, -5.19), (3.0, -5.08)], "nose_sweep": (0.26, 2.7),
    "tail": [(0.2, 5.33), (0.5, 5.4), (1.5, 5.385), (2.6, 5.3), (3.0, 5.24)], "tail_sweep": (0.1, 3.5),
    "soft": {"half": 0.3, "top": 0.25, "nose": 0.09, "tail": 0.06, "section": 0.12},
    "radii": {"nose": 0.34, "tail": 0.24, "shoulder": 0.3},
    "height": 3.0,
    "style": {
        "belt": 1.3, "high": 2.4, "screen": (1.2, 2.42), "sign": 2.66, "side_sign": 2.67, "stops": (-3.86, -2.46, -1.06, 0.34, 1.74, 3.14, 4.5), "back_glass": (1.72, 2.42), "back_sign": 2.66,
        "decks": [(0.4, -2.0, 4.6)],
    },
}

DOUBLE_DECKER = {
    **BUS, "length": 10.4, "wheelbase": 5.4, "height": 4.3,
    "half": [(-5.3, 1.17), (-4.9, 1.215), (-4.2, 1.25), (4.4, 1.25), (5.3, 1.22)],
    "section": [(0.25, 0.985), (0.5, 1.0), (1.1, 1.0), (2.3, 0.99), (3.6, 0.965), (4.3, 0.92)],
    "top": [(-5.4, 4.1), (-4.9, 4.24), (-4.0, 4.3), (4.4, 4.3), (5.4, 4.24)],
    "nose": [(0.2, -5.12), (0.45, -5.195), (0.95, -5.2), (1.2, -5.18), (2.3, -5.09), (3.0, -5.03), (3.8, -4.86), (4.3, -4.68)],
    "tail": [(0.2, 5.13), (0.5, 5.2), (1.5, 5.19), (2.6, 5.16), (3.8, 5.05), (4.3, 4.96)],
    "style": {
        "belt": 1.3, "high": 2.12, "screen": (1.2, 2.2), "sign": 2.52, "side_sign": 2.52, "stops": (-3.66, -2.3, -0.94, 0.42, 1.78, 3.1), "back_glass": (1.55, 2.1), "back_sign": 2.6,
        "upper": (2.9, 3.78, (-4.72, -3.55, -2.3, -0.94, 0.42, 1.78, 3.14, 4.4)), "decks": [(0.4, -1.8, 3.0), (2.26, -3.6, 4.4)],
    },
}


def rounded_path(points, steps):
    """A smooth line through points (Catmull-Rom)."""
    p = np.array([points[0], *points, points[-1]], float)
    t = np.linspace(0, 1, steps, endpoint=False)[:, None]
    pieces = [0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3) for a, b, c, d in zip(p, p[1:], p[2:], p[3:])]
    return np.concatenate([*pieces, p[-1:]])


def passenger_seats(mesh, floor, front, rear, detail):
    """Rows of double seats on both sides, simple because they are only seen through the windows."""
    for z in np.arange(front, rear, 0.8):
        for x in (-0.76, 0.76):
            mesh.add("body", *box((x, floor + 0.42, z), (0.86, 0.1, 0.44), 0.03 if detail == 0 else 0), "cloth")
            back = extruded([(z + 0.17, floor + 0.4), (z + 0.32, floor + 1.02), (z + 0.38, floor + 1.02), (z + 0.26, floor + 0.4)], 0.43, 0.015 if detail == 0 else 0)
            mesh.add("body", *placed(back, (x, 0, 0)), "cloth")
            if detail == 0:
                mesh.add("body", *box((x, floor + 0.2, z), (0.06, 0.4, 0.3)), "trim")
                inner = np.sign(x) * 0.36
                mesh.add("body", *tube([(inner, floor + 0.95, z + 0.34), (inner, floor + 1.1, z + 0.35), (x, floor + 1.1, z + 0.36)], 0.014, 5), "strip-yellow")


def coachwork(mesh, detail, spec):
    s = spec["style"]
    shape = Shape(spec)
    nose, rear = -spec["length"] / 2, spec["length"] / 2
    ahead, behind = -nose - 0.75, rear - 0.6
    belt, high = s["belt"], s["high"]
    door_z = (nose + 0.52, s["stops"][0] - 0.06)

    low, top_ = s["screen"]
    screen = end([(0, low), (0.7, low, 0.3), (1.12, low + 0.05, 0.12), (1.075, top_, 0.12), (0, top_ + 0.04)], 0.08, True, beyond=ahead)
    low, top_ = s["back_glass"]
    back_glass = end([(0, low), (0.93, low), (0.9, top_), (0, top_)], 0.08, False, beyond=behind)
    y = s["sign"]
    blind = end([(0, y - 0.15), (0.98, y - 0.15), (0.95, y + 0.14), (0, y + 0.16)], 0.05, True, beyond=ahead)
    head = end([(0.76, 0.56), (0.98, 0.56), (0.98, 1.0), (0.76, 1.0)], 0.1, True, False, ahead)
    tail = end([(1.0, 0.8), (1.15, 0.8), (1.14, 1.52), (1.0, 1.52)], 0.05, False, False, behind)
    engine = end([(0, 0.56), (0.86, 0.56), (0.86, 1.4), (0, 1.4)], 0.05, False, beyond=behind)
    front_bumper = both(end([(0, 0), (1.6, 0), (1.6, 0.5), (0, 0.5)], 0.02, True, beyond=ahead), band(0, 0.5))
    rear_bumper = both(end([(0, 0), (1.6, 0), (1.6, 0.5), (0, 0.5)], 0.02, False, beyond=behind), band(0, 0.5))
    a, b = door_z
    driver_door = both(side([(a, 0.62), (b, 0.62), (b, high + 0.05), (a + 0.05, high + 0.05)], 0.05), on_right)
    driver_glass = both(side([(a + 0.09, belt + 0.1), (b - 0.08, belt + 0.1), (b - 0.08, high - 0.03), (a + 0.12, high - 0.03)], 0.05), on_right)
    entrance = both(side([(a, 0.33), (b, 0.33), (b, high + 0.05), (a + 0.03, high + 0.05)], 0.05), on_left)
    middle = (a + b) / 2
    leaves = [both(side([(z0, 0.42), (z1, 0.42), (z1, high - 0.03), (z0, high - 0.03)], 0.04), on_left) for z0, z1 in ((a + 0.075, middle - 0.03), (middle + 0.03, b - 0.06))]
    windows = row(s["stops"], belt, high)
    if "upper" in s:
        low, top_, stops = s["upper"]
        windows += row(stops, low, top_)
        upper_screen = end([(0, low - 0.04), (1.1, low - 0.02, 0.1), (1.06, top_ + 0.02, 0.12), (0, top_ + 0.04)], 0.08, True, beyond=ahead)
        upper_back = end([(0, low + 0.02), (0.86, low + 0.02), (0.84, top_ - 0.06), (0, top_ - 0.06)], 0.08, False, beyond=behind)
    windows = either(*windows)
    # The paint job: black from the skirt to the roof, with the car's green over the wheels, and gold waves between those.
    crown = s["upper"][1] + 0.07 if "upper" in s else high + 0.13
    dark = side([(nose + 0.4, WAIST), (rear - 0.16, WAIST), (rear - 0.16, crown, 0.4), (nose + (0.62 if "upper" in s else 0.4), crown, 0.5 if "upper" in s else 0.15)], 0.02)
    rings = [lambda p, z=z, r=r: np.hypot(p[:, 2] - z, p[:, 1] - spec["wheel_radius"]) - r - 0.1 for z, r in shape.wheels]
    calm = lambda p: np.abs(p[:, 2]) - spec["wheelbase"] / 2 + 0.4
    waves = [lambda p, up=up, high_=high_, turn=turn, thick=thick: np.maximum(np.abs(p[:, 1] - up - high_ * np.sin(2.3 * p[:, 2] + turn)) - thick * (1.2 + 0.8 * np.sin(1.6 * p[:, 2] + turn)) * np.clip(-calm(p) / 0.8, 0.25, 1), calm(p))
             for up, high_, turn, thick in ((1.01, 0.06, 0.4, 0.052), (1.04, 0.08, 2.6, 0.028))]
    livery = [(ring, "paint") for ring in rings] + [(wave, "gold") for wave in waves]
    if "upper" in s:
        low, top_ = high + 0.13, s["upper"][0] - 0.07
        ribbon = side([(nose + 1.0, low), (rear - 0.75, low), (rear - 0.75, top_), (nose + 1.0, top_)], 0.12)
        # Its last third is darker.
        livery += [(both(ribbon, lambda p: (p[:, 1] - low) * 0.5 + rear - 3.4 - p[:, 2]), "strip-green"), (ribbon, "paint")]
    below = lambda p: WAIST - p[:, 1]
    # Up into the blind if there is hardly room for green below it.
    edge = s["screen"][1] + 0.08
    edge = edge if edge < s["sign"] - 0.2 else s["sign"] - 0.08
    mask = end([(0, 0.4), (1.02, 0.42), (1.13, 0.6), (1.13, edge - 0.04), (1.08, edge), (0, edge + 0.01)], 0.05, True, beyond=ahead)
    skirts = [side([(z0, 0.3), (z1, 0.3), (z1, 0.98), (z0, 0.98)], 0.03) for z0, z1 in s.get("lockers", ((-1.9, -0.65), (-0.6, 0.65), (0.7, 1.95), (3.55, rear - 0.35)))]
    lip = lambda p: p[:, 1] - 0.36
    lining = lambda low: (0.04, "lining", low)
    panes = [("screen", screen, 0.03), ("back", back_glass, 0.03)]
    if "upper" in s:
        panes += [("upper-screen", upper_screen, 0.03), ("upper-back", upper_back, 0.03)]

    panels = []
    for name, line, edge in panes:
        panels += [Panel(f"{name}-glass", grown(line, -edge), "glass", None, 0), Panel(f"{name}-seal", line, "rubber", None, 0.012, 0.0005)]
    panels += [
        Panel("blind", blind, "black", None, 0.012, 0.001),
        Panel("windows", windows, "glass", None, 0, -0.002),
        Panel("dark", both(dark, lambda p: 0.7 - np.abs(p[:, 0]), *[lambda p, line=line: -line(p) for line in (driver_door, entrance)]), "black", None, 0.03, 0.0, slots=livery),
        Panel("leaves", either(*leaves), "glass", None, 0, -0.004),
        Panel("entrance", entrance, "black", 0.004, 0.03, cuts=[lambda p: p[:, 2] - middle]),
        Panel("driver-glass", driver_glass, "glass", None, 0, -0.004),
        Panel("driver-seal", grown(driver_glass, 0.014), "rubber", None, 0.016, 0.0015),
        Panel("driver-door", driver_door, "paint", 0.006, inner=(0.045, "dash", 0), slots=[(below, "black")]),
        Panel("head", head, "clear", 0.003, 0.02, lamp="head", special=headlamp(shape, [(0.87, 0.89, 0.072, "head"), (0.87, 0.74, 0.06, "head"), (0.87, 0.62, 0.038, "turn")], 0.11)),
        Panel("tail", tail, "red", 0.003, 0.02, 0.006, lamp="brake", slots=[(band(1.06, 1.24), "amber"), (band(0.88, 1.06), "clear")],
              lamps=[(both(band(1.06, 1.24), lambda p: -p[:, 0]), "right"), (both(band(1.06, 1.24), lambda p: p[:, 0]), "left"), (band(0.88, 1.06), "reverse"), (band(0.7, 0.88), "tail")]),
        Panel("engine", engine, "paint", 0.005),
        Panel("lockers", either(*skirts), "paint", 0.0035, slots=[(lip, "trim")]),
        Panel("mask", mask, "black", None, 0.012),
        Panel("front-bumper", front_bumper, "paint", 0.0035, slots=[(lip, "trim")]),
        Panel("rear-bumper", rear_bumper, "paint", 0.0035, slots=[(lip, "trim")]),
        Panel("shell", None, "paint", None, 0.03, inner=lining(0.95), slots=[(lip, "trim")]),
    ]
    cut_body(mesh, shape, panels, {"door-front": driver_door}, *grid(spec, detail), detail)

    if detail < 2:
        for floor, front, end_ in s["decks"]:
            mesh.add("body", *box((0, floor - 0.02, (nose + rear) / 2 + (0.1 if floor < 1 else 0.05)), (2.36, 0.05, spec["length"] - 0.7)), "lining")
            passenger_seats(mesh, floor, front, end_, detail)
        # The driver's cab: a raised floor, a wall behind the seat, a dash with a wheel, and a seat.
        cab = (door_z[0] + door_z[1]) / 2
        mesh.add("body", *box((0.66, 0.6, nose + 0.95), (1.06, 0.4, 1.3)), "lining")
        mesh.add("body", *box((0.66, 1.35, s["stops"][0] + 0.02), (1.08, 1.6, 0.03)), "dash")
        mesh.add("body", *extruded([(nose + 0.24, 1.22), (nose + 0.52, 1.36), (nose + 0.7, 1.28), (nose + 0.62, 0.95), (nose + 0.24, 0.4)], 1.08, 0, 45), "dash")
        mesh.add("body", *placed(seat(0.52, 0.66, 14, size=(0.035, 0.06)[detail]), (0.62, 1.12, cab + 0.42)), "cloth")
        mesh.add("body", *box((0.62, 0.92, cab + 0.18), (0.3, 0.26, 0.32)), "trim")
        steering_wheel(mesh, "steer", (0.62, 1.54, nose + 0.92), 40, 0.235, detail=detail)
        for x, z in ((-0.15, nose + 1.0), (-0.15, -1.9), (0.42, -2.3), (-0.4, 0.6), (0.4, 1.2)):
            for floor, *_ in s["decks"][:1]:
                mesh.add("body", *tube([(x, floor, z), (x, high + 0.12, z)], 0.017, (7, 4)[detail]), "strip-yellow")
        wiper(mesh, shape, (0.5, s["screen"][0] - 0.03), (0.42, s["screen"][0] + 0.42), ((0.16, s["screen"][0] + 0.12), (0.62, s["screen"][0] + 0.85)), detail=detail)
        wiper(mesh, shape, (-0.45, s["screen"][0] - 0.03), (-0.48, s["screen"][0] + 0.42), ((-0.75, s["screen"][0] + 0.12), (-0.28, s["screen"][0] + 0.85)), detail=detail)
        # The engine breathes through slats in its cover, and on a double-decker also through the sides behind the windows.
        for y in np.arange(1.02, 1.3, 0.06):
            path, away = zip(*(shape.on_end(x, y, False) for x in np.linspace(-0.6, 0.6, 7)))
            mesh.add("body", *strip(path, away, 0.034, 0.005), "trim")
        if "upper" in s:
            for y in np.arange(1.36, 2.04, 0.075):
                path, away = zip(*(shape.on_side(z, y) for z in np.linspace(s["stops"][-1] + 0.22, rear - 0.55, 5)))
                twice(mesh, "body", strip(path, away, 0.045, 0.012), "trim")
        # The hinge of the engine's cover, and a handle for the driver.
        for x in (-0.6, 0.6):
            at, normal = shape.on_end(x, 1.405, False)
            mesh.add("body", *box(at + (0, 0, 0.008), (0.12, 0.05, 0.02), 0.006), "trim")
        at, normal = shape.on_side(b - 0.09, belt - 0.06)
        mesh.add("door-front-right", *box(at + (0.012, 0, 0), (0.03, 0.035, 0.15), 0.01), "trim")
        at, normal = shape.on_end(0, 0.98)
        badge(mesh, "body", at, normal, 0.07, "bars")
        for x in (-0.55, 0.55):
            for y in (0.44,):
                at, _ = shape.on_end(x, y, False)
                mesh.add("body", *box(at + (0, 0, 0.004), (0.16, 0.05, 0.012), 0.004), "red")
    # Mirrors like ears. On a double-decker they hang from long silver hoops that begin on the roof.
    for sign in (-1, 1):
        size = (0.018, 0.04, 0.09)[min(detail, 2)]
        sides = (8, 5, 3)[min(detail, 2)]
        if "upper" in s:
            at = shape.on_top(0.98, nose + 0.9, 2.0)[0] * (sign, 1, 1)
            head_ = np.array([1.31 * sign, s["sign"] + 0.12, nose + 0.12])
            hoop = [at - (0, 0.02, 0), at + (0.03 * sign, 0.09, -0.05), at + (0.1 * sign, 0.1, -0.2), at + (0.2 * sign, -0.04, -0.42), at + (0.29 * sign, -0.4, -0.58), head_ + (0.01 * sign, 0.5, 0.0), head_ + (0, 0.14, 0)]
            if detail < 3:
                mesh.add("body", *tube(rounded_path(hoop, (5, 3, 1)[detail]), 0.02, sides), "chrome")
        else:
            at = shape.on_side(nose + 0.42, s["screen"][1])[0] * (sign, 1, 1)
            head_ = at + (0.13 * sign, -0.38, -0.3)
            mesh.add("body", *tube([at - (0.03 * sign, 0, 0), at + (0.09 * sign, 0.02, -0.18), head_ + (0, 0.2, 0)], 0.018, sides), "trim")
        mesh.add("body", *blob(lambda p: soft_box(p, head_, (0.105, 0.21, 0.05), 0.04), head_ - (0.2, 0.32, 0.16), head_ + (0.2, 0.32, 0.16), size), "trim")
        mesh.add("body", *box(head_ + (0, 0, 0.049), (0.165, 0.36, 0.006)), "reflector")
    # Where it goes, in Welsh and in English: it differs from bus to bus.
    y = s["sign"]
    lettering(mesh, "body", "route-0", "led", on_nose(shape, 0.11, y), (1.1, 0.19), (8, 2), 0.004, lamp="dash")
    lettering(mesh, "body", "number-0", "led", on_nose(shape, -0.66, y), (0.36, 0.19), (3, 2), 0.004, lamp="dash")
    y = s["back_sign"]
    lettering(mesh, "body", "number-0", "led", on_tail(shape, -0.6, y), (0.44, 0.22), (3, 2), 0.004, lamp="dash")
    lettering(mesh, "body", "newport", "sign-band", on_tail(shape, 0.3, y), (1.0, 0.24), (6, 2))
    for sign in (1, -1):
        lettering(mesh, "body", "newport", "sign-band", on_flank(shape, -1.7 if "upper" in s else 0.4, s["side_sign"], sign), (1.75, 0.35) if "upper" in s else (1.4, 0.24), (6, 3))
        z = s["stops"][0] + 0.75
        if sign < 0:
            lettering(mesh, "body", "route-0", "led", on_flank(shape, z, high - 0.13, sign), (1.1, 0.16), (3, 1), lamp="dash")
    plate(mesh, "body", shape, 0.41, True, 0, detail=detail)
    plate(mesh, "body", shape, 0.66, False, 0, detail=detail)
    wheel(mesh, "wheel", LORRY_WHEEL, spec["wheel_radius"], 0.27, detail)
    return spec


def bus(mesh, detail):
    """Usk Wayfarer: a low-floor single-decker in the green of Newport's buses."""
    return coachwork(mesh, detail, BUS)


def double_decker(mesh, detail):
    """Usk Skylark: a double-decker in the same green."""
    return coachwork(mesh, detail, DOUBLE_DECKER)


# --- Lorries ------------------------------------------------------------------------------------------------

LORRY = {
    "length": 7.8, "half_width": 1.15, "clearance": 0.42, "wheelbase": 4.7, "wheel_radius": 0.46, "track": 0.98,
    "arch": (0.55, 0.55), "flare": 0.02, "flare_width": 0.06,
    "half": [(-4.0, 1.05), (-3.7, 1.11), (-3.2, 1.15), (-1.9, 1.15)],
    "section": [(0.4, 0.985), (0.8, 1.0), (1.5, 1.0), (2.1, 0.965), (2.6, 0.92)],
    "swages": [([(-3.9, 1.44), (-1.8, 1.44)], 0.008, 0.02)],
    "top": [(-4.0, 2.42), (-3.4, 2.56), (-2.8, 2.6), (-1.8, 2.58)], "crown": 0.06,
    "nose": [(0.35, -3.82), (0.6, -3.9), (1.1, -3.9), (1.5, -3.85), (2.3, -3.6), (2.7, -3.45)], "nose_sweep": (0.2, 2.8),
    "tail": [(0.3, -1.95), (2.7, -1.95)], "tail_sweep": (0.02, 4.0),
    "soft": {"half": 0.2, "top": 0.2, "nose": 0.08, "section": 0.1},
    "radii": {"nose": 0.26, "tail": 0.1, "shoulder": 0.2},
    "height": 3.45,
}
TRACTOR = {
    **LORRY, "length": 6.2, "half_width": 1.24, "wheelbase": 3.6, "wheel_radius": 0.5, "track": 1.05, "arch": (0.59, 0.59),
    "half": [(-3.2, 1.13), (-2.9, 1.19), (-2.4, 1.24), (-0.95, 1.24)],
    "section": [(0.4, 0.985), (0.8, 1.0), (1.72, 1.0), (2.35, 0.965), (2.95, 0.92)],
    "swages": [([(-3.1, 1.66), (-0.95, 1.66)], 0.008, 0.02)],
    "top": [(-3.2, 2.9), (-2.6, 3.06), (-1.95, 3.12), (-0.85, 3.1)],
    "nose": [(0.35, -3.02), (0.6, -3.1), (1.3, -3.1), (1.72, -3.06), (2.65, -2.8), (3.2, -2.62)],
    "tail": [(0.3, -1.0), (3.2, -1.0)],
    "height": 3.15, "floor": 1.26,
}


def cab(mesh, detail, spec, belt, high):
    """A tipping cab over the front wheels. `belt` and `high` are the lower and upper edges of its windows."""
    shape = Shape(spec)
    nose, axle, radius = -spec["length"] / 2, -spec["wheelbase"] / 2, spec["arch"][0]
    rear = spec["tail"][0][1]
    ahead = -nose - 0.8
    screen = end([(0, belt - 0.02), (0.6, belt - 0.01, 0.3), (1.0 * spec["half_width"] / 1.15, belt + 0.04, 0.06), (0.93 * spec["half_width"] / 1.15, high + 0.03, 0.1), (0, high + 0.06)], 0.06, True, beyond=ahead)
    start, stop = nose + 0.34, nose + 1.75
    foot = spec["clearance"] + 0.2
    door = side([(start, foot), (axle - radius - 0.1, foot), (axle - radius + 0.04, 0.98, 0.1), (axle - 0.2, spec["wheel_radius"] + radius + 0.09, 0.15), (stop, spec["wheel_radius"] + radius + 0.09), (stop, high + 0.07), (start + 0.42, high + 0.07, 0.12), (start + 0.03, belt)], 0.05)
    glass = side([(start + 0.15, belt + 0.03), (stop - 0.09, belt + 0.03), (stop - 0.09, high - 0.01), (start + 0.48, high - 0.01, 0.08)], 0.05)
    wide = spec["half_width"] / 1.15
    front = end([(0, 0.98), (0.8 * wide, 0.98), (0.84 * wide, belt - 0.16), (0, belt - 0.14)], 0.04, True, beyond=ahead)
    bumper = both(end([(0, 0), (1.6, 0), (1.6, 0.92), (0, 0.92)], 0.02, True, beyond=ahead - 0.3), side([(nose - 0.4, 0), (axle - radius - 0.12, 0), (axle - radius - 0.12, 0.7), (nose + 0.36, 0.92), (nose - 0.4, 0.92)], 0.03))
    head = end([(0.62 * wide, 0.62), (0.98 * wide, 0.64), (0.98 * wide, 0.84), (0.62 * wide, 0.84)], 0.05, True, False, ahead)
    air = end([(0, 0.54), (0.5, 0.54), (0.5, 0.8), (0, 0.8)], 0.04, True, beyond=ahead)
    lip = lambda p: p[:, 1] - 0.5
    rows = tuple(np.arange(1.04, belt - 0.2, 0.075))
    panels = [
        Panel("screen-glass", grown(screen, -0.025), "glass", None, 0),
        Panel("screen-seal", screen, "rubber", None, 0.012, 0.0005),
        Panel("front-glass", grown(glass, -0.008), "glass", None, 0, -0.006),
        Panel("front-seal", grown(glass, 0.006), "rubber", None, 0.016, 0.0015),
        Panel("head", head, "clear", 0.003, 0.015, lamp="head", special=headlamp(shape, [(0.75 * wide, 0.74, 0.07, "head"), (0.9 * wide, 0.745, 0.042, "turn")], 0.12)),
        Panel("grille", front, "trim", 0.003, special=grille(shape, front, rows, 0.02)),
        Panel("air", air, "trim", 0.003, special=grille(shape, air, (0.6, 0.67, 0.74), 0.012)),
        Panel("front-door", door, "paint", 0.0055, inner=(0.05, "dash", 0)),
        Panel("front-bumper", bumper, "paint", 0.004, 0.02, slots=[(lip, "trim")]),
        Panel("shell", None, "paint", None, 0.03, inner=(0.04, "lining", 1.0), slots=[(lip, "trim")]),
    ]
    size = (0.032, 0.055, 0.1)[min(detail, 2)]
    x = spec["half_width"] + 0.1
    bounds = ((-x, 0.2, nose - 0.15), (x, spec["top"][-2][1] + 0.15, rear + 0.15))
    cut_body(mesh, shape, panels, {"door-front": door}, bounds, size, detail)

    floor = spec.get("floor", foot + 0.42)
    if detail < 2:
        # Floor, engine tunnel, dash, seats, and a wall behind them.
        half = spec["half_width"] - 0.08
        mesh.add("body", *box((0, floor, (nose + rear) / 2 + 0.05), (half * 2, 0.05, rear - nose - 0.2)), "rubber")
        mesh.add("body", *box((0, floor + 0.12, (axle + rear) / 2 - 0.1), (0.6, 0.24, rear - axle + 0.5), 0.04), "lining")
        front_z = nose + 0.28
        mesh.add("body", *extruded([(front_z, belt - 0.02), (front_z + 0.38, belt + 0.06), (front_z + 0.52, belt - 0.02), (front_z + 0.44, belt - 0.38), (front_z, belt - 0.6)], half - 0.04, 0, 45), "dash")
        for x in (0.6, -0.6):
            mesh.add("body", *placed(seat(0.52, 0.66, 14, size=(0.035, 0.06)[detail]), (x, floor + 0.36, nose + 1.67)), "cloth")
            mesh.add("body", *box((x, floor + 0.15, nose + 1.45), (0.36, 0.3, 0.4)), "trim")
        steering_wheel(mesh, "steer", (0.6, belt + 0.31, nose + 1.15), 38, 0.23, detail=detail)
        twice(mesh, "door-front-*", box(shape.on_side(stop - 0.14, belt - 0.13)[0] + (0.012, 0, 0), (0.035, 0.04, 0.17), 0.012), "trim")
        for x0 in (0.45, -0.25):
            wiper(mesh, shape, (x0, belt - 0.05), (x0 - 0.12, belt + 0.3), ((x0 + 0.12, belt + 0.06), (x0 - 0.5, belt + 0.42)), detail=detail)
        for y, deep in ((foot - 0.06, 0.05), (foot + 0.24, 0.03)):
            twice(mesh, "body" if y < foot else "door-front-*", box(shape.on_side(nose + 0.62, y)[0] + (-0.01, 0, 0), (deep, 0.05, 0.42), 0.012), "trim")
        at, normal = shape.on_end(0, belt - 0.09)
        badge(mesh, "body", at, normal, 0.06, "frame")
        # Lamps over the screen.
        for x in (-0.75, -0.25, 0.25, 0.75):
            at = shape.on_top(x, nose + 0.62, 1.8)[0]
            mesh.add("body", *box(at + (0, 0.012, 0), (0.12, 0.04, 0.05), 0.012), "amber")
    for sign in (-1, 1):
        at = shape.on_side(start + 0.12, high - 0.05)[0] * (sign, 1, 1)
        low = shape.on_side(start + 0.06, belt + 0.05)[0] * (sign, 1, 1)
        head_ = np.array([at[0] + 0.2 * sign, (at[1] + low[1]) / 2, start - 0.1])
        sides = (6, 4, 3)[min(detail, 2)]
        for corner, y in ((at, 0.23), (low, -0.23)):
            mesh.add("body", *tube([corner - (0.03 * sign, 0, 0), head_ + (0, y, 0)], 0.014, sides), "trim")
        fine = (0.018, 0.04, 0.09)[min(detail, 2)]
        mesh.add("body", *blob(lambda p: soft_box(p, head_, (0.115, 0.27, 0.05), 0.04), head_ - (0.2, 0.4, 0.16), head_ + (0.2, 0.4, 0.16), fine), "trim")
        mesh.add("body", *box(head_ + (0, 0, 0.049), (0.185, 0.46, 0.006)), "reflector")
    plate(mesh, "body", shape, 0.62 if detail > 1 else 0.6, True, 0, detail=detail)
    return shape


def rear_plate(mesh, y, z, x=0.0):
    """On a flat bar across the back."""
    mesh.add("body", *box((x, y, z + 0.004), (0.53, 0.122, 0.012)), "trim")
    corners = np.array([(-0.26, -0.0555), (0.26, -0.0555), (0.26, 0.0555), (-0.26, 0.0555)])
    points = np.column_stack([corners[:, 0] + x, corners[:, 1] + y, np.full(4, z + 0.0115)])
    mesh.add("body", points, np.tile((0.0, 0, 1), (4, 1)), np.array([(0, 1, 2), (0, 2, 3)]), "plate-rear", uv=np.column_stack([0.5 - corners[:, 0] / 0.52, corners[:, 1] / 0.111 + 0.5]))


def chassis(mesh, detail, spec, front, rear, high, axles):
    """Two rails, axles, mudguards, a tank, guards along the sides, and the lamps at the back. `high` is the top of the rails."""
    add = lambda shape, slot, lamp="none": mesh.add("body", *shape, slot, lamp)
    pair = lambda shape, slot, lamp="none": twice(mesh, "body", shape, slot, lamp)
    middle, length = (front + rear) / 2, rear - front
    pair(box((0.42, high - 0.13, middle), (0.08, 0.26, length)), "under")
    width, radius = spec["half_width"], spec["wheel_radius"]
    for z in axles:
        if detail < 2:
            add(tube([(-spec["track"], radius, z), (spec["track"], radius, z)], 0.07, (8, 5)[detail]), "under")
            add(box((0, radius, z), (0.36, 0.36, 0.4), 0.1), "under")
        # A strip of black plastic bent round the wheel.
        turn = np.radians(np.linspace(12, 168, (13, 7, 5)[min(detail, 2)]))
        path = np.column_stack([np.full(len(turn), spec["track"]), radius + np.sin(turn) * (radius + 0.09), z + np.cos(turn) * (radius + 0.09)])
        path[:, 1] = np.minimum(path[:, 1], high + 0.06)
        away = np.column_stack([np.zeros(len(turn)), np.sin(turn), np.cos(turn)])
        pair(strip(path, away, 0.36, 0.02), "trim")
        pair(strip(path[::-1] - away[::-1] * 0.004, -away[::-1], 0.36, 0.004), "trim")
    z = rear - 0.05
    add(box((0, high - 0.2, z), (width * 1.9, 0.16, 0.06), 0.01), "trim")
    for x, slot, lamp, wide in ((0.98, "red", "brake", 0.14), (0.84, "red", "tail", 0.12), (0.72, "amber", "turn", 0.1), (0.61, "clear", "reverse", 0.1)):
        for sign, own in ((1, "right"), (-1, "left")):
            add(box((x * sign * width / 1.15, high - 0.2, z + 0.035), (wide, 0.12, 0.03), 0.008), slot, own if lamp == "turn" else lamp)
    rear_plate(mesh, high - 0.2, z + 0.03)
    # Against running under it.
    add(box((0, 0.55, rear - 0.12), (width * 1.86, 0.11, 0.06), 0.01), "steel")
    if detail < 2:
        pair(box((0.7, 0.55 + (high - 0.6) / 2, rear - 0.12), (0.06, high - 0.6, 0.05)), "under")


def side_guard(mesh, x, z0, z1, detail):
    for y in (0.58, 0.8):
        twice(mesh, "body", box((x, y, (z0 + z1) / 2), (0.03, 0.09, z1 - z0), 0.008), "steel")
    if detail < 2:
        for z in np.linspace(z0 + 0.1, z1 - 0.1, 3):
            twice(mesh, "body", box((x - 0.03, 0.75, z), (0.04, 0.45, 0.05)), "under")


def container(mesh, detail, half, low, high, front, rear, words):
    """A box for goods: smooth sides with bright edges, and two doors at the back with bars."""
    add = lambda shape, slot, lamp="none": mesh.add("body", *shape, slot, lamp)
    middle, length, y = (front + rear) / 2, rear - front, (low + high) / 2
    add(box((0, y, middle), (half * 2 - 0.05, high - low - 0.03, length - 0.03)), "white")
    size, words_y = (min(2.9, length * 0.62), y + 0.2) if length < 8 else (6.3, y + 0.34)
    # The sides have vertices where the words begin and end, so that both are in the same shade.
    rows = [low + 0.02, words_y - size / 7.2, words_y + size / 7.2, high - 0.02]
    for sign in (-1, 1):
        points = np.array([(sign * (half - 0.015), row, z) for row in rows for z in (front + 0.02, rear - 0.02)])
        add(facing((points, np.tile((float(sign), 0.0, 0.0), (len(points), 1)), np.array(quads((len(rows), 2)))), (sign, 0, 0)), "white")
    for sign in (-1, 1):
        for edge in (low + 0.045, high - 0.035):
            add(box((sign * (half - 0.035), edge, middle), (0.07, 0.09 if edge < y else 0.07, length), 0.012), "alloy")
        for z in (front + 0.035, rear - 0.035):
            add(box((sign * (half - 0.035), y, z), (0.07, high - low, 0.07), 0.012), "alloy")
    for z in (front + 0.035, rear - 0.035):
        for edge in (low + 0.045, high - 0.035):
            add(box((0, edge, z), (half * 2, 0.09 if edge < y else 0.07, 0.07), 0.012), "alloy")
    if detail < 2:
        add(box((0, y, rear - 0.012), (0.014, high - low - 0.15, 0.012)), "rubber")
        for x in (0.2, 0.62):
            twice(mesh, "body", tube([(x, low + 0.07, rear + 0.02), (x, high - 0.06, rear + 0.02)], 0.016, (8, 5)[detail]), "alloy")
            twice(mesh, "body", box((x + 0.12, low + 0.72, rear + 0.025), (0.26, 0.035, 0.02), 0.006), "alloy")
            for at in (low + 0.12, low + 0.72, high - 0.1):
                twice(mesh, "body", box((x, at, rear + 0.008), (0.07, 0.06, 0.03), 0.006), "trim")
        for x in (-1, 1):
            for at in np.linspace(low + 0.3, high - 0.3, 4):
                add(box((x * (half - 0.05), at, rear + 0.006), (0.09, 0.07, 0.02), 0.006), "steel")
        # Small lamps along the lower edge.
        for z in np.arange(front + 0.4, rear - 0.2, 1.6):
            twice(mesh, "body", box((half + 0.004, low + 0.045, z), (0.014, 0.035, 0.09), 0.004), "amber")
    # Further from the wall at a distance, where the two would flicker.
    for sign in (1, -1):
        lettering(mesh, "body", words, "sign-paint", on_plane((sign * (half - 0.015), words_y, middle), (0, 0, -sign), (0, 1, 0)), (size, size / 3.6), (1, 1), (0.005, 0.014, 0.03)[min(detail, 2)])


def box_lorry(mesh, detail):
    """Brecon Drover: an eighteen-tonne lorry with a box body."""
    spec = LORRY
    cab(mesh, detail, spec, 1.5, 2.28)
    rear, axle = spec["length"] / 2, spec["wheelbase"] / 2
    chassis(mesh, detail, spec, -3.3, rear, 0.98, [axle])
    container(mesh, detail, 1.2, 1.04, 3.42, -1.82, rear, "haulage")
    side_guard(mesh, 1.12, -1.0, axle - 0.75, detail)
    if detail < 2:
        mesh.add("body", *box((0.86, 0.72, -1.35), (0.5, 0.46, 0.55), 0.05), "alloy")
        mesh.add("body", *box((-0.86, 0.74, -1.35), (0.46, 0.4, 0.5), 0.03), "trim")
    wheel(mesh, "wheel", LORRY_WHEEL, spec["wheel_radius"], 0.27, detail)
    return spec


FLATBED = {**LORRY, "height": 2.65}


def flatbed(mesh, detail):
    """Brecon Drover with an open back, loaded with scaffolding."""
    spec = FLATBED
    cab(mesh, detail, spec, 1.5, 2.28)
    rear, axle = spec["length"] / 2, spec["wheelbase"] / 2
    add = lambda shape, slot, lamp="none": mesh.add("body", *shape, slot, lamp)
    chassis(mesh, detail, spec, -3.3, rear, 0.98, [axle])
    front, low = -1.8, 1.12
    middle, length = (front + rear) / 2, rear - front
    add(box((0, low - 0.05, middle), (2.36, 0.1, length), 0.01), "steel")
    # Boards that fold down, in the lorry's colour, with posts between them.
    for a, b in ((front + 0.06, middle - 0.03), (middle + 0.03, rear - 0.04)):
        twice(mesh, "body", box((1.17, low + 0.2, (a + b) / 2), (0.035, 0.38, b - a), 0.008), "paint")
        if detail < 2:
            for y in (0.09, 0.2, 0.31):
                twice(mesh, "body", box((1.189, low + y, (a + b) / 2), (0.012, 0.025, b - a - 0.08), 0.004), "paint")
    add(box((0, low + 0.2, rear - 0.02), (2.28, 0.38, 0.035), 0.008), "paint")
    for z in (front + 0.03, middle, rear - 0.02):
        twice(mesh, "body", box((1.17, low + 0.21, z), (0.06, 0.44, 0.06), 0.008), "steel")
    # The frame behind the cab.
    for y in np.linspace(low + 0.2, 2.45, 6):
        add(tube([(-1.12, y, front + 0.05), (1.12, y, front + 0.05)], 0.022, (6, 4, 3)[min(detail, 2)]), "steel")
    twice(mesh, "body", box((1.12, (low + 2.5) / 2, front + 0.05), (0.06, 2.5 - low, 0.06), 0.01), "steel")
    # Poles and boards, held by straps.
    count = (9, 6, 3)[min(detail, 2)]
    chooser = np.random.default_rng(7)
    for i in range(count):
        for j in range(3):
            x = -0.98 + i * 0.85 / max(count - 1, 1) + (j % 2) * 0.05
            shift = chooser.uniform(-0.12, 0.12)
            add(tube([(x, low + 0.07 + j * 0.085, front + 0.35 + shift), (x, low + 0.07 + j * 0.085, rear - 0.35 + shift)], (0.045, 0.06, 0.12)[min(detail, 2)] * 0.92, (8, 5, 4)[min(detail, 2)]), "alloy" if (i + j) % 4 else "steel")
    for j in range(5 if detail < 2 else 2):
        thick = 0.055 if detail < 2 else 0.14
        for x in (0.22, 0.52, 0.82):
            shift = chooser.uniform(-0.1, 0.1)
            add(box((x, low + 0.05 + (j + 0.5) * thick, middle + 0.1 + shift), (0.27, thick - 0.006, length - 0.8), 0.004 if detail == 0 else 0), "wood")
    if detail < 2:
        for z in (front + 1.2, rear - 1.2):
            add(strip([(-1.05, low + 0.03, z), (-1.0, low + 0.34, z), (-0.1, low + 0.34, z), (0.08, low + 0.34, z), (0.96, low + 0.35, z), (1.05, low + 0.03, z)], [(-1, 0.3, 0), (-0.6, 1, 0), (0, 1, 0), (0, 1, 0), (0.6, 1, 0), (1, 0.3, 0)], 0.05, 0.006), "strip-yellow")
        mesh.add("body", *box((0.86, 0.72, -1.35), (0.5, 0.46, 0.55), 0.05), "alloy")
    side_guard(mesh, 1.12, -1.0, axle - 0.75, detail)
    for sign in (1, -1):
        lettering(mesh, "body", "scaffolding", "sign-band", on_plane((sign * 1.194, low + 0.2, middle + length / 4), (0, 0, -sign), (0, 1, 0)), (1.6, 0.34), (1, 1), 0.006)
    wheel(mesh, "wheel", LORRY_WHEEL, spec["wheel_radius"], 0.27, detail)
    return spec


PIN = 1.5


def articulated_lorry(mesh, detail):
    """Severn Hafren: pulls the trailer below, whose pin rests on the plate behind its cab."""
    spec = TRACTOR
    cab(mesh, detail, spec, 1.72, 2.52)
    rear, axle = spec["length"] / 2, spec["wheelbase"] / 2
    add = lambda shape, slot, lamp="none": mesh.add("body", *shape, slot, lamp)
    chassis(mesh, detail, spec, -2.6, rear, 0.98, [axle])
    # The plate that the trailer turns on, open to the back.
    add(box((0, 1.06, PIN), (0.86, 0.14, 0.5), 0.02), "steel")
    twice(mesh, "body", box((0.27, 1.13, PIN + 0.42), (0.26, 0.05, 0.5), 0.02), "steel")
    # A tank, a box for the batteries, and the frame with the cables behind the cab.
    for sign, slot in ((1, "alloy"), (-1, "trim")):
        add(box((0.9 * sign, 0.74, 0.05), (0.56, 0.52, 1.15), 0.1), slot)
    if detail < 2:
        for z in (-0.3, 0.4):
            add(box((0.9, 0.74, z), (0.59, 0.55, 0.05), 0.11), "steel")
        add(box((0, 1.0, 0.1), (0.8, 0.03, 1.3)), "steel")
        twice(mesh, "body", tube([(0.45, 1.0, -0.86), (0.45, 2.3, -0.86)], 0.025, (8, 5)[detail]), "steel")
        add(tube([(-0.45, 2.28, -0.86), (0.45, 2.28, -0.86)], 0.025, (8, 5)[detail]), "steel")
        for x, slot in ((-0.16, "red"), (0, "strip-yellow"), (0.16, "trim")):
            add(tube([(x, 1.5, -0.9), (x, 1.32, -0.7), (x * 1.3, 1.25, -0.45), (x, 1.45, -0.72), (x, 2.2, -0.86)], 0.013, (6, 4)[detail]), slot)
        # The exhaust goes up behind the cab.
        add(tube([(-1.0, 0.9, -0.8), (-1.0, 3.2, -0.8)], 0.07, (12, 6)[detail]), "chrome")
    # What leads the wind over the trailer.
    roof = [(-2.05, 3.02), (-1.75, 3.3), (-1.35, 3.55), (-1.1, 3.62), (-1.1, 3.02)]
    add(extruded(roof, 1.06, 0.02, 35), "paint")
    # A visor of dark plastic over the screen, on two arms.
    add(extruded([(-2.86, 2.56), (-3.02, 2.53), (-2.94, 2.7), (-2.8, 2.79)], 1.0, 0.02, 35), "trim")
    wheel(mesh, "wheel", LORRY_WHEEL, spec["wheel_radius"], 0.27, detail)
    return spec


# Its middle is midway between its two axles. The pin is 6.4 m in front of that.
TRAILER = {"length": 10.2, "half_width": 1.25, "wheelbase": 1.3, "wheel_radius": 0.5, "track": 1.05, "clearance": 1.12, "height": 3.9}


def trailer(mesh, detail):
    """A box on two axles, with legs that hold it up when nothing pulls it."""
    spec = TRAILER
    front, rear, low = -7.6, 2.6, 1.22
    add = lambda shape, slot, lamp="none": mesh.add("body", *shape, slot, lamp)
    chassis(mesh, detail, spec, -4.7, rear, low - 0.02, [-0.65, 0.65])
    container(mesh, detail, 1.25, low, 3.9, front, rear, "logistics")
    # Its haulier's colour all the way round, and the seams of the sheets on both sides of the words.
    middle, length = (front + rear) / 2, rear - front
    add(box((0, low + 0.29, middle), (2.48, 0.4, length - 0.02)), "paint")
    add(box((0, low + 0.57, middle), (2.48, 0.07, length - 0.02)), "paint")
    if detail < 2:
        for z in (2.6, 3.75, 4.9):
            for way in (-1, 1):
                twice(mesh, "body", box((1.236, (low + 3.9) / 2, middle + way * z), (0.01, 3.7 - low, 0.05)), "alloy")
    # The boards that long vehicles have at the back.
    twice(mesh, "body", box((0.87, low + 0.24, rear + 0.012), (0.62, 0.24, 0.016)), "red")
    twice(mesh, "body", box((0.87, low + 0.24, rear + 0.016), (0.54, 0.16, 0.016)), "strip-yellow")
    add(box((0, low - 0.03, -6.3), (2.0, 0.06, 2.3), 0.01), "steel")
    twice(mesh, "body", box((0.62, 0.78, -4.15), (0.13, 0.8, 0.13), 0.01), "steel")
    twice(mesh, "body", box((0.62, 0.38, -4.15), (0.26, 0.04, 0.26), 0.01), "steel")
    side_guard(mesh, 1.17, -3.8, -1.45, detail)
    if detail < 2:
        add(tube([(0, low, -6.4), (0, low - 0.1, -6.4)], 0.05, (12, 6)[detail]), "steel")
        add(tube([(-0.62, 0.95, -4.15), (0.62, 0.95, -4.15)], 0.03, (8, 5)[detail]), "steel")
        # Where the cables of the tractor go in.
        add(box((0, low + 0.2, front - 0.012), (0.6, 0.2, 0.03), 0.01), "trim")
        add(box((-0.9, 0.8, -3.0), (0.42, 0.36, 0.9), 0.03), "trim")
    wheel(mesh, "wheel", LORRY_WHEEL, spec["wheel_radius"], 0.27, detail)
    return spec
