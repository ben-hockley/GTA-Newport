"""Bakes a detailed, procedurally shaded mesh onto the textures of a simple one."""

import bpy
import numpy as np

from .scene import select

# The glTF exporter looks for a node group with this name to find the occlusion map.
_GLTF_OUTPUT = "glTF Material Output"


def _image(name: str, size: tuple[int, int], colour: bool) -> bpy.types.Image:
    image = bpy.data.images.new(name, *size, alpha=False, float_buffer=False)
    image.colorspace_settings.name = "sRGB" if colour else "Non-Color"
    return image


def _pixels(image: bpy.types.Image) -> np.ndarray:
    values = np.empty(len(image.pixels), dtype=np.float32)
    image.pixels.foreach_get(values)
    return values.reshape(-1, 4)


def _occlusion_group() -> bpy.types.NodeTree:
    group = bpy.data.node_groups.get(_GLTF_OUTPUT)
    if group is None:
        group = bpy.data.node_groups.new(_GLTF_OUTPUT, "ShaderNodeTree")
        group.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    return group


def bake_to(
    high: bpy.types.Object,
    low: bpy.types.Object,
    size: tuple[int, int],
    distance: float = 0.02,
    occlusion_distance: float = 0.3,
    metalness: float = 0.0,
) -> bpy.types.Material:
    """Bakes colour, normal, occlusion and roughness from `high` onto `low`, which needs UVs.

    `distance` is how far apart the two surfaces are at most. Gives `low` a material with the
    results and returns it, so that other LODs with the same UVs can share it.
    """
    scene = bpy.context.scene
    name = low.name
    material = bpy.data.materials.new(name)
    material.use_backface_culling = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    low.data.materials.clear()
    low.data.materials.append(material)

    # Without this the low mesh would cast shadows on the high one, because they overlap.
    low.visible_shadow = False
    low.visible_diffuse = False
    if scene.world is None:
        scene.world = bpy.data.worlds.new("world")
    scene.world.light_settings.distance = occlusion_distance

    bake = scene.render.bake
    bake.use_selected_to_active = True
    bake.cage_extrusion = distance
    bake.max_ray_distance = distance * 2
    bake.margin = 8
    bake.use_pass_direct = False
    bake.use_pass_indirect = False
    bake.use_pass_color = True

    def run(kind: str, colour: bool, samples: int) -> bpy.types.Image:
        image = _image(f"{name}_{kind.lower()}", size, colour)
        node = nodes.new("ShaderNodeTexImage")
        node.image = image
        nodes.active = node
        scene.cycles.samples = samples
        select(high, low)
        bpy.ops.object.bake(type=kind)
        nodes.remove(node)
        return image

    colour = run("DIFFUSE", True, 4)
    normal = run("NORMAL", False, 4)
    occlusion = run("AO", False, 64)
    roughness = run("ROUGHNESS", False, 4)

    orm = _image(f"{name}_orm", size, False)
    packed = np.ones((size[0] * size[1], 4), dtype=np.float32)
    packed[:, 0] = _pixels(occlusion)[:, 0]
    packed[:, 1] = _pixels(roughness)[:, 0]
    packed[:, 2] = metalness
    orm.pixels.foreach_set(packed.ravel())
    for image in (occlusion, roughness):
        bpy.data.images.remove(image)
    for image in (colour, normal, orm):
        image.pack()

    surface = nodes["Principled BSDF"]

    def texture(image: bpy.types.Image) -> bpy.types.Node:
        node = nodes.new("ShaderNodeTexImage")
        node.image = image
        return node

    links.new(texture(colour).outputs["Color"], surface.inputs["Base Color"])
    normal_map = nodes.new("ShaderNodeNormalMap")
    links.new(texture(normal).outputs["Color"], normal_map.inputs["Color"])
    links.new(normal_map.outputs["Normal"], surface.inputs["Normal"])
    split = nodes.new("ShaderNodeSeparateColor")
    links.new(texture(orm).outputs["Color"], split.inputs["Color"])
    links.new(split.outputs["Green"], surface.inputs["Roughness"])
    links.new(split.outputs["Blue"], surface.inputs["Metallic"])
    group = nodes.new("ShaderNodeGroup")
    group.node_tree = _occlusion_group()
    links.new(split.outputs["Red"], group.inputs["Occlusion"])
    return material
