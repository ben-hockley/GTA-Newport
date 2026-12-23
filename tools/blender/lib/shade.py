"""Short names for the shader nodes used to age a surface before baking it."""

import bpy


class Shader:
    """Builds a procedural material. Values passed around are node sockets, colours or numbers."""

    def __init__(self, name: str):
        self.material = bpy.data.materials.new(name)
        self._tree = self.material.node_tree
        self._surface = self._tree.nodes["Principled BSDF"]
        self.position = self._node("ShaderNodeTexCoord").outputs["Object"]

    def _node(self, kind: str, **settings) -> bpy.types.Node:
        node = self._tree.nodes.new(kind)
        for key, value in settings.items():
            setattr(node, key, value)
        return node

    def _set(self, socket, value) -> None:
        if isinstance(value, bpy.types.NodeSocket):
            self._tree.links.new(value, socket)
        else:
            socket.default_value = (*value, 1.0) if isinstance(value, tuple) and len(value) == 3 else value

    def noise(self, scale: float, detail: float = 6.0, stretch=(1.0, 1.0, 1.0)):
        """Cloudy noise from 0 to 1. `scale` is in features per metre."""
        mapping = self._node("ShaderNodeMapping")
        self._set(mapping.inputs["Vector"], self.position)
        mapping.inputs["Scale"].default_value = stretch
        node = self._node("ShaderNodeTexNoise")
        self._set(node.inputs["Vector"], mapping.outputs["Vector"])
        node.inputs["Scale"].default_value = scale
        node.inputs["Detail"].default_value = detail
        return node.outputs["Fac"]

    def height(self):
        """Height above the ground in metres."""
        node = self._node("ShaderNodeSeparateXYZ")
        self._set(node.inputs["Vector"], self.position)
        return node.outputs["Z"]

    def edges(self):
        """1 on sharp outside edges, 0 elsewhere. Paint wears off there first. Needs a dense mesh."""
        geometry = self._node("ShaderNodeNewGeometry")
        return self.ramp(geometry.outputs["Pointiness"], 0.5, 0.58)

    def ramp(self, value, low: float, high: float, start: float = 0.0, end: float = 1.0):
        """Maps `low`..`high` to `start`..`end` with soft ends."""
        node = self._node("ShaderNodeMapRange", interpolation_type="SMOOTHSTEP")
        for name, item in (("Value", value), ("From Min", low), ("From Max", high), ("To Min", start), ("To Max", end)):
            self._set(node.inputs[name], item)
        return node.outputs["Result"]

    def math(self, operation: str, a, b=0.0):
        node = self._node("ShaderNodeMath", operation=operation, use_clamp=True)
        self._set(node.inputs[0], a)
        self._set(node.inputs[1], b)
        return node.outputs["Value"]

    def mix(self, amount, a, b):
        """Blends two colours."""
        node = self._node("ShaderNodeMix", data_type="RGBA")
        self._set(node.inputs[0], amount)
        self._set(node.inputs[6], a)
        self._set(node.inputs[7], b)
        return node.outputs[2]

    def finish(self, colour, roughness, bump=None, bump_metres: float = 0.001) -> bpy.types.Material:
        self._set(self._surface.inputs["Base Color"], colour)
        self._set(self._surface.inputs["Roughness"], roughness)
        if bump is not None:
            node = self._node("ShaderNodeBump")
            node.inputs["Distance"].default_value = bump_metres
            self._set(node.inputs["Height"], bump)
            self._set(self._surface.inputs["Normal"], node.outputs["Normal"])
        return self.material
