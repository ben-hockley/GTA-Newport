"""Builds the bare body, and eyes: every build and face, levels of detail and skin textures.

    python skin.py <male|female|player> <output folder>

Faces keep the colours of their source, with eyebrows and stubble painted in. Arms, hands and legs
share one neutral texture, which the game tints to match the face. Both sides fade to one flat
colour at the neck, so the join does not show.
"""

import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

import human
import mesh
import paint
import people
import raster
from downloads import folder, piece_path
from piece import BONE, bodies, bump_normal, heads, neck, placed, tangents
from paint import smooth

# Where the face is in MakeHuman's texture: left, top, width and height, with v running down.
FACE = (0.62, 0.14, 0.38, 0.7)
FACE_CELL = 0.5  # Two faces share a layer, side by side.
BODY_LEVELS = (5600, 1500, 330)
PLAYER_LEVELS = (12500, 6000, 1900)
BAND = 0.035  # Metres around the join in which the skin turns plain.


def face_island(faces, face_uvs) -> np.ndarray:
    """Which triangles belong to the face's part of the texture."""
    points, uvs = human.base()[:2]
    label = mesh.components(len(uvs), face_uvs)[face_uvs[:, 0]]
    nose = np.argmax(np.where(points[: human.BODY, 1] > 6.5, points[: human.BODY, 2], -9))
    return label == label[(faces == nose).any(axis=1)][0]


def layout(uvs, face_uvs, face):
    """Moves the face to its own cell and leaves the rest where it was. Returns corners with v down."""
    corners = np.array([1, -1]) * uvs[face_uvs] + [0, 1]
    left, top, width, height = FACE
    result = corners.copy()
    result[face] = (corners[face] - [left, top]) / [width, height] * [FACE_CELL, 1]
    return corners, result


def favoured(points, weights):
    """Swells the head and hands, so that simplifying the body spends more triangles there."""
    bones = dict(zip(human.bone_names(), human.to_game(human.joints(bodies("male")[0])[0], human.floor_of(bodies("male")[0]))))
    result = points.copy()
    head = weights[:, BONE["Head"]][:, None]
    result += (points - bones["Head"]) * head * 1.7
    for side in ("Left", "Right"):
        hand = weights[:, [i for name, i in BONE.items() if name.startswith(side + "Hand")]].sum(axis=1)[:, None]
        result += (points - bones[side + "Hand"]) * hand * 0.9
    return result


def picture_of(place: tuple[str, str], most: int) -> np.ndarray:
    source, name = place
    root = folder(source) / "skins" / name
    for file in sorted(root.iterdir()):
        if file.suffix.lower() in (".png", ".jpg", ".jpeg") and not any(w in file.name.lower() for w in ("nrm", "norm", "spec")):
            return raster.halve(paint.load(file)[..., :3], most)
    raise FileNotFoundError(root)


def fine_detail(picture: np.ndarray):
    """Brightness of pores and lines against the skin around them."""
    light = raster.to_linear(picture) @ [0.2126, 0.7152, 0.0722]
    broad = raster.halve(light[..., None], picture.shape[0] // 16)

    def at(uv):
        around = raster.sample(broad, uv)[:, 0]
        return np.clip(raster.sample(light[..., None], uv)[:, 0] / np.maximum(around, 1e-3) - 1, -0.4, 0.4)

    return at


def brow_cover(name: str, person, reference, points, normals, near):
    """How much of each texel an eyebrow covers, and how light its hairs are."""
    piece = human.Piece(piece_path("system", "eyebrows", name))
    at = placed(piece.fit(person), person, True, reference)
    tree = mesh.tree(at, piece.faces)
    hairs = paint.load(next(piece.path.parent.glob("*.png")))
    cover, light = np.zeros(len(points)), np.full(len(points), 0.5)
    uvs, rows = [], []
    for i in np.nonzero(near)[0]:
        out = Vector(normals[i])
        hit, _, face, _ = tree.ray_cast(Vector(points[i]) - out * 0.008, out, 0.018)
        if hit is None:
            continue
        shares = mesh.shares(np.array(hit), *at[piece.faces[face]])
        rows.append(i)
        uvs.append(shares @ piece.uvs[piece.face_uvs[face]])
    found = raster.sample(hairs, np.array(uvs) * [1, -1] + [0, 1])
    cover[rows] = found[:, 3]
    light[rows] = np.clip(found[:, :3].mean(axis=1) * 1.6, 0.2, 0.8)
    return cover, light


def lash_line(p, near, points, ids, faces, lids, strong) -> np.ndarray:
    """A dark edge along the upper lids. Cards for lashes would be thinner than a pixel."""
    edges = np.concatenate([faces[:, pair] for pair in ([0, 1], [1, 2], [2, 0])])
    edges = edges[np.isin(ids[edges], lids).all(axis=1)]
    middles = points[edges].mean(axis=1)
    line = []
    for side in (middles[:, 0] < 0, middles[:, 0] > 0):
        upper = middles[side][:, 1] > middles[side][:, 1].mean()
        for start, end in points[edges[side][upper]]:
            line += [start + (end - start) * share for share in np.linspace(0, 1, 8)]
    result = np.zeros(len(p))
    result[near] = smooth(0.0028, 0.0008, _distance(p[near], np.array(line))) * (1 if strong else 0.75)
    return result


def head_places():
    """Where features are on MakeHuman's base mesh, whose vertices every face shares."""
    points = human.base()[0][: human.BODY]
    x, y, z = np.abs(points[:, 0]), points[:, 1], points[:, 2]
    hairline = 8.02 - 0.95 * smooth(1.1, 0.35, z) - 0.6 * smooth(0.2, -0.3, z) + 0.12 * np.cos(x * 4) * (z > 0.9)
    scalp = smooth(hairline - 0.08, hairline + 0.14, y) * (y > 6.4)
    lips = np.zeros(len(points))
    for name in ("mouth/mouth-upperlip-volume-incr", "mouth/mouth-lowerlip-volume-incr"):  # These move just the lips.
        moved, by = human._target(name)
        inside = moved < human.BODY
        lips[moved[inside]] = np.maximum(lips[moved[inside]], np.linalg.norm(by[inside], axis=1) / np.linalg.norm(by, axis=1).max())
    lips = smooth(0.25, 0.75, lips)
    edge = 6.8 + 0.18 * smooth(1.25, 0.9, z)  # From under the nose to the front of the ears.
    beard = smooth(edge + 0.04, edge - 0.08, y) * smooth(5.95, 6.25, y) * smooth(0.25, 0.55, z)
    shine = np.exp(-(((x / 0.22) ** 2 + ((y - 7.0) / 0.3) ** 2))) * (z > 1.3) + np.exp(-(((x / 0.5) ** 2 + ((y - 7.8) / 0.28) ** 2))) * (z > 1)
    blush = np.exp(-((((x - 0.52) / 0.24) ** 2 + ((y - 6.92) / 0.2) ** 2))) * (z > 0.7) + np.exp(-(((x / 0.16) ** 2 + ((y - 6.98) / 0.12) ** 2))) * (z > 1.4)
    return np.stack([scalp, lips, beard * (1 - lips), shine, blush], axis=1)


def to_bytes(picture):
    return (np.clip(picture, 0, 1) * 255 + 0.5).astype(np.uint8)


def build(sex: str, output: Path):
    player = sex == "player"
    size = 2048 if player else 1024
    persons, faces_of = bodies(sex), heads(sex)
    reference = neck(persons[0])
    _, uvs, every, every_uvs, _ = human.base()
    keep = (every < human.BODY).all(axis=1)
    faces, face_uvs = every[keep], every_uvs[keep]
    face = face_island(faces, face_uvs)
    source, target = layout(uvs, face_uvs, face)
    skin_weights = human.tidy_weights(human.skin_weights()[: human.BODY])

    fits = [placed(p, p, False, reference)[: human.BODY] for p in persons] + [placed(p, p, True, reference)[: human.BODY] for p in faces_of]
    ids, uv_ids, index = mesh.split(fits[0], faces, target.reshape(-1, 2), _same(target, face))
    uv = target.reshape(-1, 2)[uv_ids]
    on_face = np.zeros(len(ids), bool)
    on_face[index[face].ravel()] = True
    points = [f[ids] for f in fits]
    places = np.unique(ids, return_inverse=True)[1]
    normals = [mesh.normals(p, index, places) for p in points]
    weights = skin_weights[ids]

    # Heads take over from the body along the neck.
    joints = human.to_game(human.joints(persons[0])[0], human.floor_of(persons[0]))
    up = joints[BONE["Head"]] - joints[BONE["Neck"]]
    along = (points[0] - joints[BONE["Neck"]]) @ up / (up @ up)
    arm = weights[:, [i for name, i in BONE.items() if "Arm" in name or "Shoulder" in name or "Hand" in name]].sum(axis=1)
    blend = smooth(0.05, 0.85, along) * smooth(0.5, 0.2, arm)

    levels = mesh.simplify(favoured(points[0], weights), normals[0], uv, index, list(PLAYER_LEVELS if player else BODY_LEVELS))
    places_on_face = head_places()[ids]
    seam = np.unique(np.concatenate([np.intersect1d(ids[index[face].ravel()], ids[index[~face].ravel()])]))
    near = human.base()[0][seam]
    lids = seam[(near[:, 1] > 7) & (near[:, 1] < 7.8) & (near[:, 2] > 0.9)]
    seam = seam[(near[:, 1] > 4) & ((near[:, 1] < 6.2) | (near[:, 2] < 0.9))]  # Under the jaw, not around the eyes and mouth.

    images = {}
    names = ["player"] if player else list(people.HEADS[sex])
    rows = [people.PLAYER] if player else list(people.HEADS[sex].values())
    draw = raster.Raster(uv[index[face]], size)
    corners = index[face]
    texture_at = draw(source[face])
    for i, (name, row) in enumerate(zip(names, rows)):
        p_all, n_all = points[len(persons) + i], normals[len(persons) + i]
        p, n = draw(p_all[corners]), draw(n_all[corners])
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        picture = picture_of(row["skin"], 4096 if player else 2048)
        color = raster.to_linear(raster.sample(picture, texture_at)) * np.array(row.get("tone", (1, 1, 1)))
        fine = fine_detail(picture)(texture_at)
        scalp, lips, beard, shine, blush = draw(places_on_face[corners]).T
        away = _distance(p, p_all[np.isin(ids, seam)])
        flat = color[(away < BAND * 1.5)].mean(axis=0)
        join = smooth(0.004, BAND, away)[:, None]

        base = human.base()[0][ids][corners]
        near = draw(((base[..., 1] > 7.2) & (base[..., 1] < 7.85) & (base[..., 2] > 0.7)).astype(float)[..., None])[:, 0] > 0
        brow, hair_light = brow_cover(row["brows"], faces_of[i], reference, p, n, near)
        stubble = np.clip(row.get("stubble", 0) * beard * (0.55 + 0.9 * raster.noise(p * 900, 3)), 0, 1)
        color = color * (1 - stubble[:, None] * np.array([0.5, 0.42, 0.34]))
        color = color * (1 - blush[:, None] * np.array([0.02, 0.16, 0.14]))
        color = color * (1 - lips[:, None] * (1 if sex == "female" else 0.6) * np.array([0.1, 0.46, 0.38]))
        color = flat + (color - flat) * join
        color = color * (1 - brow[:, None]) + (hair_light * brow)[:, None]
        color = color * (1 - lash_line(p, near, p_all, ids, index[face], lids, sex == "female")[:, None] * np.array([0.8, 0.84, 0.88]))
        bump = (fine * 0.0018 + (raster.noise(p * 2200, 5) - 0.5) * 0.00012) * join[:, 0] * (1 - brow) + brow * hair_light * 0.0006
        normal = bump_normal(draw, p_all, corners, bump, n)
        frame = tangents(draw, p_all, uv, corners, _on(levels[0], on_face), n_all, n)
        open_sky = draw(mesh.occlusion(p_all, n_all, [mesh.tree(p_all, index)], reach=0.06)[corners][..., None])[:, 0]
        rough = 0.56 - 0.12 * np.clip(shine, 0, 1) - 0.14 * lips - fine * 0.4 + 0.1 * stubble + 0.1 * brow
        rough = 0.56 + (rough - 0.56) * join[:, 0]
        images[f"face-{name}"] = _picture(draw, color, np.ones(len(p)), normal, frame, open_sky, rough, scalp, brow)
        images[f"tone-{name}"] = flat

    # The rest of the skin, as shares of its average colour.
    draw = raster.Raster(uv[index[~face]], size)
    corners = index[~face]
    row = rows[0]
    picture = picture_of(row["skin"], 4096 if player else 2048)
    at = draw(source[~face])
    p, n = draw(points[0][corners]), draw(normals[0][corners])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    color = raster.to_linear(raster.sample(picture, at))
    fine = fine_detail(picture)(at)
    limb = draw(weights[:, [i for name, i in BONE.items() if any(w in name for w in ("Arm", "Hand", "Leg", "Foot"))]].sum(axis=1)[corners][..., None])[:, 0]
    middle = np.median(color[limb > 0.9], axis=0)
    away = _distance(p, points[0][np.isin(ids, seam)])
    join = (smooth(0.004, BAND, away) * smooth(0.2, 0.7, limb))[:, None]  # Only arms, hands and legs show.
    color = 0.5 * (1 + (np.clip(color / middle, 0.3, 1.8) - 1) * join)
    normal = bump_normal(draw, points[0], corners, (fine * 0.0009 + (raster.noise(p * 1600, 5) - 0.5) * 0.00015) * join[:, 0], n)
    frame = tangents(draw, points[0], uv, corners, _on(levels[0], ~on_face), normals[0], n)
    open_sky = draw(mesh.occlusion(points[0], normals[0], [mesh.tree(points[0], index)], reach=0.04)[corners][..., None])[:, 0]
    images["limbs"] = _picture(draw, color, np.ones(len(p)), normal, frame, open_sky, 0.6 - 0.2 * fine, np.ones(len(p)), np.zeros(len(p)))

    count = len(persons)
    save(output / f"{sex}-body.npz", points, normals, uv, weights, levels, blend=blend, on_face=on_face,
         tones=np.array([images.pop(f"tone-{name}") for name in names]), names=np.array(names), bodies=count,
         **{f"image-{name}": picture for name, picture in images.items()})
    build_eyes(sex, output, faces_of, reference, player)


def build_eyes(sex, output, faces_of, reference, player):
    size = 1024 if player else 512
    eyes = human.Piece(piece_path("system", "eyes", "low-poly"))
    points, normals, uv, index = _split(eyes, faces_of, reference)
    weights = np.zeros((len(uv), human.BONES))
    weights[:, BONE["Head"]] = 1
    picture = raster.halve(paint.load(folder("system") / "eyes" / "materials" / "brown_eye.png"), size)
    blue = raster.halve(paint.load(folder("system") / "eyes" / "materials" / "ice_eye.png"), size)
    v, u = (np.mgrid[0:size, 0:size] + 0.5) / size
    away = np.minimum(np.hypot(u - 0.293, v - 0.703), np.hypot(u - 0.707, v - 0.297))
    iris = smooth(0.105, 0.096, away)
    pupil = smooth(0.04, 0.034, away)
    light = raster.to_linear(blue[..., :3]) @ [0.2126, 0.7152, 0.0722]
    light = np.clip(0.5 * light / np.median(light[(iris > 0.9) & (pupil < 0.1)]), 0.05, 1.1)
    white = raster.to_linear(picture[..., :3]) * [0.92, 0.9, 0.9]
    # Dark towards the rim of the iris and the outer white, where the lids shade the ball.
    color = white * (1 - iris[..., None]) + (light * smooth(0.108, 0.075, away) ** 0.6 * (1 - pupil))[..., None] * iris[..., None]
    data = np.concatenate([
        raster.to_srgb(color), np.ones((size, size, 1)), np.full((size, size, 2), 0.5), np.clip(1.05 - (away[..., None] / 0.29) ** 3 * 0.6, 0, 1),
        np.full((size, size, 1), 0.06), (iris * (1 - pupil))[..., None], np.zeros((size, size, 1)),
    ], axis=2)
    # The backs of the balls are never seen.
    seen = normals[0][index].mean(axis=1)[:, 2] < 0.25
    levels = mesh.simplify(points[0], normals[0], uv, index[seen], [220, 80, 24])
    save(output / f"{sex}-eyes.npz", points, normals, uv, weights, levels, **{"image-plain": to_bytes(data)})


def _split(piece, faces_of, reference):
    fits = [placed(piece.fit(p), p, True, reference) for p in faces_of]
    ids, uv_ids, index = mesh.split(fits[0], piece.faces, piece.uvs, piece.face_uvs)
    points = [f[ids] for f in fits]
    places = np.unique(ids, return_inverse=True)[1]
    return points, [mesh.normals(p, index, places) for p in points], (piece.uvs * [1, -1] + [0, 1])[uv_ids], index


def _same(target, face):
    """Rows of `target` per corner, with one row for corners that agree."""
    flat = np.column_stack([np.round(target.reshape(-1, 2), 6), np.repeat(face, 3)])
    _, first, inverse = np.unique(flat, axis=0, return_index=True, return_inverse=True)
    return first[inverse.ravel()].reshape(-1, 3)


def _on(level, chosen):
    return level[chosen[level].all(axis=1)]


def _distance(points, places):
    result = np.empty(len(points), np.float32)
    places = places.astype(np.float32)
    for start in range(0, len(points), 20000):
        part = points[start : start + 20000].astype(np.float32)
        result[start : start + 20000] = np.sqrt(((part[:, None] - places[None]) ** 2).sum(axis=2).min(axis=1))
    return result


def _picture(draw, color, alpha, normal, frame, sky, rough, first, second):
    local = np.stack([np.einsum("ij,ij->i", normal, axis) for axis in frame], axis=1)
    local /= np.maximum(np.linalg.norm(local, axis=1, keepdims=True), 1e-9)
    rows = np.column_stack([raster.to_srgb(color), alpha, local[:, :2] * 0.5 + 0.5, np.clip(sky * 1.1, 0, 1), rough, first, second])
    return to_bytes(draw.image(rows))


def save(file, points, normals, uv, weights, levels, **more):
    np.savez_compressed(
        file, points=np.array(points, np.float32), normals=np.array(normals, np.float32), uv=uv.astype(np.float32),
        weights=weights.astype(np.float32), level_count=len(levels), **{f"level{i}": level for i, level in enumerate(levels)}, **more,
    )
    print(f"{Path(file).stem}: levels {[len(level) for level in levels]}, {len(uv)} vertices")


if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    build(sys.argv[1], Path(sys.argv[2]))
