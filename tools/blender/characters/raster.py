"""Draws triangles into textures with numpy, so that anything known on a mesh can be painted on it."""

import numpy as np


class Raster:
    """Which triangle covers each texel. `uvs` is triangles x 3 x 2, with v running down."""

    def __init__(self, uvs: np.ndarray, size: int):
        self.size = size
        self.triangle = np.full((size, size), -1, np.int32)
        self.shares = np.zeros((size, size, 3), np.float32)
        corners = uvs * size - 0.5
        low = np.clip(np.floor(corners.min(axis=1)).astype(int), 0, size - 1)
        high = np.clip(np.ceil(corners.max(axis=1)).astype(int), 0, size - 1)
        a, b, c = corners[:, 0], corners[:, 1], corners[:, 2]
        area = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
        for i in np.nonzero(np.abs(area) > 1e-9)[0]:
            (x0, y0), (x1, y1) = low[i], high[i]
            x, y = np.arange(x0, x1 + 1)[None, :], np.arange(y0, y1 + 1)[:, None]
            v = ((x - a[i, 0]) * (c[i, 1] - a[i, 1]) - (y - a[i, 1]) * (c[i, 0] - a[i, 0])) / area[i]
            w = ((b[i, 0] - a[i, 0]) * (y - a[i, 1]) - (b[i, 1] - a[i, 1]) * (x - a[i, 0])) / area[i]
            inside = (v >= -1e-3) & (w >= -1e-3) & (v + w <= 1 + 1e-3)
            if inside.any():
                part = np.s_[y0 : y1 + 1, x0 : x1 + 1]
                self.triangle[part][inside] = i
                self.shares[part][inside] = np.stack([1 - v - w, v, w], axis=-1)[inside]
        self.mask = self.triangle >= 0

    def __call__(self, corners: np.ndarray) -> np.ndarray:
        """Spreads values given per triangle corner. Returns one row per covered texel."""
        return np.einsum("ij,ijk->ik", self.shares[self.mask], corners[self.triangle[self.mask]])

    def flat(self, values: np.ndarray) -> np.ndarray:
        """Values given per triangle."""
        return values[self.triangle[self.mask]]

    def image(self, rows: np.ndarray) -> np.ndarray:
        """Puts the rows back in place and grows them over the gaps, so that seams do not show."""
        picture = np.zeros((self.size, self.size, rows.shape[1]), np.float32)
        picture[self.mask] = rows
        return grow(picture, self.mask)


def grow(picture: np.ndarray, mask: np.ndarray) -> np.ndarray:
    """Gives every empty texel the value of about the nearest filled one, by jump flooding."""
    size = mask.shape[0]
    if not mask.any():
        return picture
    yy, xx = np.mgrid[0:size, 0:size].astype(np.int32)
    near_y, near_x = np.where(mask, yy, -(10**5)), np.where(mask, xx, -(10**5))
    step = size // 2
    while step:
        for dy, dx in ((0, step), (0, -step), (step, 0), (-step, 0), (step, step), (-step, -step), (step, -step), (-step, step)):
            other_y, other_x = np.roll(near_y, (dy, dx), (0, 1)), np.roll(near_x, (dy, dx), (0, 1))
            closer = (other_y - yy) ** 2.0 + (other_x - xx) ** 2.0 < (near_y - yy) ** 2.0 + (near_x - xx) ** 2.0
            near_y, near_x = np.where(closer, other_y, near_y), np.where(closer, other_x, near_x)
        step //= 2
    return picture[near_y, near_x]


def sample(image: np.ndarray, uv: np.ndarray, wrap: bool = True) -> np.ndarray:
    """Smooth lookup. `uv` has v running down, like the rows of `image`."""
    height, width = image.shape[:2]
    x, y = uv[:, 0] * width - 0.5, uv[:, 1] * height - 0.5
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = (x - x0)[:, None], (y - y0)[:, None]

    def at(ix, iy):
        if wrap:
            return image[iy % height, ix % width]
        return image[np.clip(iy, 0, height - 1), np.clip(ix, 0, width - 1)]

    top = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx
    return top * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy


def to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((np.maximum(c, 0) + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def halve(image: np.ndarray, most: int) -> np.ndarray:
    """Averages blocks of pixels until neither side is longer than `most`."""
    while max(image.shape[:2]) > most and min(image.shape[:2]) % 2 == 0:
        h, w = image.shape[0] // 2, image.shape[1] // 2
        image = image.reshape(h, 2, w, 2, -1).mean(axis=(1, 3))
    return image


# --- Noise --------------------------------------------------------------------------------------


def _hash(x, y, z, seed):
    h = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 1274126177) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFFFF).astype(np.float32) / 0xFFFFFF


def noise(p: np.ndarray, seed: int = 0) -> np.ndarray:
    """Smooth random values from 0 to 1. One cell is 1 unit wide."""
    base = np.floor(p).astype(np.int64)
    f = (p - base).astype(np.float32)
    f = f * f * f * (f * (f * 6 - 15) + 10)
    total = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                share = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                total = total + share * _hash(base[:, 0] + dx, base[:, 1] + dy, base[:, 2] + dz, seed)
    return total


def layered(p: np.ndarray, octaves: int = 3, seed: int = 0) -> np.ndarray:
    total, size = 0, 0.0
    for i in range(octaves):
        total = total + noise(p * 2**i, seed + i) / 2**i
        size += 1 / 2**i
    return total / size
