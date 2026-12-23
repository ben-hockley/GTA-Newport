"""Mesh arithmetic: normals, distances to a body, hidden parts and simpler versions."""

import json
import subprocess
import tempfile
from pathlib import Path

import bpy  # noqa: F401  Makes mathutils available.
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def merged(points: np.ndarray) -> np.ndarray:
    """For each vertex, the number of its place, which vertices split by a UV seam share."""
    return np.unique(np.round(points, 6), axis=0, return_inverse=True)[1].ravel()


def normals(points: np.ndarray, faces: np.ndarray, places: np.ndarray | None = None) -> np.ndarray:
    places = merged(points) if places is None else places
    a, b, c = (points[faces[:, i]] for i in range(3))
    flat = np.cross(b - a, c - a)
    total = np.zeros((places.max() + 1, 3))
    for i in range(3):
        np.add.at(total, places[faces[:, i]], flat)
    size = np.linalg.norm(total, axis=1)
    total[size < 1e-14] = [0, 1, 0]  # Folded flat, so any direction will do.
    result = total[places]
    return result / np.linalg.norm(result, axis=1, keepdims=True)


def split(points, faces, uvs, face_uvs):
    """One vertex per pair of position and UV. Returns ids into `points` and `uvs`, and new faces."""
    pairs = np.stack([faces.ravel(), face_uvs.ravel()], axis=1)
    kept, index = np.unique(pairs, axis=0, return_inverse=True)
    return kept[:, 0], kept[:, 1], index.reshape(-1, 3)


def components(count: int, faces: np.ndarray) -> np.ndarray:
    """A label per vertex that connected vertices share."""
    label = np.arange(count)
    while True:
        low = label[faces].min(axis=1)
        new = label.copy()
        for i in range(3):
            np.minimum.at(new, faces[:, i], low)
        new = new[new]
        if (new == label).all():
            return label
        label = new


def tree(points: np.ndarray, faces: np.ndarray) -> BVHTree:
    return BVHTree.FromPolygons(points.tolist(), faces.tolist(), all_triangles=True)


class Surface:
    """A closed body to measure from."""

    def __init__(self, points: np.ndarray, faces: np.ndarray):
        self.points, self.faces = points, faces
        self.normals = normals(points, faces)
        self.tree = tree(points, faces)

    def nearest(self, points: np.ndarray):
        """The nearest place on the surface: position, smooth normal and signed distance."""
        at, outward = np.empty_like(points), np.empty_like(points)
        for i, point in enumerate(points):
            hit, _, face, _ = self.tree.find_nearest(Vector(point))
            corners = self.faces[face]
            part = shares(np.array(hit), *self.points[corners])
            n = part @ self.normals[corners]
            at[i], outward[i] = hit, n / max(np.linalg.norm(n), 1e-9)
        return at, outward, np.einsum("ij,ij->i", points - at, outward)


def shares(p, a, b, c):
    v0, v1, v2 = b - a, c - a, p - a
    d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1
    size = d00 * d11 - d01 * d01
    if abs(size) < 1e-18:
        return np.array([1.0, 0, 0])
    v, w = (d11 * d20 - d01 * d21) / size, (d00 * d21 - d01 * d20) / size
    return np.clip([1 - v - w, v, w], 0, 1)


def _around(normal: np.ndarray, tilt: float, count: int):
    side = np.cross(normal, [0, 1, 0] if abs(normal[1]) < 0.9 else [1, 0, 0])
    side /= np.linalg.norm(side)
    other = np.cross(normal, side)
    for i in range(count):
        angle = 2 * np.pi * i / count
        yield normal * np.cos(tilt) + (side * np.cos(angle) + other * np.sin(angle)) * np.sin(tilt)


def covered(points, point_normals, faces, over: BVHTree, reach: float, back: float, rings: int) -> np.ndarray:
    """Which vertices lie under another garment, leaving out the outermost `rings` of them.

    Looks outwards from `back` below the surface, because the under garment may poke through.
    """
    hidden = np.zeros(len(points), bool)
    for i, (point, normal) in enumerate(zip(points, point_normals)):
        start = Vector(point - normal * back)
        if over.ray_cast(start, Vector(normal), reach)[0] is None:
            continue
        hits = sum(over.ray_cast(start, Vector(d), reach * 1.6)[0] is not None for d in _around(normal, 0.6, 4))
        hidden[i] = hits >= 3
    places = merged(points)
    for _ in range(rings):
        bare = np.zeros(places.max() + 1, bool)
        open_faces = ~hidden[faces].all(axis=1)
        bare[places[faces[open_faces].ravel()]] = True
        hidden &= ~bare[places]
    return hidden


def occlusion(points, point_normals, blockers: list[BVHTree], rays: int = 24, reach: float = 0.25) -> np.ndarray:
    """How open each vertex is to the sky around it, from 0 to 1."""
    places, first = np.unique(merged(points), return_index=True)
    golden = np.pi * (3 - np.sqrt(5))
    result = np.empty(len(places))
    for place, i in enumerate(first):
        n = point_normals[i]
        side = np.cross(n, [0, 1, 0] if abs(n[1]) < 0.9 else [1, 0, 0])
        side /= np.linalg.norm(side)
        other = np.cross(n, side)
        start = Vector(points[i] + n * 0.004)
        open_rays = 0.0
        for k in range(rays):
            up = np.sqrt(1 - (k + 0.5) / rays)
            flat = np.sqrt(1 - up * up)
            ray = Vector(n * up + (side * np.cos(k * golden) + other * np.sin(k * golden)) * flat)
            nearest = min((hit[3] for tree_ in blockers if (hit := tree_.ray_cast(start, ray, reach))[0]), default=reach)
            open_rays += nearest / reach
        result[place] = open_rays / rays
    return result[merged(points)]


def simplify(points, vertex_normals, uvs, faces, targets: list[int]) -> list[np.ndarray]:
    """Index lists with at most so many triangles each. They use the same vertices."""
    script = Path(__file__).with_name("simplify.ts")
    with tempfile.TemporaryDirectory() as place:
        place = Path(place)
        points.astype("<f4").tofile(place / "points")
        np.hstack([vertex_normals, uvs]).astype("<f4").tofile(place / "attributes")
        faces.astype("<u4").tofile(place / "faces")
        subprocess.run(["node", str(script), str(place), json.dumps(targets)], check=True)
        return [np.fromfile(place / f"lod{i}", "<u4").reshape(-1, 3).astype(int) for i in range(len(targets))]
