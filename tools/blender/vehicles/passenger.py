"""Draws cars from tables. `road_cars.py` holds the tables; `cars.py` has the first three, which are drawn by hand.

A table is a `spec` for `Shape`, with a `style` that says what lies on that shape. Doors and side windows are worked out
from the pillars; lamps, grilles and lids are outlines, as in `cars.py`.
"""

import numpy as np

from body import Panel, Shape, cut_body
from cars import engine, exhaust, grid, interior, load_floor, simple_extras
from fittings import along_side, badge, grille, handle, headlamp, mirror, plate, steering_wheel, strip, twice, wheel, wiper
from parts import blob, soft_box, tube
from surface import both, end, grown, side, top


def band(low, high):
    """Between two heights."""
    return lambda p: np.maximum(low - p[:, 1], p[:, 1] - high)


def across(low, high):
    """Between two distances from the middle."""
    return lambda p: np.maximum(low - np.abs(p[:, 0]), np.abs(p[:, 0]) - high)


def right(p):
    return -p[:, 0]


def left(p):
    return p[:, 0]


def flank(p):
    """The sides, but not the bonnet, the roof or the ends."""
    return 0.55 - np.abs(p[:, 0])


def openings(shape, s):
    """Outlines of the side doors and windows, from the pillars and the line of the roof.

    `doors` is where the front door starts, where it meets the next one, and where that ends at the belt and at the top.
    """
    sill, belt, high = s["sill"], s["belt"], s["door_top"]
    start, middle, *last = s["doors"]
    pillar = s.get("pillar", 0.2)
    slope = lambda y: shape.screen(y) + pillar
    lean = s.get("lean_back", 0.03)
    front_top = max(slope(high), start + 0.1)
    front = [(start, sill), (middle - 0.003, sill), (middle - 0.003, belt - 0.08), (middle - 0.003 - lean, high, 0.03), (front_top, high, 0.12), (slope(belt), belt - 0.005, 0.03), (start, belt - 0.07)]
    thick, over = s.get("frame", (0.075, 0.045))
    foot = max(slope(belt) + 0.125, start + 0.1)
    head = max(slope(high - over) + 0.075, foot + 0.05)
    glass = {"front": [(foot, belt), (middle - thick, belt), (middle - thick - lean, high - over), (head, high - over, 0.05)]}
    result = {"door-front": front}
    trims = []
    if last:
        belt_end, top_end = last
        arch = shape.spec["wheelbase"] / 2 - shape.spec["arch"][1] - 0.09
        result["door-rear"] = [
            (middle + 0.003, sill), (arch, sill, 0.07), (arch + 0.07, sill + 0.18, 0.1), (min(arch + 0.22, belt_end), sill + 0.4, 0.12),
            (belt_end, belt - 0.02, 0.05), (top_end, high, 0.1), (middle + 0.003 - lean, high, 0.03), (middle + 0.003, belt - 0.08)]
        glass["rear"] = [(middle + thick, belt), (belt_end - 0.1, belt, 0.03), (top_end - 0.05, high - over, 0.07), (middle + thick - lean, high - over)]
        trims.append([(middle - thick - 0.012, belt - 0.015), (middle + thick + 0.012, belt - 0.015), (middle + thick + 0.012 - lean, high - over + 0.014), (middle - thick - 0.012 - lean, high - over + 0.014)])
    if "quarter" in s:
        glass["quarter"] = s["quarter"]
    return {name: side(line, 0.035) for name, line in result.items()}, {name: side(line, 0.016) for name, line in glass.items()}, [side(line, 0.005) for line in trims]


def passenger(mesh, detail, spec):
    s = spec["style"]
    shape = Shape(spec)
    side_doors, windows, pillars = openings(shape, s)
    screen, back_glass = (end(s[key], 0.05, front, beyond=beyond) for key, front, beyond in (("screen_glass", True, s.get("screen_from", -0.1)), ("back_glass", False, s.get("back_from", 0.7))))
    lid = s["lid"] if callable(s["lid"]) else end(s["lid"], 0.05, False, beyond=s.get("back_from", 0.7))
    bonnet = top(s["bonnet"], 0.05, s.get("bonnet_above", 0.6))
    ends = 1.2
    head = both(end(s["head"], s.get("head_round", 0.03), True, False, ends), side(s["head_side"], 0.03))
    tail = both(end(s["tail"], s.get("tail_round", 0.03), False, False, ends), side(s["tail_side"], 0.02))
    front_bumper, rear_bumper = side(s["front_bumper"], 0.01), side(s["rear_bumper"], 0.01)
    skirt_top = s.get("skirt", spec["clearance"] + 0.13)
    skirt = lambda p: p[:, 1] - skirt_top
    livery = list(s.get("livery", ()))
    body_slots = [*[(line, "trim") for line in pillars], (skirt, s.get("skirt_slot", "trim")), *livery]
    if "cladding" in s:
        # Bare plastic over the wheels.
        rings = [lambda p, z=z, r=r: np.maximum(np.hypot(p[:, 2] - z, p[:, 1] - spec["wheel_radius"]) - r - s["cladding"], flank(p)) for z, r in shape.wheels]
        body_slots = [*[(ring, "trim") for ring in rings], *body_slots]
    lamp_slots, lamp_lights = s["tail_parts"]
    lamp_lights = [item for line, lamp in lamp_lights for item in ([(both(line, right), "right"), (both(line, left), "left")] if lamp == "turn" else [(line, lamp)])]
    trim = s.get("window_trim", "rubber")
    door_fill = s.get("door_fill", "cloth")

    panels = [
        Panel("screen-glass", grown(screen, -0.018), "glass", None, 0),
        Panel("screen-seal", screen, "rubber", None, 0.012, 0.0005),
        Panel("back-glass", grown(back_glass, -0.022), "glass", None, 0),
        Panel("back-seal", back_glass, "rubber", None, 0.012, 0.0005),
    ]
    for name, line in windows.items():
        panels += [Panel(f"{name}-glass", grown(line, -0.007), "glass", None, 0, -0.006), Panel(f"{name}-seal", grown(line, 0.004), "rubber", None, 0.016, 0.0015)]
        if trim != "rubber":
            panels.append(Panel(f"{name}-trim", grown(line, 0.012), trim, None, 0.016, 0.003))
    panels += [
        Panel("head", head, "clear", 0.0022, 0.015, lamp="head", special=headlamp(shape, s["bowls"], s.get("head_depth", 0.1))),
        Panel("tail", tail, s.get("tail_slot", "red"), 0.0022, 0.02, 0.003, inner=(0.035, "lining", 0), lamp="brake", slots=lamp_slots, lamps=lamp_lights),
    ]
    for name, (line, rows, bar, slot, *columns) in s.get("grilles", {}).items():
        shut = end(line, 0.02, True, beyond=ends)
        panels.append(Panel(name, shut, "trim", 0.002, special=grille(shape, shut, rows, bar, slot, columns=columns[0] if columns else ())))
    if "fog" in s:
        line, bowls = s["fog"]
        panels.append(Panel("fog", end(line, 0.03, True, False, ends), "trim", 0.002, special=headlamp(shape, bowls, 0.05)))
    if "diffuser" in s:
        panels.append(Panel("diffuser", end(s["diffuser"], 0.02, False, beyond=ends), "trim", 0.002, 0.02))
    panels += [Panel(name, line, "paint", 0.0045, inner=(0.045, door_fill, 0), slots=body_slots) for name, line in side_doors.items()]
    bumper_slots = [*s.get("bumper_slots", ()), (lambda p: p[:, 1] - s.get("lip", 0.0), "trim")]
    panels += [
        Panel("bonnet", bonnet, "paint", 0.0045, inner=(0.022, "under", 0), slots=s.get("bonnet_slots", ())),
        Panel("lid", lid, "paint", 0.0045, inner=(0.035, "lining", 0.6 if s.get("hatch", True) else 0), slots=s.get("lid_slots", ())),
        Panel("flap", lambda p: np.where(p[:, 0] > 0, np.hypot(p[:, 2] - s["flap"][0], p[:, 1] - s["flap"][1]) - 0.07, 1.0), "paint", 0.0015, 0.008, slots=livery),
        Panel("front-bumper", front_bumper, "paint", 0.002, 0.015, slots=bumper_slots),
        Panel("rear-bumper", rear_bumper, "paint", 0.002, 0.015, inner=(0.03, "lining", 0), slots=[*s.get("rear_slots", ()), *bumper_slots]),
        Panel("shell", None, "paint", None, 0.02, inner=(0.034, "lining", s["belt"] + 0.0, s.get("lined_from", 1.5)), slots=[*body_slots, *s.get("roof_slots", ())]),
    ]
    cut_body(mesh, shape, panels, {**side_doors, "bonnet": bonnet, "boot": lid}, *grid(spec, detail), detail)

    belt, half = s["belt"], spec["half_width"]
    seat_x, seat_y, seat_z = s["seat"]
    nose_y = s["front_plate"]
    if detail == 0:
        engine(mesh, *s["engine"])
        load_floor(mesh, spec, *s["load"])
    if detail < 2:
        dash_front = shape.screen(belt) + 0.12
        interior(mesh, detail, dash={
            "half": s.get("dash_half", half - 0.13), "front": dash_front, "y": belt - 0.05, "driver_x": seat_x, "floor": spec["clearance"] + 0.07, "seat_z": seat_z, "rear": s["cabin_end"],
            "tub": s.get("dash_half", half - 0.13) + 0.03, "tub_top": belt - 0.08, "depth": seat_z - 0.58 - dash_front,
        }, seats=[(seat_x, seat_y, seat_z), (-seat_x, seat_y, seat_z)], bench=s.get("bench"), shelf=s.get("shelf"))
        steering_wheel(mesh, "steer", s["wheel_at"], s.get("tilt", 24), s.get("rim", 0.185), detail=detail)
        mirror(mesh, shape, s["mirror"][0], s["mirror"][1], s.get("mirror_size", (0.195, 0.13, 0.1)), s.get("mirror_slot", "paint"), detail=detail)
        start, middle, *last = s["doors"]
        handle(mesh, "door-front-*", shape, middle - 0.13, s["handle"], s.get("handle_slot", "trim"))
        if last:
            handle(mesh, "door-rear-*", shape, last[0] - 0.24, s["handle"], s.get("handle_slot", "trim"))
        low, reach = s["screen_glass"][0][1] - 0.012, s.get("wiper", 0.09)
        wiper(mesh, shape, (0.45, low), (0.1, low + reach * 0.9), ((0.32, low + reach * 0.5), (-0.24, low + reach)), detail=detail)
        wiper(mesh, shape, (-0.13, low), (-0.38, low + reach * 0.9), ((-0.18, low + reach * 0.5), (-0.56, low + reach * 1.25)), detail=detail)
        if s.get("rear_wiper"):
            low = s["back_glass"][0][1]
            wiper(mesh, shape, (0.0, low), (0.2, low + 0.045), ((0.02, low + 0.035), (0.36, low + 0.06)), front=False, detail=detail)
        if "rub" in s:
            y, slot, height = s["rub"]
            stops = [("door-front-*", start + 0.01, middle - 0.013)]
            if last:
                stops.append(("door-rear-*", middle + 0.013, spec["wheelbase"] / 2 - spec["arch"][1] - 0.06))
            for name, a, b in stops:
                twice(mesh, name, strip(*along_side(shape, [(a, y), (b, y)], (10, 4)[detail]), height, 0.009), slot)
        for x, y in s.get("exhausts", ()):
            z = shape.on_end(x, max(y + 0.07, spec["clearance"] + 0.06), False)[0][2]
            for sign in (-1, 1) if s.get("twin") else (-1,):
                mesh.add("body", *exhaust((x * sign, y, z + 0.015), s.get("pipe", 0.026)), "chrome")
        mark = s.get("mark", "pip")
        at, normal = shape.on_end(0, s["badge"][0])
        badge(mesh, s.get("badge_on", "body"), at, normal, s["badge"][2], mark)
        at, normal = shape.on_end(0, s["badge"][1], False)
        badge(mesh, "boot", at, normal, s["badge"][2] * 0.9, mark)
        plate(mesh, s.get("plate_on", "boot"), shape, s["rear_plate"], False, s.get("plate_lean", -8), detail=detail)
        plate(mesh, "body", shape, nose_y, True, 3, detail=detail)
        if "aerial" in s:
            z = s["aerial"]
            at = shape.on_top(0, z, 1.0)[0]
            fin = lambda p: np.maximum(soft_box(p, at + (0, 0.02, 0), (0.022, 0.05, 0.075), 0.02), (p[:, 1] - at[1] - 0.05) * 0.8 - (p[:, 2] - at[2]) * 0.6)
            mesh.add("body", *blob(fin, at - (0.05, 0.05, 0.12), at + (0.05, 0.1, 0.12), (0.01, 0.02)[detail]), "paint" if s.get("fin", True) else "trim")
    else:
        simple_extras(mesh, shape, s["mirror"], (nose_y, s["rear_plate"]), detail, s.get("mirror_slot", "paint"))
    if "rails" in s:
        # Two bars along the roof on their feet.
        x, a, b, slot = s["rails"]
        lift = 0.045
        points = [shape.on_top(x, z, 1.0)[0] + (0, h, 0) for z, h in ((a, -0.005), (a + 0.09, lift), (a * 0.6 + b * 0.4, lift), (a * 0.25 + b * 0.75, lift), (b - 0.09, lift), (b, -0.005))]
        twice(mesh, "body", tube(points, 0.015, (8, 5, 3)[min(detail, 2)]), slot)
    if "spoiler" in s:
        y, z, wide, deep, thick, slot = s["spoiler"]
        lip = lambda p: soft_box(p - np.column_stack([p[:, 0] * 0, -0.03 * (p[:, 0] / wide) ** 2, -0.1 * (p[:, 0] / wide) ** 2]), (0, y, z), (wide, thick, deep), thick * 0.85)
        mesh.add("boot" if detail < 2 else "body", *blob(lip, (-wide - 0.08, y - 0.12, z - deep - 0.2), (wide + 0.08, y + 0.1, z + deep + 0.08), (0.018, 0.035, 0.07)[min(detail, 2)]), slot)
    if "extras" in s:
        s["extras"](mesh, shape, detail)
    wheel(mesh, "wheel", s["wheel"], spec["wheel_radius"], s.get("tyre", 0.2), detail)
    return spec


def spokes(count, rim, width=0.35, twist=0.0, slot="alloy", hub=0.34, edge=0.86, **more):
    """An alloy wheel with this many spokes. `width` is the share of each gap that is spoke."""
    step = np.pi / count
    gap = 1 - width
    near, far = hub * rim, edge * rim
    outline = [(near, -near * np.sin(step) * gap * 0.55), (far, -far * np.sin(step) * gap), (far * 1.03, 0), (far, far * np.sin(step) * gap), (near, near * np.sin(step) * gap * 0.55)]
    return {"rim": rim, "slot": slot, "face": [(0, 0.55), (0.25, 0.6), (0.6, 0.7), (0.86, 0.84), (0.94, 0.95), (1.0, 0.92)], "holes": [(count, outline, 0.01, twist)], "depth": 0.03, "cap": 0.17, "cap_slot": "trim", "nuts": 5, "nut_ring": 0.23, **more}
