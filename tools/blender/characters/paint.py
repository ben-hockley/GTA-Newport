"""Paints clothes, hair and skin. Everything is worked out per texel, from its place on the body.

A painter gets a `Cloth` and changes its layers. Two masks say where the game puts a person's own
colours: under a mask the texture holds only light and shade, and 0.5 leaves the colour as chosen.
"""

import json
from pathlib import Path

import bpy
import numpy as np

import raster
from raster import layered, sample, to_linear

HERE = Path(__file__).parent
ART = HERE.parents[2] / "assets/characters/art.png"
_images: dict[str, np.ndarray] = {}


def load(path) -> np.ndarray:
    """An image as rows from the top, four channels from 0 to 1, as stored in the file."""
    key = str(path)
    if key not in _images:
        image = bpy.data.images.load(key)
        # Keeps Blender from blackening the colour of transparent pixels.
        image.alpha_mode = "CHANNEL_PACKED"
        image.colorspace_settings.name = "Non-Color"
        pixels = np.empty(len(image.pixels), np.float32)
        image.pixels.foreach_get(pixels)
        _images[key] = pixels.reshape(image.size[1], image.size[0], 4)[::-1].copy()
        bpy.data.images.remove(image)
    return _images[key]


def smooth(low, high, x):
    t = np.clip((x - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def band(x, low, high, soft=0.0015):
    return smooth(low - soft, low + soft, x) * (1 - smooth(high - soft, high + soft, x))


class Cloth:
    """The texels of one garment.

    `p` is where each texel is on the average body and `n` its outward direction. `arm` and `leg` say
    how much of it follows a limb, and `along` is the distance down that limb in metres.
    """

    def __init__(self, p, n, source, arm, leg, along, bones, rough, count_folds):
        self.p, self.n, self.arm, self.leg, self.along, self.bones = p, n, arm, leg, along, bones
        self.color = source
        self.first, self.second = np.zeros(len(p)), np.zeros(len(p))
        self.rough = np.full(len(p), float(rough))
        self.bump = np.zeros(len(p))
        self.tape = np.zeros(len(p))
        self.fold_strength = count_folds
        self.front = n[:, 2] < 0
        self.torso = np.clip(1 - arm - leg, 0, 1)
        # Seen from the front, the person's left is on the viewer's right.
        self.across = -p[:, 0]

    @property
    def size(self):
        return len(self.p)

    def tint(self, mask=1.0, second=False):
        """Hands a region to one of the person's two colours."""
        mask = np.broadcast_to(np.asarray(mask, float), self.size)
        if second:
            self.second = np.maximum(self.second * 1.0, mask)
            self.first = self.first * (1 - mask)
        else:
            self.first = np.maximum(self.first, mask)
            self.second = self.second * (1 - mask)

    def paint(self, color, mask, rough=None):
        """Covers a region with a fixed colour, given in sRGB from 0 to 1."""
        mask = np.clip(np.broadcast_to(np.asarray(mask, float), self.size), 0, 1)
        shade = np.asarray(color, float)
        shade = to_linear(shade if shade.ndim == 2 else np.broadcast_to(shade, (self.size, 3)))
        self.color = self.color * (1 - mask[:, None]) + shade * mask[:, None]
        self.first, self.second = self.first * (1 - mask), self.second * (1 - mask)
        if rough is not None:
            self.rough = self.rough * (1 - mask) + rough * mask

    def cover(self, color, mask, inner):
        """
        Like `paint`, but the person's colours only end at `inner`, a little inside. From far away the texels of an
        edge are mixed, and one that has neither colour would show as a pale line.
        """
        first, second = self.first, self.second
        self.paint(color, mask)
        self.first, self.second = first * (1 - inner), second * (1 - inner)

    def reflect(self, mask):
        """Silver reflective tape."""
        grid = 0.93 + 0.07 * np.sign(np.sin(self.p[:, 0] * 900) * np.sin(self.p[:, 1] * 900))
        self.paint(np.outer(grid, [0.72, 0.74, 0.75]), mask, 0.35)

    def art(self, name, x, y, width, front=True, color=None, turn=1.0):
        """Prints a picture on the chest or back. `x` runs to the viewer's right. Returns its shape."""
        px, py, w, h = json.loads((HERE / "art.json").read_text())[name]
        height = width * h / w
        across = (self.across if front else -self.across) - x
        u, v = across / width + 0.5, 0.5 - (self.p[:, 1] - y) / height
        facing = self.front if front else ~self.front
        inside = (u > 0) & (u < 1) & (v > 0) & (v < 1) & facing & (self.arm < 0.5)
        return self._print((px, py, w, h), u, v, inside * turn, color)

    def _print(self, cell, u, v, mask, color):
        px, py, w, h = cell
        sheet = load(ART)
        at = np.stack([(px + np.clip(u, 0.002, 0.998) * w) / sheet.shape[1], (py + np.clip(v, 0.002, 0.998) * h) / sheet.shape[0]], axis=1)
        found = sample(sheet, at)
        alpha = found[:, 3] * mask
        self.paint(found[:, :3] if color is None else color, alpha)
        return alpha

    def instep(self, height):
        """The middle of a pair of shoes, a little behind the toes, as z and a height."""
        low, high = np.percentile(self.p[:, 2], [2, 98])
        return low * 0.45 + high * 0.55, height

    def art_thigh(self, name, width):
        """Prints a picture on the front of the left thigh, a hand below the hip."""
        hip = self.bones["LeftUpLeg"]
        self.art(name, -hip[0], hip[1] - 0.14, width)

    def art_beside(self, name, z, y, width, color=None):
        """Prints a picture on both sides of each shoe. Only for marks that look the same in a mirror."""
        px, py, w, h = json.loads((HERE / "art.json").read_text())[name]
        u, v = (self.p[:, 2] - z) / width + 0.5, 0.5 - (self.p[:, 1] - y) / (width * h / w)
        inside = (u > 0) & (u < 1) & (v > 0) & (v < 1) & (np.abs(self.n[:, 0]) > 0.35)
        return self._print((px, py, w, h), u, v, inside, color)


# --- Folds --------------------------------------------------------------------------------------


def fold_height(cloth: Cloth, p: np.ndarray, along: np.ndarray) -> np.ndarray:
    """Height of the cloth's creases in metres. Rings bunch up at elbows, knees, cuffs and ankles."""
    limb = np.clip(cloth.arm + cloth.leg, 0, 1)
    warp = (raster.noise(p * 6, 11) - 0.5) * 0.06
    # Around limbs, creases run across; on the body they hang and fan out from the armpits.
    q = np.stack([p[:, 0] * 9, (p[:, 1] + warp) * 9, p[:, 2] * 9], axis=1)
    ring = np.stack([p[:, 0] * 7, (along + warp * 1.3 + p[:, 0] * 0.35) * 30, p[:, 2] * 7], axis=1)
    hang = np.stack([(p[:, 0] + warp * 0.9) * 26, p[:, 1] * 6, p[:, 2] * 24], axis=1)
    slant = np.stack([(p[:, 0] * 0.8 + p[:, 1] * np.sign(p[:, 0]) * 0.75 + warp) * 21, p[:, 1] * 5, p[:, 2] * 12], axis=1)

    def ridge(at, seed):
        n = raster.noise(at, seed)
        return (1 - np.abs(2 * n - 1)) ** 1.6

    rings, hangs, slants = ridge(ring, 3), ridge(hang, 5), ridge(slant, 7)
    broad = raster.noise(q, 9)
    return (rings * cloth.limb_folds + hangs * cloth.hang_folds + slants * cloth.slant_folds) * (0.35 + 0.95 * broad)


def place_folds(cloth: Cloth):
    """Decides where each kind of crease is strong."""
    b, s = cloth.bones, cloth.fold_strength
    upper_arm = np.linalg.norm(b["LeftForeArm"] - b["LeftArm"])
    fore_arm = np.linalg.norm(b["LeftHand"] - b["LeftForeArm"])
    thigh = np.linalg.norm(b["LeftLeg"] - b["LeftUpLeg"])
    shin = np.linalg.norm(b["LeftFoot"] - b["LeftLeg"])
    a, l = cloth.along, cloth.along

    def near(x, at, wide):
        return np.exp(-(((x - at) / wide) ** 2))

    arm = 0.25 + near(a, upper_arm, 0.09) + 0.8 * near(a, upper_arm + fore_arm - 0.03, 0.07) + 0.5 * near(a, 0.05, 0.07)
    leg = 0.18 + 0.75 * near(l, thigh, 0.1) + 0.95 * near(l, thigh + shin - 0.04, 0.09) + 0.8 * near(l, 0.03, 0.07)
    cloth.limb_folds = 0.0042 * s * (cloth.arm * arm + cloth.leg * leg)
    waist = near(cloth.p[:, 1], b["Hips"][1] + 0.05, 0.12)
    pit = near(cloth.p[:, 1], b["LeftArm"][1] - 0.12, 0.13)
    cloth.hang_folds = 0.0022 * s * cloth.torso * (0.35 + waist)
    cloth.slant_folds = 0.003 * s * cloth.torso * (0.2 + pit)


# --- Painters -----------------------------------------------------------------------------------


def weave(c: Cloth, amount=0.05, scale=900, seed=1):
    """Fine threads, and slow uneven wear."""
    threads = np.sin(c.p[:, 0] * scale) * np.sin(c.p[:, 1] * scale)
    wear = layered(c.p * 7, 3, seed) - 0.5
    c.color = c.color * (1 + amount * threads + 0.22 * wear)[:, None]


def tinted(c):
    c.tint()


def tee(c):
    weave(c, 0.04)
    c.tint()
    y = c.bones["Neck"][1]
    c.art("print-tee", 0, y - 0.24, 0.2)


def collar(c, height=0.0):
    """How far a texel is up the neck."""
    y = c.bones["Neck"][1] + height
    return smooth(y - 0.008, y + 0.002, c.p[:, 1]) * (c.arm < 0.3)


def cuffs(c, length=0.03):
    end = np.percentile(c.along[c.arm > 0.6], 99.7) if (c.arm > 0.6).any() else 9
    return smooth(end - length - 0.002, end - length + 0.002, c.along) * (c.arm > 0.6)


def hem(c, height=0.04):
    low = np.percentile(c.p[:, 1][c.arm < 0.3], 0.5)
    return (1 - smooth(low + height - 0.002, low + height + 0.002, c.p[:, 1])) * (c.arm < 0.3)


def football(c):
    """Amber shirt with black trim, for Port City Town."""
    weave(c, 0.03, 1200)
    c.rough[:] = 0.62
    c.tint()
    side = smooth(0.13, 0.135, np.abs(c.p[:, 0])) * (c.arm < 0.35) * (np.abs(c.n[:, 0]) > 0.8)
    c.tint(np.maximum.reduce([side, collar(c, 0.0), cuffs(c, 0.022)]), second=True)
    y = c.bones["Neck"][1]
    c.art("crest-football", 0.085, y - 0.115, 0.062)
    c.art("sponsor-football", 0, y - 0.225, 0.25, color=(0.93, 0.93, 0.9))
    c.art("brand", -0.085, y - 0.115, 0.045, color=(0.93, 0.93, 0.9))
    c.art("nine", 0, y - 0.22, 0.24, front=False, color=(0.93, 0.93, 0.9))


def polo(c):
    weave(c, 0.05)
    c.tint()


def rugby(c):
    """Hooped shirt with a pale collar, for Port City Wyverns."""
    weave(c, 0.05)
    c.tint()
    down = np.where(c.arm > 0.5, c.along + 0.03, c.bones["Neck"][1] - c.p[:, 1])
    hoops = np.mod(down, 0.15) > 0.075
    soft = smooth(-0.002, 0.002, np.abs(np.mod(down, 0.075) - 0.0) - 0.0)
    c.tint(hoops * soft, second=True)
    c.paint((0.88, 0.87, 0.82), collar(c, -0.012))
    y = c.bones["Neck"][1]
    c.art("crest-rugby", 0.09, y - 0.125, 0.065)


def zip_line(c, top, bottom=0.0, metal=(0.55, 0.55, 0.56)):
    """A front zip: two rows of teeth on a dark strip."""
    on = c.front * (c.p[:, 1] < top) * (c.p[:, 1] > bottom) * (c.arm < 0.3)
    c.paint((0.09, 0.09, 0.1), band(c.across, -0.0085, 0.0085, 0.001) * on)
    c.paint(metal, band(c.across, -0.0035, 0.0035, 0.0006) * on * (np.mod(c.p[:, 1], 0.005) > 0.0018), 0.4)
    c.bump += 0.002 * (band(np.abs(c.across), 0.008, 0.014, 0.002)) * on


def ribs(c, mask, depth=0.0012, count=70):
    """Ribbed cuffs, hem and neck."""
    angle = np.arctan2(c.p[:, 2], c.p[:, 0] - np.where(c.arm > 0.5, np.sign(c.p[:, 0]) * 0.55, 0))
    c.bump += mask * depth * np.sin(angle * count)
    c.color = c.color * (1 - 0.25 * mask * (np.sin(angle * count) < 0))[:, None]


def hoodie(c):
    weave(c, 0.05, 700)
    c.tint()
    edge = np.maximum(cuffs(c, 0.055), hem(c, 0.05))
    ribs(c, edge)
    b = c.bones
    pouch_top, pouch_low = b["Spine"][1] + 0.05, b["Hips"][1] - 0.03
    wide = 0.15 + 0.35 * (pouch_top - c.p[:, 1])
    inside = np.minimum.reduce([wide - np.abs(c.across), pouch_top - c.p[:, 1], c.p[:, 1] - pouch_low])
    on = c.front * (c.arm < 0.2)
    c.bump += 0.004 * smooth(-0.002, 0.002, inside) * on
    stitch = band(inside, 0.004, 0.0065, 0.0008) * on
    c.color = c.color * (1 - 0.3 * stitch)[:, None]
    zip_line(c, b["Neck"][1] - 0.13, b["Hips"][1] - 0.2)


def tracktop(c):
    c.tint()
    weave(c, 0.015, 1400)
    b = c.bones
    c.tint(arm_stripes(c), second=True)
    edge = np.maximum(cuffs(c, 0.03), hem(c, 0.035))
    ribs(c, np.maximum(edge, collar(c, 0.02) * 0.6))
    zip_line(c, b["Neck"][1] + 0.12, b["Hips"][1] - 0.2, (0.78, 0.78, 0.78))
    c.art("brand", 0.09, b["Neck"][1] - 0.14, 0.05, color=(0.93, 0.93, 0.9))


def arm_stripes(c):
    """Two stripes down the outside of each sleeve."""
    up = c.n[:, 1] * 0.9 + np.abs(c.n[:, 0]) * 0.35
    around = np.arctan2(c.n[:, 2], np.maximum(up, 1e-3)) * 0.055
    outside = up > 0.05
    return (band(around, -0.017, -0.005, 0.0008) + band(around, 0.005, 0.017, 0.0008)) * outside * smooth(0.4, 0.6, c.arm)


def leg_stripes(c):
    out = c.n[:, 0] * np.sign(c.p[:, 0])
    around = np.arctan2(c.n[:, 2], np.maximum(out, 1e-3)) * 0.085
    return (band(around, -0.017, -0.005, 0.0008) + band(around, 0.005, 0.017, 0.0008)) * (out > 0.05)


def knit(c):
    c.tint()


def sweatshirt(c):
    weave(c, 0.06, 500)
    c.tint()
    ribs(c, np.maximum.reduce([cuffs(c, 0.05), hem(c, 0.05), collar(c)]))


def puffer(c):
    c.tint()
    seam = np.clip(1 - c.baffle, 0, 1)
    c.bump += 0.0022 * raster.noise(np.stack([c.p[:, 0] * 70, c.p[:, 1] * 22, c.p[:, 2] * 70], axis=1), 5) * seam**0.6
    c.color = c.color * (1 - 0.35 * smooth(0.75, 1.0, seam))[:, None]
    b = c.bones
    zip_line(c, b["Neck"][1] + 0.12, b["Hips"][1] - 0.2, (0.2, 0.2, 0.21))
    c.art("brand", 0.1, b["Neck"][1] - 0.15, 0.045, color=(0.85, 0.85, 0.83))


def parka(c):
    weave(c, 0.04, 600)
    c.tint()
    c.tint(collar(c, 0.02), second=True)


def tape_bands(c, lower=0.0):
    """Reflective bands around the body, over the shoulders and on the sleeves."""
    b = c.bones
    hips = b["Hips"][1] + lower
    body = (c.arm < 0.35) * 1.0
    rings = np.maximum(band(c.p[:, 1], hips, hips + 0.05), band(c.p[:, 1], hips + 0.13, hips + 0.18)) * body
    braces = band(np.abs(c.p[:, 0]), 0.095, 0.145) * (c.p[:, 1] > hips + 0.18) * body
    elbow = np.linalg.norm(b["LeftForeArm"] - b["LeftArm"])
    sleeve = np.maximum(band(c.along, elbow - 0.1, elbow - 0.05), band(c.along, elbow + 0.08, elbow + 0.13)) * (c.arm > 0.6)
    return np.maximum.reduce([rings, braces, sleeve])


def hivis(c):
    """Orange or yellow work coat; the colour is the person's first."""
    weave(c, 0.03, 600)
    c.tint()
    c.tint(np.maximum(collar(c, 0.02), hem(c, 0.05)), second=True)
    c.reflect(tape_bands(c))
    c.art("dock-back", 0, c.bones["Spine2"][1] + 0.04, 0.17, front=False, color=(0.12, 0.13, 0.16))


def ambulance(c):
    """Green coat with yellow shoulders."""
    weave(c, 0.03, 600)
    c.paint((0.07, 0.25, 0.17), 1.0)
    c.paint((0.78, 0.82, 0.12), smooth(0, 0.004, c.p[:, 1] - c.bones["Spine2"][1] + 0.02) * (c.arm < 0.4))
    c.reflect(tape_bands(c) * ((c.p[:, 1] < c.bones["Spine2"][1] - 0.03) | (c.arm > 0.6)))
    c.art("ambulance-back", 0, c.bones["Spine2"][1] + 0.06, 0.3, front=False, color=(0.06, 0.2, 0.14))
    c.art("ambulance-front", 0.105, c.bones["Spine2"][1] + 0.075, 0.12, color=(0.06, 0.2, 0.14))


def checks(c, low, high, dark=(0.1, 0.14, 0.32)):
    """Two rows of police chequers, around the body."""
    around = np.where(np.abs(c.n[:, 2]) > np.abs(c.n[:, 0]), c.p[:, 0], c.p[:, 2])
    rows = np.floor((c.p[:, 1] - low) / ((high - low) / 2)) + np.floor(around / 0.03)
    on = band(c.p[:, 1], low, high) * (c.arm < 0.35)
    c.paint((0.9, 0.9, 0.88), on)
    c.paint(dark, on * (np.mod(rows, 2) < 1))


def police_coat(c):
    """Yellow coat of the invented local force."""
    weave(c, 0.03, 600)
    c.paint((0.76, 0.86, 0.13), 1.0, 0.7)
    b = c.bones
    c.paint((0.07, 0.08, 0.13), np.maximum(collar(c, 0.02), hem(c, 0.03)))
    c.reflect(tape_bands(c))
    checks(c, b["Hips"][1] + 0.19, b["Hips"][1] + 0.24)
    panel = band(c.p[:, 1], b["Spine2"][1] - 0.01, b["Spine2"][1] + 0.105) * band(c.p[:, 0], -0.17, 0.17) * ~c.front * (c.arm < 0.4)
    c.paint((0.08, 0.1, 0.24), panel)
    c.art("police-back", 0, b["Spine2"][1] + 0.047, 0.31, front=False, color=(0.92, 0.93, 0.93))
    y = b["Spine2"][1] + 0.055
    c.paint((0.02, 0.025, 0.04), band(c.p[:, 1], y - 0.034, y + 0.034) * band(c.across, 0.018, 0.182) * c.front * (c.arm < 0.4))
    c.art("police-front", 0.1, y, 0.15, color=(0.92, 0.93, 0.93))


def hivis_vest(c):
    weave(c, 0.03, 500)
    c.tint()
    c.reflect(tape_bands(c, 0.02))
    zip_line(c, c.bones["Neck"][1], c.bones["Hips"][1] - 0.3)


def armour(c):
    """Police body armour: black, with name panels."""
    light = c.color.mean(axis=1, keepdims=True)
    c.color = np.clip(light / max(np.median(light), 1e-4), 0.3, 2.2) * 0.016
    b = c.bones
    c.paint((0.1, 0.12, 0.2), band(c.p[:, 1], b["Spine2"][1] - 0.02, b["Spine2"][1] + 0.075) * band(c.p[:, 0], -0.145, 0.145) * ~c.front)
    c.art("police-back", 0, b["Spine2"][1] + 0.027, 0.27, front=False, color=(0.9, 0.91, 0.92))
    c.art("police-front", 0.088, b["Spine2"][1] + 0.015, 0.14, color=(0.9, 0.91, 0.92))


def field_jacket(c):
    """Jacket in the first colour over a shirt in the second."""
    red = c.source_rgb[:, 0] - c.source_rgb[:, 1]
    pale = c.source_rgb.min(axis=1) > 0.3
    shirt = smooth(0.012, 0.03, red) + pale
    c.tint()
    c.tint(np.clip(shirt, 0, 1), second=True)


def shirt_tie(c):
    """White or blue shirt with a tie in the second colour and a black belt."""
    weave(c, 0.02, 1500)
    c.tint()
    c.tint(c.part("tie"), second=True)
    c.paint((0.05, 0.05, 0.055), c.part("belt"), 0.5)


def uniform_shirt(c):
    weave(c, 0.02, 1500)
    c.tint()


def suit(c):
    """Jacket in the first colour, tie in the second, shirt and handkerchief white."""
    rgb = c.source_rgb
    light, top, low = rgb.mean(axis=1), rgb.max(axis=1), rgb.min(axis=1)
    c.tint()
    tie = c.part("tie")
    c.tint(tie, second=True)
    bright = smooth(0.35, 0.5, light) * (1 - tie) * (low > 0.45 * top)
    c.paint((0.87, 0.88, 0.89), bright)


def coveralls(c):
    c.tint()
    weave(c, 0.04, 600)
    zip_line(c, c.bones["Neck"][1] + 0.02, c.bones["Hips"][1] - 0.02)


def denim(c):
    c.tint()
    c.color = np.clip(c.color, 0, 1.4)


def joggers(c):
    weave(c, 0.03, 900)
    c.tint()
    c.tint(leg_stripes(c), second=True)


def work_trousers(c):
    weave(c, 0.04, 600)
    c.tint()


def hivis_trousers(c):
    work_trousers(c)
    ankle = c.bones["LeftFoot"][1]
    c.reflect(np.maximum(band(c.p[:, 1], ankle + 0.1, ankle + 0.15), band(c.p[:, 1], ankle + 0.22, ankle + 0.27)))


def leggings(c):
    c.color[:] = 0.5
    weave(c, 0.02, 1500)
    c.tint()


def trainers(c):
    """Uppers in the first colour, trim in the second, pale soles."""
    rgb = c.source_rgb
    light, colourful = rgb.mean(axis=1), rgb.max(axis=1) - rgb.min(axis=1)
    trim = smooth(0.12, 0.25, colourful)
    pale = smooth(0.3, 0.5, light) * (1 - trim)
    sole = 1 - smooth(0.02, 0.026, c.p[:, 1])
    c.color[:] = (0.42 + 0.5 * np.clip(light, 0, 0.3))[:, None]
    c.tint()
    c.tint(trim * (1 - sole), second=True)
    c.paint((0.8, 0.79, 0.76), np.maximum(pale, sole), 0.75)


def slip_ons(c):
    sole = np.maximum(1 - smooth(0.024, 0.027, c.p[:, 1]), smooth(0.4, 0.6, c.source_rgb.mean(axis=1)))
    c.color[:] = (0.4 + 0.12 * layered(c.p * 120, 2))[:, None]
    c.tint()
    c.paint((0.82, 0.81, 0.78), sole, 0.75)


def leather(c):
    c.tint()
    socks = c.part("sock")
    c.paint((0.16, 0.17, 0.2), socks, 0.95)
    c.paint((0.05, 0.05, 0.05), 1 - smooth(0.006, 0.009, c.p[:, 1]), 0.85)
    scuff = smooth(0.55, 0.75, layered(c.p * 40, 3, 4))
    c.rough = np.clip(c.rough + 0.25 * scuff, 0, 1)


def cap(c):
    weave(c, 0.05, 700)
    c.tint()
    c.art("brand", 0, c.p[:, 1].mean() + 0.02, 0.05, color=(0.9, 0.9, 0.88))


# --- What the player buys ---


INK, CHALK = (0.07, 0.07, 0.08), (0.93, 0.93, 0.9)


def wavy(around, along):
    """One broad stripe with a saw's edge down each side, the mark of Adidaff."""
    tooth = np.abs(np.mod(along / 0.03, 1) - 0.5) * 2
    half = 0.008 + 0.008 * tooth
    return smooth(half + 0.0008, half - 0.0008, np.abs(around))


def track_jacket(c):
    """Adidaff's top: a stripe down each sleeve, a daffodil on the chest and a large one behind."""
    c.tint()
    weave(c, 0.015, 1400)
    b = c.bones
    up = c.n[:, 1] * 0.9 + np.abs(c.n[:, 0]) * 0.35
    around = np.arctan2(c.n[:, 2], np.maximum(up, 1e-3)) * 0.055
    c.tint(wavy(around, c.along) * (up > 0.05) * smooth(0.4, 0.6, c.arm), second=True)
    edge = np.maximum(cuffs(c, 0.03), hem(c, 0.035))
    c.tint(np.maximum(edge, collar(c, 0.02)), second=True)
    ribs(c, np.maximum(edge, collar(c, 0.02) * 0.6))
    zip_line(c, b["Neck"][1] + 0.12, b["Hips"][1] - 0.2, (0.78, 0.78, 0.78))
    c.art("adidaff", 0.09, b["Neck"][1] - 0.15, 0.07)
    c.art("adidaff", 0, b["Neck"][1] - 0.2, 0.2, front=False)


def track_bottoms(c):
    weave(c, 0.02, 1100)
    c.tint()
    out = c.n[:, 0] * np.sign(c.p[:, 0])
    around = np.arctan2(c.n[:, 2], np.maximum(out, 1e-3)) * 0.085
    c.tint(wavy(around, c.along) * (out > 0.05), second=True)
    c.art_thigh("daffodil", 0.045)


def training_tee(c):
    """Tyke's shirt: shoulders in the second colour, and the bone."""
    weave(c, 0.02, 1300)
    c.tint()
    y = c.bones["Neck"][1]
    slope = c.p[:, 1] - (y - 0.115 - 0.28 * np.abs(c.p[:, 0]))
    c.tint(np.maximum(smooth(-0.001, 0.001, slope) * (c.arm < 0.6), c.arm > 0.6), second=True)
    c.art("tyke", 0, y - 0.21, 0.17, color=CHALK)
    c.art("bone", 0, y - 0.17, 0.12, front=False, color=CHALK)


def town_shirt(c):
    """Port City Town: fine pinstripes, trim in the second colour, and the badge."""
    weave(c, 0.03, 1200)
    c.rough[:] = 0.62
    c.color = c.color * (1 - 0.13 * band(np.mod(c.p[:, 0] + 0.5, 0.024), 0.006, 0.018, 0.001) * (c.arm < 0.5))[:, None]
    c.tint()
    side = smooth(0.13, 0.135, np.abs(c.p[:, 0])) * (c.arm < 0.35) * (np.abs(c.n[:, 0]) > 0.8)
    c.tint(np.maximum.reduce([side, collar(c, 0.0), cuffs(c, 0.022)]), second=True)
    y = c.bones["Neck"][1]
    c.art("crest-football-large", 0.082, y - 0.125, 0.082)
    c.art("bone", -0.085, y - 0.125, 0.045, color=INK)
    # The sponsor and the name stand on a band, so that they can be read on every shirt.
    c.cover(INK, band(c.p[:, 1], y - 0.27, y - 0.195, 0.0006) * (c.arm < 0.35), band(c.p[:, 1], y - 0.266, y - 0.199, 0.0006) * (c.arm < 0.27))
    c.art("sponsor-football", 0, y - 0.2325, 0.24, color=CHALK)
    c.art("port-back", 0, y - 0.2325, 0.26, front=False, color=(0.93, 0.62, 0.05))


def wyverns_shirt(c):
    """Port City Wyverns: hoops, a black yoke and collar, and the crest."""
    weave(c, 0.05)
    c.tint()
    y = c.bones["Neck"][1]
    down = np.where(c.arm > 0.5, c.along + 0.03, y - c.p[:, 1])
    step = np.mod(down, 0.15)
    c.tint(smooth(0.0745, 0.0755, step) * (1 - smooth(0.149, 0.15, step)), second=True)
    yoke = lambda inset: np.maximum(collar(c, -0.012), smooth(-0.001, 0.001, c.p[:, 1] - (y - 0.17 + inset)) * np.maximum(c.arm < 0.62 - inset * 6, c.p[:, 1] > y - 0.05 + inset))  # noqa: E731
    c.cover(INK, yoke(0), yoke(0.005))
    c.paint((0.93, 0.62, 0.05), band(c.p[:, 1], y - 0.176, y - 0.17, 0.0006) * (c.arm < 0.5))
    c.art("crest-rugby-large", 0.085, y - 0.115, 0.088)
    c.art("bone", -0.085, y - 0.115, 0.045, color=CHALK)
    c.art("wyverns-back", 0, y - 0.115, 0.28, front=False, color=(0.93, 0.62, 0.05))


def tyke_trainers(c):
    """The Air Mutt: a bone on each side."""
    trainers(c)
    c.tint(c.art_beside("bone", *c.instep(0.058), 0.085), second=True)


def samosas(c):
    """The Samosa: a flat shoe with a gum sole and one triangle on each side."""
    slip_ons(c)
    sole = 1 - smooth(0.024, 0.027, c.p[:, 1])
    c.paint((0.55, 0.36, 0.2), sole, 0.7)
    z, y = c.instep(0.056)
    off = np.abs(c.p[:, 2] - z)
    side = smooth(0.0, 0.001, 0.026 - off * 0.9 - (c.p[:, 1] - (y - 0.018))) * smooth(-0.001, 0, c.p[:, 1] - (y - 0.018))
    c.tint(side * (np.abs(c.n[:, 0]) > 0.35), second=True)
    c.tint(c.p[:, 2] > np.percentile(c.p[:, 2], 90), second=True)


def crested_cap(c, name, width):
    weave(c, 0.05, 700)
    c.tint()
    c.tint(c.peak_part, second=True)
    c.art(name, 0, c.brow + 0.045, width)


def tyke_cap(c):
    crested_cap(c, "tyke", 0.085)


def wyverns_cap(c):
    crested_cap(c, "crest-rugby-large", 0.07)


def town_cap(c):
    crested_cap(c, "crest-football-large", 0.066)


def police_cap(c):
    """Black cap with a chequered band. `v` holds the height above the band."""
    c.color[:] = to_linear(np.array([0.09, 0.1, 0.13]))
    weave(c, 0.05, 900)
    low = c.band_low
    angle = np.arctan2(c.p[:, 2] - c.p[:, 2].mean(), c.p[:, 0])
    rows = np.floor((c.p[:, 1] - low) / 0.009) + np.floor(angle / 0.12)
    on = band(c.p[:, 1], low, low + 0.027, 0.0006) * c.band_part
    c.paint((0.88, 0.88, 0.87), on)
    c.paint((0.06, 0.07, 0.12), on * (np.mod(rows, 2) < 1))
    c.paint((0.03, 0.03, 0.035), c.peak_part, 0.25)
    c.art("badge-police", 0, low + 0.045, 0.04)


def glasses(c):
    c.tint()


PAINTERS = {name: value for name, value in globals().items() if callable(value)}
