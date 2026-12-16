"""Download the validated Poly Haven (CC0) assets for the v2 hangar at 2K."""
import json
import os
import sys
import urllib.request

DEST = sys.argv[1]
RES = "2k"
UA = {"User-Agent": "rave-museum-asset-fetch"}

HDRIS = ["hangar_interior", "empty_warehouse_01"]
TEXTURES = [
    "concrete_floor_damaged_01", "dirty_concrete", "rusty_corrugated_iron",
    "corrugated_iron_02", "brick_wall_001", "rusty_metal_02", "rusty_metal_grid",
    "plywood", "black_painted_planks",
]
TEXTURE_MAPS = {"Diffuse": "diff", "nor_gl": "nor_gl", "Rough": "rough", "AO": "ao", "Displacement": "disp"}
MODELS = [
    "caged_hanging_light", "industrial_wall_sconce", "flood_lights", "barrel_03",
    "Barrel_02", "wooden_crate_02", "cardboard_box_01", "plastic_crate_01",
    "cassette_player", "cigarette_pack", "metal_jerrycan", "modular_electric_cables",
    "trashbag", "metal_trash_can",
]


def get_json(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return json.load(r)


def download(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return 0
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".part"
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r, open(tmp, "wb") as f:
        while chunk := r.read(1 << 16):
            f.write(chunk)
    os.replace(tmp, path)
    return os.path.getsize(path)


def safe_join(base, rel):
    full = os.path.normpath(os.path.join(base, rel))
    if not full.startswith(os.path.normpath(base) + os.sep):
        raise ValueError(f"unsafe path: {rel}")
    return full


def main():
    total, errors = 0, []
    for key in HDRIS:
        try:
            f = get_json(f"https://api.polyhaven.com/files/{key}")["hdri"][RES]["hdr"]
            total += download(f["url"], os.path.join(DEST, "hdri", f"{key}_{RES}.hdr"))
            print("ok hdri", key)
        except Exception as e:
            errors.append((key, e))
    for key in TEXTURES:
        try:
            files = get_json(f"https://api.polyhaven.com/files/{key}")
            for src, short in TEXTURE_MAPS.items():
                if src in files and RES in files[src]:
                    f = files[src][RES]["jpg"]
                    total += download(f["url"], os.path.join(DEST, "textures", key, f"{short}.jpg"))
            print("ok texture", key)
        except Exception as e:
            errors.append((key, e))
    for key in MODELS:
        try:
            g = get_json(f"https://api.polyhaven.com/files/{key}")["gltf"][RES]["gltf"]
            base = os.path.join(DEST, "models", key)
            total += download(g["url"], os.path.join(base, f"{key}.gltf"))
            for rel, inc in g.get("include", {}).items():
                total += download(inc["url"], safe_join(base, rel))
            print("ok model", key)
        except Exception as e:
            errors.append((key, e))
    print(f"TOTAL {total / 1e6:.1f} Mo")
    for key, e in errors:
        print("ERREUR", key, e)


if __name__ == "__main__":
    main()
