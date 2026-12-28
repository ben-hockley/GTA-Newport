"""Colliders for stairs. Feet are put on what is solid, so it has the same steps as what one sees."""

from collections.abc import Sequence

from parts import Model, Point3


def ribbon(m: Model, line: Sequence[Point3], half: tuple[float, float], slot: str = "solid") -> None:
    """The fronts and tops of steps along the middle of a flight, from the lowest corner to the highest. `half` is from there to
    either side, in x and z."""
    (x0, _, z0), (x1, _, z1) = line[0], line[-1]
    hx, hz = half
    if hz * (x1 - x0) - hx * (z1 - z0) < 0:
        hx, hz = -hx, -hz
    points = [(x + side * hx, y, z + side * hz) for x, y, z in line for side in (-1, 1)]
    m.add(slot, points, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(line) - 1)])


def solid_steps(m: Model, foot: Point3, top: Point3, count: int, half: tuple[float, float], sunk: bool = False, skirt: float = 0.3, slot: str = "solid") -> None:
    """A straight flight of `count` steps between the middles of its two ends. The first riser stands at the foot and the last
    tread is level with the top. If it is `sunk`, the first tread is level with the foot and the last riser is at the top.
    `skirt` is how far the lowest front goes down into the ground."""

    def at(run: int, rise: int) -> Point3:
        return tuple(a + (b - a) * k / count for a, b, k in zip(foot, top, (run, rise, run)))

    x, y, z = foot
    line = [(x, y - skirt, z)]
    for i in range(count):
        line += [at(i, i if sunk else i + 1), at(i + 1, i if sunk else i + 1)]
    if sunk:
        line.append(top)
    ribbon(m, line, half, slot)
