"""People for statues, posed by `tools/landmarks/figures.ts`."""

import base64
import json
import math
import struct
from functools import cache
from pathlib import Path

from parts import Model, Point3


@cache
def _all() -> dict:
    return json.loads(Path(__file__).with_name("figures.json").read_text())


def _numbers(kind: str, text: str) -> list[int]:
    data = base64.b64decode(text)
    return list(struct.unpack(f"<{len(data) // 2}{kind}", data))


def joint(name: str, which: str) -> Point3:
    """Where a joint is, for someone who faces -z with their lowest sole at y 0."""
    x, y, z = _all()[name]["joints"][which]
    return (x, y, z)


def person(m: Model, slot: str, name: str) -> None:
    """Someone in one piece of metal. They face -z, so turn them round to face the viewer."""
    level = _all()[name]["levels"][m.level]
    flat = _numbers("h", level["points"])
    index = _numbers("H", level["faces"])
    points = [(flat[i] / 1000, flat[i + 1] / 1000, flat[i + 2] / 1000) for i in range(0, len(flat), 3)]
    faces = [(index[i], index[i + 1], index[i + 2]) for i in range(0, len(index), 3)]
    # One flat picture over the whole body, so that no seams cut it into pieces. Not from 0, where splashes are.
    m.add(slot, points, faces, [[(points[i][0] + points[i][2] * 0.7, 20 + points[i][1]) for i in face] for face in faces])


def gown(m: Model, slot: str, name: str, waist: float = 0.19, hem: float = 0.42, folds: int = 9) -> None:
    """A long skirt from someone's waist to their ankles."""
    hips, left, right = (joint(name, which) for which in ("Hips", "LeftFoot", "RightFoot"))
    foot = ((left[0] + right[0]) / 2, 0.05, (left[2] + right[2]) / 2)
    around = 40 if m.near else 16 if not m.far else 8
    rows = 8 if m.near else 3
    points, faces, uvs = [], [], []
    for r in range(rows + 1):
        s = r / rows
        y = hips[1] + 0.12 + (foot[1] - hips[1] - 0.12) * s
        cx, cz = hips[0] + (foot[0] - hips[0]) * s, hips[2] + (foot[2] - hips[2]) * s
        size = waist + (hem - waist) * s**0.75
        for i in range(around):
            a = math.tau * i / around
            fold = 1 + 0.09 * s * math.sin(a * folds + 1.3 * s) + 0.04 * s * math.sin(a * 4)
            points.append((cx + size * fold * math.sin(a), y + 0.03 * s * math.sin(a * 3), cz + size * fold * 1.12 * math.cos(a)))
    for r in range(rows):
        for i in range(around):
            j = (i + 1) % around
            quad = (r * around + i, (r + 1) * around + i, (r + 1) * around + j, r * around + j)
            faces.append(quad)
            uvs.append([(points[k][0] + points[k][2] * 0.7, 20 + points[k][1]) for k in quad])
    m.add(slot, points, faces, uvs)
