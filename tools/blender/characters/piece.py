"""Builds one garment, hair style or accessory: its fit on every body, levels of detail and textures.

    python piece.py <male|female|player> <name> <output.npz>

`kit.py` runs this for each piece, several at a time, and keeps the results in .cache/.
"""

import sys

import bpy  # First, because it makes Blender's other modules available.
import bmesh
import numpy as np

import human
import layout
import mesh
import paint
import people
import raster
from downloads import piece_path
from garments import HEAD_SLOTS, PIECES

BONE = {name: i for i, name in enumerate(human.bone_names())}
LAYER = 1024

# Parts of the source textures, as left, top, right and bottom from 0 to 1.
PARTS = {
    ("shirt-tie", "male"): {"tie": (0.6, 0, 0.97, 0.25)},
    ("suit-jacket", "male"): {"tie": (0.34, 0.67, 0.43, 1)},
    ("suit-jacket", "female"): {"tie": (0.84, 0.03, 0.95, 0.27)},
    ("oxfords", "male"): {"sock": (0.74, 0.07, 1, 0.45)},
    ("oxfords", "female"): {"sock": (0.74, 0.07, 1, 0.45)},
    ("boots", "male"): {"sock": (0, 0, 1, 0.11)},
    ("boots", "female"): {"sock": (0, 0, 1, 0.11)},
}


# --- People -------------------------------------------------------------------------------------


def bodies(sex: str) -> list[np.ndarray]:
    """The base mesh for each build, in MakeHuman's space. The first is the average one."""
    if sex == "player":
        return [human.shape({"gender": 1, **people.PLAYER["body"]})]
    return [human.shape({"gender": float(sex == "male"), **macro}) for macro in people.BODIES[sex].values()]


def heads(sex: str) -> list[np.ndarray]:
    listed = [people.PLAYER] if sex == "player" else people.HEADS[sex].values()
    calm = people.CALM["female" if sex == "female" else "male"]
    return [human.shape({"gender": float(sex != "female"), **head["macro"]}, {**calm, **head["targets"]}) for head in listed]


def neck(person: np.ndarray) -> np.ndarray:
    """The joint that heads are placed by, in the game's space."""
    return human.to_game(human.joints(person)[0], human.floor_of(person))[BONE["Neck"]]


def placed(points: np.ndarray, person: np.ndarray, head: bool, reference: np.ndarray) -> np.ndarray:
    """From MakeHuman's space to the game's. Heads are moved so that their necks match the average body's."""
    result = human.to_game(points, human.floor_of(person))
    return result - neck(person) + reference if head else result


def body_faces() -> np.ndarray:
    faces = human.base()[2]
    return faces[(faces < human.BODY).all(axis=1)]


# --- Shape --------------------------------------------------------------------------------------


def subdivide(points_list, weights, uvs, faces, face_uvs):
    """Cuts every triangle into four."""

    def middle(corner_faces):
        edges = np.sort(np.concatenate([corner_faces[:, [0, 1]], corner_faces[:, [1, 2]], corner_faces[:, [2, 0]]]), axis=1)
        unique, index = np.unique(edges, axis=0, return_inverse=True)
        return unique, index.ravel().reshape(3, -1).T

    edges, at = middle(faces)
    uv_edges, uv_at = middle(face_uvs)

    def cut(corners, new, count):
        a, b, c = corners.T
        ab, bc, ca = (new + count).T
        return np.concatenate([np.stack(t, axis=1) for t in ((a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca))])

    grown = [np.vstack([p, p[edges].mean(axis=1)]) for p in points_list]
    count, uv_count = len(points_list[0]), len(uvs)
    return (grown, np.vstack([weights, weights[edges].mean(axis=1)]), np.vstack([uvs, uvs[uv_edges].mean(axis=1)]),
            cut(faces, at, count), cut(face_uvs, uv_at, uv_count))


def limbs(points: np.ndarray, weights: np.ndarray, bones: dict[str, np.ndarray]):
    """How much of each vertex follows an arm or a leg, and how far down that limb it is."""
    arm = weights[:, [i for name, i in BONE.items() if "Arm" in name or "Hand" in name]].sum(axis=1)
    leg = weights[:, [i for name, i in BONE.items() if "Leg" in name or "Foot" in name or "Toe" in name]].sum(axis=1)
    along = np.zeros(len(points))
    for side, sign in (("Left", -1), ("Right", 1)):
        mine = points[:, 0] * sign > 0
        for share, chain in ((arm, ("Arm", "ForeArm", "Hand")), (leg, ("UpLeg", "Leg", "Foot"))):
            a, b, c = (bones[side + name] for name in chain)
            first, second = np.linalg.norm(b - a), np.linalg.norm(c - b)
            t1 = (points - a) @ (b - a) / first
            t2 = (points - b) @ (c - b) / second
            distance = np.where(t2 > 0, first + t2, np.minimum(t1, first))
            use = mine & (share > (leg if share is arm else arm))
            along[use] = distance[use]
    return arm, leg, along


BAFFLE = 0.092


def puff(points, normal, arm, along, bones):
    """Swells a jumper into a quilted jacket. Returns the points and how far each is from a seam."""
    down = np.where(arm > 0.5, along, bones["Neck"][1] - points[:, 1])
    fill = np.abs(np.sin(np.pi * down / BAFFLE)) ** 0.55
    edge = np.clip(1 - (points[:, 1] - bones["Neck"][1] - 0.02) / 0.04, 0.35, 1)
    return points + normal * ((0.006 + 0.021 * fill) * edge)[:, None], fill


def add_collar(fits, weights, faces, bones):
    """Raises a stand-up collar from the edge of the neck hole."""
    edges = np.sort(np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]]), axis=1)
    unique, count = np.unique(edges, axis=0, return_counts=True)
    neck = bones["Neck"]
    rim = unique[(count == 1) & (np.linalg.norm(fits[0][unique] - neck, axis=2).max(axis=1) < 0.2)]
    ring = np.unique(rim)
    new = np.full(len(fits[0]), -1)
    new[ring] = np.arange(len(ring))
    size = len(fits[0])
    grown = []
    for points in fits:
        edge = points[ring]
        centre = edge.mean(axis=0)
        away = (edge - centre) * [1, 0, 1]
        rows = [points]
        for step, (up, scale) in enumerate(((0.022, 1.0), (0.044, 0.94), (0.06, 0.9))):
            # The front of a neck hole is lower than the back, and a collar's top is nearly level.
            level = centre[1] + (edge[:, 1] - centre[1]) * (0.85 - 0.2 * step)
            row = centre + away * scale
            row[:, 1] = level + up
            rows.append(row)
        grown.append(np.vstack(rows))
    sides = []
    winding = {(a, b) for f in faces for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0]))}
    for a, b in rim:
        if (a, b) not in winding:
            a, b = b, a
        low_a, low_b = a, b
        for row in range(3):
            high_a, high_b = size + row * len(ring) + new[a], size + row * len(ring) + new[b]
            sides += [(low_b, low_a, high_a), (low_b, high_a, high_b)]
            low_a, low_b = high_a, high_b
    return grown, np.vstack([weights] + [weights[ring]] * 3), np.vstack([faces, sides])


def keep_out(points, surface: mesh.Surface, gap, most=None):
    """Moves points that are too close to the body, or inside it, outwards."""
    at, outward, distance = surface.nearest(points)
    wanted = np.maximum(distance, gap)
    if most is not None:
        wanted = np.minimum(wanted, np.maximum(most, gap))
    return points + outward * (wanted - distance)[:, None]


def smooth_moves(points, moved, faces, rounds=2):
    """Evens out a push between neighbours, so that it leaves no dents."""
    places = mesh.merged(points)
    move = moved - points
    count = places.max() + 1
    total = np.zeros((count, 3))
    total[places] = move
    edges = np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]])
    a, b = places[edges[:, 0]], places[edges[:, 1]]
    size = np.linalg.norm(total, axis=1)
    for _ in range(rounds):
        added, near = total.copy(), np.ones(count)
        np.add.at(added, a, total[b])
        np.add.at(added, b, total[a])
        np.add.at(near, a, 1)
        np.add.at(near, b, 1)
        blurred = added / near[:, None]
        bigger = np.linalg.norm(blurred, axis=1) > size
        total[bigger] = blurred[bigger]
        size = np.linalg.norm(total, axis=1)
    return points + total[places]


def unwrap(points, faces, weights, bones):
    """New texture coordinates: a front and a back for the body and for each limb."""
    centre = points[faces].mean(axis=1)
    share = weights[faces].mean(axis=1)
    names = [("Hips", "Spine2"), ("LeftArm", "LeftForeArm"), ("LeftForeArm", "LeftHand"), ("RightArm", "RightForeArm"),
             ("RightForeArm", "RightHand"), ("LeftUpLeg", "LeftLeg"), ("LeftLeg", "LeftFoot"), ("RightUpLeg", "RightLeg"),
             ("RightLeg", "RightFoot")]
    groups = [["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head", "LeftShoulder", "RightShoulder"], ["LeftArm"], ["LeftForeArm"],
              ["RightArm"], ["RightForeArm"], ["LeftUpLeg"], ["LeftLeg"], ["RightUpLeg"], ["RightLeg"]]
    strength = np.stack([share[:, [BONE[n] for n in group]].sum(axis=1) for group in groups], axis=1)
    part = strength.argmax(axis=1)
    middle = np.zeros(len(faces))
    for i, (start, end) in enumerate(names):
        a, b = bones[start], bones[end]
        t = np.clip((centre - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
        middle = np.where(part == i, (a + (b - a) * t[:, None])[:, 2], middle)
    torso_z = bones["Spine2"][2] - 0.01
    middle = np.where(part == 0, torso_z, middle)
    front = centre[:, 2] < middle

    flat = np.cross(points[faces[:, 1]] - points[faces[:, 0]], points[faces[:, 2]] - points[faces[:, 0]])
    shells = mesh.components(len(points), faces)[faces[:, 0]]
    for shell in np.unique(shells):
        mine = shells == shell
        spread = np.ptp(points[faces[mine]].reshape(-1, 3), axis=0)
        if spread.max() < 0.3:  # Pockets and flaps have an outside and a lining.
            place = centre[mine].mean(axis=0)
            limb = part[mine][0]
            axis = np.array([0, place[1], torso_z]) if limb == 0 else (bones[names[limb][0]] + bones[names[limb][1]]) / 2
            front[mine] = flat[mine] @ ((place - axis) * [1, 0, 1]) > 0

    # Sleeves and trouser legs are panels of their own, as if they were sewn on.
    lower = strength[:, 5:].sum(axis=1) > 0.35
    panel = front * 1 + np.select([(part >= 1) & (part <= 4), lower], [2, 4], 0) + 8 * ((centre[:, 0] < 0) & ((part > 0) | lower))

    data = bpy.data.meshes.new("unwrap")
    data.from_pydata(points.tolist(), [], faces.tolist())
    thing = bpy.data.objects.new("unwrap", data)
    bpy.context.scene.collection.objects.link(thing)
    work = bmesh.new()
    work.from_mesh(data)
    work.faces.ensure_lookup_table()
    for edge in work.edges:
        sides = [panel[face.index] for face in edge.link_faces]
        edge.seam = bool(len(sides) == 2 and sides[0] != sides[1])
    work.to_mesh(data)
    work.free()
    data.uv_layers.new()
    bpy.context.view_layer.objects.active = thing
    thing.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.unwrap(method="ANGLE_BASED", margin=0.004)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(margin=0.004, rotate=True)
    bpy.ops.object.mode_set(mode="OBJECT")
    corners = np.empty(len(data.loops) * 2, np.float32)
    data.uv_layers[0].data.foreach_get("uv", corners)
    order = np.empty(len(data.loops), np.int32)
    data.loops.foreach_get("vertex_index", order)
    if not (order.reshape(-1, 3) == faces).all():
        raise RuntimeError("Blender reordered the corners")
    corners = corners.reshape(-1, 2)
    bpy.data.objects.remove(thing, do_unlink=True)
    # Corners that meet share a row, or every triangle would come apart.
    unique, index = np.unique(np.round(np.clip(corners, 0, 1), 5), axis=0, return_inverse=True)
    return unique, index.reshape(-1, 3)


# --- The made cap -------------------------------------------------------------------------------


class PoliceCap:
    """A peaked cap, turned around the head it is put on."""

    licence, author, hidden = "original", "GTA Newport", []

    def __init__(self):
        # Radius beyond the head, and height above the brow, from the band up to the crown's middle.
        self.profile = [(0.004, 0.0), (0.005, 0.014), (0.005, 0.03), (0.024, 0.052), (0.029, 0.058), (0.02, 0.064), (-0.03, 0.068), (-0.094, 0.066)]
        self.around = 36
        rows, n = len(self.profile), self.around
        faces, uvs = [], []
        for r in range(rows - 1):
            for i in range(n):
                a, b = r * n + i, r * n + (i + 1) % n
                faces += [(a, b + n, b), (a, a + n, b + n)]
                u0, u1, v0, v1 = i / n, (i + 1) / n, 0.6 - 0.58 * r / (rows - 1), 0.6 - 0.58 * (r + 1) / (rows - 1)
                uvs += [(u0, v0), (u1, v1), (u1, v0), (u0, v0), (u0, v1), (u1, v1)]
        first = rows * n
        self.peak = 11
        for i in range(self.peak - 1):
            a, b = first + i * 2, first + i * 2 + 2
            faces += [(a, a + 1, b + 1), (a, b + 1, b)]
            u0, u1 = i / (self.peak - 1), (i + 1) / (self.peak - 1)
            uvs += [(u0, 0.66), (u0, 0.98), (u1, 0.98), (u0, 0.66), (u1, 0.98), (u1, 0.66)]
        self.faces = np.array(faces)
        self.uvs = np.array(uvs) * [1, -1] + [0, 1]
        self.face_uvs = np.arange(len(uvs)).reshape(-1, 3)
        self.count = first + self.peak * 2
        self.path = None

    def fit(self, person):
        """Works in MakeHuman's space, where 1 is 10 cm and +z is forward."""
        head = human.skin_weights()[: human.BODY, BONE["Head"]] > 0.9
        points = person[: human.BODY][head]
        top = points[:, 1].max()
        brow = top - 0.95
        ring = points[(np.abs(points[:, 1] - brow - 0.12) < 0.12)]
        middle = np.array([0, brow, (ring[:, 2].max() + ring[:, 2].min()) / 2])
        wide, deep = np.abs(ring[np.abs(ring[:, 2] - middle[2]) < 0.6][:, 0]).max(), np.ptp(ring[:, 2]) / 2
        result = []
        for grow, height in self.profile:
            for i in range(self.around):
                # Starts at the back, so that the texture's seam is there.
                angle = -np.pi / 2 - 2 * np.pi * i / self.around
                x, z = np.cos(angle) * (wide + grow * 10), np.sin(angle) * (deep + grow * 10)
                lift = 0.012 * np.sin(angle) * max(0, height - 0.03) / 0.03  # The crown rises at the front.
                result.append(middle + [x, (height + lift) * 10, z])
        for i in range(self.peak):
            angle = np.pi * (0.17 + 0.66 * i / (self.peak - 1))
            x, z = np.cos(angle) * (wide + 0.05), np.sin(angle) * (deep + 0.05)
            out = 0.5 * np.sin(np.pi * i / (self.peak - 1)) ** 0.6
            result.append(middle + [x, 0.04, z])
            result.append(middle + [x * 1.02, 0.04 - out * 0.55, z + out])
        return np.array(result)

    def weights(self):
        result = np.zeros((self.count, human.BONES))
        result[:, BONE["Head"]] = 1
        return result


# --- Build --------------------------------------------------------------------------------------


def source_image(piece, words=()):
    """The garment's own picture of a kind: colour by default."""
    others = ("nrm", "norm", "spec", "_ao", "bump", "height", "rough", "metal")
    found = []
    for file in sorted(piece.path.parent.iterdir()):
        name = file.name.lower()
        if file.suffix.lower() not in (".png", ".jpg", ".jpeg"):
            continue
        if any(w in name for w in words) if words else not any(w in name for w in others):
            found.append(file)
    for file in found:
        try:
            return paint.load(file)
        except RuntimeError:
            continue  # One download has a broken picture.
    return None


def build(sex: str, name: str, output: str):
    spec = PIECES[name]
    slot, on_head = spec["slot"], spec["slot"] in HEAD_SLOTS
    model = "male" if sex == "player" else sex
    where, item, *half = spec["from"][model]
    piece = PoliceCap() if where == "made" else human.Piece(piece_path(where, "hair" if slot == "hair" else "clothes", item))
    persons = heads(sex) if on_head else bodies(sex)
    average = bodies(sex)[0]
    reference = neck(average)
    bones = dict(zip(human.bone_names(), human.to_game(human.joints(average)[0], human.floor_of(average))))

    fits = [placed(piece.fit(person), person, on_head, reference) for person in persons]
    weights = piece.weights()
    if slot in ("hat", "glasses"):
        weights[:] = 0
        weights[:, BONE["Head"]] = 1
    uvs, faces, face_uvs = np.clip(piece.uvs, 0, 1) * [1, -1] + [0, 1], piece.faces, piece.face_uvs

    keep = np.ones(len(faces), bool)
    shells = mesh.components(len(fits[0]), faces)
    heights = np.array([fits[0][shells == s][:, 1].mean() if (shells == s).any() else 0 for s in range(len(shells))])
    if half:
        upper = heights[shells[faces[:, 0]]] > bones["Hips"][1] + (0.03 if name in ("tee", "hivis-vest", "shirt", "field-jacket") else -0.12)
        keep &= upper if half[0] == "upper" else ~upper
    if slot in ("top", "over", "bottom"):  # Buttons are too small to be worth their triangles.
        for s in np.unique(shells):
            if np.ptp(fits[0][shells == s], axis=0).max() < 0.03:
                keep &= shells[faces[:, 0]] != s
    if "smallest" in spec:  # Straps and linings that cost more than they show.
        for s in np.unique(shells):
            if np.ptp(fits[0][shells == s], axis=0).min() < spec["smallest"]:
                keep &= shells[faces[:, 0]] != s
    if name == "suit-jacket":  # Shirt cuffs, which would stick through the sleeves.
        for s in np.unique(shells):
            if np.ptp(fits[0][shells == s], axis=0).max() < 0.13:
                keep &= shells[faces[:, 0]] != s
    if name == "glasses":  # Dark lenses would make sunglasses. The frames are enough.
        for s in np.unique(shells[faces[:, 0]]):
            size = np.ptp(fits[0][shells == s], axis=0)
            if 0.04 < size[0] < 0.07:
                keep &= shells[faces[:, 0]] != s
    if spec.get("shape") == "vest":
        arm = weights[:, [BONE["LeftArm"], BONE["RightArm"], BONE["LeftForeArm"], BONE["RightForeArm"]]].sum(axis=1)
        keep &= arm[faces].mean(axis=1) < 0.42
        neck_y = bones["Neck"][1]
        keep &= fits[0][faces][:, :, 1].mean(axis=1) < neck_y + 0.01
    if "length" in spec:
        end = bones["Hips"][1] - spec["length"]
        keep &= (fits[0][faces][:, :, 1] > end).any(axis=1)
        for i, person in enumerate(persons):  # The last row moves up to the line, which makes a straight hem.
            own = human.to_game(human.joints(person)[0], human.floor_of(person))[BONE["Hips"]][1] - spec["length"]
            fits[i][:, 1] = np.maximum(fits[i][:, 1], own)
    faces, face_uvs = faces[keep], face_uvs[keep]
    used, faces = np.unique(faces, return_inverse=True)
    faces = faces.reshape(-1, 3)
    fits, weights = [f[used] for f in fits], weights[used]

    if spec.get("shape") == "puffer":
        fits, weights, faces = add_collar(fits, weights, faces, bones)
        uvs, face_uvs = np.zeros((1, 2)), np.zeros_like(faces)  # Unwrapped below.

    source_uvs, source_faces = uvs, face_uvs
    if model in spec.get("unwrap", ()):
        uvs, face_uvs = unwrap(fits[0], faces, weights, bones)

    baffle = None
    if spec.get("shape") == "puffer":
        fits, weights, uvs, faces, face_uvs = subdivide(fits, weights, uvs, faces, face_uvs)
        source_uvs, source_faces = uvs, face_uvs

    # Skirts follow each thigh all the way down, or a raised knee would come through the front. Between the legs
    # they follow both.
    if spec.get("skirt"):
        x, y = fits[0][:, 0], fits[0][:, 1]
        leg = paint.smooth(bones["Hips"][1] + 0.02, bones["Hips"][1] - 0.2, y)
        right = paint.smooth(-0.09, 0.09, x)
        weights[:] = 0
        weights[:, BONE["Hips"]] = 1 - leg
        weights[:, BONE["LeftUpLeg"]] = leg * (1 - right)
        weights[:, BONE["RightUpLeg"]] = leg * right
    # A hem that was cut or bends unevenly tears when a knee comes up, so it moves like that of another garment.
    if "hangs_like" in spec:
        other = human.Piece(piece_path(*spec["hangs_like"][:1], "clothes", spec["hangs_like"][1]))
        there, theirs = placed(other.fit(average), average, on_head, reference), other.weights()
        for i in np.flatnonzero(fits[0][:, 1] < bones["Hips"][1] + 0.18):
            away = np.linalg.norm(there - fits[0][i], axis=1)
            near = np.argpartition(away, 6)[:6]
            share = 1 / (away[near] + 0.003)
            low = paint.smooth(bones["Hips"][1] + 0.18, bones["Hips"][1] + 0.1, fits[0][i, 1])
            weights[i] = weights[i] * (1 - low) + share @ theirs[near] / share.sum() * low
    weights = human.tidy_weights(weights)

    # Keeps every fit clear of the skin.
    skin = body_faces()
    if slot != "shoes" and slot != "glasses":
        for i, person in enumerate(persons):
            surface = mesh.Surface(placed(person, person, on_head, reference)[: human.BODY], skin)
            joints = human.to_game(human.joints(person)[0], human.floor_of(person))
            hips = joints[BONE["Hips"]][1]
            y = fits[i][:, 1]
            low = paint.smooth(hips + 0.13, hips + 0.03, y) if not on_head else np.zeros(len(y))
            arm_share = weights[:, [j for n, j in BONE.items() if "Arm" in n or "Hand" in n]].sum(axis=1)
            low = low * (arm_share < 0.3)
            gap = spec["gap"] * (1 - low) + spec.get("low_gap", spec["gap"]) * low
            most = None
            if "hug" in spec:
                near_waist = paint.smooth(hips - 0.1, hips - 0.02, y) if slot == "bottom" else paint.smooth(hips + 0.12, hips + 0.05, y)
                most = np.where(near_waist > 0.5, spec["hug"], 1.0)
            fits[i] = smooth_moves(fits[i], keep_out(fits[i], surface, gap, most), faces)
    arm, leg, along = limbs(fits[0], weights, bones)
    if spec.get("shape") == "puffer":
        for i, person in enumerate(persons):
            body_bones = dict(zip(human.bone_names(), human.to_game(human.joints(person)[0], human.floor_of(person))))
            a, _, down = limbs(fits[i], weights, body_bones)
            fits[i], swell = puff(fits[i], mesh.normals(fits[i], faces), a, down, body_bones)
            baffle = swell if i == 0 else baffle

    # From here on vertices are split along the seams of the texture.
    ids, uv_ids, index = mesh.split(fits[0], faces, uvs, face_uvs)
    points = [f[ids] for f in fits]
    uv = uvs[uv_ids]
    vertex_weights = weights[ids]
    places = np.unique(ids, return_inverse=True)[1]
    all_normals = [mesh.normals(p, index, places) for p in points]

    solid = mesh.Surface(placed(average if not on_head else persons[0], average if not on_head else persons[0], on_head, reference)[: human.BODY], skin)
    self_tree = mesh.tree(fits[0], faces)
    open_sky = mesh.occlusion(points[0], all_normals[0], [self_tree, solid.tree] if slot != "shoes" else [self_tree])

    targets = [t for t in spec["triangles"] if t > 0]
    if sex == "player":
        targets = [int(targets[0] * 2.4), *targets[:2]]
    levels = mesh.simplify(points[0], all_normals[0], uv, index, targets)

    size = int(LAYER * layout.cell_of(sex, name)) * (2 if sex == "player" else 1)
    textures = {}
    draw = raster.Raster(uv[index], size)
    corner = lambda values: draw(values[index])  # noqa: E731
    p, n = corner(points[0]), corner(all_normals[0])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    picture = source_image(piece) if piece.path else None
    at = draw(source_uvs[source_faces])
    if picture is None or spec.get("plain_source") and slot == "hat":
        found = np.full((len(p), 4), 0.5)
    else:
        found = raster.sample(raster.halve(picture, size * 2 if size < 1024 else 2048), at)
    frame = tangents(draw, points[0], uv, index, levels[0], all_normals[0], n)
    detail = source_image(piece, ("nrm", "norm")) if piece.path and not spec.get("plain_source") else None
    if detail is not None:
        n = add_normal_map(draw, points[0], source_uvs[source_faces], index, n, raster.sample(raster.halve(detail, 2048), at))

    for look, painter in layout.looks_of(sex, name).items():
        rgb = raster.to_linear(np.clip(found[:, :3], 0, 1))
        light = rgb @ [0.2126, 0.7152, 0.0722]
        plain = spec.get("plain_source")
        base = np.full((len(p), 3), 0.5) if plain else np.repeat(np.clip(0.5 * light / max(np.median(light), 1e-4), 0.08, 1)[:, None], 3, axis=1)
        cloth = paint.Cloth(p, n, base, corner(arm[ids][:, None])[:, 0], corner(leg[ids][:, None])[:, 0], corner(along[ids][:, None])[:, 0],
                            bones, spec["rough"], spec.get("folds", 0))
        cloth.source_rgb = rgb
        rects = PARTS.get((name, model), {})
        cloth.part = lambda part, rects=rects: inside(at, rects[part]) if part in rects else np.zeros(len(p))
        if baffle is not None:
            cloth.baffle = corner(baffle[ids][:, None])[:, 0]
        if name == "police-cap":
            peak = np.arange(len(fits[0])) >= len(PoliceCap().profile) * PoliceCap().around
            cloth.peak_part = corner(peak[ids][:, None].astype(float))[:, 0]
            band_rows = (np.arange(len(fits[0])) < 3 * PoliceCap().around)
            cloth.band_part = corner(band_rows[ids][:, None].astype(float))[:, 0]
            cloth.band_low = fits[0][:, 1][: PoliceCap().around].min() + 0.001
        if name.endswith("-cap") and spec.get("only"):
            cloth.brow = fits[0][:, 1].min() + 0.03
            cloth.peak_part = corner(peak_of(fits[0], faces)[ids][:, None].astype(float))[:, 0]
        alpha = found[:, 3] if slot == "hair" else np.ones(len(p))
        if painter == "hair":
            paint_hair(cloth, rgb, light, alpha)
        else:
            paint.PAINTERS[painter](cloth)
        normal, cavity = np.array(n), 1.0
        if spec.get("folds"):
            paint.place_folds(cloth)
            normal, cavity = crease(cloth, n)
        if cloth.bump.any():
            normal = bump_normal(draw, points[0], index, cloth.bump, normal)
        local = np.stack([np.einsum("ij,ij->i", normal, axis) for axis in frame], axis=1)
        local /= np.maximum(np.linalg.norm(local, axis=1, keepdims=True), 1e-9)
        sky = np.clip(corner(open_sky[:, None])[:, 0] * 1.15, 0, 1) * cavity
        textures[look] = np.concatenate([
            raster.to_srgb(cloth.color), alpha[:, None],
            local[:, :2] * 0.5 + 0.5, sky[:, None],
            cloth.rough[:, None], cloth.first[:, None], cloth.second[:, None],
        ], axis=1)

    images = {f"image-{look}": (np.clip(draw.image(rows), 0, 1) * 255 + 0.5).astype(np.uint8) for look, rows in textures.items()}
    if slot == "hair":  # Strands may grow a few texels, which closes the seams, but no further.
        close = draw.mask.copy()
        for _ in range(3):
            close[1:] |= close[:-1].copy()
            close[:-1] |= close[1:].copy()
            close[:, 1:] |= close[:, :-1].copy()
            close[:, :-1] |= close[:, 1:].copy()
        for key, picture_ in images.items():
            picture_[..., 3][~close] = 0
    np.savez_compressed(
        output, points=np.array(points, np.float32), normals=np.array(all_normals, np.float32), uv=uv.astype(np.float32),
        weights=vertex_weights.astype(np.float32), level_count=len(levels), **{f"level{i}": level for i, level in enumerate(levels)}, **images,
    )
    print(f"{sex} {name}: {len(index)} triangles, levels {[len(level) for level in levels]}, {len(points[0])} vertices")


def peak_of(points, faces):
    """Which points are the peak of a cap: the part of its own that reaches furthest forward."""
    parts = mesh.components(len(points), faces)
    return parts == parts[points[:, 2].argmin()]


def inside(uv, rect):
    left, top, right, bottom = rect
    return ((uv[:, 0] > left) & (uv[:, 0] < right) & (uv[:, 1] > top) & (uv[:, 1] < bottom)).astype(float)


def triangle_axes(points, uv, index):
    """Per triangle, the directions in which u and v grow across the surface."""
    a, b, c = (points[index[:, i]] for i in range(3))
    s, t = uv[index[:, 1]] - uv[index[:, 0]], uv[index[:, 2]] - uv[index[:, 0]]
    area = s[:, 0] * t[:, 1] - s[:, 1] * t[:, 0]
    area = np.where(np.abs(area) < 1e-12, 1e-12, area)[:, None]
    return ((b - a) * t[:, 1:] - (c - a) * s[:, 1:]) / area, ((c - a) * s[:, :1] - (b - a) * t[:, :1]) / area


def _frame(n, along_u, along_v):
    def flat(axis):
        axis = axis - n * np.einsum("ij,ij->i", n, axis)[:, None]
        return axis / np.maximum(np.linalg.norm(axis, axis=1, keepdims=True), 1e-9)

    return flat(along_u), flat(along_v), n


def tangents(draw, points, uv, index, low, vertex_normals, fallback):
    """The axes that the game rebuilds from the simplified mesh, for each texel of the full one."""
    axes = _frame(fallback, *(draw.flat(axis) for axis in triangle_axes(points, uv, index)))
    if len(low) == len(index):
        return axes
    simple = raster.Raster(uv[low], draw.size)
    n = simple(vertex_normals[low])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    found = _frame(n, *(simple.flat(axis) for axis in triangle_axes(points, uv, low)))
    result = []
    for full, better in zip(axes, found):
        picture = np.zeros((draw.size, draw.size, 3))
        picture[draw.mask] = full
        both = draw.mask & simple.mask
        better_picture = np.zeros_like(picture)
        better_picture[simple.mask] = better
        picture[both] = better_picture[both]
        result.append(picture[draw.mask])
    return result


def add_normal_map(draw, points, source_corners, index, n, texel):
    """Applies the garment's own normal map, which follows its own texture coordinates."""
    flat = source_corners.reshape(-1, 2)
    corners = np.arange(len(flat)).reshape(-1, 3)
    u, v, _ = _frame(n, *(draw.flat(axis) for axis in triangle_axes(points[index].reshape(-1, 3), flat, corners)))
    x, y = texel[:, 0] * 2 - 1, texel[:, 1] * 2 - 1
    z = np.sqrt(np.clip(1 - x * x - y * y, 0.05, 1))
    result = u * x[:, None] - v * y[:, None] + n * z[:, None]
    return result / np.linalg.norm(result, axis=1, keepdims=True)


def crease(cloth, n):
    """Tilts normals by the creases, and darkens the bottoms of them."""
    step = 0.0015
    here = paint.fold_height(cloth, cloth.p, cloth.along)
    slope = np.empty_like(cloth.p)
    down = cloth.bones["LeftForeArm"] - cloth.bones["LeftArm"]
    down = down / np.linalg.norm(down)
    arm_axis = np.stack([np.where(cloth.p[:, 0] < 0, down[0], -down[0]), np.full(cloth.size, down[1]), np.full(cloth.size, down[2])], axis=1)
    axis = np.where((cloth.arm > cloth.leg)[:, None], arm_axis, [0, -1, 0])
    for i in range(3):
        move = np.zeros(3)
        move[i] = step
        slope[:, i] = (paint.fold_height(cloth, cloth.p + move, cloth.along + axis[:, i] * step) - here) / step
    slope -= n * np.einsum("ij,ij->i", slope, n)[:, None]
    result = n - slope
    strength = cloth.limb_folds + cloth.hang_folds + cloth.slant_folds
    cavity = 1 - 0.28 * np.clip(1 - here / np.maximum(strength, 1e-6) / 0.6, 0, 1) * np.clip(strength / 0.003, 0, 1)
    return result / np.linalg.norm(result, axis=1, keepdims=True), cavity


def bump_normal(draw, points, index, bump, n):
    """Tilts normals by painted height, using the differences between neighbouring texels."""
    height = draw.image(bump[:, None])[..., 0]
    p = np.zeros((draw.size, draw.size, 3))
    p[draw.mask] = draw(points[index])
    p = raster.grow(p, draw.mask)

    def across(axis):
        dh = np.roll(height, -1, axis) - np.roll(height, 1, axis)
        dp = np.roll(p, -1, axis) - np.roll(p, 1, axis)
        length = np.maximum(np.einsum("ijk,ijk->ij", dp, dp), 1e-10)
        jump = np.sqrt(length) > 0.02  # Neighbours in the picture that are far apart on the garment.
        return (dp * (np.where(jump, 0, dh) / length)[..., None])[draw.mask]

    result = n - across(1) - across(0)
    return result / np.linalg.norm(result, axis=1, keepdims=True)


def paint_hair(cloth, rgb, light, alpha):
    """Keeps only the light and shade of the strands, evened out, so that any colour works."""
    solid = alpha > 0.5
    middle, high = np.percentile(light[solid], [50, 97])
    level = np.where(light < middle, 0.22 + 0.28 * light / max(middle, 1e-5), 0.5 + 0.4 * (light - middle) / max(high - middle, 1e-5))
    cloth.color[:] = np.clip(level, 0.12, 1)[:, None]
    cloth.tint()


if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    build(*sys.argv[1:4])
