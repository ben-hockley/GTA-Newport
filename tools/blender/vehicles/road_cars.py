"""The tables of the cars that `passenger.py` draws. Metres, with the origin on the ground midway between the axles.

Outlines are drawn as (z, y) from the side, (x, y) on the ends and (x, z) from above. A third number is the radius of
that corner. docs/vehicle-spec.md explains the rest.
"""

import numpy as np

from fittings import lettering, on_bonnet, on_flank, on_plane, on_tail
from parts import blob, box, soft_box
from passenger import across, band, flank, passenger, spokes
from surface import both, either, end, smooth_max, top


def reflectors(low, high, inner, outer, lip=0.0):
    """Two red strips on the back bumper, and bare plastic below `lip`."""
    return [(both(band(low, high), across(inner, outer)), "red"), (lambda p: p[:, 1] - lip, "trim")]


SUPERMINI = {
    "length": 3.55, "half_width": 0.81, "clearance": 0.17, "wheelbase": 2.36, "wheel_radius": 0.285, "track": 0.685,
    "arch": (0.335, 0.335), "flare": 0.016, "flare_width": 0.06,
    "half": [(-1.78, 0.72), (-1.55, 0.76), (-1.15, 0.78), (-0.5, 0.79), (0.6, 0.792), (1.15, 0.785), (1.55, 0.75), (1.78, 0.7)],
    "section": [(0.17, 0.94), (0.34, 0.98), (0.6, 1.0), (0.8, 0.985), (0.97, 0.94), (1.1, 0.89)],
    "swages": [([(-1.7, 0.62), (0, 0.72), (1.7, 0.84)], 0.007, 0.02)],
    "top": [(-1.8, 0.68), (-1.62, 0.79), (-1.35, 0.88), (-1.05, 0.945), (-0.8, 0.975), (1.0, 1.0), (1.8, 0.99)],
    "crown": 0.045,
    "nose": [(0.15, -1.7), (0.3, -1.755), (0.5, -1.775), (0.66, -1.755), (0.82, -1.66), (1.0, -1.5)], "nose_sweep": (0.2, 2.8),
    "tail": [(0.15, 1.69), (0.32, 1.755), (0.54, 1.775), (0.7, 1.74), (1.0, 1.69), (1.15, 1.66)], "tail_sweep": (0.12, 2.4),
    "radii": {"nose": 0.26, "tail": 0.24, "shoulder": 0.13, "belt": 0.06, "pillar": 0.14, "roof": 0.14},
    "cabin_half": [(-1.0, 0.70), (-0.3, 0.745), (0.8, 0.745), (1.35, 0.71), (1.7, 0.67)],
    "lean": [(0.8, 0.0), (0.96, 0.0), (1.18, 0.045), (1.38, 0.11), (1.54, 0.18)],
    "screen": [(0.78, -1.1), (0.96, -1.04), (1.4, -0.34), (1.54, -0.14)], "screen_sweep": 0.17,
    "back": [(0.8, 1.7), (0.98, 1.68), (1.4, 1.43), (1.54, 1.34)], "back_sweep": 0.08,
    "cabin_floor": 0.55, "height": 1.49, "roof": [(-0.5, 1.4), (-0.15, 1.455), (0.3, 1.487), (0.9, 1.475), (1.5, 1.41)], "roof_crown": 0.06,
    "style": {
        "sill": 0.27, "belt": 1.01, "door_top": 1.4, "doors": (-0.8, 0.22, 1.18, 0.94),
        "screen_glass": [(0, 0.985), (0.36, 0.99), (0.62, 1.015, 0.05), (0.5, 1.39, 0.08), (0, 1.425)],
        "back_glass": [(0, 1.03), (0.46, 1.03, 0.05), (0.53, 1.07, 0.05), (0.44, 1.35, 0.07), (0, 1.375)],
        "lid": [(0, 0.5), (0.48, 0.5, 0.05), (0.52, 0.66, 0.05), (0.6, 1.0, 0.08), (0.49, 1.4, 0.09), (0, 1.425)],
        "bonnet": [(0, -1.66), (0.3, -1.63, 0.3), (0.52, -1.5, 0.16), (0.66, -1.2, 0.2), (0.69, -0.95, 0.03), (0.4, -1.03, 0.3), (0, -1.06)],
        "head": [(0.36, 0.62), (0.55, 0.585), (1.2, 0.62), (1.2, 0.94), (0.7, 0.88, 0.1), (0.46, 0.79, 0.08)], "head_round": 0.06, "head_side": [(-2.2, 0.3), (-1.42, 0.3), (-1.3, 1.1), (-2.2, 1.1)],
        "bowls": [(0.55, 0.705, 0.07, "head"), (0.66, 0.79, 0.032, "turn")],
        "tail": [(0.555, 0.7), (1.2, 0.68), (1.2, 1.2), (0.6, 1.2), (0.605, 1.0)], "tail_side": [(1.52, 0.3), (2.3, 0.3), (2.3, 1.6), (1.4, 1.6)],
        "tail_parts": ([(band(0.79, 0.87), "amber"), (band(0.72, 0.79), "clear")], [(band(0.79, 0.87), "turn"), (band(0.72, 0.79), "reverse")]),
        "grilles": {"air": ([(0, 0.62), (0.24, 0.615, 0.02), (0.22, 0.665, 0.02), (0, 0.675)], (0.645,), 0.01, "chrome"), "intake": ([(0, 0.235), (0.42, 0.245, 0.04), (0.36, 0.36, 0.05), (0, 0.375)], (0.27, 0.305, 0.34), 0.009, "trim")},
        "fog": ([(0.52, 0.27), (0.62, 0.28), (0.61, 0.37), (0.53, 0.365)], [(0.57, 0.32, 0.032, "none")]),
        "front_bumper": [(-2.4, 0), (-1.15, 0), (-1.15, 0.4), (-1.4, 0.58, 0.02), (-2.4, 0.585)], "rear_bumper": [(2.4, 0), (1.15, 0), (1.15, 0.42), (1.42, 0.5, 0.02), (2.4, 0.5)],
        "rear_slots": reflectors(0.4, 0.43, 0.42, 0.58, 0.275),
        "flap": (1.32, 0.9), "engine": (-1.5, -1.12, 0.72, 0.5), "load": (0.42, 1.2, 1.68), "cabin_end": 1.45,
        "seat": (0.34, 0.4, 0.13), "bench": (0.44, 1.02, 1.12), "shelf": (1.24, 1.56, 0.97, 0.55), "wheel_at": (0.34, 0.94, -0.33), "handle": 0.87,
        "mirror": (-0.6, 1.02), "badge": (0.75, 0.955, 0.036), "front_plate": 0.485, "rear_plate": 0.74, "rear_wiper": True, "exhausts": [(0.45, 0.21)], "aerial": 1.05, "wiper": 0.085,
        "wheel": {"rim": 0.18, "slot": "cap", "face": [(0, 0.8), (0.3, 0.82), (0.6, 0.7), (0.85, 0.76), (0.94, 0.92), (1.0, 0.86)],
                  "holes": [(6, [(0.075, -0.012), (0.14, -0.04), (0.152, 0.0), (0.14, 0.04), (0.075, 0.012)], 0.012, 0.0)], "depth": 0.016, "cap": 0.22, "cap_slot": "cap"}, "tyre": 0.17,
    },
}

ESTATE = {
    "length": 4.72, "half_width": 0.905, "clearance": 0.16, "wheelbase": 2.74, "wheel_radius": 0.325, "track": 0.775,
    "arch": (0.378, 0.378), "flare": 0.011, "flare_width": 0.045,
    "half": [(-2.36, 0.78), (-2.1, 0.845), (-1.5, 0.885), (-0.6, 0.892), (1.0, 0.893), (1.7, 0.88), (2.15, 0.85), (2.36, 0.81)],
    "section": [(0.16, 0.945), (0.35, 0.98), (0.62, 1.0), (0.82, 0.985), (0.98, 0.95), (1.1, 0.91)],
    "swages": [([(-2.3, 0.68), (0, 0.79), (2.3, 0.88)], 0.011, 0.012), ([(-1.0, 0.36), (1.0, 0.4)], 0.006, 0.03)],
    "top": [(-2.4, 0.66), (-2.2, 0.77), (-1.8, 0.87), (-1.2, 0.95), (-0.85, 0.985), (1.0, 1.01), (2.4, 1.01)],
    "crown": 0.04,
    "nose": [(0.15, -2.27), (0.3, -2.34), (0.5, -2.36), (0.65, -2.33), (0.8, -2.22), (0.95, -2.05)], "nose_sweep": (0.2, 2.6),
    "tail": [(0.15, 2.26), (0.32, 2.34), (0.56, 2.36), (0.66, 2.31), (1.0, 2.27), (1.15, 2.22)], "tail_sweep": (0.1, 2.6),
    "soft": {"tail": 0.06},
    "radii": {"nose": 0.24, "tail": 0.18, "shoulder": 0.1, "belt": 0.05, "pillar": 0.1, "roof": 0.1},
    "cabin_half": [(-1.0, 0.79), (-0.3, 0.832), (1.2, 0.832), (1.9, 0.8), (2.25, 0.76)],
    "lean": [(0.8, 0.0), (0.97, 0.0), (1.18, 0.055), (1.36, 0.125), (1.52, 0.2)],
    "screen": [(0.8, -1.05), (0.98, -0.98), (1.39, -0.23), (1.54, 0.03)], "screen_sweep": 0.17,
    "back": [(0.8, 2.29), (1.0, 2.25), (1.38, 1.96), (1.54, 1.84)], "back_sweep": 0.08,
    "cabin_floor": 0.58, "height": 1.47, "roof": [(-0.4, 1.38), (-0.05, 1.435), (0.4, 1.467), (1.1, 1.46), (2.1, 1.39)], "roof_crown": 0.055,
    "style": {
        "sill": 0.265, "belt": 1.025, "door_top": 1.375, "doors": (-0.76, 0.33, 1.36, 1.1), "lean_back": 0.04,
        "quarter": [(1.4, 1.035), (2.0, 1.065, 0.05), (1.86, 1.26, 0.09), (1.76, 1.325, 0.05), (1.17, 1.33)],
        "screen_glass": [(0, 1.0), (0.4, 1.005), (0.72, 1.03, 0.05), (0.57, 1.36, 0.07), (0, 1.395)],
        "back_glass": [(0, 1.055), (0.56, 1.055, 0.04), (0.63, 1.09, 0.04), (0.53, 1.325, 0.06), (0, 1.35)], "back_from": 1.6,
        "lid": [(0, 0.6), (0.5, 0.6, 0.03), (0.545, 0.72, 0.05), (0.71, 1.02, 0.08), (0.59, 1.38, 0.08), (0, 1.405)],
        "bonnet": [(0, -2.2), (0.4, -2.17, 0.3), (0.68, -2.0, 0.16), (0.76, -1.6, 0.3), (0.79, -0.88, 0.03), (0.4, -0.97, 0.3), (0, -1.0)],
        "head": [(0.42, 0.655), (0.6, 0.615), (1.3, 0.63), (1.3, 0.9), (0.72, 0.785), (0.43, 0.725)], "head_side": [(-2.6, 0.3), (-1.86, 0.3), (-1.78, 1.1), (-2.6, 1.1)],
        "bowls": [(0.66, 0.692, 0.048, "head"), (0.53, 0.688, 0.036, "head"), (0.755, 0.715, 0.03, "turn")],
        "tail": [(0.5, 0.79), (1.2, 0.77), (1.2, 1.0), (0.47, 0.955)], "tail_side": [(2.02, 0.3), (2.7, 0.3), (2.7, 1.6), (1.98, 1.6)],
        "tail_parts": ([(both(band(0.7, 0.85), across(0.72, 0.8)), "amber"), (both(band(0.7, 0.85), across(0.3, 0.72)), "clear")],
                       [(both(band(0.7, 0.85), across(0.72, 0.8)), "turn"), (both(band(0.7, 0.85), across(0.3, 0.72)), "reverse")]),
        "grilles": {"air": ([(0, 0.6), (0.33, 0.605, 0.02), (0.4, 0.715, 0.03), (0, 0.74)], (0.632, 0.662, 0.692), 0.012, "chrome"), "intake": ([(0, 0.225), (0.52, 0.235, 0.04), (0.46, 0.36, 0.05), (0, 0.375)], (0.26, 0.295, 0.33), 0.01, "trim")},
        "fog": ([(0.6, 0.25), (0.74, 0.27), (0.72, 0.37), (0.6, 0.355)], [(0.665, 0.312, 0.034, "none")]),
        "front_bumper": [(-2.8, 0), (-1.4, 0), (-1.4, 0.42), (-1.76, 0.58, 0.02), (-2.8, 0.59)], "rear_bumper": [(2.8, 0), (1.4, 0), (1.4, 0.42), (1.8, 0.595, 0.02), (2.8, 0.595)],
        "rear_slots": reflectors(0.355, 0.39, 0.5, 0.68, 0.31),
        "flap": (1.76, 0.965), "engine": (-2.04, -1.12, 0.74, 0.62), "load": (0.45, 1.3, 2.24), "cabin_end": 1.6, "lined_from": 1.0,
        "seat": (0.38, 0.38, 0.22), "bench": (0.4, 1.1, 1.32), "shelf": (1.4, 2.1, 0.96, 0.66), "wheel_at": (0.38, 0.93, -0.23), "handle": 0.885,
        "mirror": (-0.55, 1.04), "badge": (0.782, 0.985, 0.032), "mark": "bars", "badge_on": "bonnet", "front_plate": 0.48, "rear_plate": 0.8, "rear_wiper": True, "exhausts": [(0.52, 0.2)], "aerial": 1.72,
        "rails": (0.6, 0.0, 1.85, "alloy"), "window_trim": "chrome", "wheel": spokes(7, 0.215, 0.42), "tyre": 0.205,
    },
}

SUV = {
    "length": 4.62, "half_width": 0.95, "clearance": 0.22, "wheelbase": 2.68, "wheel_radius": 0.37, "track": 0.805,
    "arch": (0.43, 0.43), "flare": 0.02, "flare_width": 0.08,
    "half": [(-2.31, 0.83), (-2.05, 0.885), (-1.5, 0.918), (-0.6, 0.925), (1.0, 0.926), (1.7, 0.918), (2.1, 0.89), (2.31, 0.86)],
    "section": [(0.2, 0.945), (0.42, 0.98), (0.75, 1.0), (1.0, 0.985), (1.18, 0.95), (1.35, 0.91)],
    "swages": [([(-2.3, 0.92), (0, 0.98), (2.3, 1.02)], 0.012, 0.015)],
    "top": [(-2.35, 0.9), (-2.15, 1.0), (-1.8, 1.06), (-1.2, 1.12), (-0.9, 1.145), (1.0, 1.18), (2.4, 1.18)],
    "crown": 0.035,
    "nose": [(0.2, -2.18), (0.36, -2.28), (0.6, -2.31), (0.85, -2.3), (1.0, -2.23), (1.12, -2.08)], "nose_sweep": (0.17, 2.8),
    "tail": [(0.2, 2.2), (0.4, 2.29), (0.66, 2.31), (0.76, 2.27), (1.15, 2.24), (1.35, 2.18)], "tail_sweep": (0.08, 2.8),
    "radii": {"nose": 0.2, "tail": 0.17, "shoulder": 0.1, "belt": 0.05, "pillar": 0.1, "roof": 0.1},
    "cabin_half": [(-1.0, 0.82), (-0.3, 0.858), (1.2, 0.858), (1.9, 0.835), (2.2, 0.8)],
    "lean": [(0.9, 0.0), (1.13, 0.0), (1.4, 0.055), (1.64, 0.115), (1.84, 0.18)],
    "screen": [(0.95, -1.05), (1.14, -0.98), (1.65, -0.34), (1.84, -0.1)], "screen_sweep": 0.15,
    "back": [(0.95, 2.26), (1.18, 2.23), (1.66, 1.99), (1.84, 1.9)], "back_sweep": 0.07,
    "cabin_floor": 0.7, "height": 1.76, "roof": [(-0.45, 1.67), (-0.1, 1.72), (0.4, 1.752), (1.2, 1.745), (2.1, 1.68)], "roof_crown": 0.05,
    "style": {
        "sill": 0.36, "belt": 1.2, "door_top": 1.655, "doors": (-0.78, 0.31, 1.38, 1.18), "skirt": 0.42, "cladding": 0.055,
        "quarter": [(1.44, 1.21), (1.98, 1.25, 0.05), (1.88, 1.53, 0.08), (1.8, 1.605, 0.04), (1.24, 1.61)],
        "screen_glass": [(0, 1.16), (0.4, 1.165), (0.75, 1.19, 0.05), (0.62, 1.63, 0.07), (0, 1.66)],
        "back_glass": [(0, 1.24), (0.58, 1.24, 0.05), (0.67, 1.28, 0.05), (0.58, 1.6, 0.07), (0, 1.625)], "back_from": 1.6,
        "lid": [(0, 0.71), (0.56, 0.71, 0.03), (0.61, 0.83, 0.05), (0.75, 1.2, 0.06), (0.64, 1.665, 0.08), (0, 1.69)],
        "bonnet": [(0, -2.17), (0.45, -2.14, 0.3), (0.76, -1.98, 0.12), (0.8, -1.5, 0.3), (0.82, -0.88, 0.03), (0.4, -0.97, 0.3), (0, -1.0)], "bonnet_above": 0.8,
        "head": [(0.47, 0.82), (1.3, 0.8), (1.3, 0.995), (0.5, 0.965)], "head_side": [(-2.6, 0.3), (-1.94, 0.3), (-1.9, 1.3), (-2.6, 1.3)],
        "bowls": [(0.72, 0.89, 0.056, "head"), (0.585, 0.89, 0.05, "head"), (0.81, 0.9, 0.028, "turn")],
        "tail": [(0.735, 0.86), (1.3, 0.86), (1.3, 1.24), (0.77, 1.24)], "tail_side": [(2.03, 0.3), (2.7, 0.3), (2.7, 1.8), (1.98, 1.8)],
        "tail_parts": ([(band(0.95, 1.04), "amber"), (band(0.8, 0.95), "clear")], [(band(0.95, 1.04), "turn"), (band(0.8, 0.95), "reverse")]),
        "grilles": {"air": ([(0, 0.72), (0.4, 0.725, 0.03), (0.43, 0.96, 0.03), (0, 0.985)], (0.78, 0.85, 0.92), 0.028, "chrome"), "intake": ([(0, 0.32), (0.6, 0.33, 0.04), (0.55, 0.45, 0.05), (0, 0.46)], (0.355, 0.39, 0.425), 0.011, "trim")},
        "fog": ([(0.66, 0.5), (0.8, 0.52), (0.79, 0.62), (0.665, 0.61)], [(0.728, 0.562, 0.036, "none")]),
        "front_bumper": [(-2.8, 0), (-1.4, 0), (-1.4, 0.5), (-1.78, 0.7, 0.02), (-2.8, 0.71)], "rear_bumper": [(2.8, 0), (1.4, 0), (1.4, 0.5), (1.78, 0.7, 0.02), (2.8, 0.7)], "lip": 0.49,
        "rear_slots": reflectors(0.54, 0.58, 0.55, 0.76),
        "flap": (1.79, 1.115), "engine": (-2.0, -1.12, 0.88, 0.64), "load": (0.6, 1.3, 2.18), "cabin_end": 1.6, "lined_from": 1.0,
        "seat": (0.4, 0.58, 0.2), "bench": (0.6, 1.08, 1.36), "shelf": (1.4, 2.08, 1.13, 0.7), "wheel_at": (0.4, 1.12, -0.25), "tilt": 27, "handle": 1.03,
        "mirror": (-0.58, 1.21), "mirror_size": (0.2, 0.17, 0.11), "badge": (0.85, 1.12, 0.045), "mark": "frame", "front_plate": 0.6, "rear_plate": 0.93, "rear_wiper": True, "exhausts": [(0.55, 0.28)], "aerial": 1.75,
        "rails": (0.65, 0.0, 1.8, "trim"), "wheel": spokes(5, 0.24, 0.5), "tyre": 0.235,
    },
}

EXECUTIVE = {
    "length": 4.98, "half_width": 0.94, "clearance": 0.15, "wheelbase": 2.96, "wheel_radius": 0.345, "track": 0.8,
    "arch": (0.39, 0.39), "flare": 0.014, "flare_width": 0.05,
    "half": [(-2.49, 0.8), (-2.2, 0.875), (-1.6, 0.913), (-0.6, 0.92), (1.0, 0.922), (1.7, 0.912), (2.25, 0.87), (2.49, 0.82)],
    "section": [(0.15, 0.945), (0.35, 0.98), (0.6, 1.0), (0.8, 0.985), (0.95, 0.95), (1.08, 0.9)],
    "swages": [([(-2.4, 0.7), (0, 0.79), (2.4, 0.86)], 0.013, 0.012), ([(-1.0, 0.33), (1.05, 0.38)], 0.008, 0.03)],
    "top": [(-2.55, 0.66), (-2.35, 0.76), (-1.9, 0.86), (-1.2, 0.94), (-0.75, 0.975), (0.9, 1.0), (1.8, 1.005), (2.35, 0.985), (2.55, 0.95)],
    "crown": 0.035,
    "nose": [(0.14, -2.4), (0.28, -2.475), (0.45, -2.49), (0.62, -2.47), (0.76, -2.39), (0.92, -2.2)], "nose_sweep": (0.2, 2.6),
    "tail": [(0.14, 2.38), (0.3, 2.47), (0.5, 2.49), (0.64, 2.44), (0.98, 2.42), (1.08, 2.36)], "tail_sweep": (0.15, 2.4),
    "soft": {"top": 0.06},
    "radii": {"nose": 0.22, "tail": 0.18, "shoulder": 0.1, "belt": 0.06, "pillar": 0.12, "roof": 0.11},
    "cabin_half": [(-0.9, 0.79), (-0.2, 0.84), (0.9, 0.84), (1.7, 0.77), (2.1, 0.7)],
    "lean": [(0.8, 0.0), (0.97, 0.0), (1.15, 0.055), (1.33, 0.13), (1.48, 0.21)],
    "screen": [(0.78, -0.98), (0.97, -0.9), (1.34, -0.12), (1.48, 0.16)], "screen_sweep": 0.17,
    "back": [(0.82, 2.06), (1.0, 1.92), (1.32, 1.19), (1.48, 0.84)], "back_sweep": 0.13,
    "cabin_floor": 0.58, "height": 1.44, "roof": [(-0.3, 1.34), (0.05, 1.4), (0.45, 1.435), (0.85, 1.425), (1.3, 1.345)], "roof_crown": 0.055,
    "style": {
        "sill": 0.25, "belt": 1.02, "door_top": 1.335, "doors": (-0.72, 0.42, 1.48, 1.04), "lean_back": 0.04, "hatch": False,
        "quarter": [(1.535, 1.02), (1.72, 1.028, 0.03), (1.14, 1.27, 0.05), (1.12, 1.275)],
        "screen_glass": [(0, 0.995), (0.4, 1.0), (0.72, 1.02, 0.05), (0.56, 1.32, 0.07), (0, 1.36)], "screen_from": -0.1,
        "back_glass": [(0, 1.04), (0.42, 1.04), (0.62, 1.055, 0.05), (0.5, 1.31, 0.07), (0, 1.35)], "back_from": 0.7,
        "lid": either(top([(0, 1.99), (0.45, 1.96), (0.69, 1.87, 0.04), (0.74, 2.15), (0.7, 2.7), (0, 2.7)], 0.04, 0.9), end([(0, 0.66), (0.42, 0.66, 0.02), (0.46, 0.73, 0.03), (0.72, 0.8, 0.03), (0.73, 0.93), (0, 0.93)], 0.02, False, beyond=2.1)),
        "bonnet": [(0, -2.33), (0.34, -2.31, 0.3), (0.7, -2.1, 0.16), (0.79, -1.6, 0.3), (0.82, -0.8, 0.03), (0.4, -0.9, 0.3), (0, -0.93)],
        "head": [(0.44, 0.625), (0.66, 0.6), (1.3, 0.64), (1.3, 0.86), (0.72, 0.745), (0.44, 0.7)], "head_side": [(-2.8, 0.3), (-1.96, 0.3), (-1.88, 1.1), (-2.8, 1.1)],
        "bowls": [(0.665, 0.67, 0.042, "head"), (0.55, 0.665, 0.036, "head"), (0.765, 0.7, 0.026, "turn")],
        "tail": [(0.4, 0.78), (1.3, 0.76), (1.3, 0.93), (0.4, 0.9)], "tail_side": [(2.12, 0.3), (2.8, 0.3), (2.8, 1.6), (2.04, 1.6)],
        "tail_parts": ([(both(band(0.6, 0.83), across(0.62, 0.72)), "amber"), (both(band(0.6, 0.83), across(0.3, 0.62)), "clear")], [(both(band(0.6, 0.83), across(0.62, 0.72)), "turn"), (both(band(0.6, 0.83), across(0.3, 0.62)), "reverse")]),
        "grilles": {"air": ([(0, 0.44), (0.3, 0.45, 0.05), (0.38, 0.7, 0.05), (0, 0.735)], (), 0.022, "chrome", tuple(x * 0.055 for x in range(-6, 7))), "intake": ([(0, 0.215), (0.6, 0.23, 0.04), (0.5, 0.33, 0.05), (0, 0.335)], (0.25, 0.29), 0.01, "trim")},
        "front_bumper": [(-2.9, 0), (-1.5, 0), (-1.5, 0.42), (-1.86, 0.575, 0.02), (-2.9, 0.59)], "rear_bumper": [(2.9, 0), (1.5, 0), (1.5, 0.42), (1.9, 0.63, 0.02), (2.9, 0.645)], "lip": 0.2,
        "rear_slots": reflectors(0.4, 0.425, 0.42, 0.7),
        "diffuser": [(0, 0.2), (0.6, 0.2), (0.66, 0.34, 0.04), (0, 0.34)],
        "flap": (1.88, 0.93), "engine": (-2.15, -1.06, 0.74, 0.62), "load": (0.45, 1.4, 2.35), "cabin_end": 1.72, "skirt": 0.27,
        "seat": (0.39, 0.35, 0.3), "bench": (0.37, 1.18, 1.34), "shelf": (1.45, 1.9, 0.985, 0.62), "wheel_at": (0.39, 0.9, -0.15), "handle": 0.88, "handle_slot": "chrome",
        "mirror": (-0.5, 1.035), "badge": (0.79, 0.955, 0.03), "mark": "bars", "badge_on": "bonnet", "front_plate": 0.385, "rear_plate": 0.76, "plate_lean": -2, "exhausts": [(0.52, 0.24)], "twin": True, "pipe": 0.036, "aerial": 1.0,
        "window_trim": "chrome", "wheel": spokes(10, 0.245, 0.45, hub=0.3), "tyre": 0.23,
    },
}

SPORTS = {
    "length": 4.3, "half_width": 0.94, "clearance": 0.13, "wheelbase": 2.5, "wheel_radius": 0.335, "track": 0.795,
    "arch": (0.38, 0.385), "flare": 0.034, "flare_width": 0.12,
    "half": [(-2.15, 0.76), (-1.85, 0.845), (-1.25, 0.895), (-0.4, 0.88), (0.4, 0.885), (1.25, 0.905), (1.8, 0.87), (2.15, 0.79)],
    "section": [(0.13, 0.95), (0.32, 0.985), (0.55, 1.0), (0.72, 0.985), (0.86, 0.94), (0.98, 0.87)],
    "swages": [([(-0.9, 0.42), (0.8, 0.56)], 0.014, 0.03)],
    "top": [(-2.2, 0.5), (-2.0, 0.6), (-1.6, 0.735), (-1.2, 0.8), (-0.6, 0.86), (0.3, 0.885), (1.2, 0.93), (1.8, 0.915), (2.2, 0.88)],
    "crown": 0.03,
    "nose": [(0.12, -2.06), (0.25, -2.14), (0.38, -2.15), (0.5, -2.11), (0.62, -1.98), (0.76, -1.75)], "nose_sweep": (0.3, 2.4),
    "tail": [(0.12, 2.02), (0.3, 2.11), (0.5, 2.15), (0.7, 2.13), (0.88, 2.1), (0.98, 2.04)], "tail_sweep": (0.24, 2.2),
    "soft": {"top": 0.09},
    "radii": {"nose": 0.24, "tail": 0.2, "shoulder": 0.16, "belt": 0.09, "pillar": 0.16, "roof": 0.13},
    "cabin_half": [(-0.7, 0.72), (0.0, 0.775), (0.6, 0.765), (1.2, 0.67), (1.7, 0.56)],
    "lean": [(0.7, 0.0), (0.88, 0.0), (1.02, 0.05), (1.17, 0.125), (1.3, 0.2)],
    "screen": [(0.7, -0.78), (0.87, -0.68), (1.19, 0.07), (1.32, 0.35)], "screen_sweep": 0.18,
    "back": [(0.4, 1.88), (0.8, 1.86), (0.93, 1.76), (1.18, 0.98), (1.32, 0.55)], "back_sweep": 0.14,
    "cabin_floor": 0.62, "height": 1.31, "roof": [(-0.1, 1.205), (0.2, 1.273), (0.5, 1.303), (0.8, 1.285), (1.2, 1.18)], "roof_crown": 0.05,
    "style": {
        "sill": 0.24, "belt": 0.905, "door_top": 1.19, "doors": (-0.62, 0.74), "pillar": 0.19, "lean_back": 0.09, "hatch": False,
        "quarter": [(0.83, 0.925), (1.3, 0.955, 0.06), (0.9, 1.11, 0.1), (0.75, 1.13)],
        "screen_glass": [(0, 0.89), (0.4, 0.895), (0.66, 0.915, 0.05), (0.52, 1.18, 0.07), (0, 1.215)], "screen_from": -0.35,
        "back_glass": [(0, 0.975), (0.36, 0.975), (0.52, 0.985, 0.05), (0.44, 1.17, 0.07), (0, 1.205)], "back_from": 0.7,
        "lid": either(top([(0, 1.72), (0.4, 1.69), (0.6, 1.6, 0.04), (0.7, 1.85), (0.62, 2.4), (0, 2.4)], 0.04, 0.8), end([(0, 0.66), (0.385, 0.66, 0.03), (0.435, 0.76, 0.03), (0.47, 0.82, 0.02), (0.62, 0.825), (0.62, 0.83), (0, 0.83)], 0.02, False, beyond=1.8)),
        "bonnet": [(0, -1.95), (0.3, -1.92, 0.3), (0.56, -1.7, 0.16), (0.64, -1.2, 0.4), (0.74, -0.6, 0.03), (0.4, -0.71, 0.3), (0, -0.74)], "bonnet_above": 0.45,
        "head": [(0.5, 0.515), (0.68, 0.48), (1.3, 0.55), (1.3, 0.86), (0.74, 0.7, 0.05), (0.57, 0.62)], "head_side": [(-2.6, 0.3), (-1.55, 0.3), (-1.42, 1.1), (-2.6, 1.1)],
        "bowls": [(0.665, 0.56, 0.048, "head"), (0.74, 0.63, 0.032, "turn")],
        "tail": [(0.46, 0.7), (0.72, 0.685), (1.3, 0.72), (1.3, 0.82), (0.5, 0.79)], "tail_side": [(1.72, 0.3), (2.5, 0.3), (2.5, 1.3), (1.65, 1.3)], "tail_round": 0.045,
        "tail_parts": ([(across(0.68, 0.76), "amber"), (across(0.4, 0.53), "clear")], [(across(0.68, 0.76), "turn"), (across(0.4, 0.53), "reverse")]),
        "grilles": {"intake": ([(0, 0.2), (0.36, 0.205, 0.04), (0.44, 0.37, 0.07), (0, 0.4)], (0.24, 0.28, 0.32, 0.36), 0.009, "trim", (-0.2, 0.0, 0.2))},
        "fog": ([(0.55, 0.22), (0.72, 0.25), (0.7, 0.4), (0.57, 0.36)], [(0.635, 0.305, 0.03, "none")]),
        "front_bumper": [(-2.6, 0), (-1.28, 0), (-1.28, 0.36), (-1.58, 0.48, 0.02), (-2.6, 0.45)], "rear_bumper": [(2.6, 0), (1.28, 0), (1.28, 0.4), (1.64, 0.6, 0.02), (2.6, 0.62)], "lip": 0.185,
        "diffuser": [(0, 0.17), (0.56, 0.18), (0.64, 0.33, 0.05), (0, 0.35)],
        "flap": (1.42, 0.82), "engine": (-1.7, -0.8, 0.6, 0.52), "load": (0.45, 1.3, 1.98), "cabin_end": 1.05, "skirt": 0.235, "door_fill": "dash", "dash_half": 0.66,
        "seat": (0.37, 0.24, 0.5), "wheel_at": (0.37, 0.78, 0.04), "tilt": 20, "rim": 0.175, "handle": 0.79, "handle_slot": "paint",
        "mirror": (-0.26, 0.92), "mirror_size": (0.18, 0.11, 0.1), "badge": (0.525, 0.79, 0.03), "mark": "bars", "front_plate": 0.3, "rear_plate": 0.52, "plate_on": "body", "plate_lean": 4, "exhausts": [(0.4, 0.25)], "twin": True, "pipe": 0.042, "wiper": 0.07,
        "spoiler": (0.93, 1.98, 0.55, 0.075, 0.034, "paint"), "wheel": spokes(5, 0.25, 0.34, hub=0.26, edge=0.9), "tyre": 0.25,
    },
}

HOT_HATCH = {
    "length": 4.05, "half_width": 0.885, "clearance": 0.14, "wheelbase": 2.54, "wheel_radius": 0.315, "track": 0.76,
    "arch": (0.36, 0.36), "flare": 0.026, "flare_width": 0.08,
    "half": [(-2.02, 0.74), (-1.75, 0.81), (-1.27, 0.85), (-0.5, 0.855), (0.6, 0.857), (1.27, 0.855), (1.7, 0.82), (2.02, 0.76)],
    "section": [(0.14, 0.945), (0.34, 0.98), (0.58, 1.0), (0.77, 0.985), (0.93, 0.945), (1.08, 0.89)],
    "swages": [([(-1.9, 0.64), (0, 0.74), (1.9, 0.85)], 0.012, 0.012)],
    "top": [(-2.05, 0.62), (-1.85, 0.735), (-1.5, 0.83), (-1.1, 0.9), (-0.8, 0.935), (0.9, 0.975), (1.9, 0.975)],
    "crown": 0.035,
    "nose": [(0.12, -1.93), (0.26, -2.01), (0.46, -2.025), (0.62, -1.99), (0.76, -1.89), (0.95, -1.7)], "nose_sweep": (0.2, 2.5),
    "tail": [(0.12, 1.92), (0.3, 2.0), (0.52, 2.025), (0.66, 1.98), (0.97, 1.93), (1.1, 1.89)], "tail_sweep": (0.12, 2.4),
    "radii": {"nose": 0.24, "tail": 0.2, "shoulder": 0.11, "belt": 0.05, "pillar": 0.11, "roof": 0.11},
    "cabin_half": [(-0.9, 0.75), (-0.2, 0.795), (0.8, 0.79), (1.45, 0.745), (1.85, 0.7)],
    "lean": [(0.75, 0.0), (0.93, 0.0), (1.13, 0.05), (1.32, 0.12), (1.46, 0.19)],
    "screen": [(0.75, -0.96), (0.93, -0.9), (1.34, -0.14), (1.47, 0.08)], "screen_sweep": 0.17,
    "back": [(0.8, 1.95), (0.96, 1.92), (1.33, 1.58), (1.47, 1.46)], "back_sweep": 0.09,
    "cabin_floor": 0.55, "height": 1.41, "roof": [(-0.3, 1.33), (0.0, 1.38), (0.4, 1.408), (1.0, 1.39), (1.6, 1.32)], "roof_crown": 0.055,
    "style": {
        "sill": 0.25, "belt": 0.985, "door_top": 1.32, "doors": (-0.7, 0.6), "lean_back": 0.05,
        "quarter": [(0.69, 0.995), (1.36, 1.03, 0.07), (1.12, 1.26, 0.1), (0.66, 1.275)],
        "screen_glass": [(0, 0.955), (0.4, 0.96), (0.67, 0.985, 0.05), (0.54, 1.31, 0.07), (0, 1.345)],
        "back_glass": [(0, 1.0), (0.5, 1.0, 0.05), (0.57, 1.035, 0.05), (0.48, 1.265, 0.06), (0, 1.285)], "back_from": 1.2,
        "lid": [(0, 0.6), (0.5, 0.6, 0.04), (0.55, 0.7, 0.05), (0.645, 0.97, 0.08), (0.53, 1.325, 0.08), (0, 1.35)],
        "bonnet": [(0, -1.87), (0.36, -1.84, 0.3), (0.62, -1.7, 0.16), (0.71, -1.3, 0.3), (0.74, -0.83, 0.03), (0.4, -0.92, 0.3), (0, -0.95)],
        "head": [(0.4, 0.62), (0.62, 0.57), (1.3, 0.6), (1.3, 0.87), (0.68, 0.77), (0.42, 0.7)], "head_side": [(-2.4, 0.3), (-1.6, 0.3), (-1.48, 1.1), (-2.4, 1.1)],
        "bowls": [(0.63, 0.66, 0.052, "head"), (0.505, 0.665, 0.032, "head"), (0.725, 0.71, 0.027, "turn")],
        "tail": [(0.52, 0.76), (1.2, 0.74), (1.2, 0.98), (0.56, 0.94)], "tail_side": [(1.72, 0.3), (2.5, 0.3), (2.5, 1.4), (1.66, 1.4)], "tail_round": 0.05,
        "tail_parts": ([(both(band(0.6, 0.84), across(0.66, 0.74)), "amber"), (both(band(0.6, 0.84), across(0.3, 0.66)), "clear")], [(both(band(0.6, 0.84), across(0.66, 0.74)), "turn"), (both(band(0.6, 0.84), across(0.3, 0.66)), "reverse")]),
        "grilles": {"air": ([(0, 0.6), (0.34, 0.605, 0.02), (0.38, 0.69, 0.02), (0, 0.71)], (0.655,), 0.012, "red"), "intake": ([(0, 0.19), (0.42, 0.2, 0.03), (0.47, 0.39, 0.05), (0, 0.4)], (0.23, 0.27, 0.31, 0.35), 0.01, "trim", (-0.22, 0.0, 0.22))},
        "fog": ([(0.55, 0.2), (0.7, 0.22), (0.7, 0.4), (0.58, 0.4)], [(0.635, 0.33, 0.035, "none")]),
        "front_bumper": [(-2.5, 0), (-1.3, 0), (-1.3, 0.4), (-1.56, 0.56, 0.02), (-2.5, 0.56)], "rear_bumper": [(2.5, 0), (1.3, 0), (1.3, 0.42), (1.6, 0.59, 0.02), (2.5, 0.595)], "lip": 0.2,
        "diffuser": [(0, 0.17), (0.5, 0.175), (0.55, 0.35, 0.04), (0, 0.35)],
        "flap": (1.42, 0.905), "engine": (-1.74, -1.04, 0.7, 0.58), "load": (0.42, 1.3, 1.92), "cabin_end": 1.6, "skirt": 0.245,
        "seat": (0.36, 0.36, 0.24), "bench": (0.41, 1.12, 1.2), "shelf": (1.42, 1.8, 0.935, 0.6), "wheel_at": (0.36, 0.89, -0.21), "rim": 0.178, "handle": 0.85, "handle_slot": "paint",
        "mirror": (-0.5, 1.0), "mirror_slot": "trim", "badge": (0.755, 0.925, 0.034), "badge_on": "bonnet", "front_plate": 0.495, "rear_plate": 0.7, "rear_wiper": True, "exhausts": [(0.09, 0.235)], "twin": True, "pipe": 0.045,
        "spoiler": (1.33, 1.62, 0.52, 0.12, 0.022, "trim"), "wheel": spokes(5, 0.232, 0.52, slot="trim", hub=0.3, edge=0.92), "tyre": 0.225,
    },
}


TAXI = {
    "length": 4.58, "half_width": 0.9, "clearance": 0.17, "wheelbase": 2.88, "wheel_radius": 0.325, "track": 0.765,
    "arch": (0.38, 0.38), "flare": 0.022, "flare_width": 0.07,
    "half": [(-2.29, 0.74), (-2.05, 0.815), (-1.5, 0.868), (-0.7, 0.88), (1.0, 0.88), (1.7, 0.87), (2.1, 0.84), (2.29, 0.8)],
    "section": [(0.17, 0.945), (0.38, 0.98), (0.65, 1.0), (0.85, 0.985), (1.02, 0.95), (1.2, 0.91)],
    "swages": [([(-2.2, 0.86), (0, 0.92), (2.2, 0.94)], 0.008, 0.014)],
    "top": [(-2.35, 0.84), (-2.15, 0.93), (-1.7, 1.0), (-1.15, 1.05), (-0.85, 1.07), (1.0, 1.09), (2.4, 1.09)],
    "crown": 0.06,
    "nose": [(0.16, -2.2), (0.32, -2.27), (0.52, -2.29), (0.7, -2.265), (0.9, -2.22), (1.05, -2.08)], "nose_sweep": (0.2, 2.6),
    "tail": [(0.16, 2.2), (0.34, 2.27), (0.56, 2.29), (0.68, 2.25), (1.1, 2.22), (1.3, 2.16)], "tail_sweep": (0.1, 2.6),
    "radii": {"nose": 0.24, "tail": 0.2, "shoulder": 0.16, "belt": 0.06, "pillar": 0.12, "roof": 0.14},
    "cabin_half": [(-1.0, 0.75), (-0.3, 0.815), (1.2, 0.82), (1.85, 0.79), (2.15, 0.75)],
    "lean": [(0.9, 0.0), (1.06, 0.0), (1.4, 0.04), (1.7, 0.09), (1.88, 0.14)],
    "screen": [(0.9, -1.02), (1.08, -0.98), (1.7, -0.5), (1.88, -0.36)], "screen_sweep": 0.16,
    "back": [(0.9, 2.24), (1.1, 2.21), (1.65, 1.98), (1.88, 1.86)], "back_sweep": 0.1,
    "cabin_floor": 0.62, "height": 1.84, "roof": [(-0.6, 1.71), (-0.25, 1.785), (0.4, 1.835), (1.2, 1.82), (2.0, 1.72)], "roof_crown": 0.07,
    "style": {
        "sill": 0.28, "belt": 1.115, "door_top": 1.71, "doors": (-0.8, 0.24, 1.42, 1.22), "pillar": 0.18, "lean_back": 0.02,
        "quarter": [(1.5, 1.125), (1.96, 1.15, 0.05), (1.85, 1.5, 0.12), (1.73, 1.63, 0.05), (1.3, 1.65)],
        "screen_glass": [(0, 1.09), (0.4, 1.095), (0.69, 1.12, 0.05), (0.62, 1.69, 0.08), (0, 1.73)],
        "back_glass": [(0, 1.16), (0.52, 1.16, 0.06), (0.61, 1.2, 0.06), (0.54, 1.6, 0.09), (0, 1.625)], "back_from": 1.6,
        "lid": [(0, 0.6), (0.52, 0.6, 0.04), (0.57, 0.74, 0.05), (0.69, 1.12, 0.08), (0.6, 1.69, 0.1), (0, 1.72)],
        "bonnet": [(0, -2.13), (0.3, -2.11, 0.3), (0.52, -1.95, 0.2), (0.7, -1.5, 0.3), (0.76, -0.9, 0.03), (0.4, -0.97, 0.3), (0, -1.0)], "bonnet_above": 0.8,
        "head": [(0.44, 0.63), (0.76, 0.63), (0.76, 0.93), (0.44, 0.93)], "head_round": 0.145, "head_side": [(-2.6, 0.3), (-1.7, 0.3), (-1.7, 1.3), (-2.6, 1.3)],
        "bowls": [(0.595, 0.78, 0.1, "head")],
        "tail": [(0.62, 0.8), (0.78, 0.8), (0.78, 1.17), (0.65, 1.17)], "tail_side": [(1.9, 0.3), (2.7, 0.3), (2.7, 1.8), (1.9, 1.8)], "tail_round": 0.05,
        "tail_parts": ([(band(0.9, 0.99), "amber"), (band(0.7, 0.9), "clear")], [(band(0.9, 0.99), "turn"), (band(0.7, 0.895), "reverse")]),
        "grilles": {"air": ([(0, 0.58), (0.27, 0.58, 0.05), (0.33, 0.9, 0.09), (0, 0.935)], (), 0.026, "chrome", tuple(x * 0.06 for x in range(-5, 6))), "intake": ([(0, 0.24), (0.5, 0.25, 0.04), (0.46, 0.35, 0.05), (0, 0.36)], (0.27, 0.3, 0.33), 0.01, "trim")},
        "fog": ([(0.6, 0.45), (0.76, 0.45), (0.76, 0.53), (0.6, 0.53)], [(0.68, 0.49, 0.03, "turn")]),
        "front_bumper": [(-2.8, 0), (-1.45, 0), (-1.45, 0.42), (-1.8, 0.56, 0.02), (-2.8, 0.56)], "rear_bumper": [(2.8, 0), (1.45, 0), (1.45, 0.42), (1.85, 0.59, 0.02), (2.8, 0.59)],
        "bumper_slots": [(band(0.4, 0.56), "trim")], "flap": (1.68, 1.02), "engine": (-1.98, -1.1, 0.84, 0.58), "load": (0.5, 1.7, 2.15), "cabin_end": 1.75, "lined_from": 1.0,
        "seat": (0.37, 0.47, 0.06), "bench": (0.48, 1.38, 1.3), "shelf": (1.72, 2.05, 1.05, 0.62), "wheel_at": (0.37, 1.02, -0.4), "handle": 0.965, "handle_slot": "chrome",
        "mirror": (-0.6, 1.13), "mirror_size": (0.19, 0.17, 0.1), "mirror_slot": "trim", "badge": (0.985, 1.12, 0.032), "mark": "frame", "front_plate": 0.47, "rear_plate": 0.85, "rear_wiper": True, "exhausts": [(0.5, 0.21)], "aerial": 1.4,
        "window_trim": "chrome", "wheel": {"rim": 0.205, "slot": "cap", "face": [(0, 0.72), (0.3, 0.74), (0.62, 0.6), (0.86, 0.74), (0.94, 0.94), (1.0, 0.9)],
                  "holes": [(12, [(0.135, -0.012), (0.166, -0.015), (0.172, 0.0), (0.166, 0.015), (0.135, 0.012)], 0.008, 0.0)], "depth": 0.016, "cap": 0.3, "cap_slot": "chrome"}, "tyre": 0.2,
    },
}


def taxi_signs(mesh, shape, detail):
    """The lamp on the roof, Welsh to the front and English to the back, and the firm's name on the doors."""
    at = shape.on_top(0, -0.12, 1.2)[0]
    size = (0.02, 0.035, 0.07)[min(detail, 2)]
    lamp = lambda p: soft_box(p, at + (0, 0.085, 0), (0.33, 0.085, 0.075), 0.04)
    mesh.add("body", *blob(lamp, at - (0.4, 0.05, 0.12), at + (0.4, 0.22, 0.12), size), "sign-lit" if detail > 1 else "clear", "dash")
    mesh.add("body", *box(at + (0, 0.0, 0), (0.5, 0.05, 0.1), 0.01), "trim")
    if detail > 1:
        return
    lettering(mesh, "body", "tacsi", "sign-lit", on_plane(at + (0, 0.087, -0.077), (-1, 0, 0), (0, 1, 0)), (0.58, 0.125), (1, 1), lamp="dash")
    lettering(mesh, "body", "taxi", "sign-lit", on_plane(at + (0, 0.087, 0.077), (1, 0, 0), (0, 1, 0)), (0.58, 0.125), (1, 1), lamp="dash")
    for sign, name in ((1, "right"), (-1, "left")):
        lettering(mesh, f"door-front-{name}", "taxi-door", "sign-yellow", on_flank(shape, -0.26, 0.7, sign), (0.62, 0.2), (6, 3))


TAXI["style"]["extras"] = taxi_signs


def checks(z0, z1, y0, y1, columns, odd):
    """Every other square of two rows between two heights, on the sides."""
    wide, tall = (z1 - z0) / columns, (y1 - y0) / 2

    def field(p):
        z, y = (p[:, 2] - z0) / wide, (p[:, 1] - y0) / tall
        column = np.floor(z)
        # The nearest edge of its own square, counted as inside or outside.
        edge = np.minimum(np.minimum(z - column, 1 - z + column) * wide, np.abs(y - 1) * tall)
        own = (column + np.floor(np.clip(y, 0, 1.999))) % 2 == odd
        inside = np.where(own, -edge, edge)
        return np.maximum(np.maximum(inside, flank(p)), np.maximum(y0 - p[:, 1], p[:, 1] - y1))

    return field


def chevrons(low, high, wide):
    """Stripes that point up to the middle, for the back."""
    def field(p):
        t = (p[:, 1] - low + np.abs(p[:, 0]) * -0.9) / wide
        stripe = (np.abs((t % 1) - 0.5) - 0.25) * wide * 0.74
        return np.maximum(stripe, np.maximum(low - p[:, 1], p[:, 1] - high))
    return field


# The same car as the estate, in white, with squares along its sides.
POLICE = {**ESTATE, "style": {key: value for key, value in ESTATE["style"].items() if key not in ("rails", "window_trim")}}
POLICE["style"].update({
    "livery": [(checks(-1.86, 2.02, 0.5, 0.86, 9, 0), "strip-blue"), (checks(-1.86, 2.02, 0.5, 0.86, 9, 1), "strip-yellow")],
    "bonnet_slots": [(lambda p: np.maximum(np.maximum(-2.12 - p[:, 2], p[:, 2] + 1.06), np.abs(p[:, 0]) - 0.68), "strip-yellow")],
    "lid_slots": [(chevrons(0.6, 1.02, 0.2), "strip-red"), (band(0.6, 1.02), "strip-yellow")],
    "wheel": {**spokes(9, 0.215, 0.5), "slot": "alloy"}, "mirror_slot": "trim",
})


def police_marks(mesh, shape, detail):
    """The bar of blue lamps, and the word on every side in Welsh and in English."""
    at = shape.on_top(0, 0.24, 1.0)[0]
    size = (0.02, 0.035, 0.06)[min(detail, 2)]
    add = lambda *args: mesh.add("body", *args)
    add(*blob(lambda p: soft_box(p, at + (0, 0.045, 0), (0.6, 0.018, 0.14), 0.016), at - (0.7, 0.05, 0.2), at + (0.7, 0.1, 0.2), size), "trim")
    for x in (-0.42, 0.42):
        foot = shape.on_top(x, 0.24, 1.0)[0]
        add(*box(foot + (0, (at[1] + 0.03 - foot[1]) / 2, 0), (0.07, at[1] + 0.05 - foot[1], 0.09), 0.01), "trim")
    for sign, lamp in ((1, "beacon-b"), (-1, "beacon-a")):
        shell = lambda p, sign=sign: soft_box(p, at + (0.385 * sign, 0.095, 0), (0.205, 0.038, 0.132), 0.03)
        low, high = sorted((0.14 * sign, 0.64 * sign))
        add(*blob(shell, at + (low, 0.03, -0.18), at + (high, 0.17, 0.18), size), "beacon", lamp)
        if detail < 2:
            # Two more behind the grille.
            front = shape.on_end(0.22 * sign, 0.71)[0]
            add(*box(front + (0, -0.03, -0.012), (0.09, 0.026, 0.012), 0.004), "beacon", lamp)
    add(*blob(lambda p: soft_box(p, at + (0, 0.088, 0), (0.165, 0.032, 0.12), 0.02), at + (-0.22, 0.03, -0.18), at + (0.22, 0.16, 0.18), size), "clear")
    if detail > 1:
        return
    lettering(mesh, "bonnet", "heddlu-police", "sign-yellow", on_bonnet(shape, 0, -1.52), (1.1, 0.48), (8, 6))
    lettering(mesh, "body", "heddlu", "sign-white", on_tail(shape, 0, 0.475), (0.78, 0.155), (12, 5))
    # For whoever follows it, and for the camera, which look down on the roof.
    lettering(mesh, "body", "heddlu", "sign-white", lambda u, v: shape.on_top(u, 0.86 - v, 1.0), (0.98, 0.27), (10, 4))
    for sign, name in ((1, "right"), (-1, "left")):
        lettering(mesh, f"door-front-{name}", "heddlu", "sign-white", on_flank(shape, -0.22, 0.415, sign), (0.84, 0.158), (12, 5))
        lettering(mesh, f"door-rear-{name}", "police", "sign-white", on_flank(shape, 0.62, 0.42, sign), (0.52, 0.1), (8, 4))


POLICE["style"]["extras"] = police_marks


def supermini(mesh, detail):
    """Taff Minnow: a tiny, round-eyed runabout."""
    return passenger(mesh, detail, SUPERMINI)


def estate(mesh, detail):
    """Severn Drover: a long family estate with rails on its roof."""
    return passenger(mesh, detail, ESTATE)


def suv(mesh, detail):
    """Brecon Ridgeway: a tall four-by-four with bare plastic round its wheels."""
    return passenger(mesh, detail, SUV)


def executive(mesh, detail):
    """Severn Chancellor: a low, wide saloon with too much chrome."""
    return passenger(mesh, detail, EXECUTIVE)


def sports(mesh, detail):
    """Gwent Kestrel: a two-seat coupe with a long bonnet and wide hips."""
    return passenger(mesh, detail, SPORTS)


def hot_hatch(mesh, detail):
    """Corwen Rarebit: a three-door hatchback with a wing, two pipes and a red bar in its grille."""
    return passenger(mesh, detail, HOT_HATCH)


def taxi(mesh, detail):
    """Usk Hackney: an upright cab with round lamps, and a lit sign in both languages."""
    return passenger(mesh, detail, TAXI)


def ambulance_marks(mesh, shape, detail):
    """The raised roof with its blue lamps, and the words. In front they are the wrong way round, for mirrors."""
    size = (0.026, 0.045, 0.08)[min(detail, 2)]
    add = lambda *args: mesh.add("body", *args)
    pod = lambda p: smooth_max(soft_box(p, (0, 2.36, 0.86), (0.815, 0.23, 1.62), 0.13), -(p[:, 2] + 0.62) * 0.8 + (p[:, 1] - 2.36) * 0.6, 0.06)
    add(*blob(pod, (-0.95, 2.05, -0.95), (0.95, 2.72, 2.62), size), "paint")
    for sign, lamp in ((1, "beacon-b"), (-1, "beacon-a")):
        for z, half in ((-0.38, (0.3, 0.05, 0.12)), (2.28, (0.14, 0.05, 0.1))):
            x = sign * (0.36 if z < 0 else 0.6)
            shell = lambda p, x=x, z=z, half=half: soft_box(p, (x, 2.63, z), half, 0.035)
            low, high = np.array((x, 2.63, z)) - half - 0.05, np.array((x, 2.63, z)) + half + 0.05
            add(*blob(shell, low, high, size * 0.8), "beacon", lamp)
        if detail < 2:
            front = shape.on_end(0.26 * sign, 0.71)[0]
            add(*box(front + (0, 0.09, -0.012), (0.11, 0.03, 0.014), 0.004), "beacon", lamp)
            # Lamps that light up the ground beside it.
            add(*box((sign * 0.818, 2.4, 1.6), (0.012, 0.07, 0.2), 0.004), "clear")
    if detail > 1:
        return
    lettering(mesh, "bonnet", "ambulance", "sign-white", on_bonnet(shape, 0, -2.13), (1.06, 0.212), (10, 4), mirrored=True)
    lettering(mesh, "body", "ambiwlans", "sign-white", on_plane((0, 2.42, -0.585), (-1, 0, 0), (0, 0.8, 0.6)), (1.2, 0.2), (1, 1), 0.012, mirrored=True)
    lettering(mesh, "body", "ambiwlans", "sign-white", on_plane((0, 2.4, 2.48), (1, 0, 0), (0, 1, 0)), (1.25, 0.2), (1, 1), 0.006)
    lettering(mesh, "door-back-left", "ambulance", "sign-white", on_tail(shape, -0.42, 1.2), (0.6, 0.12), (4, 2))
    lettering(mesh, "door-back-right", "emergency", "sign-white", on_tail(shape, 0.45, 1.19), (0.56, 0.11), (4, 2))
    for sign, name in ((1, "body"), (-1, "door-side-left")):
        lettering(mesh, name, "ambiwlans", "sign-white", on_flank(shape, 0.27, 1.6, sign), (1.25, 0.25), (6, 5))
        lettering(mesh, "body", "ambulance", "sign-white", on_flank(shape, 1.72, 1.6, sign), (1.25, 0.25), (6, 5))


AMBULANCE = {
    "sides": [(checks(-2.02, 2.48, 0.62, 1.14, 10, 0), "strip-green")],
    "back": [(chevrons(0.56, 1.06, 0.3), "strip-red")],
    "extras": ambulance_marks,
}


def ambulance(mesh, detail):
    """Brecon Haul with a raised roof, in yellow with green squares."""
    from cars import van

    return {**van(mesh, detail, AMBULANCE), "height": 2.66}


def police_car(mesh, detail):
    """Severn Drover, as the police drive it."""
    return passenger(mesh, detail, POLICE)
