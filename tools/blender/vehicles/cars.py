"""The shapes of the vehicles. Metres, with the origin on the ground midway between the axles.

Outlines are drawn as (z, y) from the side, (x, y) on the ends and (x, z) from above. A third number is the radius of
that corner.
"""

import numpy as np

from body import Panel, Shape, cut_body
from fittings import along_end, along_side, along_top, around, badge, dashboard, grille, handle, headlamp, mirror, plate, seat, steering_wheel, strip, twice, wheel, wiper
from parts import blob, box, extruded, pitch, placed, soft_box, tube, turned
from surface import both, distance_to, either, end, grown, rounded, side, smooth_max, smooth_min, smooth_step, top

HATCHBACK = {
    "length": 3.9, "half_width": 0.84, "clearance": 0.17, "wheelbase": 2.46, "wheel_radius": 0.29, "track": 0.72,
    "arch": (0.342, 0.342), "flare": 0.011,
    "half": [(-1.95, 0.72), (-1.7, 0.785), (-1.25, 0.818), (-0.6, 0.826), (0.6, 0.828), (1.25, 0.82), (1.7, 0.79), (1.95, 0.74)],
    "section": [(0.17, 0.935), (0.34, 0.975), (0.6, 1.0), (0.78, 0.99), (0.95, 0.95), (1.1, 0.9)],
    "swages": [([(-1.9, 0.70), (0, 0.735), (1.9, 0.79)], 0.006, 0.02)],
    "top": [(-1.97, 0.61), (-1.8, 0.7), (-1.45, 0.8), (-1.05, 0.885), (-0.8, 0.93), (1.0, 0.965), (1.8, 0.97)],
    "crown": 0.035,
    "nose": [(0.15, -1.87), (0.3, -1.93), (0.5, -1.95), (0.62, -1.93), (0.76, -1.85), (0.95, -1.7)],
    "nose_sweep": (0.17, 2.6),
    "tail": [(0.15, 1.86), (0.32, 1.93), (0.54, 1.95), (0.66, 1.92), (0.95, 1.87), (1.1, 1.84)],
    "tail_sweep": (0.09, 2.4),
    "radii": {"nose": 0.24, "tail": 0.2, "shoulder": 0.11, "belt": 0.055, "pillar": 0.12, "roof": 0.11},
    "cabin_half": [(-0.9, 0.745), (-0.2, 0.782), (0.8, 0.782), (1.45, 0.75), (1.85, 0.71)],
    "lean": [(0.8, 0.0), (0.93, 0.0), (1.15, 0.045), (1.35, 0.115), (1.5, 0.18)],
    "screen": [(0.75, -0.92), (0.93, -0.88), (1.38, -0.13), (1.5, 0.07)], "screen_sweep": 0.17,
    "back": [(0.8, 1.88), (0.95, 1.86), (1.37, 1.49), (1.5, 1.36)], "back_sweep": 0.07,
    "cabin_floor": 0.55, "height": 1.44,
    "roof": [(-0.3, 1.35), (0.0, 1.405), (0.4, 1.437), (0.95, 1.425), (1.5, 1.355)], "roof_crown": 0.055,
}


def hatchback(mesh, detail):
    """Corwen Pip: a small five-door from the early 2000s."""
    spec = HATCHBACK
    shape = Shape(spec)
    front_door = side([(-0.7, 0.265), (0.295, 0.265), (0.31, 0.9), (0.265, 1.35, 0.05), (0.02, 1.352, 0.12), (-0.625, 0.975, 0.03), (-0.705, 0.9)], 0.05)
    rear_door = side([(0.301, 0.265), (0.8, 0.265, 0.09), (0.872, 0.45, 0.1), (1.02, 0.67, 0.12), (1.27, 0.96, 0.05), (1.2, 1.12, 0.12), (1.02, 1.335, 0.12), (0.271, 1.35, 0.03), (0.316, 0.9)], 0.05)
    front_glass = side([(-0.5, 0.982), (0.22, 0.982), (0.188, 1.308), (0.045, 1.31, 0.06)], 0.018)
    rear_glass = side([(0.375, 0.982), (1.135, 0.99, 0.03), (1.15, 1.04, 0.06), (1.0, 1.265, 0.09), (0.93, 1.3, 0.08), (0.34, 1.308)], 0.018)
    pillar = side([(0.21, 0.967), (0.385, 0.967), (0.35, 1.324), (0.178, 1.324)], 0.01)
    screen = end([(0, 0.955), (0.4, 0.96), (0.66, 0.985, 0.05), (0.525, 1.345, 0.07), (0, 1.375)], 0.05, True, beyond=-0.1)
    back_glass = end([(0, 0.985), (0.52, 0.985, 0.05), (0.59, 1.025, 0.05), (0.485, 1.3, 0.06), (0, 1.32)], 0.05, False, beyond=1.2)
    hatch = end([(0, 0.52), (0.5, 0.52, 0.04), (0.555, 0.66, 0.05), (0.645, 0.96, 0.08), (0.535, 1.352, 0.09), (0, 1.376)], 0.05, False, beyond=1.2)
    bonnet = top([(0, -1.848), (0.36, -1.83, 0.3), (0.6, -1.72, 0.16), (0.69, -1.3, 0.3), (0.71, -0.82, 0.03), (0.4, -0.9, 0.3), (0, -0.925)], 0.05, 0.6)
    head = both(end([(0.37, 0.6), (1.2, 0.6), (1.2, 0.84), (0.66, 0.795), (0.42, 0.705)], 0.05, True, False, 1.2), side([(-2.2, 0.4), (-1.66, 0.4), (-1.5, 0.95), (-2.2, 0.95)], 0.05))
    tail = both(end([(0.575, 0.66), (1.2, 0.64), (1.2, 0.922), (0.625, 0.922)], 0.03, False, False, 1.2), side([(1.72, 0.3), (2.3, 0.3), (2.3, 1.3), (1.655, 1.3)], 0.02))
    air = end([(0, 0.605), (0.29, 0.605, 0.025), (0.325, 0.68, 0.03), (0, 0.684)], 0.02, True, beyond=1.2)
    intake = end([(0, 0.235), (0.43, 0.24, 0.03), (0.47, 0.35, 0.03), (0, 0.365)], 0.02, True, beyond=1.2)
    fog = end([(0.545, 0.255), (0.67, 0.265), (0.665, 0.36), (0.55, 0.355)], 0.03, True, False, 1.2)
    front_bumper = side([(-2.4, 0), (-1.2, 0), (-1.2, 0.4), (-1.5, 0.585, 0.02), (-1.66, 0.6), (-1.75, 0.725), (-2.4, 0.725)], 0.01)
    rear_bumper = side([(2.4, 0), (1.2, 0), (1.2, 0.42), (1.5, 0.535, 0.02), (2.4, 0.535)], 0.01)
    flap = lambda p: np.where(p[:, 0] > 0, np.hypot(p[:, 2] - 1.36, p[:, 1] - 0.83) - 0.072, 1.0)
    skirt = lambda p: p[:, 1] - 0.3
    strip_line = side([(-2.4, 0.46), (2.4, 0.46), (2.4, 0.515), (-2.4, 0.515)], 0.005)
    lining = (0.034, "lining", 0.98, 1.5)
    band = lambda low, high: (lambda p: np.maximum(low - p[:, 1], p[:, 1] - high))

    panels = [
        Panel("screen-glass", grown(screen, -0.018), "glass", None, 0),
        Panel("screen-seal", screen, "rubber", None, 0.012, 0.0005),
        Panel("back-glass", grown(back_glass, -0.022), "glass", None, 0),
        Panel("back-seal", back_glass, "rubber", None, 0.012, 0.0005),
        Panel("front-glass", grown(front_glass, -0.007), "glass", None, 0, -0.006),
        Panel("front-seal", grown(front_glass, 0.004), "rubber", None, 0.016, 0.0015),
        Panel("rear-glass", grown(rear_glass, -0.007), "glass", None, 0, -0.006),
        Panel("rear-seal", grown(rear_glass, 0.004), "rubber", None, 0.016, 0.0015),
        Panel("head", head, "clear", 0.0022, 0.015, lamp="head", special=headlamp(shape, [(0.612, 0.682, 0.05, "head"), (0.497, 0.655, 0.036, "head"), (0.71, 0.69, 0.027, "turn")])),
        Panel("tail", tail, "red", 0.0022, 0.02, 0.003, inner=(0.035, "lining", 0), lamp="brake", slots=[(band(0.752, 0.758), "trim"), (band(0.812, 0.818), "trim"), (band(0.687, 0.693), "trim"), (band(0.755, 0.815), "amber"), (band(0.69, 0.755), "clear")], lamps=[(both(band(0.755, 0.815), lambda p: p[:, 0]), "left"), (both(band(0.755, 0.815), lambda p: -p[:, 0]), "right"), (band(0.69, 0.755), "reverse")]),
        Panel("air", air, "trim", 0.002, special=grille(shape, air, (0.625, 0.65, 0.672), 0.011)),
        Panel("intake", intake, "trim", 0.002, special=grille(shape, intake, (0.27, 0.3, 0.33), 0.01)),
        Panel("fog", fog, "trim", 0.002, special=headlamp(shape, [(0.608, 0.31, 0.034, "none")], 0.05)),
        Panel("front-door", front_door, "paint", 0.0045, inner=(0.045, "cloth", 0), slots=[(pillar, "trim"), (skirt, "trim")]),
        Panel("rear-door", rear_door, "paint", 0.0045, inner=(0.045, "cloth", 0), slots=[(pillar, "trim"), (skirt, "trim")]),
        Panel("bonnet", bonnet, "paint", 0.0045, inner=(0.022, "under", 0)),
        Panel("hatch", hatch, "paint", 0.0045, inner=(0.035, "lining", 0.6)),
        Panel("flap", flap, "paint", 0.0015, 0.008),
        Panel("front-bumper", front_bumper, "paint", 0.002, 0.015, slots=[(both(strip_line, lambda p: -np.abs(p[:, 0]) + 0.42), "trim")]),
        Panel("rear-bumper", rear_bumper, "paint", 0.002, 0.015, inner=(0.03, "lining", 0), slots=[(both(strip_line, lambda p: -np.abs(p[:, 0]) + 0.36), "trim")]),
        Panel("shell", None, "paint", None, 0.02, inner=lining, slots=[(skirt, "trim")]),
    ]
    doors = {"door-front": front_door, "door-rear": rear_door, "bonnet": bonnet, "boot": hatch}
    cut_body(mesh, shape, panels, doors, *grid(spec, detail), detail)
    if detail == 0:
        engine(mesh, -1.68, -0.98, 0.68, 0.56)
        load_floor(mesh, spec, 0.4, 1.3, 1.86)
    if detail < 2:
        interior(mesh, detail, dash={"half": 0.71, "front": -0.72, "y": 0.93, "driver_x": 0.36, "floor": 0.24, "seat_z": 0.36, "rear": 1.6, "tub": 0.74, "tub_top": 0.9, "depth": 0.37}, seats=[(0.36, 0.37, 0.23), (-0.36, 0.37, 0.23)], bench=(0.42, 1.18, 1.22), shelf=(1.42, 1.74, 0.93, 0.6))
        steering_wheel(mesh, "steer", (0.36, 0.9, -0.23), 24, detail=detail)
        mirror(mesh, shape, -0.52, 0.985, (0.195, 0.13, 0.1), detail=detail)
        for z in (0.18, 1.0):
            handle(mesh, "door-front-*" if z < 0.24 else "door-rear-*", shape, z, 0.835, "trim")
        for z0, z1, name in ((-0.69, 0.283, "door-front-*"), (0.317, 0.83, "door-rear-*")):
            twice(mesh, name, strip(*along_side(shape, [(z0, 0.485), (z1, 0.485)], (10, 4)[detail]), 0.052, 0.009), "trim")
        for x in (0.555,):
            twice(mesh, "body", strip(*along_top(shape, [(x - 0.02, 0.0), (x, 0.4), (x, 1.0), (x - 0.02, 1.36)], (20, 7)[detail]), 0.018, 0.003), "rubber")
        wiper(mesh, shape, (0.45, 0.94), (0.1, 1.02), ((0.32, 0.985), (-0.24, 1.035)), detail=detail)
        wiper(mesh, shape, (-0.13, 0.94), (-0.38, 1.02), ((-0.18, 0.985), (-0.56, 1.06)), detail=detail)
        wiper(mesh, shape, (0.0, 0.985), (0.2, 1.03), ((0.02, 1.02), (0.36, 1.045)), front=False, detail=detail)
        mesh.add("body", *tube([(0.0, 1.415, 0.98), (0.0, 1.445, 1.0), (0, 1.62, 1.2)], [0.012, 0.005, 0.002], 6), "rubber")
        mesh.add("body", *exhaust((-0.52, 0.215, 1.9), 0.024), "steel")
        at, normal = shape.on_end(0, 0.647)
        badge(mesh, "body", at - (0, 0, 0.0), normal, 0.04)
        at, normal = shape.on_end(0, 0.9, False)
        badge(mesh, "boot", at, normal, 0.036)
        mesh.add("boot", *strip(*along_end(shape, [(-0.24, 0.795), (0.24, 0.795)], 8, False), 0.035, 0.016, 0.006), "paint")
        plate(mesh, "boot", shape, 0.7, False, -12, detail=detail)
        plate(mesh, "body", shape, 0.47, True, 3, detail=detail)
    else:
        simple_extras(mesh, shape, (-0.5, 0.985), (0.47, 0.7), detail)
    wheel(mesh, "wheel", {
        "rim": 0.187, "slot": "cap", "face": [(0, 0.78), (0.28, 0.8), (0.55, 0.66), (0.8, 0.72), (0.93, 0.92), (1.0, 0.86)],
        "holes": [(9, [(0.083, -0.009), (0.143, -0.024), (0.156, 0.0), (0.143, 0.024), (0.083, 0.009)], 0.008, 0.0)], "depth": 0.016, "cap": 0.2, "cap_slot": "cap",
    }, spec["wheel_radius"], 0.178, detail)
    return spec


SALOON = {
    "length": 4.72, "half_width": 0.89, "clearance": 0.16, "wheelbase": 2.78, "wheel_radius": 0.32, "track": 0.75,
    "arch": (0.372, 0.365), "flare": 0.009, "flare_width": 0.035,
    "half": [(-2.36, 0.805), (-2.1, 0.845), (-1.4, 0.872), (-0.6, 0.879), (0.8, 0.88), (1.6, 0.87), (2.1, 0.845), (2.36, 0.81)],
    "section": [(0.16, 0.94), (0.35, 0.982), (0.62, 1.0), (0.8, 0.99), (0.95, 0.96), (1.1, 0.92)],
    "swages": [([(-2.3, 0.765), (0, 0.8), (2.3, 0.83)], 0.007, 0.012)],
    "top": [(-2.4, 0.735), (-2.25, 0.79), (-1.7, 0.865), (-1.0, 0.92), (-0.6, 0.945), (1.2, 0.97), (1.6, 0.982), (2.15, 0.965), (2.3, 0.94), (2.45, 0.9)],
    "crown": 0.028,
    "nose": [(0.16, -2.3), (0.27, -2.35), (0.4, -2.362), (0.53, -2.352), (0.575, -2.29), (0.76, -2.262), (0.9, -2.2)],
    "nose_sweep": (0.1, 3.0),
    "tail": [(0.16, 2.28), (0.29, 2.345), (0.42, 2.36), (0.55, 2.35), (0.6, 2.29), (0.92, 2.27), (1.05, 2.22)],
    "tail_sweep": (0.07, 3.0),
    "soft": {"nose": 0.012, "tail": 0.012, "top": 0.05},
    "radii": {"nose": 0.13, "tail": 0.12, "shoulder": 0.07, "belt": 0.045, "pillar": 0.09, "roof": 0.09},
    "cabin_floor": 0.6, "height": 1.42,
    "cabin_half": [(-0.8, 0.79), (-0.2, 0.818), (0.8, 0.818), (1.7, 0.77)],
    "lean": [(0.8, 0.0), (0.94, 0.0), (1.15, 0.055), (1.33, 0.13), (1.45, 0.19)],
    "screen": [(0.75, -0.8), (0.94, -0.74), (1.35, -0.09), (1.5, 0.15)], "screen_sweep": 0.13,
    "back": [(0.8, 1.72), (0.97, 1.64), (1.34, 1.07), (1.5, 0.82)], "back_sweep": 0.1,
    "roof": [(-0.25, 1.33), (0.05, 1.385), (0.45, 1.417), (0.85, 1.405), (1.25, 1.34)], "roof_crown": 0.05,
}


def saloon(mesh, detail):
    """Severn Regent: a big rear-driven saloon from the early 1990s, with some chrome left on it."""
    spec = SALOON
    shape = Shape(spec)
    front_door = side([(-0.66, 0.255), (0.37, 0.255), (0.38, 0.9), (0.345, 1.325, 0.03), (0.06, 1.33, 0.1), (-0.575, 0.965, 0.03), (-0.665, 0.92)], 0.03)
    rear_door = side([(0.376, 0.255), (0.93, 0.255, 0.05), (0.975, 0.42, 0.08), (1.08, 0.62, 0.1), (1.27, 0.8, 0.1), (1.32, 0.96, 0.03), (1.0, 1.31, 0.08), (0.9, 1.325, 0.08), (0.351, 1.325, 0.02), (0.386, 0.9)], 0.03)
    front_glass = side([(-0.46, 0.99), (0.305, 0.99), (0.28, 1.285), (0.075, 1.288, 0.05)], 0.012)
    rear_glass = side([(0.44, 0.99), (1.17, 0.995, 0.03), (0.935, 1.265, 0.05), (0.88, 1.285, 0.05), (0.415, 1.285)], 0.012)
    pillar = side([(0.295, 0.972), (0.45, 0.972), (0.425, 1.302), (0.27, 1.302)], 0.005)
    screen = end([(0, 0.972), (0.4, 0.976), (0.69, 0.995, 0.04), (0.56, 1.32, 0.06), (0, 1.35)], 0.04, True, beyond=-0.1)
    back_glass = end([(0, 1.02), (0.45, 1.02), (0.64, 1.035, 0.05), (0.525, 1.3, 0.06), (0, 1.325)], 0.04, False, beyond=0.7)
    boot = either(top([(0, 1.72), (0.45, 1.7), (0.69, 1.66, 0.03), (0.715, 1.9), (0.7, 2.6), (0, 2.6)], 0.04, 0.88), end([(0, 0.615), (0.36, 0.615, 0.02), (0.38, 0.7, 0.03), (0.71, 0.715, 0.03), (0.705, 0.9), (0, 0.9)], 0.02, False, beyond=1.9))
    bonnet = top([(0, -2.232), (0.45, -2.226, 0.3), (0.765, -2.13, 0.05), (0.775, -1.4), (0.765, -0.72, 0.03), (0.4, -0.8, 0.3), (0, -0.82)], 0.04, 0.6)
    head = end([(0.42, 0.605), (0.71, 0.605), (0.705, 0.738), (0.42, 0.745)], 0.015, True, False, 1.5)
    corner = both(end([(0.722, 0.6), (1.2, 0.6), (1.2, 0.74), (0.716, 0.738)], 0.012, True, False, 1.5), side([(-2.6, 0.3), (-2.08, 0.3), (-2.12, 1.0), (-2.6, 1.0)], 0.02))
    air = end([(0, 0.6), (0.392, 0.6), (0.392, 0.752), (0, 0.758)], 0.012, True, beyond=1.5)
    intake = end([(0, 0.235), (0.5, 0.235), (0.52, 0.325), (0, 0.325)], 0.02, True, beyond=1.5)
    tail = both(end([(0.4, 0.715), (1.2, 0.715), (1.2, 0.885), (0.4, 0.885)], 0.025, False, False, 1.5), side([(2.06, 0.3), (2.6, 0.3), (2.6, 1.3), (2.06, 1.3)], 0.01))
    front_bumper = side([(-2.7, 0), (-1.3, 0), (-1.3, 0.42), (-1.65, 0.565, 0.01), (-2.7, 0.565)], 0.01)
    rear_bumper = side([(2.7, 0), (1.3, 0), (1.3, 0.42), (1.65, 0.585, 0.01), (2.7, 0.585)], 0.01)
    flap = lambda p: np.where(p[:, 0] > 0, side([(1.52, 0.7), (1.68, 0.7), (1.68, 0.85), (1.52, 0.85)], 0.02)(p), 1.0)
    skirt = lambda p: p[:, 1] - 0.272
    lower = lambda p: p[:, 1] - 0.34
    across = lambda low, high: (lambda p: np.maximum(low - np.abs(p[:, 0]), np.abs(p[:, 0]) - high))
    right, left = (lambda p: -p[:, 0]), (lambda p: p[:, 0])

    panels = [
        Panel("screen-glass", grown(screen, -0.022), "glass", None, 0),
        Panel("screen-seal", grown(screen, -0.006), "rubber", None, 0),
        Panel("screen-trim", screen, "chrome", None, 0.008, 0.002),
        Panel("back-glass", grown(back_glass, -0.022), "glass", None, 0),
        Panel("back-seal", grown(back_glass, -0.006), "rubber", None, 0),
        Panel("back-trim", back_glass, "chrome", None, 0.008, 0.002),
        Panel("front-glass", grown(front_glass, -0.007), "glass", None, 0, -0.006),
        Panel("front-seal", front_glass, "rubber", None, 0.012, 0.001),
        Panel("front-trim", grown(front_glass, 0.009), "chrome", None, 0.016, 0.003),
        Panel("rear-glass", grown(rear_glass, -0.007), "glass", None, 0, -0.006),
        Panel("rear-seal", rear_glass, "rubber", None, 0.012, 0.001),
        Panel("rear-trim", grown(rear_glass, 0.009), "chrome", None, 0.016, 0.003),
        Panel("head", head, "clear", 0.0022, 0.015, lamp="head", special=headlamp(shape, [(0.638, 0.673, 0.052, "head"), (0.5, 0.673, 0.052, "head")], 0.1)),
        Panel("corner", both(corner, right), "amber", 0.002, 0.015, 0.002, lamp="right"),
        Panel("corner", both(corner, left), "amber", 0.002, 0.015, 0.002, lamp="left"),
        Panel("tail", tail, "red", 0.0025, 0.02, 0.003, inner=(0.035, "lining", 0), lamp="tail", slots=[(across(0.752, 0.758), "trim"), (across(0.497, 0.503), "trim"), (across(0.755, 1.2), "amber"), (across(0.0, 0.5), "clear")],
              lamps=[(both(across(0.755, 1.2), right), "right"), (both(across(0.755, 1.2), left), "left"), (across(0.0, 0.5), "reverse"), (across(0.5, 0.64), "brake")]),
        Panel("air", air, "trim", 0.002, special=grille(shape, air, (0.62, 0.64, 0.66, 0.68, 0.7, 0.72, 0.74), 0.006, "chrome", columns=(-0.26, -0.13, 0.0, 0.13, 0.26))),
        Panel("intake", intake, "trim", 0.002, special=grille(shape, intake, (0.262, 0.295), 0.01)),
        Panel("front-door", front_door, "paint", 0.0045, inner=(0.045, "cloth", 0), slots=[(pillar, "trim"), (skirt, "trim")]),
        Panel("rear-door", rear_door, "paint", 0.0045, inner=(0.045, "cloth", 0), slots=[(pillar, "trim"), (skirt, "trim")]),
        Panel("bonnet", bonnet, "paint", 0.0045, inner=(0.022, "under", 0)),
        Panel("boot", boot, "paint", 0.0045, inner=(0.025, "lining", 0)),
        Panel("flap", flap, "paint", 0.0015, 0.008),
        Panel("front-bumper", front_bumper, "trim", 0.003, 0.02, slots=[(lower, "paint")]),
        Panel("rear-bumper", rear_bumper, "trim", 0.003, 0.02, inner=(0.03, "lining", 0), slots=[(lower, "paint")]),
        Panel("shell", None, "paint", None, 0.02, inner=(0.034, "lining", 0.98, 1.5), slots=[(skirt, "trim")]),
    ]
    doors = {"door-front": front_door, "door-rear": rear_door, "bonnet": bonnet, "boot": boot}
    cut_body(mesh, shape, panels, doors, *grid(spec, detail), detail)
    if detail == 0:
        engine(mesh, -2.05, -0.95, 0.74, 0.62)
        load_floor(mesh, spec, 0.4, 1.3, 2.25)
    if detail < 2:
        interior(mesh, detail, dash={"half": 0.76, "front": -0.62, "y": 0.94, "driver_x": 0.38, "floor": 0.24, "seat_z": 0.45, "rear": 1.55, "tub": 0.8, "tub_top": 0.92, "depth": 0.36}, seats=[(0.38, 0.37, 0.3), (-0.38, 0.37, 0.3)], bench=(0.38, 1.05, 1.34), shelf=(1.35, 1.66, 0.955, 0.66))
        steering_wheel(mesh, "steer", (0.38, 0.92, -0.14), 24, 0.195, detail=detail)
        mirror(mesh, shape, -0.49, 0.985, (0.19, 0.12, 0.085), detail=detail)
        for z in (0.24, 1.08):
            handle(mesh, "door-front-*" if z < 0.3 else "door-rear-*", shape, z, 0.862, "chrome", 0.16)
        for z0, z1, name in ((-0.65, 0.36, "door-front-*"), (0.388, 1.0, "door-rear-*"), (-0.98, -0.672, "body")):
            path = along_side(shape, [(z0, 0.53), (z1, 0.53)], (10, 4)[detail])
            twice(mesh, name, strip(*path, 0.042, 0.008), "trim")
            twice(mesh, name, strip(path[0] + path[1] * 0.006, path[1], 0.01, 0.005, 0.002), "chrome")
        twice(mesh, "body", strip(*along_top(shape, [(0.56, 0.02), (0.575, 0.4), (0.565, 1.0)], (16, 6)[detail]), 0.014, 0.003), "chrome")
        wiper(mesh, shape, (0.42, 0.965), (0.08, 1.04), ((0.3, 1.005), (-0.24, 1.055)), detail=detail)
        wiper(mesh, shape, (-0.16, 0.965), (-0.42, 1.04), ((-0.2, 1.005), (-0.6, 1.07)), detail=detail)
        mesh.add("body", *tube([shape.on_top(-0.8, 1.7)[0] + (0, d, d * 0.3) for d in (-0.01, 0.012, 0.03, 0.75)], [0.011, 0.01, 0.003, 0.002], 6), "chrome")
        for front in (True, False):
            path, normals = around(shape, 0.49, 14, front, (44, 14)[detail])
            mesh.add("body", *strip(path + normals * 0.003, normals, 0.016, 0.006, 0.002), "chrome")
        for x in (-0.56, -0.48):
            mesh.add("body", *exhaust((x, 0.2, 2.31), 0.022), "chrome")
        at, normal = shape.on_end(0, 0.79)
        badge(mesh, "bonnet", at, normal, 0.026, "bars")
        at, normal = shape.on_end(0, 0.91, False)
        badge(mesh, "boot", at, normal, 0.022, "bars")
        mesh.add("boot", *strip(*along_end(shape, [(-0.38, 0.872), (0.38, 0.872)], 8, False), 0.02, 0.012, 0.004), "chrome")
        plate(mesh, "boot", shape, 0.76, False, -4, detail=detail)
        plate(mesh, "body", shape, 0.415, True, 0, detail=detail)
    else:
        simple_extras(mesh, shape, (-0.49, 0.985), (0.415, 0.76), detail)
    wheel(mesh, "wheel", {
        "rim": 0.203, "slot": "alloy", "face": [(0, 0.55), (0.25, 0.6), (0.6, 0.72), (0.86, 0.86), (0.94, 0.94), (1.0, 0.92)],
        "holes": [(14, [(0.082, -0.0085), (0.166, -0.0255), (0.174, 0.0), (0.166, 0.0255), (0.082, 0.0085)], 0.006, 0.0)], "depth": 0.028, "cap": 0.2, "cap_slot": "alloy", "nuts": 5, "nut_ring": 0.29,
    }, spec["wheel_radius"], 0.2, detail)
    return spec


VAN = {
    "length": 5.2, "half_width": 0.98, "clearance": 0.2, "wheelbase": 3.1, "wheel_radius": 0.33, "track": 0.84,
    "arch": (0.395, 0.395), "flare": 0.012, "flare_width": 0.04,
    "half": [(-2.62, 0.83), (-2.3, 0.89), (-1.7, 0.944), (-0.9, 0.966), (1.8, 0.968), (2.5, 0.955), (2.65, 0.95)],
    "section": [(0.2, 0.955), (0.45, 0.99), (0.8, 1.0), (1.2, 0.995), (1.6, 0.965), (2.0, 0.92), (2.3, 0.88)],
    "swages": [([(-2.4, 1.02), (-1.6, 1.09), (2.6, 1.13)], 0.008, 0.015), ([(-0.6, 1.9), (2.6, 1.93)], 0.007, 0.015)],
    "top": [(-2.66, 0.86), (-2.5, 0.96), (-2.1, 1.085), (-1.84, 1.175), (-1.16, 1.98), (-0.9, 2.15), (-0.45, 2.235), (0.6, 2.255), (2.62, 2.235)],
    "crown": 0.045,
    "nose": [(0.18, -2.52), (0.32, -2.585), (0.55, -2.6), (0.75, -2.575), (0.95, -2.5), (1.2, -2.4)],
    "nose_sweep": (0.2, 2.8),
    "tail": [(0.2, 2.56), (0.35, 2.6), (0.5, 2.6), (0.56, 2.57), (1.3, 2.56), (2.25, 2.5)],
    "tail_sweep": (0.03, 3.0),
    "soft": {"tail": 0.012, "section": 0.08, "top": 0.055},
    "radii": {"nose": 0.24, "tail": 0.07, "shoulder": 0.15},
    "height": 2.25,
}


def van(mesh, detail):
    """Brecon Haul: a panel van from the late 1990s, with a sliding door on the pavement side."""
    spec = VAN
    shape = Shape(spec)
    front_door = side([(-1.12, 0.33), (-0.4, 0.33), (-0.4, 1.2), (-0.42, 2.03, 0.06), (-0.9, 2.035, 0.16), (-1.55, 1.255, 0.04), (-1.63, 1.12), (-1.63, 0.8, 0.03), (-1.32, 0.76, 0.1), (-1.14, 0.5, 0.1)], 0.04)
    front_glass = side([(-1.43, 1.235), (-0.51, 1.215), (-0.52, 1.92, 0.05), (-0.86, 1.925, 0.09)], 0.035)
    slide = lambda p: np.maximum(side([(-0.36, 0.33), (0.86, 0.33), (0.86, 2.02), (-0.38, 2.02)], 0.05)(p), p[:, 0] + 0.2)
    screen = end([(0, 1.215), (0.5, 1.225), (0.79, 1.265, 0.06), (0.665, 1.96, 0.1), (0, 2.02)], 0.06, True, beyond=0.6)
    back_door = end([(0, 0.545), (0.815, 0.545), (0.815, 1.3), (0.775, 2.06, 0.05), (0, 2.085)], 0.02, False, beyond=2.3)
    seam = [lambda p, x=x: p[:, 0] - x for x in (-0.0055, 0.0055)]
    back_glass = end([(0.13, 1.28), (0.67, 1.28), (0.645, 1.86), (0.13, 1.875)], 0.05, False, False, 2.3)
    bonnet = top([(0, -2.462), (0.4, -2.45, 0.3), (0.66, -2.36, 0.12), (0.77, -2.0, 0.2), (0.8, -1.72, 0.05), (0.4, -1.84, 0.3), (0, -1.875)], 0.05, 0.7)
    head = both(end([(0.48, 0.74), (1.4, 0.72), (1.4, 1.0), (0.79, 0.985), (0.56, 0.9)], 0.04, True, False, 1.7), side([(-2.8, 0.4), (-2.26, 0.4), (-2.1, 1.2), (-2.8, 1.2)], 0.05))
    tail = both(end([(0.838, 0.72), (1.4, 0.72), (1.4, 1.27), (0.838, 1.27)], 0.015, False, False, 2.3), side([(2.47, 0.3), (2.8, 0.3), (2.8, 1.8), (2.47, 1.8)], 0.01))
    air = end([(0, 0.74), (0.44, 0.74), (0.47, 0.85), (0, 0.875)], 0.025, True, beyond=1.7)
    intake = end([(0, 0.28), (0.5, 0.28), (0.54, 0.4), (0, 0.4)], 0.025, True, beyond=1.7)
    front_bumper = side([(-2.9, 0), (-1.5, 0), (-1.5, 0.5), (-1.9, 0.685, 0.02), (-2.9, 0.685)], 0.02)
    rear_bumper = side([(2.9, 0), (2.02, 0), (2.02, 0.52), (2.9, 0.52)], 0.02)
    rail = lambda p: np.maximum(side([(0.9, 1.175), (2.2, 1.175), (2.2, 1.215), (0.9, 1.215)], 0.01)(p), p[:, 0] + 0.2)
    skirt = lambda p: p[:, 1] - 0.345
    band = lambda low, high: (lambda p: np.maximum(low - p[:, 1], p[:, 1] - high))
    right, left = (lambda p: -p[:, 0]), (lambda p: p[:, 0])

    panels = [
        Panel("screen-glass", grown(screen, -0.025), "glass", None, 0),
        Panel("screen-seal", screen, "rubber", None, 0.012, 0.0005),
        Panel("back-glass", grown(back_glass, -0.012), "glass", None, 0),
        Panel("back-seal", grown(back_glass, 0.012), "rubber", None, 0.012, 0.004),
        Panel("front-glass", grown(front_glass, -0.009), "glass", None, 0, -0.006),
        Panel("front-seal", grown(front_glass, 0.006), "rubber", None, 0.016, 0.0015),
        Panel("head", head, "clear", 0.0025, 0.015, lamp="head", special=headlamp(shape, [(0.7, 0.835, 0.066, "head"), (0.585, 0.795, 0.036, "head"), (0.815, 0.86, 0.034, "turn")], 0.17)),
        Panel("tail", tail, "red", 0.0025, 0.02, 0.004, inner=(0.035, "lining", 0), lamp="brake", slots=[(band(0.996, 1.004), "trim"), (band(1.126, 1.134), "trim"), (band(0.866, 0.874), "trim"), (band(1.0, 1.13), "amber"), (band(0.87, 1.0), "clear")],
              lamps=[(both(band(1.0, 1.13), right), "right"), (both(band(1.0, 1.13), left), "left"), (band(0.87, 1.0), "reverse"), (band(0.6, 0.87), "tail")]),
        Panel("air", air, "trim", 0.0025, special=grille(shape, air, (0.768, 0.798, 0.828, 0.853), 0.014)),
        Panel("intake", intake, "trim", 0.0025, special=grille(shape, intake, (0.31, 0.34, 0.37), 0.012)),
        Panel("front-door", front_door, "paint", 0.0055, inner=(0.05, "dash", 0)),
        Panel("slide", slide, "paint", 0.0055, inner=(0.04, "lining", 0)),
        Panel("seam", both(lambda p: np.abs(p[:, 0]) - 0.0055, back_door), "rubber", None, 0, -0.02, cuts=seam),
        Panel("back-door", back_door, "paint", 0.0055, inner=(0.04, "lining", 0)),
        Panel("bonnet", bonnet, "paint", 0.0045, inner=(0.022, "under", 0)),
        Panel("rail", rail, "rubber", None, 0.015, -0.012),
        Panel("front-bumper", front_bumper, "trim", 0.003, 0.02),
        Panel("rear-bumper", rear_bumper, "trim", 0.003, 0.02, inner=(0.03, "lining", 0)),
        Panel("shell", None, "paint", None, 0.02, inner=(0.04, "lining", 1.0, -0.2)),
    ]
    doors = {"door-front": front_door, "door-side": slide, "door-back": back_door, "bonnet": bonnet}
    cut_body(mesh, shape, panels, doors, *grid(spec, detail), detail)
    if detail == 0:
        engine(mesh, -2.32, -1.86, 0.93, 0.66)
        load_floor(mesh, spec, 0.53, -0.23, 2.52)
    if detail < 2:
        interior(mesh, detail, dash={"half": 0.86, "front": -1.72, "y": 1.2, "driver_x": 0.46, "floor": 0.42, "seat_z": -1.06, "rear": -0.28, "tub": 0.89, "tub_top": 1.14, "depth": 0.5}, seats=[(0.46, 0.76, -0.61), (-0.2, 0.76, -0.61), (-0.62, 0.76, -0.61)] if detail == 0 else [(0.46, 0.76, -0.61), (-0.45, 0.76, -0.61)])
        for low, high, half in ((0.42, 1.6, 0.915), (1.6, 2.0, 0.865)):
            mesh.add("body", *box((0, (low + high) / 2, -0.24), (half * 2, high - low, 0.02)), "dash")
        steering_wheel(mesh, "steer", (0.46, 1.17, -1.11), 38, 0.205, detail=detail)
        mirror(mesh, shape, -1.3, 1.36, (0.17, 0.27, 0.1), "trim", 0.1, detail, arm=(-0.07, 0.1))
        handle(mesh, "door-front-*", shape, -0.5, 1.02, "trim", 0.18)
        handle(mesh, "door-side-left", FlippedSide(shape), -0.24, 1.02, "trim", 0.18, both_sides=False)
        for z0, z1, name in ((-1.6, -0.43, "door-front-*"), (0.88, 1.1, "body"), (2.02, 2.42, "body")):
            twice(mesh, name, strip(*along_side(shape, [(z0, 0.84), (z1, 0.84)], (12, 5)[detail]), 0.085, 0.012), "trim")
        middle = strip(*along_side(shape, [(-0.33, 0.84), (0.83, 0.84)], (8, 3)[detail]), 0.085, 0.012)
        mesh.add("body", *middle, "trim")
        mesh.add("door-side-left", *placed(middle, flip=True), "trim")
        wiper(mesh, shape, (0.5, 1.19), (0.12, 1.31), ((0.4, 1.255), (-0.28, 1.33)), detail=detail)
        wiper(mesh, shape, (-0.12, 1.19), (-0.48, 1.31), ((-0.2, 1.255), (-0.72, 1.35)), detail=detail)
        mesh.add("body", *tube([shape.on_top(0.62, -0.72)[0] + (0, d, d * 0.8) for d in (-0.01, 0.02, 0.35)], [0.012, 0.004, 0.002], 6), "rubber")
        mesh.add("body", *exhaust((0.6, 0.25, 2.5), 0.03), "steel")
        for sign in (-1, 1):
            for y in (0.72, 1.36, 1.98):
                at, _ = shape.on_end(0.83 * sign, y, False)
                mesh.add("body", *box(at + (0, 0, 0.006), (0.05, 0.075, 0.03), 0.008), "trim")
        at, _ = shape.on_end(0.09, 1.1, False)
        mesh.add("door-back-right", *box(at + (0, 0, 0.012), (0.045, 0.16, 0.03), 0.01), "trim")
        at, normal = shape.on_end(0, 0.812)
        badge(mesh, "body", at - (0, 0, 0.0), normal, 0.045, "frame")
        at, normal = shape.on_end(-0.4, 1.12, False)
        badge(mesh, "door-back-left", at, normal, 0.036, "frame")
        plate(mesh, "body", shape, 0.55, True, 2, detail=detail)
        plate(mesh, "door-back-left", shape, 0.78, False, 0, x=-0.42, detail=detail)
    else:
        simple_extras(mesh, shape, (-1.3, 1.4), (0.55, 0.78), detail, "trim", (0.17, 0.27, 0.1), -0.42)
    wheel(mesh, "wheel", {
        "rim": 0.203, "slot": "cap", "face": [(0, 0.72), (0.3, 0.7), (0.42, 0.5), (0.62, 0.42), (0.8, 0.5), (0.9, 0.82), (1.0, 0.86)],
        "holes": [(10, [(0.118 + 0.016 * np.cos(a), 0.016 * np.sin(a)) for a in np.linspace(0, 6.283, 12, endpoint=False)], 0, 0.0)], "depth": 0.008, "cap": 0.17, "cap_slot": "trim", "nuts": 5, "nut_ring": 0.3,
    }, spec["wheel_radius"], 0.205, detail)
    return spec


class FlippedSide:
    """The left side of a body, for things that are only there."""

    def __init__(self, shape):
        self.shape = shape

    def on_side(self, z, y):
        point, normal = self.shape.on_side(z, y)
        return point * (-1, 1, 1), normal * (-1, 1, 1)


# --- Shared by all ------------------------------------------------------------------------------------------


GOLF_BUGGY = {"length": 2.36, "wheelbase": 1.66, "wheel_radius": 0.23, "track": 0.475}


def profile(outline, radius, width, edge=0.05):
    """A body drawn from the side as (z, y). `width` is half its width at each point, and `edge` rounds its long edges."""
    outline = rounded(outline, radius)
    return lambda p: smooth_max(distance_to(outline, p[:, [2, 1]]), np.abs(p[:, 0]) - width(p), edge)


def arch(z, radius, y=0.23):
    """Room for a wheel."""
    return lambda p: radius - np.hypot(p[:, 2] - z, p[:, 1] - y)


def golf_buggy(mesh, detail):
    """Usk Caddie: a petrol golf buggy for two, with a roof on four posts, no doors, and two bags on the back."""
    spec = GOLF_BUGGY
    axle, radius = spec["wheelbase"] / 2, spec["wheel_radius"]
    size = (0.017, 0.03, 0.06)[detail]
    fine = (0.011, 0.024, 0.06)[detail]
    sides = (10, 6, 4)[detail]
    add = lambda shape, slot, lamp="none", part="body": mesh.add(part, *shape, slot, lamp)
    pair = lambda shape, slot, lamp="none": twice(mesh, "body", shape, slot, lamp)
    line = lambda points, values: (lambda p: np.interp(p[:, 2], points, values))

    # The nose: a wedge with a raised middle that is narrow between the wheels and wide at the screen.
    wide = line((-1.16, -1.02, -0.7, -0.4), (0.4, 0.47, 0.53, 0.55))
    nose = profile([(-1.115, 0.45), (-1.13, 0.6, 0.05), (-1.06, 0.7, 0.05), (-0.78, 0.83, 0.3), (-0.46, 0.93, 0.05), (-0.4, 0.9, 0.02), (-0.44, 0.5), (-0.56, 0.36), (-0.62, 0.45)], 0.03, lambda p: wide(p) - 0.3 * np.maximum(p[:, 1] - 0.62, 0), 0.07)
    ridge = profile([(-1.1, 0.5), (-1.12, 0.66, 0.04), (-0.8, 0.875, 0.3), (-0.44, 0.965, 0.03), (-0.44, 0.6)], 0.03, line((-1.12, -0.44), (0.13, 0.33)), 0.05)
    cowl = lambda p: smooth_max(smooth_min(nose(p), ridge(p), 0.02), np.where(np.abs(p[:, 0]) > 0.2, arch(-axle, 0.3)(p), -1.0), 0.02)
    add(blob(cowl, (-0.65, 0.3, -1.2), (0.65, 1.05, -0.3), size), "paint")

    # The back: a pod under the seat that swells over the wheels, with a well for the bags.
    broad = line((-0.05, 0.3, 0.8, 1.17), (0.535, 0.575, 0.585, 0.52))
    pod = profile([(-0.02, 0.31), (-0.05, 0.54, 0.04), (0.38, 0.6, 0.1), (0.56, 0.735, 0.12), (0.95, 0.755, 0.2), (1.15, 0.68, 0.06), (1.165, 0.5, 0.05), (1.1, 0.4), (0.5, 0.31)], 0.03, lambda p: broad(p) - 0.12 * np.maximum(p[:, 1] - 0.55, 0), 0.06)
    well = lambda p: -soft_box(p, (0, 0.95, 1.05), (0.42, 0.5, 0.36), 0.05)
    tail = lambda p: smooth_max(smooth_max(pod(p), np.where(np.abs(p[:, 0]) > 0.24, arch(axle, 0.3)(p), -1.0), 0.02), well(p), 0.02)
    add(blob(tail, (-0.7, 0.2, -0.15), (0.7, 0.85, 1.25), size), "paint")

    # Black plastic: a flare over each wheel, the sills between them, and the bumpers.
    def flare(at, from_, to, inner, outer):
        def field(p):
            z, y = p[:, 2] - at, p[:, 1] - radius
            ring = np.abs(np.hypot(z, y) - 0.318) - 0.02
            angle = np.degrees(np.arctan2(y, z))
            ends = np.maximum(from_ - angle, angle - to) * 0.0055
            return smooth_max(smooth_max(ring, np.maximum(inner - p[:, 0], p[:, 0] - outer), 0.018), ends, 0.015)
        return field

    for at, from_, to in ((-axle, -4, 158), (axle, 4, 184)):
        pair(blob(flare(at, from_, to, 0.36, 0.605), (0.3, 0.1, at - 0.42), (0.68, 0.65, at + 0.42), fine), "trim")
    sill = profile([(-0.52, 0.225), (-0.52, 0.32), (0.52, 0.32), (0.52, 0.225)], 0.02, lambda p: 0.6 * np.ones(len(p)), 0.025)
    add(blob(sill, (-0.7, 0.15, -0.6), (0.7, 0.4, 0.6), (0.02, 0.035, 0.07)[detail]), "trim")
    bow = lambda p: p + np.column_stack([np.zeros(len(p)), np.zeros(len(p)), -0.36 * p[:, 0] ** 2])
    front = lambda p: smooth_min(soft_box(bow(p), (0, 0.405, -1.12), (0.575, 0.06, 0.055), 0.045), soft_box(bow(p), (0, 0.29, -1.1), (0.23, 0.09, 0.05), 0.035), 0.03)
    add(blob(front, (-0.62, 0.15, -1.24), (0.62, 0.5, -0.85), size), "trim")
    rear = lambda p: soft_box(p, (0, 0.36, 1.125), (0.5, 0.06, 0.055), 0.04)
    add(blob(rear, (-0.6, 0.25, 1.0), (0.6, 0.48, 1.24), size), "trim")

    # Underneath: a frame, the engine and the axles.
    add(box((0, 0.27, 0), (0.44, 0.13, 2.0)), "under")
    add(box((0, 0.42, 0.42), (0.9, 0.3, 0.55)), "under")
    add(box((0, 0.5, -0.8), (0.38, 0.4, 0.5)), "under")
    if detail < 2:
        for z in (-axle, axle):
            add(tube([(-0.44, radius, z), (0.44, radius, z)], 0.028, 6), "steel")

    # The floor, the board for the feet, the dash and the pedals.
    add(box((0, 0.326, -0.22), (1.08, 0.02, 0.5), 0.004), "rubber")
    add(box((0, 0.42, -0.52), (1.0, 0.24, 0.02), 0.004, pitch(-32)), "rubber")
    if detail == 0:
        for x in np.linspace(-0.45, 0.45, 13):
            add(box((x, 0.338, -0.22), (0.022, 0.006, 0.42), 0.002), "trim")
        for x, w in ((0.36, 0.075), (0.23, 0.1)):
            add(box((x, 0.44, -0.475), (w, 0.13, 0.018), 0.006, pitch(-32)), "steel")
    dash = profile([(-0.46, 0.7), (-0.47, 0.955, 0.03), (-0.36, 0.955, 0.04), (-0.325, 0.88, 0.03), (-0.37, 0.7, 0.03)], 0.02, lambda p: 0.52 * np.ones(len(p)), 0.03)
    if detail < 2:
        hollow = lambda p: np.minimum(soft_box(p, (-0.28, 0.875, -0.3), (0.17, 0.05, 0.1), 0.02), np.hypot(p[:, 0] - 0.0, p[:, 2] + 0.395) - 0.036 + 50 * np.maximum(0.88 - p[:, 1], 0))
        shelf = lambda p: np.maximum(dash(p), -hollow(p))
    add(blob(shelf if detail < 2 else dash, (-0.6, 0.6, -0.55), (0.6, 1.05, -0.25), size), "dash")

    # The seat: two places side by side, with a gap between their backs.
    place = seat(0.5, 0.42, 14, True, (), size=(0.022, 0.04, 0.08)[detail])
    for x in (-0.262, 0.262):
        add(placed(place, (x, 0.6, 0.41)), "vinyl")
    if detail == 0:
        for x in (-0.262, 0.262):
            for dx in (-0.08, 0.08):
                seam = [(x + dx, 0.6 + 0.085 + 0.003, z) for z in (-0.02, 0.1)]
                add(tube([(px, py + 0.0, pz) for px, py, pz in seam], 0.003, 4), "lining")
    back = profile([(0.5, 0.6), (0.555, 1.02), (0.585, 1.02), (0.56, 0.6)], 0.01, lambda p: 0.5 * np.ones(len(p)), 0.012)
    add(blob(back, (-0.6, 0.5, 0.42), (0.6, 1.1, 0.66), (0.018, 0.035, 0.07)[detail]), "trim")
    # Something to hold on to at each end of it.
    loop = rounded([(0.02, 0.56), (0.05, 0.83, 0.12), (0.33, 0.83, 0.14), (0.44, 0.58)], 0)
    loop = loop[:: (1, 3, 8)[detail]]
    pair(tube([(0.56, y, z) for z, y in loop], 0.014, sides), "rubber")

    # The roof and what carries it: a thick moulding with round corners, a gutter along its edge and two ribs.
    plan = rounded([(-0.6, -0.62), (0.6, -0.62), (0.6, 0.98), (-0.6, 0.98)], 0.17)
    rise = lambda p: 1.765 + 0.04 * (1 - (p[:, 0] / 0.6) ** 2) + 0.035 * (1 - ((p[:, 2] - 0.18) / 0.8) ** 2)

    def roof(p):
        out, up = distance_to(plan, p[:, [0, 2]]), p[:, 1] - rise(p)
        rib = 0.011 * smooth_step(0.05, 0.02, np.abs(np.abs(p[:, 0]) - 0.27)) * smooth_step(-0.1, -0.2, out)
        gutter = 0.012 * smooth_step(0.022, 0.008, np.abs(out + 0.075))
        shell = smooth_max(up - rib + gutter, out, 0.03)
        hollow = np.maximum(np.maximum(up + 0.03, out + 0.03), -0.055 - up)
        return np.maximum(np.maximum(shell, -0.058 - up), -np.maximum(hollow, -1.0))

    add(blob(roof, (-0.7, 1.62, -0.75), (0.7, 1.9, 1.1), (0.018, 0.035, 0.07)[detail]), "trim")
    pair(tube([(0.51, 0.42, -0.5), (0.525, 0.88, -0.475), (0.535, 1.3, -0.38), (0.53, 1.745, -0.285)], 0.021, sides), "trim")
    pair(tube([(0.5, 0.62, 0.6), (0.52, 1.1, 0.64), (0.53, 1.745, 0.74)], 0.021, sides), "trim")
    if detail < 2:
        add(tube([(-0.52, 1.2, 0.65), (0.52, 1.2, 0.65)], 0.014, sides), "trim")
        add(tube([(-0.53, 1.745, -0.285), (0.53, 1.745, -0.285)], 0.014, sides), "trim")
        add(tube([(-0.53, 1.745, 0.74), (0.53, 1.745, 0.74)], 0.014, sides), "trim")

    # The lower half of a screen that folds down, clipped to the front posts.
    low, high = np.array((0, 0.95, -0.478)), np.array((0, 1.37, -0.385))
    lean = np.degrees(np.arctan2(high[2] - low[2], high[1] - low[1]))
    add(box((low + high) / 2, (1.0, np.linalg.norm(high - low), 0.006), 0.0, pitch(lean)), "glass")
    for at in (low, high):
        add(tube([(-0.5, at[1], at[2]), (0.5, at[1], at[2])], 0.008, sides), "trim")
    if detail == 0:
        for share in (0.12, 0.88):
            at = low + (high - low) * share
            pair(box(at + (0.505, 0, 0.0), (0.05, 0.045, 0.035), 0.008), "rubber")

    # The wheel on its column.
    centre, tilt, ring = (0.27, 1.06, -0.09), 40, 0.175
    if detail < 2:
        steering_wheel(mesh, "steer", centre, tilt, ring, detail)
        add(tube([(0.27, 1.04, -0.115), (0.27, 0.78, -0.33), (0.27, 0.5, -0.5)], 0.024, sides), "dash")
        add(box((0.27, 0.93, -0.3), (0.13, 0.08, 0.035), 0.01, pitch(-30)), "gauge")
    else:
        turn = np.linspace(0, 2 * np.pi, 8, endpoint=False)
        add(placed(tube(np.column_stack([np.cos(turn) * ring, np.sin(turn) * ring, turn * 0]), 0.016, 3, closed=True), centre, pitch(-tilt)), "rubber")

    # Lamps: at the front two bulbs and an indicator in a dark panel that sweeps back, and at the back a red and an amber one.
    on = lambda field, area, out: (lambda p: np.maximum(np.maximum(field(p) - out, -field(p) - 0.03), area(p)))
    for sign, own in ((1, "right"), (-1, "left")):
        swept = rounded([(0.19, 0.555), (0.43, 0.55), (0.46, 0.66), (0.4, 0.675), (0.24, 0.625)], 0.02)
        panel = lambda p: np.maximum(distance_to(swept, np.column_stack([p[:, 0] * sign, p[:, 1]])), p[:, 2] + 0.85)
        low_, high_ = sorted((0.14 * sign, 0.52 * sign))
        add(blob(on(cowl, panel, 0.004), (low_, 0.48, -1.2), (high_, 0.74, -0.8), fine), "trim")
        for x, y, r, slot, lamp in ((0.355, 0.607, 0.036, "clear", "head"), (0.27, 0.592, 0.024, "clear", "head"), (0.425, 0.62, 0.02, "amber", own)):
            disc = lambda p: np.hypot(p[:, 0] - x * sign, p[:, 1] - y) - r
            add(blob(on(cowl, disc, 0.009), (x * sign - r - 0.03, y - r - 0.03, -1.2), (x * sign + r + 0.03, y + r + 0.03, -0.8), min(fine, r * 0.4)), slot, lamp)
        for x, w, slot, lamp in ((0.44, 0.05, "red", "brake"), (0.365, 0.02, "amber", own)):
            patch = lambda p: soft_box(p, (x * sign, 0.6, 1.14), (w, 0.04, 0.1), 0.02)
            add(blob(on(tail, patch, 0.006), (x * sign - 0.09, 0.5, 1.0), (x * sign + 0.09, 0.7, 1.25), fine), slot, lamp)
    # The maker's mark is a bar in a square frame. The gap round the bonnet runs along the raised middle.
    if detail < 2:
        from surface import settle
        path = np.array([(0.2, 0.95, -0.47), (0.27, 0.94, -0.55), (0.27, 0.86, -0.72), (0.235, 0.78, -0.92), (0.17, 0.7, -1.06), (0.12, 0.655, -1.12), (0.0, 0.65, -1.13)])
        t = np.linspace(0, len(path) - 1, (34, 12)[detail])
        path = np.column_stack([np.interp(t, np.arange(len(path)), path[:, i]) for i in range(3)])
        pair(tube(settle(cowl, path, 8), 0.0045, 5), "rubber")
        at = settle(cowl, np.array([(0.0, 0.59, -1.13)]))[0]
        badge(mesh, "body", at + (0, 0, -0.002), (0, 0.12, -1), 0.034, "frame")
        for sign in (-1, 1):
            line_ = settle(tail, np.array([(0.6 * sign, 0.47, z) for z in np.linspace(0.02, 0.46, 8)]))
            add(tube(line_, 0.006, 4), "chrome")
    add(box((0, 0.456, 0.93), (0.8, 0.012, 0.38), 0.003), "rubber")

    golf_bags(mesh, detail)
    wheel(mesh, "wheel", {
        "rim": 0.108, "slot": "alloy", "face": [(0, 0.62), (0.3, 0.64), (0.62, 0.72), (0.88, 0.82), (0.95, 0.9), (1.0, 0.88)],
        "holes": [(10, [(0.045, -0.006), (0.088, -0.0125), (0.093, 0.0), (0.088, 0.0125), (0.045, 0.006)], 0.004, 0.0)], "depth": 0.02, "cap": 0.3, "cap_slot": "trim",
    }, radius, 0.21, detail)
    return spec


def golf_bags(mesh, detail):
    """Two bags of clubs that stand in the well at the back, strapped to a bar."""
    sides = (18, 10, 6)[detail]
    lean = pitch(9)
    for n, (x, bag, trim_) in enumerate(((0.2, "cloth", "vinyl"), (-0.2, "dash", "red"))):
        foot = np.array((x, 0.47, 0.87))
        add = lambda shape, slot: mesh.add("body", *placed(shape, foot, lean), slot)
        rings = [(0.0, 0.0), (0.0, 0.105), (0.05, 0.112), (0.3, 0.105), (0.62, 0.112), (0.76, 0.122), (0.8, 0.12), (0.8, 0.1), (0.77, 0.0)]
        add(turned(rings, sides, 40, "y"), bag)
        if detail == 2:
            add(box((0, 0.88, 0), (0.15, 0.2, 0.13)), "steel")
            continue
        for y in (0.06, 0.74):
            add(turned([(y - 0.025, 0.112), (y - 0.022, 0.127), (y + 0.022, 0.127), (y + 0.025, 0.112)], sides, 30, "y"), trim_)
        add(blob(lambda p: soft_box(p, (0, 0.3, 0.12), (0.075, 0.19, 0.05), 0.035), (-0.12, 0.05, 0.02), (0.12, 0.55, 0.22), (0.02, 0.04)[detail]), bag)
        add(tube([(0.02, 0.18, 0.165), (0.02, 0.42, 0.172)], 0.004, 4), "chrome")
        # Woods in knitted covers at the back of the bag, irons in front of them, and a putter.
        clubs = ((-0.06, 0.05, 1.12, "wood"), (0.01, 0.06, 1.17, "wood"), (0.065, 0.045, 1.09, "wood"), (-0.07, -0.02, 0.98, "iron"), (-0.03, -0.035, 1.0, "iron"), (0.015, -0.03, 0.97, "iron"), (0.06, -0.02, 0.99, "iron"), (0.03, -0.07, 0.95, "iron"))
        for i, (cx, cz, top_, kind) in enumerate(clubs if detail == 0 else clubs[::2]):
            end_ = np.array((cx * 1.35, top_, cz * 1.3))
            add(tube([(cx, 0.7, cz), end_], 0.0055, 5 if detail == 0 else 3), "chrome")
            if kind == "wood":
                cover = lambda p, end_=end_: smooth_min(soft_box(p, end_ + (0.012, 0.0, 0.01), (0.042, 0.035, 0.05), 0.033), soft_box(p, end_ + (0, -0.07, 0), (0.02, 0.07, 0.02), 0.018), 0.03)
                add(blob(cover, end_ - (0.08, 0.18, 0.09), end_ + (0.09, 0.08, 0.1), (0.014, 0.03)[detail]), ("vinyl", "cloth", "red")[(i + n) % 3])
            else:
                turn = pitch(20 + i * 7) @ np.array([[np.cos(i), 0, np.sin(i)], [0, 1, 0], [-np.sin(i), 0, np.cos(i)]])
                add(extruded_head(end_, turn), "steel")
    if detail < 2:
        mesh.add("body", *tube([(-0.36, 1.02, 0.64), (-0.34, 1.02, 0.86), (-0.2, 1.02, 1.085), (0, 1.02, 0.9), (0.2, 1.02, 1.085), (0.34, 1.02, 0.86), (0.36, 1.02, 0.64)], 0.008, 5), "rubber")


def extruded_head(at, turn):
    """The head of an iron."""
    return placed(extruded([(-0.045, -0.02), (-0.045, 0.012), (0.01, 0.045), (0.022, 0.03), (0.012, -0.02)], 0.006, 0.002), at, turn)


def grid(spec, detail):
    """The space that the body fills, and the size of its triangles before they are simplified."""
    x, z = spec["half_width"] + 0.1, spec["length"] / 2 + 0.12
    return ((-x, 0.03, -z), (x, spec.get("height", 1.5) + 0.1, z)), (0.024, 0.042, 0.075)[min(detail, 2)]


def exhaust(at, radius):
    return tube([np.array(at) + (0, 0.01, -0.25), np.array(at) + (0, 0.0, -0.06), at], radius, 10)


def interior(mesh, detail, dash, seats, bench=None, shelf=None):
    dashboard(mesh, dash, detail)
    size = (0.03, 0.055)[detail]
    chair = seat(0.5, 0.58, 20, size=size)
    for x, y, z in seats:
        mesh.add("body", *placed(chair, (x, y, z)), "cloth")
        if detail == 0:  # The posts of the headrest.
            for side in (-0.05, 0.05):
                mesh.add("body", *placed(tube([(side, 0.56, 0.02), (side, 0.72, -0.08)], [0.007, 0.007], 5), (x, y, z), pitch(20)), "chrome")
        mesh.add("body", *box((x, dash["floor"] + 0.08, z - 0.22), (0.4, 0.16, 0.42)), "rubber")
    if bench:
        y, z, width = bench
        mesh.add("body", *placed(seat(width, 0.55, 18, True, (-width * 0.3, width * 0.3), size=size * 1.3), (0, y, z)), "cloth")
    if shelf:
        front, rear, y, half = shelf
        mesh.add("body", *box((0, y, (front + rear) / 2), (half * 2, 0.012, rear - front)), "dash")


def load_floor(mesh, spec, y, front, rear):
    """The floor of the boot: narrow between the wheels, and clear of the rounded corners behind them."""
    near, far = (spec["wheelbase"] / 2 + d * (spec["arch"][1] + 0.02) for d in (-1, 1))
    wide, narrow = spec["half_width"] - 0.06, spec["half_width"] - 0.36
    for start, end_, half in ((front, near, wide), (max(front, near), far, narrow), (far, rear, wide - 0.2)):
        if end_ > start:
            mesh.add("body", *box((0, y, (start + end_) / 2), (half * 2, 0.012, end_ - start)), "lining")


def engine(mesh, front, rear, top, half):
    """Enough to fill the hole under an open bonnet: a block with a cover, a battery, a tank and a radiator."""
    middle, length = (front + rear) / 2, rear - front
    for centre, size, bevel, slot in (
        ((0, top - 0.17, middle), (half * 0.95, 0.24, length * 0.62), 0.03, "steel"),
        ((0.02, top - 0.035, middle), (half * 0.62, 0.06, length * 0.5), 0.02, "trim"),
        ((0.02, top, middle), (half * 0.3, 0.012, length * 0.16), 0.004, "badge"),
        ((-half * 0.72, top - 0.09, rear - length * 0.22), (0.19, 0.18, 0.24), 0.01, "rubber"),
        ((half * 0.76, top - 0.08, rear - length * 0.2), (0.17, 0.13, 0.17), 0.03, "lining"),
        ((half * 0.72, top - 0.13, front + length * 0.2), (0.2, 0.16, 0.2), 0.03, "trim"),
        ((0, top - 0.17, front + 0.02), (half * 1.5, 0.3, 0.04), 0.008, "trim"),
    ):
        mesh.add("body", *box(centre, size, bevel), slot)
    for sign in (-1, 1):
        mesh.add("body", *tube([(sign * half * 0.3, top - 0.06, front + 0.03), (sign * half * 0.42, top - 0.02, front + length * 0.2), (sign * half * 0.3, top - 0.08, middle)], 0.022, 7), "rubber")


def simple_extras(mesh, shape, mirror_at, plates, detail, slot="paint", size=(0.2, 0.13, 0.1), rear_x=0.0):
    """The few fittings that still count from far away."""
    at, _ = shape.on_side(*mirror_at)
    twice(mesh, "body", box(at + (size[0] / 2 + 0.03, 0.035, 0), size), slot)
    for y, front in zip(plates, (True, False)):
        plate(mesh, "body", shape, y, front, x=0.0 if front else rear_x, detail=detail)
