# Micșorează și comprimă texturile folosite de scenă (rulează pe Windows, cu texconv.exe de la Microsoft / DirectXTex).
#   python textures.py <Textures_originale> <scene.json> <texconv.exe> <folder_iesire>
# Culoare: max 1024 px, BC1 (fără transparență) sau BC3 (cu transparență, ex. plante), sRGB.
# Normale: max 512 px, BC5. Specular (ocluzie / rugozitate / metal): max 512 px, BC1. Emisiv: max 512 px, BC1 sRGB.
import json, os, struct, subprocess, sys, shutil
from PIL import Image

src, scene_path, texconv, out = sys.argv[1:5]
os.makedirs(out, exist_ok=True)
tmp = os.path.join(out, "_tmp"); os.makedirs(tmp, exist_ok=True)
scene = json.load(open(scene_path))
files = {f.lower(): f for f in os.listdir(src)}

def find(name):
    if not name: return None
    base = os.path.splitext(name)[0]
    for ext in (".dds", ".tga", ".png"):
        f = files.get((base + ext).lower())
        if f: return os.path.join(src, f)
    return None

def size_of(path):
    if path.lower().endswith(".dds"):
        with open(path, "rb") as f:
            h = f.read(20)
        hgt, wid = struct.unpack("<II", h[12:20]); return wid, hgt
    with Image.open(path) as im: return im.size

def run(args):
    r = subprocess.run([texconv, "-nologo", "-y"] + args, capture_output=True, text=True)
    if r.returncode != 0: print("texconv EROARE", args, r.stdout[-400:], r.stderr[-400:])
    return r.returncode == 0

def has_alpha(path):
    if not run(["-w", "64", "-h", "64", "-ft", "png", "-o", tmp, path]): return False
    png = os.path.join(tmp, os.path.splitext(os.path.basename(path))[0] + ".png")
    try:
        with Image.open(png) as im:
            if im.mode not in ("RGBA", "LA"): return False
            return im.getchannel("A").getextrema()[0] < 200
    finally:
        try: os.remove(png)
        except OSError: pass

def convert(path, fmt, maxsize, outname):
    w, h = size_of(path)
    s = min(1.0, maxsize / max(w, h))
    tw, th = max(4, int(w * s) // 4 * 4), max(4, int(h * s) // 4 * 4)
    ok = run(["-w", str(tw), "-h", str(th), "-m", "0", "-f", fmt, "-if", "FANT", "-o", tmp, path])
    if not ok: return False
    produced = os.path.join(tmp, os.path.splitext(os.path.basename(path))[0] + ".dds")
    shutil.move(produced, os.path.join(out, outname))
    return True

done, alpha_mats, total = set(), [], 0
for m in scene["materials"]:
    base = m.get("base")
    stem = os.path.splitext(base)[0] if base else None
    if not stem: continue
    root = stem[:-len("_BaseColor")] if stem.lower().endswith("_basecolor") else stem
    m["root"] = root
    b = find(base)
    if b and root not in done:
        a = has_alpha(b)
        if a: alpha_mats.append(root)
        if convert(b, "BC3_UNORM_SRGB" if a else "BC1_UNORM_SRGB", 1024, root + "_c.dds"): m["c"] = root + "_c.dds"
        m["alpha"] = a
        for suf, fmt, mx, key in (("_Normal", "BC5_UNORM", 512, "n"), ("_Specular", "BC1_UNORM", 512, "s"), ("_Emissive", "BC1_UNORM_SRGB", 512, "e")):
            p = find(root + suf)
            if p and convert(p, fmt, mx, root + "_" + key + ".dds"): m[key] = root + "_" + key + ".dds"
        done.add(root)
    elif root in done:
        prev = next(x for x in scene["materials"] if x.get("root") == root and "c" in x)
        for k in ("c", "n", "s", "e", "alpha"):
            if k in prev: m[k] = prev[k]

shutil.rmtree(tmp, ignore_errors=True)
json.dump(scene, open(os.path.join(out, "..", "scene.json"), "w"))
for f in os.listdir(out): total += os.path.getsize(os.path.join(out, f))
print(f"GATA texturi: {len(os.listdir(out))} fisiere, {total/1048576:.1f} MB, cu transparenta: {alpha_mats}")
