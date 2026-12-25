"""Makes one vehicle at four levels of detail. `cars.py` has the shapes; docs/vehicle-spec.md explains the rest.

Every level is a node LOD0 to LOD3 with one child for each part. The two closest have doors and lids of their own, and
the others only `body` and `wheel`. Besides positions and normals a vertex has `_DATA`: what it is made of, which lamp
it belongs to, how much sky it sees, and nothing. The second texture coordinate of a tyre and of a number plate is the
place on it.
"""

import json
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))

import cars  # noqa: E402
import large  # noqa: E402
import motorbike  # noqa: E402
import road_cars  # noqa: E402
from parts import LAMPS, SLOTS, Mesh  # noqa: E402
from surface import unit  # noqa: E402

RAYS = 40
AO_REACH = 0.9
# What reflects the street. A direction that is a little wrong shows at once, so these keep more triangles.
OUTSIDE = [SLOTS.index(name) for name in ("paint", "white", "cream", "black", "gold", "strip-blue", "strip-yellow", "strip-green", "strip-red", "glass")]
# What is stuck on to panels.
FITTED = [SLOTS.index(name) for name in ("trim", "chrome", "badge", "plate-front", "plate-rear")]
# Sheets with words, millimetres above a panel. They get the shade of that panel, and give it none.
WORDS = [SLOTS.index(name) for name in SLOTS if name.startswith("sign-")]
# On panels, metres below which a strip or a handle does not count: its shade would spread over the whole panel.
NEAR = 0.14


def simplified(parts, triangles, rough):
    """Fewer triangles for a level. `parts` maps names to arrays from `Mesh.part`."""
    with tempfile.TemporaryDirectory() as folder:
        for name, (points, normals, faces, slots, lamps, _) in parts.items():
            points.astype("<f4").tofile(f"{folder}/{name}.points")
            np.column_stack([normals * np.where(np.isin(slots, OUTSIDE), 1, 0.13)[:, None], slots, lamps]).astype("<f4").tofile(f"{folder}/{name}.attributes")
            faces.astype("<u4").tofile(f"{folder}/{name}.faces")
        job = {"parts": [{"name": name, "times": 4 if name == "wheel" else 1} for name in parts], "triangles": triangles, "rough": rough}
        done = subprocess.run(["node", str(Path(__file__).with_name("simplify.ts")), folder, json.dumps(job)], check=True, capture_output=True, text=True)
        print(done.stdout.strip())
        result = {}
        for name, (points, normals, faces, slots, lamps, uv) in parts.items():
            kept = np.fromfile(f"{folder}/{name}.result", "<u4").reshape(-1, 3)
            used, index = np.unique(kept, return_inverse=True)
            result[name] = straightened(points[used], normals[used], index.reshape(-1, 3), slots[used], lamps[used], uv[used])
    return result


def straightened(points, normals, faces, slots, lamps, uv):
    """Panels whose corner was joined with the fold beside it get a corner of their own, which faces the way they do.

    Otherwise the fold's normal and its darkness spread over the panel as a spike. The folds themselves are narrower than
    4 mm and stay as they are.
    """
    corners = points[faces]
    way = np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0])
    longest = np.linalg.norm(corners - np.roll(corners, 1, axis=1), axis=2).max(axis=1)
    wide = np.linalg.norm(way, axis=1) > 0.004 * longest
    way = unit(way)
    along = np.einsum("fci,fi->fc", normals[faces], way)
    good = along > 0.9
    wrong = (along < 0.8) & (wide & good.any(axis=1))[:, None] & np.isin(slots[faces[:, 0]], OUTSIDE)[:, None]
    face, corner = np.nonzero(wrong)
    if len(face) == 0:
        return points, normals, faces, slots, lamps, uv
    old = faces[face, corner]
    turned = unit(np.einsum("fci,fc->fi", normals[faces[face]], good[face].astype(float)))
    faces = faces.copy()
    faces[face, corner] = np.arange(len(face)) + len(points)
    also = lambda values: np.concatenate([values, values[old]])
    return also(points), np.concatenate([normals, turned]), faces, also(slots), also(lamps), also(uv)


def occlusion(trees, materials, points, normals, faces, slots):
    """The share of the sky, or of whatever is around, that each vertex sees."""
    from mathutils import Vector

    golden = np.pi * (3 - np.sqrt(5))
    i = np.arange(RAYS)
    height = np.sqrt((i + 0.5) / RAYS)
    flat = np.sqrt(1 - height**2)
    local = np.column_stack([flat * np.cos(golden * i), flat * np.sin(golden * i), height])
    result = np.empty(len(points))
    panels = np.isin(slots, OUTSIDE + WORDS)
    # A little way into its own triangles, or a vertex on the edge of a hole would count as lying in the wall of it.
    inwards, count = np.zeros_like(points), np.zeros(len(points))
    for corner in range(3):
        np.add.at(inwards, faces[:, corner], points[faces].mean(axis=1) - points[faces[:, corner]])
        np.add.at(count, faces[:, corner], 1)
    inwards -= normals * np.einsum("ij,ij->i", inwards, normals)[:, None]
    # Much further on the wide, flat sides of lorries, where the shade in a corner would spread over metres.
    size = np.linalg.norm(inwards, axis=1)
    inwards *= (np.where(size / np.maximum(count, 1) > 0.5, 0.25, 0.006) / np.maximum(size, 0.006))[:, None]
    for k, (point, normal) in enumerate(zip(points, normals)):
        side = np.cross(normal, (0.0, 1.0, 0.0) if abs(normal[1]) < 0.9 else (1.0, 0.0, 0.0))
        side /= max(np.linalg.norm(side), 1e-9)
        ways = local @ np.stack([side, np.cross(normal, side), normal])
        start = Vector(point + inwards[k] + normal * 0.004)
        hidden, close = 0.0, 0.0
        for way in ways:
            nearest = min((hit for tree in trees if (hit := tree.ray_cast(start, Vector(way), AO_REACH)[3]) is not None), default=None)
            if nearest is not None:
                share = 1 - 0.7 * nearest / AO_REACH
                hidden += share
                if nearest < NEAR:
                    close += share
        # Unless it is inside a gap, where another panel is right in front of it. A strip or a plate is no gap.
        ahead = trees[0].ray_cast(start, Vector(normal), 0.04)[2] if panels[k] else None
        if panels[k] and (ahead is None or materials[ahead] in FITTED):
            hidden -= close
        result[k] = 1 - hidden / RAYS
    return result


def solid(spec, parts):
    """What stands in the way of the light: the whole car on its wheels, and the road. Also what each triangle is made of."""
    from mathutils.bvhtree import BVHTree

    def tree(points, faces):
        return BVHTree.FromPolygons(points.tolist(), faces.tolist())

    clear = {SLOTS.index("glass"), SLOTS.index("lens"), *WORDS}
    points, faces, materials, start = [], [], [], 0
    for name, (p, _, f, slots, *_) in parts.items():
        f = f[~np.isin(slots[f[:, 0]], list(clear))]
        if name == "wheel":
            for z in (-spec["wheelbase"] / 2, spec["wheelbase"] / 2):
                for side in (-1, 1):
                    points.append(p * (side, 1, side) + (side * spec["track"], spec["wheel_radius"], z))
                    faces.append(f + start)
                    materials.append(slots[f[:, 0]])
                    start += len(p)
        else:
            points.append(p)
            faces.append(f + start)
            materials.append(slots[f[:, 0]])
            start += len(p)
    ground = np.array([(-9, 0, -9), (9, 0, -9), (9, 0, 9), (-9, 0, 9)], float)
    return [tree(np.concatenate(points), np.concatenate(faces)), tree(ground, np.array([(0, 2, 1), (0, 3, 2)]))], np.concatenate(materials)


class Glb:
    TYPES = {"<f4": 5126, "<u4": 5125, "|u1": 5121}

    def __init__(self):
        self.data = bytearray()
        self.json = {"asset": {"version": "2.0"}, "buffers": [], "bufferViews": [], "accessors": [], "meshes": [], "nodes": [], "scenes": [{"nodes": []}], "scene": 0}

    def _accessor(self, values, bounds=False):
        self.data += b"\0" * (-len(self.data) % 4)
        self.json["bufferViews"].append({"buffer": 0, "byteOffset": len(self.data), "byteLength": values.nbytes})
        self.data += values.tobytes()
        kind = {1: "SCALAR", 2: "VEC2", 3: "VEC3", 4: "VEC4"}[1 if values.ndim == 1 else values.shape[1]]
        entry = {"bufferView": len(self.json["bufferViews"]) - 1, "componentType": self.TYPES[values.dtype.str], "count": len(values), "type": kind}
        if bounds:
            entry["min"], entry["max"] = values.min(axis=0).tolist(), values.max(axis=0).tolist()
        self.json["accessors"].append(entry)
        return len(self.json["accessors"]) - 1

    def level(self, name, parts):
        children = []
        for part, (points, normals, faces, slots, lamps, uv, light) in parts.items():
            data = np.column_stack([slots, lamps, np.round(np.clip(light, 0, 1) * 255), np.zeros(len(slots))]).astype("|u1")
            attributes = {"POSITION": self._accessor(points.astype("<f4"), True), "NORMAL": self._accessor(normals.astype("<f4")), "TEXCOORD_0": self._accessor(uv.astype("<f4")), "_DATA": self._accessor(data)}
            self.json["meshes"].append({"name": part, "primitives": [{"attributes": attributes, "indices": self._accessor(faces.astype("<u4").ravel())}]})
            self.json["nodes"].append({"name": part, "mesh": len(self.json["meshes"]) - 1})
            children.append(len(self.json["nodes"]) - 1)
        self.json["nodes"].append({"name": name, "children": children})
        self.json["scenes"][0]["nodes"].append(len(self.json["nodes"]) - 1)

    def write(self, path):
        self.data += b"\0" * (-len(self.data) % 4)
        self.json["buffers"] = [{"byteLength": len(self.data)}]
        head = json.dumps(self.json, separators=(",", ":")).encode()
        head += b" " * (-len(head) % 4)
        with open(path, "wb") as file:
            file.write(struct.pack("<III", 0x46546C67, 2, 28 + len(head) + len(self.data)))
            file.write(struct.pack("<II", len(head), 0x4E4F534A) + head)
            file.write(struct.pack("<II", len(self.data), 0x004E4942) + self.data)


def drawer(model):
    """The function that draws a model."""
    return next(getattr(module, model) for module in (cars, road_cars, large, motorbike) if hasattr(module, model))


def make(model, budgets):
    from concurrent.futures import ThreadPoolExecutor

    draw = drawer(model)
    meshes = [Mesh() for _ in range(3)]
    spec = [draw(mesh, detail) for detail, mesh in enumerate(meshes)][0]
    with ThreadPoolExecutor() as pool:
        jobs = [pool.submit(simplified, {name: meshes[min(level, 2)].part(name) for name in meshes[min(level, 2)].parts}, budget, level > 1) for level, budget in enumerate(budgets)]
        levels = [job.result() for job in jobs]
    result = Glb()
    for level, parts in enumerate(levels):
        trees, materials = solid(spec, parts)
        offset = np.array([spec["track"], spec["wheel_radius"], spec["wheelbase"] / 2])
        lit = {name: (*data, occlusion(trees, materials, data[0] + (offset if name == "wheel" else 0), data[1], data[2], data[3])) for name, data in parts.items()}
        result.level(f"LOD{level}", lit)
        print(model, f"LOD{level}", {name: len(data[2]) for name, data in parts.items()})
    return result


def build(params):
    result = make(params["model"], params["triangles"])
    # The runner exports Blender's scene, which cannot hold these numbers for each vertex.
    sys.modules["__main__"].export_glb = result.write


if __name__ == "__main__":
    import bpy  # noqa: F401  Makes Blender's other modules available.

    make(sys.argv[1], [39500, 11800, 2950, 495]).write(sys.argv[2])
