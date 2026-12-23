"""Starting and finishing: an empty scene in metres, and GLB export."""

import bpy


def reset() -> None:
    """Empties Blender and sets it up for headless baking."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.seed = 0


def select(*objects: bpy.types.Object) -> None:
    """Selects only these objects and makes the last one active."""
    for other in bpy.context.view_layer.objects:
        other.select_set(False)
    for item in objects:
        item.select_set(True)
    bpy.context.view_layer.objects.active = objects[-1]


def remove(*objects: bpy.types.Object) -> None:
    """Deletes helpers, such as high-detail meshes, so that they are not exported."""
    for item in objects:
        bpy.data.objects.remove(item, do_unlink=True)
    bpy.context.view_layer.update()


def export_glb(path: str) -> None:
    """Exports everything left in the scene. Blender's z up becomes y up, and its +y becomes -z."""
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_image_format="AUTO",
        export_animations=False,
        export_cameras=False,
        export_lights=False,
    )
