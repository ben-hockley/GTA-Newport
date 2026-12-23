"""People from MPFB2's data: body shapes, clothes that follow them, joints and skin weights.

MPFB2 is MakeHuman for Blender. This module reads its base mesh, targets, rig and weights directly,
because the add-on itself needs Blender's interface. Everything here is numpy, in metres and in the
game's axes: +x to the person's right, y up, facing -z.
"""

import functools
import gzip
import itertools
import json
from pathlib import Path

import numpy as np

from downloads import folder

# MakeHuman works in decimetres and faces +z.
_TO_GAME = np.array([-0.1, 0.1, -0.1])
BODY = 13380  # Later vertices are helpers, which clothes are tied to.
BONES = 52


def _data(name: str) -> Path:
    return folder("mpfb") / "data" / name


def _read_obj(path: Path):
    """Positions, UVs, and triangles as corners into both."""
    points, uvs, faces, face_uvs, groups = [], [], [], [], []
    group = ""
    with open(path, encoding="utf-8", errors="ignore") as file:
        for line in file:
            words = line.split()
            if not words:
                continue
            if words[0] == "v":
                points.append([float(x) for x in words[1:4]])
            elif words[0] == "vt":
                uvs.append([float(x) for x in words[1:3]])
            elif words[0] == "g":
                group = words[1] if len(words) > 1 else ""
            elif words[0] == "f":
                corners = [word.split("/") for word in words[1:]]
                at = [int(c[0]) - 1 for c in corners]
                uv = [int(c[1]) - 1 if len(c) > 1 and c[1] else 0 for c in corners]
                for i in range(1, len(at) - 1):
                    faces.append([at[0], at[i], at[i + 1]])
                    face_uvs.append([uv[0], uv[i], uv[i + 1]])
                    groups.append(group)
    if not uvs:
        uvs = [[0.0, 0.0]]
    return np.array(points), np.array(uvs), np.array(faces), np.array(face_uvs), np.array(groups)


@functools.cache
def base():
    points, uvs, faces, face_uvs, groups = _read_obj(_data("3dobjs/base.obj"))
    return points, uvs, faces, face_uvs, groups


@functools.cache
def _target(name: str):
    with gzip.open(_data(f"targets/{name}.target.gz"), "rt") as file:
        rows = [line.split() for line in file if line.strip() and not line.startswith("#")]
    indices = np.array([int(row[0]) for row in rows], dtype=int)  # Some targets are empty.
    return indices, np.array([[float(x) for x in row[1:4]] for row in rows]).reshape(-1, 3)


@functools.cache
def _macro():
    return json.loads(_data("targets/macrodetails/macro.json").read_text())["macrotargets"]


def _parts(kind: str, value: float):
    """The named extremes that a slider lies between, with their shares."""
    for part in _macro()[kind]["parts"]:
        if part["lowest"] < value < part["highest"]:
            at = (value - part["lowest"]) / (part["highest"] - part["lowest"])
            return [(name, share) for name, share in ((part["low"], 1 - at), (part["high"], at)) if name]
    return []


def shape(macro: dict, details: dict | None = None) -> np.ndarray:
    """Every vertex of the base mesh, helpers included, in MakeHuman's own space.

    `macro` holds MakeHuman's main sliders. `details` maps targets to strengths; `eyes/?-eye-...`
    means both sides.
    """
    values = {"gender": 0.5, "age": 0.5, "muscle": 0.5, "weight": 0.5, "proportions": 0.5, "height": 0.5,
              "cupsize": 0.5, "firmness": 0.5, "caucasian": 1.0, "african": 0.0, "asian": 0.0, **macro}
    if values["age"] < 0.5:
        raise ValueError("adults only")
    part = {kind: _parts(kind, values[kind]) for kind in _macro()}
    stack: dict[str, float] = {}

    def add(pattern: str, *kinds: str, scale: float = 1.0):
        for choice in itertools.product(*(part[kind] for kind in kinds)):
            weight = scale * float(np.prod([share for _, share in choice]))
            if weight > 0.001:
                name = pattern.format(*(name for name, _ in choice))
                stack[name] = stack.get(name, 0) + weight

    for race in ("caucasian", "african", "asian"):
        add(f"macrodetails/{race}-{{}}-{{}}", "gender", "age", scale=values[race])
    body = ("gender", "age", "muscle", "weight")
    add("macrodetails/universal-{}-{}-{}-{}", *body)
    add("macrodetails/height/{}-{}-{}-{}-{}", *body, "height")
    add("macrodetails/proportions/{}-{}-{}-{}-{}", *body, "proportions")
    add("breast/{}-{}-{}-{}-{}-{}", *body, "cupsize", "firmness")
    for name, strength in (details or {}).items():
        for side in ("l", "r") if "?" in name else ("",):
            stack[name.replace("?", side)] = strength

    points = base()[0].copy()
    for name, weight in stack.items():
        if name.startswith("breast/male") or "averagecup-averagefirmness" in name:
            continue
        indices, moves = _target(name)
        points[indices] += weight * moves
    return points


def to_game(points: np.ndarray, floor: float) -> np.ndarray:
    return (points - [0, floor, 0]) * _TO_GAME


def floor_of(points: np.ndarray) -> float:
    """Height of the soles."""
    return float(points[:BODY, 1].min())


# --- Clothes ------------------------------------------------------------------------------------


class Piece:
    """A MakeHuman garment, hair or accessory: a mesh whose vertices are tied to the base mesh."""

    def __init__(self, path: Path):
        self.scales, self.ties, self.hidden = {}, [], []
        self.licence, self.author, self.path = "", "", path
        mode = ""
        obj = None
        with open(path, encoding="utf-8", errors="ignore") as file:
            for line in file:
                words = line.split()
                if not words:
                    continue
                key = words[0]
                if key.startswith("#"):
                    if len(words) > 2 and "author" in words[1].lower():
                        self.author = " ".join(words[2:])
                    continue
                if key[0].isdigit() and mode == "verts":
                    row = [float(x) for x in words]
                    self.ties.append(row if len(row) >= 9 else [row[0]] * 3 + [1, 0, 0, 0, 0, 0])
                    continue
                if key[0].isdigit() and mode == "delete":
                    self._hide(words)
                    continue
                # Other lines, such as `material`, may stand between a heading and its list.
                if key == "obj_file":
                    obj = path.parent / words[1]
                elif key in ("x_scale", "y_scale", "z_scale"):
                    self.scales["xyz".index(key[0])] = (int(words[1]), int(words[2]), float(words[3]))
                elif key == "verts":
                    mode = "verts"
                elif key == "delete_verts":
                    mode = "delete"
        self.ties = np.array(self.ties)
        _, self.uvs, self.faces, self.face_uvs, self.groups = _read_obj(obj)

    def _hide(self, words):
        last, span = 0, False
        for word in words:
            if word == "-":
                span = True
            else:
                self.hidden += range(last, int(word) + 1) if span else [int(word)]
                last, span = int(word), False

    def fit(self, human: np.ndarray) -> np.ndarray:
        """Positions on this person, in MakeHuman's space."""
        ids = self.ties[:, :3].astype(int)
        size = np.ones(3)
        for axis, (a, b, length) in self.scales.items():
            size[axis] = abs(human[a, axis] - human[b, axis]) / length
        return np.einsum("ij,ijk->ik", self.ties[:, 3:6], human[ids]) + self.ties[:, 6:9] * size

    def weights(self) -> np.ndarray:
        ids = self.ties[:, :3].astype(int)
        share = self.ties[:, 3:6]
        found = np.einsum("ij,ijk->ik", share, skin_weights()[ids]) / share.sum(axis=1, keepdims=True)
        return tidy_weights(np.clip(found, 0, None))


# --- Skeleton -----------------------------------------------------------------------------------


@functools.cache
def _rig():
    bones = json.loads(_data("rigs/standard/rig.mixamo.json").read_text())["bones"]
    order: list[str] = []

    def visit(parent: str):
        for name in sorted(bones):
            if bones[name]["parent"] == parent:
                order.append(name)
                visit(name)

    visit("")
    assert len(order) == BONES
    return bones, order


def bone_names() -> list[str]:
    """Parents come before their children. Mixamo's names without its prefix."""
    return [name.removeprefix("mixamorig:") for name in _rig()[1]]


def bone_parents() -> list[int]:
    bones, order = _rig()
    return [order.index(bones[name]["parent"]) if bones[name]["parent"] else -1 for name in order]


@functools.cache
def _groups():
    return json.loads(_data("mesh_metadata/basemesh_vertex_groups.json").read_text())


def _point(spec: dict, human: np.ndarray) -> np.ndarray:
    if spec["strategy"] == "CUBE":
        ids = [i for first, last in _groups()[spec["cube_name"]] for i in range(first, last + 1)]
    elif spec["strategy"] == "MEAN":
        ids = spec["vertex_indices"]
    elif spec["strategy"] == "VERTEX":
        ids = [spec["vertex_index"]]
    else:
        raise ValueError(spec["strategy"])
    return human[ids].mean(axis=0)


def joints(human: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Where each bone starts and ends, in MakeHuman's space."""
    bones, order = _rig()
    heads = np.array([_point(bones[name]["head"], human) for name in order])
    tails = np.array([_point(bones[name]["tail"], human) for name in order])
    return heads, tails


@functools.cache
def skin_weights() -> np.ndarray:
    """Vertices x bones, for the whole base mesh."""
    listed = json.loads(_data("rigs/standard/weights.mixamo.json").read_text())["weights"]
    result = np.zeros((len(base()[0]), BONES))
    for bone, name in enumerate(_rig()[1]):
        for vertex, weight in listed.get(name, []):
            result[vertex, bone] = weight
    return result


def tidy_weights(weights: np.ndarray, keep: int = 4) -> np.ndarray:
    """Keeps the strongest few influences of each vertex and makes them add up to 1."""
    order = np.argsort(-weights, axis=1)[:, keep:]
    weights = weights.copy()
    np.put_along_axis(weights, order, 0, axis=1)
    total = weights.sum(axis=1, keepdims=True)
    lost = total[:, 0] < 1e-6
    weights[lost, bone_names().index("Head")] = 1
    return weights / np.where(total < 1e-6, 1, total)
