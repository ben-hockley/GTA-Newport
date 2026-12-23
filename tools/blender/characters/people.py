"""The people of Newport: build, face and skin of everyone in the crowd, and of the player.

`macro` holds MakeHuman's sliders from 0 to 1. Age 0.5 is about 25 years, 1 is about 90.
Targets are listed in the add-on's `data/targets`; `?` stands for both sides.
"""

# The body below the neck. Clothes are fitted to each one.
BODIES = {
    "male": {
        "average": {"age": 0.55, "muscle": 0.55, "weight": 0.52, "height": 0.52},
        "slim": {"age": 0.52, "muscle": 0.45, "weight": 0.32, "height": 0.58},
        "stocky": {"age": 0.62, "muscle": 0.72, "weight": 0.68, "height": 0.42},
        "heavy": {"age": 0.66, "muscle": 0.45, "weight": 0.86, "height": 0.52},
        "athletic": {"age": 0.52, "muscle": 0.78, "weight": 0.5, "height": 0.62},
        "old": {"age": 0.86, "muscle": 0.38, "weight": 0.55, "height": 0.4},
    },
    "female": {
        "average": {"age": 0.55, "muscle": 0.48, "weight": 0.52, "height": 0.5, "cupsize": 0.5},
        "slim": {"age": 0.52, "muscle": 0.48, "weight": 0.34, "height": 0.56, "cupsize": 0.4},
        "curvy": {"age": 0.58, "muscle": 0.48, "weight": 0.68, "height": 0.46, "cupsize": 0.62},
        "heavy": {"age": 0.66, "muscle": 0.45, "weight": 0.88, "height": 0.46, "cupsize": 0.65},
        "athletic": {"age": 0.53, "muscle": 0.66, "weight": 0.46, "height": 0.62, "cupsize": 0.42},
        "old": {"age": 0.86, "muscle": 0.38, "weight": 0.58, "height": 0.36, "cupsize": 0.5},
    },
}

# `skin` is (download, folder); `tone` scales its red, green and blue; `brows` is an eyebrow style.
# `grey` names hair colours that suit the age: `none`, `some` or `most`.
HEADS = {
    "male": {
        "gareth": {
            "macro": {"age": 0.62, "muscle": 0.6, "weight": 0.6},
            "targets": {"nose/nose-hump-incr": 0.5, "nose/nose-scale-horiz-incr": 0.35, "chin/chin-width-incr": 0.5,
                        "head/head-square": 0.45, "eyes/?-eye-bag-incr": 0.4, "ears/?-ear-wing-incr": 0.3,
                        "mouth/mouth-scale-horiz-incr": 0.3},
            "skin": ("system", "middleage_caucasian_male"), "brows": "eyebrow002", "stubble": 0.5, "grey": "some",
        },
        "rhys": {
            "macro": {"age": 0.51, "muscle": 0.5, "weight": 0.4},
            "targets": {"head/head-oval": 0.5, "nose/nose-point-up": 0.35, "chin/chin-prominent-decr": 0.3,
                        "ears/?-ear-scale-incr": 0.35, "cheek/?-cheek-volume-decr": 0.4},
            "skin": ("skins02", "toigo_light_skin_male_freckles"), "brows": "eyebrow001", "stubble": 0.15, "grey": "none",
        },
        "dai": {
            "macro": {"age": 0.88, "muscle": 0.45, "weight": 0.55},
            "targets": {"head/head-rectangular": 0.4, "nose/nose-scale-vert-incr": 0.5, "nose/nose-volume-incr": 0.4,
                        "ears/?-ear-scale-incr": 0.6, "neck/neck-double-incr": 0.3, "mouth/mouth-angles-down": 0.3},
            "skin": ("system", "old_caucasian_male"), "brows": "eyebrow007", "stubble": 0.3, "grey": "most",
        },
        "marcus": {
            "macro": {"age": 0.56, "muscle": 0.62, "weight": 0.5, "african": 1, "caucasian": 0},
            "targets": {"head/head-oval": 0.3, "chin/chin-jaw-drop-decr": 0.2, "nose/nose-scale-horiz-incr": 0.2,
                        "cheek/?-cheek-bones-incr": 0.4},
            "skin": ("system", "young_african_male"), "brows": "eyebrow002", "stubble": 0.5, "grey": "none",
            "tone": (1.25, 1.18, 1.12),
        },
        "imran": {
            "macro": {"age": 0.58, "muscle": 0.52, "weight": 0.52, "caucasian": 0.62, "asian": 0.14, "african": 0.24},
            "targets": {"nose/nose-hump-incr": 0.6, "nose/nose-scale-vert-incr": 0.3, "head/head-rectangular": 0.3,
                        "eyebrows/eyebrows-trans-down": 0.3, "eyes/?-eye-bag-incr": 0.3},
            "skin": ("system", "middleage_caucasian_male"), "brows": "eyebrow010", "stubble": 1.0, "grey": "none",
            "tone": (0.74, 0.65, 0.57),
        },
        "wei": {
            "macro": {"age": 0.54, "muscle": 0.5, "weight": 0.5, "asian": 1, "caucasian": 0},
            "targets": {"head/head-round": 0.35, "chin/chin-width-incr": 0.2, "nose/nose-scale-depth-incr": 0.2},
            "skin": ("system", "young_asian_male"), "brows": "eyebrow001", "stubble": 0.1, "grey": "none",
        },
        "terry": {
            "macro": {"age": 0.72, "muscle": 0.55, "weight": 0.88},
            "targets": {"head/head-fat-incr": 0.6, "head/head-round": 0.4, "neck/neck-double-incr": 0.6,
                        "nose/nose-volume-incr": 0.6, "nose/nose-width2-incr": 0.4, "eyes/?-eye-scale-decr": 0.3,
                        "mouth/mouth-scale-horiz-decr": 0.2},
            "skin": ("skins02", "onlytheghosts_old_eurasian_male"), "brows": "eyebrow006", "stubble": 0.6,
            "grey": "some", "tone": (1.02, 0.95, 0.93),
        },
    },
    "female": {
        "megan": {
            "macro": {"age": 0.52, "muscle": 0.5, "weight": 0.48},
            "targets": {"head/head-oval": 0.4, "nose/nose-point-up": 0.3, "cheek/?-cheek-volume-incr": 0.3,
                        "mouth/mouth-scale-horiz-incr": 0.2},
            "skin": ("skins01", "toigo_light_skin_female_freckles"), "brows": "eyebrow003", "grey": "none",
        },
        "sian": {
            "macro": {"age": 0.62, "muscle": 0.48, "weight": 0.58},
            "targets": {"head/head-square": 0.25, "nose/nose-scale-vert-incr": 0.3, "nose/nose-hump-incr": 0.25,
                        "eyes/?-eye-bag-incr": 0.35, "chin/chin-width-incr": 0.25},
            "skin": ("system", "middleage_caucasian_female"), "brows": "eyebrow004", "grey": "none",
        },
        "maureen": {
            "macro": {"age": 0.88, "muscle": 0.42, "weight": 0.62},
            "targets": {"head/head-round": 0.35, "nose/nose-volume-incr": 0.3, "mouth/mouth-scale-horiz-decr": 0.25,
                        "neck/neck-double-incr": 0.35, "cheek/?-cheek-volume-incr": 0.2},
            "skin": ("system", "old_caucasian_female"), "brows": "eyebrow005", "grey": "most",
        },
        "grace": {
            "macro": {"age": 0.57, "muscle": 0.5, "weight": 0.55, "african": 1, "caucasian": 0},
            "targets": {"head/head-oval": 0.3, "cheek/?-cheek-bones-incr": 0.3, "chin/chin-prominent-incr": 0.2},
            "skin": ("system", "young_african_female"), "brows": "eyebrow004", "grey": "none",
            "tone": (1.3, 1.22, 1.15),
        },
        "priya": {
            "macro": {"age": 0.54, "muscle": 0.48, "weight": 0.5, "caucasian": 0.65, "asian": 0.15, "african": 0.2},
            "targets": {"nose/nose-scale-vert-incr": 0.3, "nose/nose-hump-incr": 0.3, "head/head-oval": 0.4,
                        "eyes/?-eye-scale-incr": 0.2},
            "skin": ("skins01", "cutoff3d_indian_female_skin"), "brows": "eyebrow009", "grey": "none",
        },
        "lin": {
            "macro": {"age": 0.6, "muscle": 0.48, "weight": 0.48, "asian": 1, "caucasian": 0},
            "targets": {"head/head-round": 0.25, "cheek/?-cheek-bones-incr": 0.2, "nose/nose-scale-depth-incr": 0.15},
            "skin": ("system", "middleage_asian_female"), "brows": "eyebrow003", "grey": "none",
        },
        "carol": {
            "macro": {"age": 0.7, "muscle": 0.5, "weight": 0.84},
            "targets": {"head/head-fat-incr": 0.5, "neck/neck-double-incr": 0.5, "nose/nose-width2-incr": 0.35,
                        "nose/nose-point-up": 0.2, "eyes/?-eye-scale-decr": 0.15},
            "skin": ("skins01", "onlytheghosts_middle_aged_eurasian_female"), "brows": "eyebrow008", "grey": "some",
            "tone": (1.02, 0.96, 0.94),
        },
    },
}

# Takes the scowl off MakeHuman's resting face. Added to every head.
CALM = {
    "male": {"mouth/mouth-angles-up": 0.3, "eyebrows/eyebrows-angle-up": 0.25},
    "female": {"mouth/mouth-angles-up": 0.4, "eyebrows/eyebrows-angle-up": 0.45},
}

PLAYER = {
    "body": {"age": 0.57, "muscle": 0.62, "weight": 0.5, "height": 0.57},
    "macro": {"age": 0.6, "muscle": 0.6, "weight": 0.46},
    "targets": {"head/head-square": 0.35, "chin/chin-width-incr": 0.35, "chin/chin-prominent-incr": 0.2,
                "nose/nose-hump-incr": 0.45, "nose/nose-scale-horiz-incr": 0.15, "nose/nose-point-down": 0.15,
                "cheek/?-cheek-volume-decr": 0.45, "cheek/?-cheek-bones-incr": 0.25,
                "eyebrows/eyebrows-trans-down": 0.35, "eyes/?-eye-bag-incr": 0.3, "eyes/?-eye-height2-decr": 0.2,
                "mouth/mouth-scale-horiz-incr": 0.2, "mouth/mouth-lowerlip-volume-decr": 0.2,
                "ears/?-ear-wing-decr": 0.2},
    "skin": ("system", "middleage_caucasian_male"), "brows": "eyebrow002", "stubble": 0.8,
}
