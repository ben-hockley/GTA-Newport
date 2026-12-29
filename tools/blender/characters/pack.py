"""Packs every picture into texture layers, and writes what the game needs to know about the kits.

    python pack.py <folder for layers> <assets/characters>

`build.ts` runs this and then encodes the layers. Writes `kit.json` and `CREDITS.md`.
"""

import json
import sys
from pathlib import Path

import bpy  # noqa: F401  First, because it makes Blender's other modules available.
import numpy as np

import human
import kit as kits
import layout
import people
from downloads import SOURCES, folder, piece_path
from garments import PIECES, PLAYER_PIECES
from piece import bodies

SIZE = {False: 1024, True: 2048}


def pack(player: bool, cache: Path, output: Path) -> int:
    """Writes each layer as raw bytes: colour (RGBA), normal and shade (RGBA), and data at half size (RGBA)."""
    size = SIZE[player]
    cells, count = layout.cells(player)
    by_layer: dict[int, dict] = {}
    for key, (layer, x, y, _) in cells.items():
        by_layer.setdefault(layer, {}).setdefault((x, y), key)
    name = "player" if player else "crowd"
    for layer in range(count):
        canvas = np.zeros((size, size, 10), np.uint8)
        canvas[..., 4:6], canvas[..., 6] = 128, 255
        for (x, y), (kit, piece, look) in by_layer[layer].items():
            picture = np.load(cache / f"{kit}-{piece}.npz")[f"image-{look}"]
            if look.startswith("face-"):
                picture = picture[:, : size // 2]
            left, top = int(x * size), int(y * size)
            canvas[top : top + picture.shape[0], left : left + picture.shape[1]] = picture
        opaque = np.full((size, size, 1), 255, np.uint8)
        data = canvas[..., 7:10].reshape(size // 2, 2, size // 2, 2, 3).mean(axis=(1, 3)).round().astype(np.uint8)
        (output / f"{name}-{layer:02}-color.raw").write_bytes(canvas[..., :4].tobytes())
        (output / f"{name}-{layer:02}-normal.raw").write_bytes(np.concatenate([canvas[..., 4:7], opaque], axis=2).tobytes())
        (output / f"{name}-{layer:02}-data.raw").write_bytes(np.concatenate([data, opaque[: size // 2, : size // 2]], axis=2).tobytes())
    return count


def rounded(values, digits=4):
    return np.round(np.asarray(values, float), digits).tolist()


def describe(kit: str, cache: Path) -> dict:
    cells = layout.cells(kit == "player")[0]
    body = np.load(cache / f"{kit}-body.npz")
    rows = {"player": people.PLAYER} if kit == "player" else people.HEADS[kit]

    def look(piece, name):
        return list(cells[kit, piece, name])

    pieces = {}
    for name in layout.pieces(kit):
        spec = PIECES[name]
        pieces[name] = {"slot": spec["slot"], "looks": {each: look(name, each) for each in layout.looks_of(kit, name)}}
        pieces[name] |= {key: True for key in ("whole", "tucked") if spec.get(key)}
    return {
        "bodies": ["player"] if kit == "player" else list(people.BODIES[kit]),
        "joints": [rounded(joints) for joints in layout.skeleton(bodies(kit))],
        "faces": [
            {"name": name, "tone": rounded(tone), "grey": row.get("grey", "none"), "weight": row["macro"]["weight"],
             "age": row["macro"]["age"], "look": look("body", f"face-{name}")}
            for (name, row), tone in zip(rows.items(), body["tones"])
        ],
        "limbs": look("body", "limbs"),
        "eyes": look("eyes", "plain"),
        "pieces": pieces,
    }


def credits() -> str:
    """Who made each thing that the characters use. Some licences ask for this list."""
    by_id = {source["id"]: source for source in json.loads(SOURCES.read_text(encoding="utf-8"))["sources"]}
    used = {("system", "eyes", "low-poly")}
    for name, spec in PIECES.items():
        for kit, (source, item, *_) in spec["from"].items():
            if source != "made":
                used.add((source, "hair" if spec["slot"] == "hair" else "clothes", item))
    for row in [people.PLAYER, *people.HEADS["male"].values(), *people.HEADS["female"].values()]:
        used.add((row["skin"][0], "skins", row["skin"][1]))
        used.add(("system", "eyebrows", row["brows"]))
    lines = [
        "# Credits for the characters", "",
        "`tools/blender/characters/pack.py` writes this file. All pieces were changed: refitted, simplified, repainted and recoloured.", "",
        "| Item | Made by | Licence | From |", "| --- | --- | --- | --- |",
        f"| Base mesh, shapes, rig and skin weights | MakeHuman and MPFB2 teams | CC0-1.0 | [{by_id['mpfb']['page']}]({by_id['mpfb']['page']}) |",
    ]
    for source, kind, item in sorted(used):
        author, licence = by_item(source, item, by_id[source]["licence"])
        page = by_id[source]["page"]
        lines.append(f"| {item} | {author} | {licence} | [{source}]({page}) |")
    lines += [
        "| Key poses in `poses.json` | Quaternius | CC0-1.0 | [Universal Animation Library 1 and 2](https://quaternius.com/) |",
        "| Police cap, badges, prints and lettering | GTA Newport | original | `tools/blender/characters/` |", "",
        "CC-BY-4.0: <https://creativecommons.org/licenses/by/4.0/>. CC0-1.0: <https://creativecommons.org/publicdomain/zero/1.0/>.", "",
    ]
    return "\n".join(lines)


def by_item(source: str, item: str, licence: str) -> tuple[str, str]:
    """The pack's own list says who made what."""
    for file in (folder(source) / "packs").glob("*.json"):
        entry = json.loads(file.read_text(encoding="utf-8")).get(item)
        if entry:
            makers = [entry["author"]] + [entry["original_author"]] * bool(entry.get("original_author"))
            return ", after ".join(makers), {"CC0": "CC0-1.0", "CC-BY": "CC-BY-4.0"}.get(entry["license"], entry["license"])
    return "MakeHuman team", licence


def main(layers: str, output: str):
    cache = kits.ensure()
    layers, output = Path(layers), Path(output)
    layers.mkdir(parents=True, exist_ok=True)
    result = {
        "layers": {"crowd": pack(False, cache, layers), "player": pack(True, cache, layers)},
        "bones": human.bone_names(),
        "parents": [int(p) for p in human.bone_parents()],
        "kits": {kit: describe(kit, cache) for kit in layout.KITS},
    }
    (output / "kit.json").write_text(json.dumps(result, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    (output / "CREDITS.md").write_text(credits(), encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main(*sys.argv[1:3])
