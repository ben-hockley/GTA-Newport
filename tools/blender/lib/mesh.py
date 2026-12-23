"""Modelling and LODs. Every function returns a new object in the scene."""

import math
from collections.abc import Callable, Sequence

import bpy

from .scene import select

Point = tuple[float, float]


def mesh_object(name: str, vertices, faces, uvs=None, smooth: bool = True) -> bpy.types.Object:
    """Makes an object from lists. `uvs` holds one (u, v) per face corner, in face order."""
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    if uvs is not None:
        layer = mesh.uv_layers.new(name="UVMap")
        layer.data.foreach_set("uv", [value for uv in uvs for value in uv])
    mesh.validate()
    mesh.polygons.foreach_set("use_smooth", [smooth] * len(mesh.polygons))
    result = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(result)
    return result


def lathe(
    name: str,
    profile: Sequence[Point],
    segments: int,
    radius_at: Callable[[float, float, float], float] | None = None,
) -> bpy.types.Object:
    """Spins a profile of (radius, height) points, listed from bottom to top, about the z axis.

    UVs wrap once around: u is the angle and v the distance along the profile. Meshes with other
    numbers of segments or points along the same curve therefore share one texture.
    `radius_at(radius, height, angle)` can vary the radius, for flutes and dents.
    """
    lengths = [0.0]
    for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
        lengths.append(lengths[-1] + math.hypot(r1 - r0, z1 - z0))

    vertices = []
    for radius, height in profile:
        for i in range(segments):
            angle = 2 * math.pi * i / segments
            r = radius_at(radius, height, angle) if radius_at else radius
            vertices.append((r * math.cos(angle), r * math.sin(angle), height))

    faces, uvs = [], []
    for row in range(len(profile) - 1):
        v0, v1 = lengths[row] / lengths[-1], lengths[row + 1] / lengths[-1]
        for i in range(segments):
            j = (i + 1) % segments
            u0, u1 = i / segments, (i + 1) / segments
            a, b = row * segments + i, row * segments + j
            c, d = b + segments, a + segments
            if profile[row + 1][0] == 0:  # the top closes to a point
                faces.append((a, b, d))
                uvs += [(u0, v0), (u1, v0), ((u0 + u1) / 2, v1)]
            elif profile[row][0] == 0:
                faces.append((a, c, d))
                uvs += [((u0 + u1) / 2, v0), (u1, v1), (u0, v1)]
            else:
                faces.append((a, b, c, d))
                uvs += [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
    result = mesh_object(name, vertices, faces, uvs)
    # The points at the poles are stacked copies until they are merged.
    select(result)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=1e-6)
    bpy.ops.object.mode_set(mode="OBJECT")
    return result


def box(name: str, size: tuple[float, float, float], centre=(0.0, 0.0, 0.0), bevel: float = 0.0):
    """A box in metres. `bevel` rounds its edges, which gives them a highlight."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=centre)
    result = bpy.context.active_object
    result.name = name
    result.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel > 0:
        modifier = result.modifiers.new("bevel", "BEVEL")
        modifier.width = bevel
        modifier.segments = 2
        modifier.harden_normals = True
        select(result)
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    return result


def unwrap(target: bpy.types.Object, margin: float = 0.01) -> None:
    """Gives a mesh UVs that do not overlap, for baking."""
    select(target)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=margin)
    bpy.ops.object.mode_set(mode="OBJECT")


def triangles(target: bpy.types.Object) -> int:
    return sum(len(polygon.vertices) - 2 for polygon in target.data.polygons)


def decimated(source: bpy.types.Object, name: str, target: int) -> bpy.types.Object:
    """A copy with about `target` triangles, for LODs that cannot be rebuilt more simply."""
    copy = source.copy()
    copy.data = source.data.copy()
    copy.name = name
    bpy.context.scene.collection.objects.link(copy)
    modifier = copy.modifiers.new("decimate", "DECIMATE")
    modifier.ratio = min(1.0, target / triangles(source))
    select(copy)
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    return copy
