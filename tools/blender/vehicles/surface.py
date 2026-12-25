"""Smooth surfaces given by a formula, and cutting them into panels.

A body is a function that is negative inside and close to the distance in metres elsewhere. `skin` covers it with
triangles, `Skin.cut` makes their edges follow a line, and the normals always come from the formula. So reflections
stay smooth however the triangles lie, and gaps are as wide as they were drawn.

Axes are the game's: +x to the right, y up, and the front of the car at -z.
"""

import numpy as np

EPSILON = 0.003


def smooth_max(a, b, radius):
    """The larger of two, with a rounded edge where they meet. Its curvature has no jumps."""
    h = np.maximum(radius - np.abs(a - b), 0) / radius
    return np.maximum(a, b) + h**3 * radius / 6


def smooth_min(a, b, radius):
    return -smooth_max(-a, -b, radius)


def smooth_step(low, high, value):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


class Curve:
    """Straight lines through (at, value) points, with corners rounded over about `soft` metres."""

    STEP = 0.0005

    def __init__(self, points, soft=0.05):
        at, value = np.array(points, float).T
        reach = 4 * soft + 0.6
        grid = np.arange(at[0] - reach, at[-1] + reach, self.STEP)
        table = np.interp(grid, at, value)
        first, last = (value[1] - value[0]) / (at[1] - at[0]), (value[-1] - value[-2]) / (at[-1] - at[-2])
        table += np.where(grid < at[0], (grid - at[0]) * first, 0) + np.where(grid > at[-1], (grid - at[-1]) * last, 0)
        if soft > 0:
            # Three box filters in a row are as good as a bell curve.
            width = max(1, int(soft / self.STEP)) | 1
            for _ in range(3):
                padded = np.pad(table, width // 2, mode="reflect", reflect_type="odd")
                total = np.concatenate([[0], np.cumsum(padded)])
                table = (total[width:] - total[:-width]) / width
        self.grid, self.table = grid, table
        self.slopes = np.gradient(table, self.STEP)

    def __call__(self, at):
        return np.interp(at, self.grid, self.table)

    def slope(self, at):
        return np.interp(at, self.grid, self.slopes)

    def away(self, at, value):
        """Distance from the curve to the point (at, value), positive above it."""
        return (value - self(at)) / np.sqrt(1 + self.slope(at) ** 2)


def gradient(field, points):
    result = np.empty_like(points)
    for axis in range(3):
        step = np.zeros(3)
        step[axis] = EPSILON
        result[:, axis] = (field(points + step) - field(points - step)) / (2 * EPSILON)
    return result


def unit(vectors):
    return vectors / np.maximum(np.linalg.norm(vectors, axis=-1, keepdims=True), 1e-12)


def settle(field, points, steps=4):
    """Moves points onto the surface by the shortest way."""
    for _ in range(steps):
        slope = gradient(field, points)
        points = points - (np.clip(field(points), -0.05, 0.05) / np.maximum((slope**2).sum(axis=1), 0.05))[:, None] * slope
    return points


def nets(field, low, high, size):
    """Covers a surface with triangles about `size` long (surface nets). Returns points and faces."""
    axes = [np.arange(a, b + size, size) for a, b in zip(low, high)]
    shape = tuple(len(axis) for axis in axes)
    values = np.empty(shape)
    for i, x in enumerate(axes[0]):
        y, z = np.meshgrid(axes[1], axes[2], indexing="ij")
        values[i] = field(np.stack([np.full(y.size, x), y.ravel(), z.ravel()], axis=1)).reshape(y.shape)
    inside = values < 0
    total, count = np.zeros((*shape, 3)), np.zeros(shape)
    crossings = []
    for axis in range(3):
        here = [slice(None)] * 3
        there = [slice(None)] * 3
        here[axis], there[axis] = slice(0, -1), slice(1, None)
        cells = np.argwhere(inside[tuple(here)] != inside[tuple(there)])
        if np.delete(cells, axis, axis=1).min(initial=1) == 0:
            raise ValueError("The surface goes past its lower bounds, and would get a hole there")
        ahead = cells.copy()
        ahead[:, axis] += 1
        a, b = values[tuple(cells.T)], values[tuple(ahead.T)]
        points = cells.astype(float)
        points[:, axis] += a / (a - b)
        u, v = (axis + 1) % 3, (axis + 2) % 3
        around = []
        for du, dv in ((0, 0), (-1, 0), (-1, -1), (0, -1)):
            cell = cells.copy()
            cell[:, u] += du
            cell[:, v] += dv
            np.add.at(total, tuple(cell.T), points)
            np.add.at(count, tuple(cell.T), 1)
            around.append(cell)
        crossings.append((np.stack(around, axis=1), a < 0))
    used = count > 0
    number = np.full(shape, -1)
    number[used] = np.arange(used.sum())
    points = np.array(low) + total[used] / count[used][:, None] * size
    points = settle(field, points)
    faces = []
    for around, outward in crossings:
        quads = number[around[..., 0], around[..., 1], around[..., 2]]
        quads[~outward] = quads[~outward][:, ::-1]
        a, b, c, d = quads.T
        short = np.linalg.norm(points[a] - points[c], axis=1) < np.linalg.norm(points[b] - points[d], axis=1)
        faces.append(np.where(short[:, None], np.stack([a, b, c], 1), np.stack([a, b, d], 1)))
        faces.append(np.where(short[:, None], np.stack([a, c, d], 1), np.stack([b, c, d], 1)))
    return points, np.concatenate(faces)


# --- Lines on a surface -------------------------------------------------------------------------------------


def rounded(points, radius):
    """A closed outline with rounded corners. A point may bring its own radius as a third number."""
    result = []
    count = len(points)
    for i, point in enumerate(points):
        own = point[2] if len(point) > 2 else radius
        here = np.array(point[:2], float)
        before, after = (np.array(points[(i + d) % count][:2], float) - here for d in (-1, 1))
        lengths = np.linalg.norm(before), np.linalg.norm(after)
        before, after = before / lengths[0], after / lengths[1]
        half = np.arccos(np.clip(before @ after, -1, 1)) / 2
        if own <= 0 or half > 1.53:
            result.append(here)
            continue
        reach = min(own / np.tan(half), 0.48 * min(lengths))
        start, end = here + before * reach, here + after * reach
        steps = max(3, int(np.degrees(np.pi - 2 * half) / 9))
        for t in np.linspace(0, 1, steps + 1):
            result.append((1 - t) ** 2 * start + 2 * t * (1 - t) * here + t**2 * end)
    return np.array(result)


def distance_to(outline, points):
    """Signed distance from points in a plane to a closed outline, negative inside."""
    a, b = outline, np.roll(outline, -1, axis=0)
    side = b - a
    result = np.empty(len(points))
    for start in range(0, len(points), 20000):
        p = points[start : start + 20000, None]
        t = np.clip(((p - a) * side).sum(-1) / np.maximum((side**2).sum(-1), 1e-12), 0, 1)
        nearest = np.sqrt((((p - a) - t[..., None] * side) ** 2).sum(-1)).min(axis=1)
        x, y = p[..., 0], p[..., 1]
        crosses = (a[:, 1] > y) != (b[:, 1] > y)
        with np.errstate(divide="ignore", invalid="ignore"):
            left = x < (b[:, 0] - a[:, 0]) * (y - a[:, 1]) / (b[:, 1] - a[:, 1]) + a[:, 0]
        inside = (crosses & left).sum(axis=1) % 2 == 1
        result[start : start + 20000] = np.where(inside, -nearest, nearest)
    return result


def side(points, radius=0.03):
    """An outline drawn on the side of the car, as (z, y). It applies to both sides."""
    outline = rounded(points, radius)
    return lambda p: distance_to(outline, p[:, [2, 1]])


def top(points, radius=0.03, above=0.5):
    """Drawn from above as (x, z), for x >= 0, and mirrored. `above` keeps it off the floor."""
    outline = mirrored(points, radius)
    return lambda p: np.maximum(distance_to(outline, p[:, [0, 2]]), above - p[:, 1])


def end(points, radius=0.03, front=True, mirror=True, beyond=0.3):
    """Drawn on the front or the back, as (x, y). `mirror` completes a shape that crosses the middle; otherwise the
    shape stands to one side and gets a twin on the other."""
    outline = mirrored(points, radius) if mirror else rounded(points, radius)
    sign = 1 if front else -1

    def field(p):
        x = p[:, 0] if mirror else np.abs(p[:, 0])
        return np.maximum(distance_to(outline, np.stack([x, p[:, 1]], axis=1)), p[:, 2] * sign + beyond)

    return field


def mirrored(points, radius):
    """Completes an outline that is listed from the middle, round the right side and back to the middle."""
    other = [(-p[0], *p[1:]) for p in reversed(points) if abs(p[0]) > 1e-9]
    return rounded([*points, *other], radius)


def both(*fields):
    """Where all of them are."""
    return lambda p: np.max([field(p) for field in fields], axis=0)


def either(*fields):
    return lambda p: np.min([field(p) for field in fields], axis=0)


def grown(field, by):
    return lambda p: field(p) - by


class Skin:
    """Triangles on a surface, whose edges can be made to follow lines."""

    def __init__(self, field, low, high, size, ready=None):
        self.field, self.size = field, size
        self.points, self.faces = ready or nets(field, low, high, size)
        self.fixed = np.zeros(len(self.points), bool)

    def normals(self, points=None):
        return unit(gradient(self.field, self.points if points is None else points))

    def _along(self, line, level, points):
        """Distance to a line, measured on the surface, and the way to it."""
        normal = unit(gradient(self.field, points))
        slope = gradient(line, points)
        slope -= (slope * normal).sum(axis=1, keepdims=True) * normal
        steep = np.linalg.norm(slope, axis=1)
        return line(points) / np.maximum(steep, 0.15) - level, slope / np.maximum(steep, 1e-9)[:, None], steep

    def _onto(self, line, level, points):
        for _ in range(4):
            away, way, steep = self._along(line, level, points)
            points = points - (np.clip(away, -self.size, self.size) * (steep > 0.15))[:, None] * way
            points = settle(self.field, points, 1)
        return points

    def cut(self, line, level=0.0):
        """Splits triangles along a line, or `level` metres outside it."""
        value = line(self.points)
        close = np.flatnonzero(np.abs(value) < self.size * 2)
        if len(close) == 0:
            return
        away = value - level
        away[close] = self._along(line, level, self.points[close])[0]
        # Points close to the line move onto it, which keeps the triangles from getting thin.
        near = close[(np.abs(away[close]) < self.size * 0.3) & ~self.fixed[close]]
        if len(near):
            moved = self._onto(line, level, self.points[near])
            good = (np.linalg.norm(moved - self.points[near], axis=1) < self.size * 0.6)
            self.points[near[good]] = moved[good]
            away[near[good]] = 0
            self.fixed[near[good]] = True
        away[np.abs(away) < 1e-4] = 0
        sign = np.sign(away).astype(int)

        faces = self.faces
        edges = np.stack([faces, np.roll(faces, -1, axis=1)], axis=2).reshape(-1, 2)
        crossing = sign[edges[:, 0]] * sign[edges[:, 1]] < 0
        pairs, inverse = np.unique(np.sort(edges[crossing], axis=1), axis=0, return_inverse=True)
        if len(pairs) == 0:
            return
        a, b = away[pairs[:, 0]], away[pairs[:, 1]]
        t = (a / (a - b))[:, None]
        points = self.points[pairs[:, 0]] * (1 - t) + self.points[pairs[:, 1]] * t
        exact = self._onto(line, level, settle(self.field, points, 2))
        far = np.linalg.norm(exact - points, axis=1) > self.size * 0.3
        exact[far] = settle(self.field, points, 2)[far]
        middle = np.full(len(edges), -1)
        middle[crossing] = inverse.ravel() + len(self.points)
        middle = middle.reshape(-1, 3)
        self.points = np.concatenate([self.points, exact])
        self.fixed = np.concatenate([self.fixed, np.ones(len(exact), bool)])

        cuts = (middle >= 0).sum(axis=1)
        result = [faces[cuts == 0]]
        one = cuts == 1
        if one.any():
            f, m = faces[one], middle[one]
            turn = np.argmax(m >= 0, axis=1)
            f, m = (np.take_along_axis(q, (np.arange(3) + turn[:, None]) % 3, axis=1) for q in (f, m))
            result += [np.stack([f[:, 0], m[:, 0], f[:, 2]], 1), np.stack([m[:, 0], f[:, 1], f[:, 2]], 1)]
        two = cuts == 2
        if two.any():
            f, m = faces[two], middle[two]
            turn = (np.argmin(m, axis=1) + 1) % 3  # The whole edge comes last.
            f, m = (np.take_along_axis(q, (np.arange(3) + turn[:, None]) % 3, axis=1) for q in (f, m))
            result += [np.stack([m[:, 0], f[:, 1], m[:, 1]], 1), np.stack([f[:, 0], m[:, 0], m[:, 1]], 1), np.stack([f[:, 0], m[:, 1], f[:, 2]], 1)]
        self.faces = np.concatenate(result)

    def beside(self, line, points):
        """Distance to a line. Exact only near it, which is where it matters."""
        value = line(points)
        near = np.abs(value) < 0.03
        if near.any():
            value[near] = self._along(line, 0, points[near])[0]
        return value

    def centres(self):
        return self.points[self.faces].mean(axis=1)
