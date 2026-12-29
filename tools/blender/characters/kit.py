"""Everything that one kit of characters is made of, as a .glb that the game assembles people from.

`npm run assets` runs this. `params.kit` is `male`, `female` or `player`. Below each LOD is a mesh
per piece. Morph targets hold the same piece on the other builds or faces. `_COVER` holds one bit
for each piece of `layout.pieces` that hides the vertex when it is worn too. The game's side of
this is `src/characters/appearance/kit.ts`.
"""

import hashlib
import json
import os
import struct
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import human  # noqa: E402
import layout  # noqa: E402
import mesh  # noqa: E402
import numpy as np  # noqa: E402
from garments import PIECES  # noqa: E402
from mathutils import Vector  # noqa: E402
from piece import bodies  # noqa: E402

HERE = Path(__file__).parent
CACHE = HERE.parents[2] / ".cache" / "characters" / "pieces"
MODULES = ("human.py", "people.py", "garments.py", "paint.py", "raster.py", "mesh.py", "piece.py", "skin.py", "simplify.ts", "downloads.py", "layout.py", "sources.json", "art.ts", "art.json")


def text(name: str) -> bytes:
    return (HERE / name).read_bytes().replace(b"\r\n", b"\n")


def version() -> str:
    """Changes when a module that affects the pieces changes."""
    return hashlib.sha256(b"".join(text(name) for name in MODULES)).hexdigest()[:16]


def ensure(kits=layout.KITS) -> Path:
    """Builds the pieces that are not in the cache, several at a time. Returns their folder."""
    folder = CACHE / version()
    folder.mkdir(parents=True, exist_ok=True)
    jobs = []
    for kit in kits:
        if not (folder / f"{kit}-eyes.npz").exists():  # The last file that it writes.
            jobs.append([str(HERE / "skin.py"), kit, str(folder)])
        for name in layout.pieces(kit):
            output = folder / f"{kit}-{name}.npz"
            if not output.exists():
                jobs.append([str(HERE / "piece.py"), kit, name, str(output)])

    def run(job):
        done = subprocess.run([sys.executable, *job], capture_output=True, text=True, check=False)
        if done.returncode:
            raise RuntimeError(f"{' '.join(job[1:3])} failed:\n{done.stderr[-2000:]}")

    with ThreadPoolExecutor(max(1, (os.cpu_count() or 2))) as pool:
        list(pool.map(run, jobs))
    return folder


# --- What hides what ----------------------------------------------------------------------------


def hides(outer: str, inner: str) -> bool:
    """Whether `outer` is worn over `inner`."""
    order = {"shoes": 1, "bottom": 2, "top": 3, "over": 4}
    slot = PIECES[outer]["slot"]
    if inner == "body":
        return slot in order or slot == "hair"
    if inner in layout.SKIN:
        return False
    under = PIECES[inner]["slot"]
    if under == "hair":
        return slot == "hat"
    if slot not in order or under not in order or slot == under:
        return False
    if PIECES[inner].get("tucked") and slot == "bottom":
        return True
    if PIECES[outer].get("tucked") and under == "bottom":
        return False
    return order[slot] > order[under]


def under_hat(points, tree) -> np.ndarray:
    """Hair that sticks out through a hat is hidden too, so this looks outwards from inside the head."""
    top = max(v[1] for v in points)
    centre = Vector((0, top - 0.15, float(np.median(points[:, 2]))))
    return np.array([tree.ray_cast(centre, (Vector(p) - centre).normalized(), 0.3)[0] is not None for p in points])


def in_skirt(points, weights, hips, tree) -> np.ndarray:
    """The top of the legs under a skirt. The rest stays, because a raised knee shows how far the legs go in."""
    centre = float(np.median(points[:, 2]))
    result = np.zeros(len(points), bool)
    legs = weights[:, [i for i, name in enumerate(human.bone_names()) if "Leg" in name or name == "Hips"]].sum(axis=1)
    for i in np.nonzero(legs > 0.5)[0]:
        start = Vector((0, points[i, 1] - np.clip(hips - points[i, 1], 0, 0.4), centre))
        out = Vector((points[i, 0], 0, points[i, 2] - centre))
        result[i] = out.length > 1e-3 and tree.ray_cast(start, out.normalized(), 0.6)[0] is not None
    return result


# Which bones a part of the body lies along, and how far beyond the skin its clothes can hang.
LIMBS = {
    "UpLeg": ("UpLeg", "Leg", 0.13),
    "Leg": ("Leg", "Foot", 0.13),
    "Foot": ("Foot", "ToeBase", 0.05),
    "ToeBase": ("Foot", "ToeBase", 0.05),
    "Arm": ("Arm", "ForeArm", 0.07),
    "ForeArm": ("ForeArm", "Hand", 0.07),
}


def _surrounded(point, a, b, tree, margin, reach, beyond=np.inf) -> bool:
    """Whether cloth lies outwards of a point, as seen from the bone from `a` to `b`, and on both sides along it.

    Cloth nearer to the bone than the point counts too, but only up to `beyond` metres nearer.
    """
    axis = (b - a) / np.linalg.norm(b - a)
    middle = a + axis * np.clip((point - a) @ axis, 0, np.linalg.norm(b - a))
    out = Vector(point - middle)
    if out.length < 1e-4:
        return False
    hits = [tree.ray_cast(Vector(middle + axis * shift), out.normalized(), out.length + reach)[3] for shift in (-margin, margin)]
    return all(hit is not None and hit > out.length - beyond for hit in hits)


def in_tube(points, weights, joints, tree, margin) -> np.ndarray:
    """Parts inside a sleeve, a leg or a shirt, however loose. Looks outwards from the bone.

    Leaves out what is within `margin` metres of the garment's edge.
    """
    hidden = np.zeros(len(points), bool)
    names = human.bone_names()
    for bone in np.unique(weights.argmax(axis=1)):
        name = names[bone]
        side = next((s for s in ("Left", "Right") if name.startswith(s)), "")
        if any(word in name for word in ("Hand", "Neck", "Head", "Eye", "Jaw")):
            continue
        start, end, reach = LIMBS.get(name.removeprefix(side), ("Hips", "Neck", 0.3))
        side = side if name.removeprefix(side) in LIMBS else ""
        a, b = joints[side + start], joints[side + end]
        for i in np.nonzero(weights.argmax(axis=1) == bone)[0]:
            hidden[i] = _surrounded(points[i], a, b, tree, margin, reach)
            if start == "Arm" and not hidden[i]:  # Armpits lie between the sleeve and the side of a jacket.
                hidden[i] = _surrounded(points[i], joints["Hips"], joints["Neck"], tree, margin, reach, beyond=0.03)
    return hidden


def without_islands(points, faces, hidden) -> np.ndarray:
    """Hides scraps of skin that show through pockets and other holes in a garment."""
    shown = faces[~hidden[faces].all(axis=1)]
    places = mesh.merged(points)
    part = mesh.components(places.max() + 1, places[shown])[places]
    hidden = hidden.copy()
    for label in np.unique(part[shown]):
        members = part == label
        members &= np.isin(np.arange(len(points)), shown)
        if np.ptp(points[members], axis=0).max() < 0.13:
            hidden |= members
    return hidden


def in_leg(points, legs, tree) -> np.ndarray:
    """Boots inside trousers. Their tops face upwards, so this looks outwards from the middle of the leg."""
    hidden = np.zeros(len(points), bool)
    for i, p in enumerate(points):
        knee, ankle = legs["Left" if p[0] < 0 else "Right"]
        share = np.clip((p[1] - ankle[1]) / (knee[1] - ankle[1]), 0, 1)
        middle = ankle + (knee - ankle) * share
        middle[1] = p[1]
        out = Vector(p - middle)
        # Looks from a little lower, so that the boot goes on for a bit inside the hem.
        hidden[i] = out.length > 1e-4 and tree.ray_cast(Vector(middle) - Vector((0, 0.012, 0)), out.normalized(), 0.16)[0] is not None
    return hidden


def cover_bits(kit: str, name: str, points, normals, faces, weights, trees, joints) -> np.ndarray:
    """Four 16-bit numbers per vertex. The last bit is always set, or the pipeline would rescale them."""
    legs = {side: (joints[side + "Leg"], joints[side + "Foot"]) for side in ("Left", "Right")}
    bits = np.zeros((len(points), 4), np.uint16)
    bits[:, 3] = 1 << 15
    for i, outer in enumerate(layout.pieces(kit)):
        if not hides(outer, name):
            continue
        if PIECES[outer]["slot"] == "hair":  # Only the crown, because strands further down have gaps.
            hidden = under_hat(points, trees[outer]) & (points[:, 1] > points[:, 1].max() - 0.07)
        elif PIECES[outer]["slot"] == "hat":
            hidden = under_hat(points, trees[outer])
        elif name != "body" and PIECES[name]["slot"] == "shoes":
            hidden = in_leg(points, legs, trees[outer])
        elif name == "body" and PIECES[outer].get("skirt"):
            hidden = in_skirt(points, weights, joints["Hips"][1], trees[outer])
        else:
            reach, back = (0.08, 0.025) if name == "body" else (0.08, 0.03)
            tucked = name != "body" and PIECES[name].get("tucked")
            # A tucked shirt and its trousers barely overlap, so skin has to be hidden right up to their edges.
            close = tucked or name == "body" and (PIECES[outer].get("tucked") or PIECES[outer]["slot"] == "bottom")
            hidden = in_tube(points, weights, joints, trees[outer], 0.003 if close else 0.012)
            if not tucked:
                hidden |= mesh.covered(points, normals, faces, trees[outer], reach, back, 1)
        if kit == "player" and name == "body" and outer == "suit-jacket":
            # Its vents open when the player runs, so nothing of the hips and the waist may be left inside.
            trunk = np.isin(weights.argmax(axis=1), [human.bone_names().index(bone) for bone in ("Hips", "Spine", "Spine1", "LeftUpLeg", "RightUpLeg")])
            hidden |= trunk & (points[:, 1] > joints["Hips"][1] - 0.2)
        if name == "body":
            hidden = without_islands(points, faces, hidden)
        bits[hidden, i // 16] |= np.uint16(1 << (i % 16))
    return bits


# --- The file -----------------------------------------------------------------------------------


class Glb:
    """Writes meshes with morph targets, which Blender's exporter would drop."""

    TYPES = {"<f4": 5126, "<u4": 5125, "<u2": 5123, "|u1": 5121}

    def __init__(self):
        self.data = bytearray()
        self.json = {"asset": {"version": "2.0"}, "buffers": [], "bufferViews": [], "accessors": [], "meshes": [], "nodes": [], "scenes": [{"nodes": []}], "scene": 0}

    def _accessor(self, values: np.ndarray, bounds=False, normalized=False) -> int:
        while len(self.data) % 4:
            self.data.append(0)
        self.json["bufferViews"].append({"buffer": 0, "byteOffset": len(self.data), "byteLength": values.nbytes})
        self.data += values.tobytes()
        shape = {1: "SCALAR", 2: "VEC2", 3: "VEC3", 4: "VEC4"}[1 if values.ndim == 1 else values.shape[1]]
        entry = {"bufferView": len(self.json["bufferViews"]) - 1, "componentType": self.TYPES[values.dtype.str], "count": len(values), "type": shape}
        if normalized:
            entry["normalized"] = True
        if bounds:
            entry["min"], entry["max"] = values.min(axis=0).tolist(), values.max(axis=0).tolist()
        self.json["accessors"].append(entry)
        return len(self.json["accessors"]) - 1

    def level(self, name: str, parts: list[tuple[str, dict, list, np.ndarray]]):
        children = []
        for part, attributes, targets, index in parts:
            listed = {key: self._accessor(value, key == "POSITION", key == "WEIGHTS_0") for key, value in attributes.items()}
            morphs = [{"POSITION": self._accessor(p, True), "NORMAL": self._accessor(n)} for p, n in targets]
            primitive = {"attributes": listed, "indices": self._accessor(index.astype("<u4").ravel())}
            if morphs:
                primitive["targets"] = morphs
            self.json["meshes"].append({"name": part, "primitives": [primitive]})
            self.json["nodes"].append({"name": part, "mesh": len(self.json["meshes"]) - 1})
            children.append(len(self.json["nodes"]) - 1)
        self.json["nodes"].append({"name": name, "children": children})
        self.json["scenes"][0]["nodes"].append(len(self.json["nodes"]) - 1)

    def write(self, path):
        while len(self.data) % 4:
            self.data.append(0)
        self.json["buffers"] = [{"byteLength": len(self.data)}]
        head = json.dumps(self.json, separators=(",", ":")).encode()
        head += b" " * (-len(head) % 4)
        with open(path, "wb") as file:
            file.write(struct.pack("<III", 0x46546C67, 2, 28 + len(head) + len(self.data)))
            file.write(struct.pack("<II", len(head), 0x4E4F534A) + head)
            file.write(struct.pack("<II", len(self.data), 0x004E4942) + self.data)


def influences(weights):
    order = np.argsort(-weights, axis=1)[:, :4]
    share = np.take_along_axis(weights, order, axis=1)
    whole = np.round(share * 255).astype(int)
    whole[:, 0] += 255 - whole.sum(axis=1)
    order[whole == 0] = 0
    return order.astype("|u1"), whole.astype("|u1")


def spread(name, points, normals, weights, level) -> np.ndarray:
    """Moves layers of clothes apart, because with few triangles they would cut through each other."""
    order = {"bottom": 1, "top": 2, "over": 3, "hair": 1, "hat": 2}
    if name == "body":
        ends = [i for i, bone in enumerate(human.bone_names()) if any(word in bone for word in ("Hand", "Neck", "Head", "Foot", "Toe"))]
        layer = -1.5 * (1 - weights[:, ends].sum(axis=1))
    else:
        layer = 0.0 if name in layout.SKIN or PIECES[name].get("tucked") else order.get(PIECES[name]["slot"], 0)
    return points + normals * (np.broadcast_to(layer, len(normals)) * (0, 0.004, 0.009)[level])[:, None]


def part(kit, name, data, level, trees, joints):
    """One piece at one level, with only the vertices that it uses."""
    used, index = np.unique(data[f"level{level}"], return_inverse=True)
    index = index.reshape(-1, 3)
    points, normals = data["points"][:, used], data["normals"][:, used]
    points = np.stack([spread(name, p, n, data["weights"][used], level) for p, n in zip(points, normals)])
    bones, shares = influences(data["weights"][used])
    attributes = {
        "POSITION": points[0].astype("<f4"), "NORMAL": normals[0].astype("<f4"), "TEXCOORD_0": data["uv"][used].astype("<f4"),
        "JOINTS_0": bones, "WEIGHTS_0": shares,
        "_COVER": cover_bits(kit, name, points[0], normals[0], index, data["weights"][used], trees, joints).astype("<u2"),
    }
    moves = [(points[i] - points[0], normals[i] - normals[0]) for i in range(1, len(points))]
    if name == "body":
        blend = data["blend"][used]
        # Two numbers, because the pipeline rescales single ones by their own range: how much a vertex
        # follows the head, and whether it shows the face's picture.
        attributes["_HEAD"] = np.round(np.stack([blend, data["on_face"][used], blend * 0, blend * 0 + 1], axis=1) * 65535).astype("<u2")
        moves = [(p * (blend[:, None] > 0) if i >= int(data["bodies"]) - 1 else p, n) for i, (p, n) in enumerate(moves)]
    return name, attributes, [(p.astype("<f4"), n.astype("<f4")) for p, n in moves], index


def without_covered(kit, body):
    """Leaves out the skin that every top, or every pair of trousers, hides."""
    name, attributes, moves, index = body
    bits = attributes["_COVER"]
    hidden = np.zeros(len(bits), bool)
    for slot in ("top", "bottom"):
        numbers = [i for i, piece in enumerate(layout.pieces(kit)) if PIECES[piece]["slot"] == slot]
        hidden |= np.all([bits[:, i // 16] >> (i % 16) & 1 for i in numbers], axis=0)
    index = index[~hidden[index].all(axis=1)]
    used, index = np.unique(index, return_inverse=True)
    return name, {key: value[used] for key, value in attributes.items()}, [(p[used], n[used]) for p, n in moves], index.reshape(-1, 3)


def make(kit: str) -> Glb:
    folder = ensure((kit,))
    names = layout.pieces(kit)
    data = {name: dict(np.load(folder / f"{kit}-{name}.npz")) for name in ("body", "eyes", *names)}
    joints = dict(zip(human.bone_names(), layout.skeleton([bodies(kit)[0]])[0]))
    result = Glb()
    for level in range(3):
        trees = {name: mesh.tree(data[name]["points"][0], data[name][f"level{min(level, int(data[name]['level_count']) - 1)}"]) for name in names}
        parts = [part(kit, name, data[name], level, trees, joints) for name in data if level < int(data[name]["level_count"])]
        parts = [without_covered(kit, p) if p[0] == "body" else p for p in parts]
        result.level(f"LOD{level}", parts)
        print(f"{kit} LOD{level}: {sum(len(p[3]) for p in parts)} triangles")
    return result


def build(params: dict):
    result = make(params["kit"])
    # The runner exports Blender's scene, which cannot hold these morph targets.
    sys.modules["__main__"].export_glb = result.write
