# Face pachetul scenei: un zip (geometrie comprimată, texturi necomprimate în zip fiindcă sunt deja BC), împărțit în bucăți de 64 MB,
# plus manifest.json cu mărimile și sumele SHA-256 (aplicația verifică fiecare bucată după descărcare).
#   python pack.py <folder_scena> <folder_iesire> <versiune>
import hashlib, json, os, sys, zipfile
src, out, ver = sys.argv[1:4]
os.makedirs(out, exist_ok=True)
z = os.path.join(out, "scene.zip")
with zipfile.ZipFile(z, "w") as zf:
    zf.write(os.path.join(src, "geometry.bin"), "geometry.bin", compress_type=zipfile.ZIP_DEFLATED, compresslevel=6)
    zf.write(os.path.join(src, "scene.json"), "scene.json", compress_type=zipfile.ZIP_DEFLATED)
    for f in sorted(os.listdir(os.path.join(src, "textures"))):
        zf.write(os.path.join(src, "textures", f), "textures/" + f, compress_type=zipfile.ZIP_STORED)
data = open(z, "rb").read()
parts, CH = [], 64 * 1024 * 1024
for i in range(0, len(data), CH):
    chunk = data[i:i + CH]; name = f"part{len(parts)}.bin"
    open(os.path.join(out, name), "wb").write(chunk)
    parts.append({"name": name, "size": len(chunk), "sha256": hashlib.sha256(chunk).hexdigest()})
os.remove(z)
man = {"version": ver, "size": len(data), "sha256": hashlib.sha256(data).hexdigest(), "parts": parts,
       "license": "Amazon Lumberyard Bistro, Open Research Content Archive (ORCA), CC BY 4.0"}
json.dump(man, open(os.path.join(out, "manifest.json"), "w"), indent=1)
print(f"PACHET {ver}: {len(data)/1048576:.1f} MB in {len(parts)} bucati")
