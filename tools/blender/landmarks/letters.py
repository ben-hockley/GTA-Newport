"""Raised letters in a typeface of their own, for the names that the loading screens show too.

`Model.text` writes in Blender's own typeface. The two in `fonts/` come from npm (@fontsource/pirata-one and
@fontsource/archivo, 6.0.0 and 6.0.1) and are under the SIL Open Font License, which lies beside them.
"""

from pathlib import Path

import bpy

BLACKLETTER = "pirata-one"
BOLD = "archivo-bold"


def _flat(words: str, font: str, smooth: int) -> tuple[list[tuple[float, float]], list[tuple[int, ...]], bool]:
    """The letters at size 1 with their feet at 0, and whether their faces run anticlockwise."""
    curve = bpy.data.curves.new("letters", "FONT")
    curve.font = bpy.data.fonts.load(str(Path(__file__).parent / "fonts" / f"{font}.woff2"), check_existing=True)
    curve.body, curve.resolution_u = words, smooth
    # The thin strokes of blackletter would vanish across a street.
    curve.offset = 0.012 if font == BLACKLETTER else 0
    holder = bpy.data.objects.new("letters", curve)
    bpy.context.scene.collection.objects.link(holder)
    shape = holder.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    points = [(v.co.x, v.co.y) for v in shape.vertices]
    faces = [tuple(p.vertices) for p in shape.polygons]
    up = shape.polygons[0].normal.z > 0
    holder.to_mesh_clear()
    bpy.data.objects.remove(holder)
    bpy.data.curves.remove(curve)
    return points, faces, up


def width(words: str, height: float, font: str = BOLD) -> float:
    """In metres, if capitals are `height` tall."""
    xs = [x for x, _ in _flat(words, font, 0)[0]]
    return (max(xs) - min(xs)) * height / max(y for _, y in _flat("H", font, 0)[0])


def write(m, slot: str, words: str, height: float, x: float, y: float, z: float, depth: float = 0.03, font: str = BOLD, align: str = "middle", room: float | None = None, smooth: int | None = None) -> None:
    """Letters with their feet at y and capitals `height` tall, smaller if they would be wider than `room`.

    `align` says which part of them is at x: left, middle or right. `smooth` is how finely curves are cut:
    0 has the fewest triangles, and suits letters less than a hand tall. Those up to 3 cm deep have no sides.
    """
    points, faces, up = _flat(words, font, (2 if height > 0.6 else 1 if height > 0.3 else 0) if smooth is None and m.near else smooth or 0)
    size = height / max(py for _, py in _flat("H", font, 0)[0])
    low, high = min(px for px, _ in points), max(px for px, _ in points)
    if room is not None:
        size *= min(1.0, room / ((high - low) * size))
    start = {"left": low, "middle": (low + high) / 2, "right": high}[align]
    faces = faces if up else [face[::-1] for face in faces]
    edges = {(a, b) for face in faces for a, b in zip(face, [*face[1:], face[0]])}
    outline = sorted((a, b) for a, b in edges if (b, a) not in edges)
    n = len(points)
    placed = [(x + (px - start) * size, y + py * size, z + d) for d in (depth, 0) for px, py in points]
    sides = [(a, a + n, b + n, b) for a, b in outline] if m.near and depth > 0.03 else []
    m.add(slot, placed, [*faces, *sides])
