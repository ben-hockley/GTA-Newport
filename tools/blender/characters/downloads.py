"""Fetches the MakeHuman files that the characters are made from, and checks that they never change."""

import hashlib
import json
import os
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
CACHE = ROOT / ".cache" / "characters"
SOURCES = Path(__file__).with_name("sources.json")


def _entry(name: str) -> dict:
    return next(source for source in json.loads(SOURCES.read_text())["sources"] if source["id"] == name)


def folder(name: str) -> Path:
    """The unpacked files of one source. Downloads them the first time."""
    source = _entry(name)
    target = CACHE / "raw" / f"{name}-{source['sha256'][:8]}"
    if target.exists():
        return target
    archive = CACHE / "raw" / f"{name}.zip"
    archive.parent.mkdir(parents=True, exist_ok=True)
    if not archive.exists() or _hash(archive) != source["sha256"]:
        request = urllib.request.Request(source["url"], headers={"User-Agent": "asset-pipeline/1.0"})
        with urllib.request.urlopen(request) as response:
            archive.write_bytes(response.read())
        if _hash(archive) != source["sha256"]:
            raise RuntimeError(f"{source['url']} has changed")
    # Unpacks next to the final place and moves it there, so that a stopped run leaves nothing half done.
    partial = target.with_name(f"{target.name}.{os.getpid()}")
    with zipfile.ZipFile(archive) as file:
        file.extractall(partial)
    try:
        partial.rename(target)
    except OSError:
        pass  # Another process was faster.
    return target


def _hash(path: Path) -> str:
    with open(path, "rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def piece_path(source: str, kind: str, name: str) -> Path:
    """The .mhclo file of a garment, hair style or accessory."""
    place = folder(source) / kind / name
    found = sorted(place.glob("*.mhclo"))
    if not found:
        raise FileNotFoundError(f"{source} has no {kind}/{name}")
    return found[0]
