"""What each kit holds, and where every picture goes in the shared texture layers."""

import functools

import human
import people
from garments import PIECES, PLAYER_PIECES, SMALLER_ON_PLAYER

KITS = ("male", "female", "player")
# Skin and eyes are pieces too. `cell` and `looks` work as they do for clothes.
SKIN = {
    "limbs": {"slot": "skin", "cell": 1},
    "eyes": {"slot": "eyes", "cell": 0.5, "looks": {"plain": ""}},
}


def pieces(kit: str) -> list[str]:
    """Clothes, hats and hair in this kit. Their order numbers the bits that say what covers a vertex."""
    if kit == "player":
        return list(PLAYER_PIECES)
    return [name for name, spec in PIECES.items() if kit in spec["from"] and "only" not in spec]


def faces(kit: str) -> list[str]:
    return ["player"] if kit == "player" else list(people.HEADS[kit])


def shared(name: str) -> bool:
    """Whether men's and women's versions have the same triangles and picture."""
    spec = PIECES.get(name, SKIN.get(name))
    if name in SKIN:
        return name == "eyes"
    sources = spec["from"]
    return len(sources) == 2 and sources["male"] == sources["female"] and "unwrap" not in spec


def pictures(kit: str) -> list[tuple[str, str, float]]:
    """Every picture in this kit: piece, look and share of a layer. Faces take the left half of a layer."""
    found = [("body", f"face-{name}", 0.5) for name in faces(kit)] + [("body", "limbs", 1)]
    found += [("eyes", "plain", 0.5)]
    for name in pieces(kit):
        found += [(name, look, cell_of(kit, name)) for look in looks_of(kit, name)]
    return found


def cell_of(kit: str, name: str) -> float:
    return 0.5 if kit == "player" and name in SMALLER_ON_PLAYER else PIECES[name].get("cell", 1)


def looks_of(kit: str, name: str) -> dict[str, str]:
    """The ways to paint a piece. The player has only the first of each."""
    looks = PIECES[name]["looks"]
    return dict(list(looks.items())[:1]) if kit == "player" else looks


@functools.cache
def cells(player: bool) -> tuple[dict, int]:
    """Maps (kit, piece, look) to (layer, x, y, scale), and counts the layers.

    A face is a full-height strip, so its scale is 1 and only its x moves.
    """
    result, layers = {}, 0
    wanted = []
    for kit in ("player",) if player else ("male", "female"):
        for name, look, share in pictures(kit):
            owner = "male" if kit == "female" and name != "body" and shared(name) else kit
            wanted.append((kit, name, look, share, owner))
    strips, quarters = [], []
    for kit, name, look, share, owner in wanted:
        if owner != kit:
            continue
        if look.startswith("face-"):
            if not strips:
                strips = [(layers, 0.0), (layers, 0.5)]
                layers += 1
            layer, x = strips.pop(0)
            result[kit, name, look] = (layer, x, 0.0, 1.0)
        elif share == 1:
            result[kit, name, look] = (layers, 0.0, 0.0, 1.0)
            layers += 1
        else:
            if not quarters:
                quarters = [(layers, x, y) for y in (0.0, 0.5) for x in (0.0, 0.5)]
                layers += 1
            result[kit, name, look] = (*quarters.pop(0), 0.5)
    for kit, name, look, _, owner in wanted:
        if owner != kit:
            result[kit, name, look] = result[owner, name, look]
    return result, layers


def skeleton(persons) -> list:
    """Where each joint is on each build, in the game's space."""
    return [human.to_game(human.joints(p)[0], human.floor_of(p)) for p in persons]
