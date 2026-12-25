"""The painted body of a vehicle: its shape as a formula, and the panels cut out of it."""

import numpy as np

from parts import pick, rim
from surface import Curve, Skin, both, gradient, settle, smooth_max, smooth_min, smooth_step, unit


class Shape:
    """Turns the numbers in `cars.py` into one function: negative inside, about the distance in metres outside.

    The lower body is a box with curved sides. `half` is its half width along z, `section` a factor for each height,
    `top` the height of its upper side along z, `nose` and `tail` the ends in side view as (y, z). The cabin stands on
    it in the same way, and is left out for vans, whose `top` goes over the windscreen and the roof in one line.
    """

    def __init__(self, spec):
        self.spec = spec
        soft = spec.get("soft", {})
        curve = lambda key, amount: Curve(spec[key], soft.get(key, amount))
        self.half, self.section, self.top = curve("half", 0.12), curve("section", 0.05), curve("top", 0.06)
        self.nose, self.tail = curve("nose", 0.03), curve("tail", 0.03)
        self.cabin = "roof" in spec
        if self.cabin:
            self.cabin_half, self.lean = curve("cabin_half", 0.12), curve("lean", 0.06)
            self.screen, self.back, self.roof = curve("screen", 0.03), curve("back", 0.03), curve("roof", 0.12)
        self.wheels = [(-spec["wheelbase"] / 2, spec["arch"][0]), (spec["wheelbase"] / 2, spec["arch"][1])]
        self.swages = [(Curve(line, 0.1), height, width) for line, height, width in spec.get("swages", [])]

    def __call__(self, p):
        s = self.spec
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        share = x / s["half_width"]

        bulge = np.zeros(len(p))
        for at, radius in self.wheels:
            away = np.hypot(z - at, y - s["wheel_radius"]) - radius
            bulge += s["flare"] * np.exp(-((away / s.get("flare_width", 0.05)) ** 2)) * smooth_step(-0.02, 0.05, y - 0.2)
        for line, height, width in self.swages:
            bulge += height * smooth_step(-width, width, line(z) - y) * smooth_step(0, 0.3, s["length"] / 2 - 0.12 - np.abs(z))
        flat = x - self.half(z) * self.section(y) - bulge

        nose = self.nose(y) + s["nose_sweep"][0] * share ** s["nose_sweep"][1]
        tail = self.tail(y) - s["tail_sweep"][0] * share ** s["tail_sweep"][1]
        front = (nose - z) / np.sqrt(1 + self.nose.slope(y) ** 2)
        rear = (z - tail) / np.sqrt(1 + self.tail.slope(y) ** 2)
        crown = s["crown"] * share**2
        above = self.top.away(z, y + crown)
        radii = s["radii"]
        lower = smooth_max(flat, front, radii["nose"])
        lower = smooth_max(lower, rear, radii["tail"])
        lower = smooth_max(lower, above, radii["shoulder"])
        lower = smooth_max(lower, s["clearance"] - y, 0.06)
        if not self.cabin:
            return lower

        sides = x - self.cabin_half(z) + self.lean(y)
        screen = self.screen(y) + s["screen_sweep"] * share**2
        back = self.back(y) - s["back_sweep"] * share**2
        ends = smooth_max((screen - z) / np.sqrt(1 + self.screen.slope(y) ** 2), (z - back) / np.sqrt(1 + self.back.slope(y) ** 2), 0.05)
        cabin = smooth_max(sides, ends, radii["pillar"])
        cabin = smooth_max(cabin, self.roof.away(z, y + s["roof_crown"] * share**2), radii["roof"])
        cabin = np.maximum(cabin, s["cabin_floor"] - y)
        return smooth_min(lower, cabin, radii["belt"])

    def on_side(self, z, y):
        """The point of the right side at this place, and its normal."""
        return self._reach(np.array([0.0, y, z]), np.array([1.0, 0, 0]))

    def on_end(self, x, y, front=True):
        return self._reach(np.array([x, y, 0.0]), np.array([0, 0, -1.0 if front else 1.0]))

    def on_top(self, x, z, start=0.5):
        return self._reach(np.array([x, start, z]), np.array([0, 1.0, 0]))

    def round_end(self, y, angle, front=True):
        """Goes round the front or the back at one height: 0 is the right side, 90 the middle and 180 the left."""
        sign = -1 if front else 1
        centre = np.array([0, y, sign * (self.spec["length"] / 2 - self.spec["half_width"])])
        a = np.radians(angle)
        return self._reach(centre, np.array([np.cos(a), 0, sign * np.sin(a)]))

    def _reach(self, start, way):
        """Where a ray from inside leaves the body for the last time."""
        # Far enough for a car whatever the way, and for the ends and the roof of a bus.
        far = max(3.2, self.spec["length"] / 2 + 0.6)
        steps = np.linspace(0, far, round(far * 500) + 1)
        values = self(start + steps[:, None] * way)
        last = np.flatnonzero(values < 0)[-1]
        point = settle(self, (start + steps[last] * way)[None])
        return point[0], unit(gradient(self, point))[0]


def arches(spec):
    """The wheel openings, which also cut through the floor beside the wheels."""
    wheels = [(-spec["wheelbase"] / 2, spec["arch"][0]), (spec["wheelbase"] / 2, spec["arch"][1])]
    inside = spec["half_width"] - 0.34

    def field(p):
        away = np.min([np.hypot(p[:, 2] - z, p[:, 1] - spec["wheel_radius"]) - r for z, r in wheels], axis=0)
        return np.maximum(away, inside - np.abs(p[:, 0]))

    return field


class Panel:
    """What becomes of one region of the skin.

    `gap` is half the width of the gap around it, or None if it touches its neighbours. `depth` is how far its edges
    fold in, `offset` how far the panel itself stands in or out. `inner` gives it a second side for the interior: how
    far in, of what, above which height, and behind which z it goes all the way down.
    `slots` recolours the places where a line is negative, `lamps` does the same for what shines, and `cuts` are further
    lines that triangles have to follow.
    """

    def __init__(self, name, line, slot="paint", gap=0.0022, depth=0.02, offset=0.0, inner=None, slots=(), lamp="none", lamps=(), special=None, cuts=()):
        self.name, self.line, self.slot, self.gap, self.depth, self.offset = name, line, slot, gap, depth, offset
        self.inner, self.slots, self.lamp, self.lamps, self.special, self.cuts = inner, slots, lamp, lamps, special, cuts


def cut_body(mesh, shape, panels, doors, bounds, size, detail):
    """Cuts the skin into its panels and adds them to `mesh`.

    `panels` are tried in order and the last one takes what is left. `doors` maps a part's name to its outline: what
    lies inside belongs to that part. `detail` 0 has gaps with depth and inner sides, 1 has flat dark gaps, and 2 has
    none.
    """
    from parts import LAMPS, SLOTS

    skin = Skin(shape, *bounds, size)
    if detail < 2:
        # Triangles follow the creases, which are narrower than the grid. Otherwise reflections in them break up.
        for line, _, width in shape.swages:
            for level in (-width, 0.0, width):
                skin.cut(lambda p, line=line, level=level: (p[:, 1] - line(p[:, 2]) - level) / np.sqrt(1 + line.slope(p[:, 2]) ** 2))
    outline = arches(shape.spec)
    skin.cut(outline)
    for panel in panels:
        if panel.line is None:
            continue
        gap = (panel.gap or 0) if detail < 2 else 0
        for level in ({-gap, gap} if gap else {0.0}):
            skin.cut(panel.line, level)
        if detail < 2:
            for line in (*(line for line, _ in (*panel.slots, *panel.lamps)), *panel.cuts):
                skin.cut(line)
    points, faces, centres = skin.points, skin.faces, skin.centres()
    normals = skin.normals()
    open_ = outline(centres) < 0
    label = np.where(open_, -2, -1)
    for i, panel in enumerate(panels):
        free = label == -1
        value = skin.beside(panel.line, centres[free]) if panel.line else np.full(free.sum(), -1.0)
        gap = (panel.gap or 0) if detail < 2 else 0
        found = np.where(value < -gap, i, np.where((value < gap) & (gap > 0), -3, -1))
        label[free] = found

    part = np.full(len(faces), "body", dtype="U24")
    for name, line in doors.items() if detail < 2 else ():
        inside = line(centres) < 0
        if name == "bonnet":
            # Seen from above it also covers lamps and grilles, which stay where they are when it opens.
            inside &= label == [panel.name for panel in panels].index(name)
        part[inside] = name

    def emit(chosen, panel, name):
        p, f, n = pick(points, faces[chosen], normals)
        p = p + n * panel.offset
        middle = p[f].mean(axis=1)
        slots = np.full(len(f), SLOTS.index(panel.slot))
        lights = np.full(len(f), LAMPS.index(panel.lamp))
        for line, slot in reversed(panel.slots):
            slots[line(middle) < 0] = SLOTS.index(slot)
        for line, lamp in reversed(panel.lamps):
            lights[line(middle) < 0] = LAMPS.index(lamp)
        for slot in np.unique(slots):
            for light in np.unique(lights[slots == slot]):
                own = (slots == slot) & (lights == light)
                q, g, m = pick(p, f[own], n)
                if panel.slot == "paint" and slot == SLOTS.index("paint"):
                    # The floor is not painted.
                    low = (m[g][:, :, 1].mean(axis=1) < -0.75) & (q[g][:, :, 1].mean(axis=1) < shape.spec["clearance"] + 0.05)
                    if low.any():
                        a, b, c = pick(q, g[low], m)
                        mesh.add(name, a, c, b, "under")
                        if low.all():
                            continue
                        q, g, m = pick(q, g[~low], m)
                mesh.add(name, q, m, g, SLOTS[slot], LAMPS[light])
        if detail == 0:
            fold = lambda at: np.select([line(at) < 0 for line, _ in panel.slots], [slot for _, slot in panel.slots], panel.slot) if panel.slots else np.full(len(at), panel.slot)
            if panel.slot != "paint":
                fold = SLOTS[np.bincount(slots).argmax()]
            thick = panel.inner[0] if panel.inner else panel.depth
            rim(mesh, name, p, n, f, fold, thick)
            if panel.inner:
                thickness, slot, low, *behind = panel.inner
                corners = p[f].min(axis=1)
                keep = corners[:, 1] > low
                if behind:
                    keep |= (corners[:, 2] > behind[0]) & (corners[:, 1] > shape.spec["clearance"] + 0.06)
                if keep.any():
                    q, g, m = pick(p, f[keep], n)
                    mesh.add(name, q - m * thickness, -m, g[:, ::-1], slot)
        elif detail == 1 and panel.offset > 0:
            rim(mesh, name, p, n, f, panel.slot, panel.offset + 0.004, edge=0)

    for i, panel in enumerate(panels):
        chosen = label == i
        if not chosen.any():
            continue
        for name in np.unique(part[chosen]):
            own = chosen & (part == name)
            for sign in (-1, 1) if name.startswith("door-") else (0,):
                half = own & (np.sign(centres[:, 0]) == sign) if sign else own
                if not half.any():
                    continue
                title = name + {-1: "-left", 0: "", 1: "-right"}[sign]
                if panel.special and detail < 2:
                    panel.special(mesh, title, *pick(points, faces[half], normals), detail)
                else:
                    emit(half, panel, title)
    strips = label == -3
    if strips.any():
        p, f, n = pick(points, faces[strips], normals)
        mesh.add("body", p - n * (0.007 if detail == 0 else 0.003), n, f, "rubber")
    if detail == 0:
        liner(mesh, shape)
    return skin


def liner(mesh, shape):
    """Dark tunnels behind the wheels, so that nobody sees into the body, or out of it."""
    s = shape.spec
    for at, radius in shape.wheels:
        turn = np.linspace(-0.35, np.pi + 0.35, 19)
        ring = np.stack([np.sin(turn) * (radius + 0.012) + s["wheel_radius"], np.cos(turn) * (radius + 0.012) + at], axis=1)
        inner, outer = s["half_width"] - 0.36, s["half_width"] - 0.035
        for sign in (-1, 1):
            # Where the body gets narrower towards its ends, so does the tunnel.
            reach = np.full(len(ring), outer)
            level = np.column_stack([np.maximum(ring[:, 0], s["clearance"] + 0.06), ring[:, 1]])
            for x in np.arange(outer, inner, -0.01):
                reach[(shape(np.column_stack([reach, level])) > -0.012) & (reach >= x - 1e-9)] = x
            points = np.concatenate([np.column_stack([x * sign, ring]) for x in (np.full(len(ring), inner), reach)] + [[(inner * sign, s["wheel_radius"], at)]])
            normals = np.concatenate([np.column_stack([np.zeros(len(ring)), s["wheel_radius"] - ring[:, 0], at - ring[:, 1]])] * 2 + [[(sign, 0, 0)]])
            faces = []
            for i in range(len(ring) - 1):
                a, b = i, i + 1
                faces += [(a, b, b + len(ring)), (a, b + len(ring), a + len(ring)), (a, len(points) - 1, b)]
            faces = np.array(faces)
            tri = points[faces]
            want = np.array([sign, 0, 0]) * 0.4 + np.array([0, s["wheel_radius"], at]) * [0, 1, 1] - tri.mean(axis=1) * [0, 1, 1]
            wrong = np.einsum("ij,ij->i", np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), want) < 0
            faces[wrong] = faces[wrong][:, ::-1]
            mesh.add("body", points, unit(normals), faces, "under")
            # The other side, which an open boot shows.
            within = (shape(points) < -0.01)[faces].all(axis=1)
            if at > 0 and within.any():
                q, g, m = pick(points, faces[within][:, ::-1], -unit(normals))
                mesh.add("body", q, m, g, "lining")
