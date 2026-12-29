"""Everything people wear: where each piece comes from, how it fits and how it is painted.

Triangles are the most for each level of detail. `gap` is the least distance from the body in metres,
and `low_gap` the same below the waist, so that shirts hang outside trousers. `hug` is the most
distance around the waist, so that trousers and tucked shirts stay inside. `cell` is the piece's
share of a texture layer: 1 for all of it, 0.5 for a quarter. `length` cuts a coat off so far below the hips.
`hangs_like` names a garment whose hem moves well, for one that has a bad hem of its own.
`smallest` leaves out loose parts thinner than this. `only` names the one kit that has the piece.
"""

TOP = (2050, 720, 195)
COAT = (2500, 850, 215)
OVER = (1500, 480, 110)
BOTTOM = (1500, 450, 125)
SHOES = (780, 210, 44)
HAIR = (1650, 520, 110)
HAT = (700, 200, 50)


def _both(name):
    return {"male": name, "female": name}


# `looks` are ways to paint the same mesh. Each one takes its own texture.
PIECES = {
    # --- Tops ---
    "tee": {
        "slot": "top", "from": {"male": ("system", "male_casualsuit04", "upper"), "female": ("system", "female_casualsuit01", "upper")},
        "triangles": TOP, "gap": 0.004, "low_gap": 0.014, "looks": {"plain": "tee", "football": "football"},
        "folds": 0.8, "rough": 0.92, "plain_source": True,
    },
    "polo": {
        "slot": "top", "from": {"male": ("shirts01", "namuhekam_male_polo_shirt")},
        "triangles": TOP, "gap": 0.004, "low_gap": 0.014, "looks": {"plain": "polo", "rugby": "rugby"}, "folds": 0.8, "rough": 0.9,
    },
    "hoodie": {
        "slot": "top", "from": _both(("shirts02", "elvs_hooded_sweat_jacket1")), "unwrap": ("male", "female"), "plain_source": True,
        "triangles": (2900, 950, 225), "gap": 0.007, "low_gap": 0.017, "looks": {"plain": "hoodie"}, "folds": 1.2, "rough": 0.95,
    },
    "tracktop": {
        "slot": "top", "from": _both(("shirts02", "mindfront_knitted_sweater_02")), "plain_source": True,
        "triangles": TOP, "gap": 0.008, "low_gap": 0.017, "looks": {"plain": "tracktop"}, "folds": 1.1, "rough": 0.62,
    },
    "jumper": {
        "slot": "top", "cell": 0.5, "from": _both(("shirts02", "mindfront_knitted_sweater_01")),
        "triangles": TOP, "gap": 0.007, "low_gap": 0.016, "looks": {"plain": "knit"}, "folds": 0.9, "rough": 0.96,
    },
    "crewneck": {
        "slot": "top", "cell": 0.5, "from": {"male": ("shirts01", "toigo_fisherman_sweater")},
        "triangles": TOP, "gap": 0.007, "low_gap": 0.016, "looks": {"plain": "knit"}, "folds": 0.9, "rough": 0.95,
    },
    "sweatshirt": {
        "slot": "top", "cell": 0.5, "from": {"female": ("shirts02", "janexx_old_female_sweater")}, "unwrap": ("female",), "plain_source": True,
        "triangles": TOP, "gap": 0.007, "low_gap": 0.016, "looks": {"plain": "sweatshirt"}, "folds": 1.0, "rough": 0.95,
    },
    "puffer": {
        "slot": "top", "from": _both(("shirts02", "mindfront_knitted_sweater_02")), "unwrap": ("male", "female"), "plain_source": True, "shape": "puffer",
        "triangles": COAT, "gap": 0.02, "low_gap": 0.03, "looks": {"plain": "puffer"}, "folds": 0.25, "rough": 0.5,
    },
    "parka": {
        "slot": "top", "from": {"male": ("suits03", "elvs_emt_uniform_jacket_male"), "female": ("suits03", "elvs_emt_uniform_jacket_female")},
        "unwrap": ("male", "female"), "plain_source": True, "triangles": (2800, 900, 225), "gap": 0.012, "low_gap": 0.022,
        "looks": {"plain": "parka", "hivis": "hivis", "ambulance": "ambulance", "police": "police_coat"}, "folds": 0.9, "rough": 0.8,
    },
    "field-jacket": {
        "slot": "top", "from": {"male": ("system", "male_casualsuit05", "upper")},
        "triangles": COAT, "gap": 0.005, "low_gap": 0.016, "looks": {"plain": "field_jacket"}, "folds": 0.5, "rough": 0.88,
    },
    "shirt": {
        "slot": "top", "from": {"male": ("system", "male_casualsuit03", "upper"), "female": ("system", "female_elegantsuit01", "upper")},
        "triangles": TOP, "gap": 0.004, "low_gap": 0.014, "looks": {"stripe": "tinted"}, "folds": 0.5, "rough": 0.85,
    },
    "shirt-tie": {
        "slot": "top", "from": {"male": ("shirts02", "elvs_male_shirt_tie_tucked1")}, "unwrap": ("male", "female"), "plain_source": True, "tucked": True,
        "triangles": TOP, "gap": 0.003, "low_gap": 0.002, "hug": 0.004, "looks": {"plain": "shirt_tie"}, "folds": 0.8, "rough": 0.85,
    },
    "overshirt": {
        "slot": "top", "from": {"female": ("shirts02", "elvs_male_shirt_untucked_bd1")}, "unwrap": ("male", "female"), "plain_source": True,
        "triangles": TOP, "gap": 0.005, "low_gap": 0.015, "looks": {"plain": "uniform_shirt"}, "folds": 0.8, "rough": 0.85,
    },
    "blouse": {
        "slot": "top", "from": {"female": ("shirts03", "elvs_ruffle_sleeve_peasant_blouse_1")},
        "triangles": TOP, "gap": 0.004, "low_gap": 0.014, "looks": {"plain": "tinted"}, "folds": 0.5, "rough": 0.8,
    },
    "suit-jacket": {
        "slot": "top", "from": {"male": ("suits03", "mindfront_m_suit_01", "upper"), "female": ("suits01", "toigo_female_suit_2", "upper")},
        "triangles": COAT, "gap": 0.004, "low_gap": 0.015, "looks": {"plain": "suit"}, "folds": 0.5, "rough": 0.85,
    },
    "coveralls": {
        "slot": "top", "from": {"male": ("suits03", "elvs_male_coveralls_1")}, "unwrap": ("male", "female"), "whole": True,
        "triangles": (3300, 1050, 310), "gap": 0.006, "low_gap": 0.006, "looks": {"plain": "coveralls"}, "folds": 1.0, "rough": 0.9,
    },
    # --- Worn over a top ---
    "cardigan": {
        "slot": "over", "from": {"female": ("shirts02", "mindfront_cardigan_long_open_front")}, "length": 0.3,
        "triangles": COAT, "gap": 0.014, "low_gap": 0.026, "looks": {"plain": "tinted"}, "folds": 0.7, "rough": 0.96,
    },
    "hivis-vest": {
        "slot": "over", "from": {"male": ("system", "male_casualsuit04", "upper"), "female": ("system", "female_casualsuit01", "upper")},
        "shape": "vest", "plain_source": True,
        "triangles": OVER, "gap": 0.03, "low_gap": 0.036, "looks": {"plain": "hivis_vest"}, "folds": 0.6, "rough": 0.7,
    },
    "body-armour": {
        "slot": "over", "from": {"male": ("equipment03", "mindfront_tactical_vest_male"), "female": ("equipment03", "mindfront_tactical_vest_female")},
        "triangles": (1700, 600, 140), "gap": 0.014, "low_gap": 0.02, "looks": {"police": "armour"}, "folds": 0, "rough": 0.85,
    },
    # --- Legs ---
    "jeans": {
        "slot": "bottom", "cell": 0.5, "from": {"male": ("pants02", "mindfront_male_trousers_1"), "female": ("system", "female_casualsuit01", "lower")},
        "triangles": BOTTOM, "gap": 0.004, "hug": 0.009, "looks": {"plain": "denim"}, "folds": 0.4, "rough": 0.92,
    },
    "washed-jeans": {
        "slot": "bottom", "cell": 0.5, "from": {"male": ("system", "male_casualsuit04", "lower"), "female": ("pants02", "punkduck_female_tight_jeans")},
        "triangles": BOTTOM, "gap": 0.004, "hug": 0.009, "looks": {"plain": "denim"}, "folds": 0.7, "rough": 0.92,
    },
    "joggers": {
        "slot": "bottom", "cell": 0.5, "from": _both(("pants01", "toigo_wool_pants")), "plain_source": True,
        "triangles": BOTTOM, "gap": 0.006, "hug": 0.009, "looks": {"plain": "joggers"}, "folds": 1.4, "rough": 0.9,
    },
    "trousers": {
        "slot": "bottom", "cell": 0.5, "from": {"male": ("pants02", "mindfront_male_trousers_2"), "female": ("pants02", "elvs_male_trouser")},
        "unwrap": ("female",), "triangles": BOTTOM, "gap": 0.005, "hug": 0.009, "looks": {"plain": "tinted"}, "folds": 0.5, "rough": 0.88,
    },
    "work-trousers": {
        "slot": "bottom", "cell": 0.5, "from": {"male": ("suits03", "elvs_emt_uniform_pants_male"), "female": ("suits03", "elvs_emt_uniform_pants_female")},
        "unwrap": ("male", "female"), "plain_source": True, "triangles": (1650, 500, 135), "gap": 0.006, "hug": 0.009,
        "looks": {"plain": "work_trousers", "hivis": "hivis_trousers"}, "folds": 1.0, "rough": 0.9,
    },
    "shorts": {
        "slot": "bottom", "cell": 0.5, "from": {"male": ("pants03", "mindfront_male_swimming_trunks_01")}, "plain_source": True,
        "triangles": BOTTOM, "gap": 0.006, "hug": 0.009, "looks": {"plain": "joggers"}, "folds": 1.2, "rough": 0.8,
    },
    "leggings": {
        "slot": "bottom", "cell": 0.5, "from": {"female": ("system", "female_sportsuit01", "lower")},
        "triangles": BOTTOM, "gap": 0.003, "hug": 0.006, "looks": {"plain": "leggings"}, "folds": 0.25, "rough": 0.7,
    },
    "skirt": {
        "slot": "bottom", "cell": 0.5, "from": {"female": ("skirts02", "sonicteam998_maria_skirt")}, "plain_source": True,
        "triangles": BOTTOM, "gap": 0.014, "hug": 0.016, "looks": {"plain": "tinted"}, "folds": 1.0, "rough": 0.9, "skirt": True,
    },
    "pencil-skirt": {
        "slot": "bottom", "cell": 0.5, "from": {"female": ("skirts02", "elvs_pencil_skirt")}, "unwrap": ("male", "female"), "plain_source": True,
        "triangles": BOTTOM, "gap": 0.014, "hug": 0.016, "looks": {"plain": "tinted"}, "folds": 0.5, "rough": 0.88, "skirt": True,
    },
    # --- Shoes ---
    "trainers": {
        "slot": "shoes", "from": _both(("shoes02", "punkduck_running_shoes_01")), "cell": 0.5,
        "triangles": SHOES, "looks": {"plain": "trainers"}, "rough": 0.7,
    },
    "slip-ons": {
        "slot": "shoes", "from": _both(("shoes02", "punkduck_comfortable_sneakers")), "cell": 0.5,
        "triangles": SHOES, "looks": {"plain": "slip_ons"}, "rough": 0.8,
    },
    "oxfords": {
        "slot": "shoes", "from": {"male": ("shoes02", "mindfront_shoes_oxford_male"), "female": ("shoes02", "mindfront_shoes_oxford_female")},
        "cell": 0.5, "triangles": SHOES, "looks": {"plain": "leather"}, "rough": 0.38,
    },
    "boots": {
        "slot": "shoes", "from": {"male": ("shoes03", "mindfront_shoes_biker_boots_male"), "female": ("shoes03", "mindfront_shoes_biker_boots_female")},
        "cell": 0.5, "triangles": SHOES, "looks": {"plain": "leather"}, "rough": 0.5,
    },
    "flats": {
        "slot": "shoes", "from": {"female": ("shoes01", "toigo_ballet_flats")}, "cell": 0.5,
        "triangles": SHOES, "looks": {"plain": "leather"}, "rough": 0.45,
    },
    # --- Hats and glasses. These follow the head, not the body ---
    "beanie": {
        "slot": "hat", "from": _both(("hats03", "mindfront_knitted_hat_01")), "cell": 0.5, "triangles": HAT, "gap": 0.006,
        "looks": {"plain": "tinted"}, "rough": 0.96,
    },
    "flat-cap": {
        "slot": "hat", "from": {"male": ("hats03", "elvs_male_flat_cap1")}, "cell": 0.5, "triangles": HAT, "gap": 0.004,
        "looks": {"plain": "tinted"}, "rough": 0.95,
    },
    "baseball-cap": {
        "slot": "hat", "from": _both(("hats01", "toigo_maga_hat")), "cell": 0.5, "triangles": HAT, "gap": 0.004, "plain_source": True,
        "looks": {"plain": "cap"}, "rough": 0.9,
    },
    "police-cap": {
        "slot": "hat", "from": _both(("made", "police-cap")), "cell": 0.5, "triangles": HAT, "gap": 0.004, "plain_source": True,
        "looks": {"plain": "police_cap"}, "rough": 0.8,
    },
    "helmet": {
        "slot": "hat", "from": _both(("hats04", "mindfront_helmet_kz45")), "cell": 0.5, "triangles": (1300, 300, 55), "gap": 0.006, "smallest": 0.11,
        "looks": {"plain": "tinted"}, "rough": 0.7,
    },
    "glasses": {
        "slot": "glasses", "from": _both(("glasses01", "spamrakuen_sagerfrogs_glasses_01")), "cell": 0.5, "triangles": (400, 110, 0),
        "looks": {"plain": "glasses"}, "rough": 0.3,
    },
    # --- What only the player wears, from the shops in `src/gameplay/places/goods.ts` ---
    "track-jacket": {
        "slot": "top", "from": {"male": ("shirts02", "mindfront_knitted_sweater_02")}, "only": "player", "plain_source": True,
        "triangles": TOP, "gap": 0.008, "low_gap": 0.022, "looks": {"plain": "track_jacket"}, "folds": 1.1, "rough": 0.62,
    },
    "training-tee": {
        "slot": "top", "cell": 0.5, "from": {"male": ("system", "male_casualsuit04", "upper")}, "only": "player",
        "triangles": TOP, "gap": 0.004, "low_gap": 0.02, "looks": {"plain": "training_tee"}, "folds": 0.8, "rough": 0.75, "plain_source": True,
    },
    "town-shirt": {
        "slot": "top", "from": {"male": ("system", "male_casualsuit04", "upper")}, "only": "player",
        "triangles": TOP, "gap": 0.004, "low_gap": 0.02, "looks": {"plain": "town_shirt"}, "folds": 0.8, "rough": 0.62, "plain_source": True,
    },
    "wyverns-shirt": {
        "slot": "top", "from": {"male": ("shirts01", "namuhekam_male_polo_shirt")}, "only": "player",
        "triangles": TOP, "gap": 0.004, "low_gap": 0.02, "looks": {"plain": "wyverns_shirt"}, "folds": 0.8, "rough": 0.85, "plain_source": True,
        "length": 0.036, "hangs_like": ("system", "male_casualsuit04"),
    },
    "track-bottoms": {
        "slot": "bottom", "cell": 0.5, "from": {"male": ("pants01", "toigo_wool_pants")}, "only": "player", "plain_source": True,
        "triangles": BOTTOM, "gap": 0.004, "hug": 0.006, "looks": {"plain": "track_bottoms"}, "folds": 1.4, "rough": 0.7,
    },
    "tyke-trainers": {
        "slot": "shoes", "from": {"male": ("shoes02", "punkduck_running_shoes_01")}, "only": "player", "cell": 0.5,
        "triangles": SHOES, "looks": {"plain": "tyke_trainers"}, "rough": 0.7,
    },
    "samosas": {
        "slot": "shoes", "from": {"male": ("shoes02", "punkduck_comfortable_sneakers")}, "only": "player", "cell": 0.5,
        "triangles": SHOES, "looks": {"plain": "samosas"}, "rough": 0.8,
    },
    **{
        name: {
            "slot": "hat", "from": {"male": ("hats01", "toigo_maga_hat")}, "only": "player", "cell": 0.5, "triangles": HAT, "gap": 0.004,
            "plain_source": True, "looks": {"plain": painter}, "rough": 0.9,
        }
        for name, painter in (("tyke-cap", "tyke_cap"), ("wyverns-cap", "wyverns_cap"), ("town-cap", "town_cap"))
    },
    # --- Hair ---
    "crop": {"slot": "hair", "from": {"male": ("system", "short04")}, "looks": {"plain": "hair"}},
    "short": {"slot": "hair", "from": {"male": ("system", "short02")}, "looks": {"plain": "hair"}},
    "swept": {"slot": "hair", "from": {"male": ("hair01", "culturalibre_hair_02")}, "looks": {"plain": "hair"}},
    "mop": {"slot": "hair", "from": {"male": ("system", "short01")}, "looks": {"plain": "hair"}},
    "afro": {"slot": "hair", "from": _both(("system", "afro01")), "looks": {"plain": "hair"}},
    "blunt-bob": {"slot": "hair", "from": {"female": ("hair01", "toigo_blunt_bob")}, "looks": {"plain": "hair"}},
    "curled-bob": {"slot": "hair", "from": {"female": ("hair01", "toigo_curled_under_bob")}, "looks": {"plain": "hair"}},
    "loose-bob": {"slot": "hair", "from": {"female": ("hair02", "elvs_short_daisy_hair")}, "looks": {"plain": "hair"}},
    "updo": {"slot": "hair", "from": {"female": ("hair02", "elvs_50s_updo")}, "looks": {"plain": "hair"}},
    "long": {"slot": "hair", "from": {"female": ("system", "long01")}, "looks": {"plain": "hair"}},
    "shoulder": {"slot": "hair", "from": {"female": ("hair01", "culturalibre_hair_01")}, "looks": {"plain": "hair"}},
    "ponytail": {"slot": "hair", "from": {"female": ("system", "ponytail01")}, "looks": {"plain": "hair"}},
    "bun": {"slot": "hair", "from": {"female": ("hair01", "rehmanpolanski_hair_bun_brown")}, "looks": {"plain": "hair"}},
    "braid": {"slot": "hair", "from": {"female": ("system", "braid01")}, "looks": {"plain": "hair"}},
}
for _piece in PIECES.values():
    if _piece["slot"] == "hair":
        _piece.update(cell=0.5, triangles=HAIR, rough=0.55, gap=0.005)

# These are placed by the head, not by the body.
HEAD_SLOTS = ("hair", "hat", "glasses")

# What the player can wear, at twice the detail.
PLAYER_PIECES = (
    "field-jacket", "hoodie", "washed-jeans", "boots", "beanie", "short", "crop",
    "track-jacket", "training-tee", "town-shirt", "wyverns-shirt", "crewneck", "shirt", "parka", "suit-jacket",
    "track-bottoms", "trousers", "tyke-trainers", "samosas", "oxfords", "tyke-cap", "wyverns-cap", "town-cap",
)
# These take a quarter of a layer in the player's kit too, where every look costs memory all the time.
SMALLER_ON_PLAYER = ("shirt", "parka", "suit-jacket")
