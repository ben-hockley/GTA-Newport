"""A cast-iron street bollard with a fluted shaft, painted black with a cream band.

Also the example to copy for other props: model it in detail, bake that onto a simple mesh,
then add simpler LODs that share the texture.
"""

import math

from lib.bake import bake_to
from lib.mesh import box, lathe
from lib.scene import remove
from lib.shade import Shader

# (radius, height) in metres, from the ground to the top of the cap.
PROFILE = [
    (0.110, 0.000),
    (0.110, 0.085),
    (0.104, 0.095),
    (0.090, 0.105),
    (0.090, 0.135),
    (0.078, 0.150),
    (0.070, 0.170),
    (0.058, 0.740),
    (0.066, 0.750),
    (0.072, 0.765),
    (0.066, 0.780),
    (0.058, 0.790),
    (0.058, 0.840),
    (0.070, 0.850),
    (0.078, 0.865),
    (0.074, 0.885),
    (0.074, 0.905),
    (0.066, 0.945),
    (0.045, 0.975),
    (0.020, 0.992),
    (0.000, 0.996),
]
SHAFT = (0.185, 0.725)
FLUTES = 12


def dense(profile, step=0.0025):
    points = []
    for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
        count = max(1, round(math.hypot(r1 - r0, z1 - z0) / step))
        points += [(r0 + (r1 - r0) * i / count, z0 + (z1 - z0) * i / count) for i in range(count)]
    return [*points, profile[-1]]


def rounded(points, passes=3):
    """Softens the corners, as casting does. Keeps the two ends in place."""
    for _ in range(passes):
        middle = [
            tuple((a[k] + 2 * b[k] + c[k]) / 4 for k in (0, 1))
            for a, b, c in zip(points, points[1:], points[2:])
        ]
        points = [points[0], *middle, points[-1]]
    return points


def fluted(radius, height, angle):
    """Cuts shallow vertical grooves into the shaft, with rounded ends."""
    low, high = SHAFT
    if not low < height < high:
        return radius
    end = min(height - low, high - height) / 0.02
    depth = 0.0055 * math.sqrt(1 - (1 - min(end, 1)) ** 2)
    return radius - depth * abs(math.cos(FLUTES * angle / 2)) ** 0.7


def paint():
    s = Shader("paint")
    height = s.height()
    patches = s.noise(9)
    fine = s.noise(120, 8)

    black = s.mix(s.noise(5), (0.012, 0.013, 0.014), (0.028, 0.029, 0.030))
    cream = s.mix(s.noise(14), (0.46, 0.41, 0.29), (0.60, 0.55, 0.42))
    band = s.math("MULTIPLY", s.ramp(height, 0.789, 0.791), s.ramp(height, 0.841, 0.839))
    colour = s.mix(band, black, cream)

    # Paint chips on the edges, and more of it near the ground where feet and bumpers hit it.
    low = s.ramp(height, 0.30, 0.0)
    wear = s.math("ADD", s.math("MULTIPLY", s.edges(), 0.30), s.math("MULTIPLY", low, 0.10))
    chipped = s.ramp(s.math("ADD", s.math("ADD", s.math("MULTIPLY", patches, 0.6), s.math("MULTIPLY", fine, 0.4)), wear), 0.70, 0.73)
    rust = s.mix(s.noise(60), (0.10, 0.035, 0.014), (0.24, 0.095, 0.035))
    colour = s.mix(chipped, colour, rust)

    # Street dirt: splashed up from the pavement and streaked down the shaft.
    splash = s.math("MULTIPLY", s.ramp(height, 0.28, 0.0), s.ramp(s.noise(22), 0.30, 0.75))
    streaks = s.math("MULTIPLY", s.ramp(s.noise(16, 4, (1, 1, 0.06)), 0.52, 0.78), 0.35)
    dirt = s.math("MAXIMUM", splash, streaks)
    colour = s.mix(s.math("MULTIPLY", dirt, 0.7), colour, (0.105, 0.092, 0.075))

    gloss = s.ramp(patches, 0.3, 0.7, 0.34, 0.50)
    roughness = s.math("MAXIMUM", s.math("MAXIMUM", gloss, s.math("MULTIPLY", chipped, 0.88)), s.math("MULTIPLY", dirt, 0.85))
    bump = s.math("SUBTRACT", s.math("MULTIPLY", fine, 0.35), s.math("MULTIPLY", chipped, 0.5))
    return s.finish(colour, roughness, bump, 0.0012)


def build(params):
    high = lathe("high", rounded(dense(PROFILE)), 288, fluted)
    high.data.materials.append(paint())
    ground = box("ground", (2, 2, 0.02), (0, 0, -0.01))  # darkens the foot in the occlusion bake

    lod0 = lathe("LOD0", PROFILE, 20)
    material = bake_to(high, lod0, tuple(params["texture"]), distance=0.012)
    remove(high, ground)

    coarse = [PROFILE[i] for i in (0, 1, 4, 6, 7, 9, 11, 12, 14, 17, 18, 20)]
    for name, profile, segments in (
        ("LOD1", coarse, 10),
        ("LOD2", [PROFILE[i] for i in (0, 1, 6, 12, 14, 17, 20)], 6),
    ):
        lathe(name, profile, segments).data.materials.append(material)
