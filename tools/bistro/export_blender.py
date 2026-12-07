# Convertește scena Amazon Lumberyard Bistro (FBX) în formatul compact al CONSTA Bench.
# Rulează în Blender, fără interfață:
#   blender -b --factory-startup -P export_blender.py -- <scena.fbx> <folder_iesire>
#
# Ieșire:
#   geometry.bin  vârfuri (poziție float3, normală octaedrică int16x2, UV float16x2 = 20 octeți), indici uint32, tabel de sub-mesh-uri
#   scene.json    materiale (texturi), obiecte, lumini, camere, limitele scenei
#
# Coordonate: Y în sus, metri (Blender e Z în sus → (x, z, -y)). UV: v întors pentru DirectX.
# Licența scenei: CC BY 4.0, "Amazon Lumberyard Bistro, Open Research Content Archive (ORCA)".

import bpy, sys, os, json, struct, re
import numpy as np

argv = sys.argv[sys.argv.index("--") + 1:]
fbx, out = argv[0], argv[1]
os.makedirs(out, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=fbx, use_image_search=False)
dg = bpy.context.evaluated_depsgraph_get()

def to_y_up(a):
    # (x, y, z) Blender → (x, z, -y)
    return np.stack([a[:, 0], a[:, 2], -a[:, 1]], axis=1)

def oct_encode(n):
    n = n / np.maximum(np.abs(n).sum(axis=1, keepdims=True), 1e-9)
    x, y, z = n[:, 0], n[:, 1], n[:, 2]
    neg = z < 0
    ox = np.where(neg, (1 - np.abs(y)) * np.sign(x + 1e-12), x)
    oy = np.where(neg, (1 - np.abs(x)) * np.sign(y + 1e-12), y)
    return np.clip(np.round(np.stack([ox, oy], axis=1) * 32767), -32767, 32767).astype(np.int16)

def tex_of(mat):
    """Numele fișierului de culoare (BaseColor) al materialului, din nodurile importate."""
    if not mat or not mat.use_nodes:
        return None
    for n in mat.node_tree.nodes:
        if n.type == "BSDF_PRINCIPLED":
            inp = n.inputs.get("Base Color")
            if inp and inp.is_linked:
                src = inp.links[0].from_node
                if src.type == "TEX_IMAGE" and src.image:
                    return os.path.basename(bpy.path.abspath(src.image.filepath) or src.image.name)
    for n in mat.node_tree.nodes:
        if n.type == "TEX_IMAGE" and n.image and re.search("basecolor|albedo|diffuse", n.image.name, re.I):
            return os.path.basename(bpy.path.abspath(n.image.filepath) or n.image.name)
    return None

materials, mat_index = [], {}
def material_id(mat):
    name = mat.name if mat else "Default"
    if name in mat_index:
        return mat_index[name]
    mat_index[name] = len(materials)
    materials.append({"name": name, "base": tex_of(mat)})
    return mat_index[name]

all_v, all_i, subs, objects = [], [], [], []
vbase = 0
tri_total = 0

for obj in bpy.context.scene.objects:
    if obj.type != "MESH":
        continue
    eo = obj.evaluated_get(dg)
    me = eo.to_mesh()
    if me is None or len(me.polygons) == 0:
        eo.to_mesh_clear(); continue
    me.transform(obj.matrix_world)
    if obj.matrix_world.determinant() < 0:
        me.flip_normals()
    me.calc_loop_triangles()
    nt = len(me.loop_triangles)
    if nt == 0:
        eo.to_mesh_clear(); continue

    tri_loops = np.empty(nt * 3, dtype=np.int32); me.loop_triangles.foreach_get("loops", tri_loops)
    tri_mat = np.empty(nt, dtype=np.int32); me.loop_triangles.foreach_get("material_index", tri_mat)
    loop_vert = np.empty(len(me.loops), dtype=np.int32); me.loops.foreach_get("vertex_index", loop_vert)
    pos = np.empty(len(me.vertices) * 3, dtype=np.float32); me.vertices.foreach_get("co", pos); pos = pos.reshape(-1, 3)
    nrm = np.empty(len(me.loops) * 3, dtype=np.float32)
    me.corner_normals.foreach_get("vector", nrm); nrm = nrm.reshape(-1, 3)
    if me.uv_layers.active:
        uv = np.empty(len(me.loops) * 2, dtype=np.float32); me.uv_layers.active.data.foreach_get("uv", uv); uv = uv.reshape(-1, 2)
    else:
        uv = np.zeros((len(me.loops), 2), dtype=np.float32)

    oid = len(objects)
    objects.append(obj.name)
    for mi in np.unique(tri_mat):
        sel = np.repeat(tri_mat == mi, 3)
        loops = tri_loops[sel]
        # vârfuri unice: (vârf, normală cuantizată, UV cuantizat)
        on = oct_encode(to_y_up(nrm[loops]))
        q_uv = np.round(uv[loops] * 4096).astype(np.int32)
        key = np.concatenate([loop_vert[loops][:, None], on.astype(np.int32), q_uv], axis=1)
        uniq, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        L = loops[first]
        p = to_y_up(pos[loop_vert[L]]).astype(np.float32)
        n = on[first]
        t = uv[L].copy(); t[:, 1] = 1.0 - t[:, 1]
        rec = np.zeros(len(L), dtype=[("p", "<f4", 3), ("n", "<i2", 2), ("t", "<f2", 2)])
        rec["p"], rec["n"], rec["t"] = p, n, t.astype(np.float16)
        idx = (inv.reshape(-1).astype(np.uint32) + vbase)
        mat = obj.material_slots[mi].material if mi < len(obj.material_slots) else None
        subs.append({"start": int(sum(len(x) for x in all_i)), "count": int(len(idx)), "material": material_id(mat), "object": oid,
                     "min": p.min(axis=0).tolist(), "max": p.max(axis=0).tolist()})
        all_v.append(rec); all_i.append(idx)
        vbase += len(L)
        tri_total += len(idx) // 3
    eo.to_mesh_clear()

V = np.concatenate(all_v); I = np.concatenate(all_i)
with open(os.path.join(out, "geometry.bin"), "wb") as f:
    f.write(b"CBG1"); f.write(struct.pack("<III", len(V), len(I), len(subs)))
    f.write(V.tobytes()); f.write(I.tobytes())
    for s in subs:
        f.write(struct.pack("<IIII6f", s["start"], s["count"], s["material"], s["object"], *s["min"], *s["max"]))

def vec(v): return [float(v[0]), float(v[2]), float(-v[1])]

lights, cameras = [], []
for obj in bpy.context.scene.objects:
    mw = obj.matrix_world
    fwd = mw.to_3x3() @ __import__("mathutils").Vector((0, 0, -1))
    if obj.type == "LIGHT":
        L = obj.data
        lights.append({"name": obj.name, "type": L.type, "pos": vec(mw.translation), "dir": vec(fwd), "color": list(L.color),
                       "energy": float(L.energy), "radius": float(getattr(L, "shadow_soft_size", 0.1)),
                       "spot": float(getattr(L, "spot_size", 0)) if L.type == "SPOT" else 0})
    elif obj.type == "CAMERA":
        cameras.append({"name": obj.name, "pos": vec(mw.translation), "dir": vec(fwd), "fov": float(obj.data.angle)})

mn = V["p"].min(axis=0).tolist(); mx = V["p"].max(axis=0).tolist()
scene = {"source": "Amazon Lumberyard Bistro, Open Research Content Archive (ORCA), CC BY 4.0",
         "vertices": int(len(V)), "indices": int(len(I)), "triangles": int(tri_total), "submeshes": len(subs),
         "min": mn, "max": mx, "materials": materials, "objects": objects, "lights": lights, "cameras": cameras}
with open(os.path.join(out, "scene.json"), "w") as f:
    json.dump(scene, f)

print(f"GATA: {len(V)} varfuri, {tri_total} triunghiuri, {len(subs)} sub-mesh-uri, {len(materials)} materiale, {len(lights)} lumini, {len(cameras)} camere")
print("LIMITE", mn, mx)
print("LUMINI", json.dumps(lights[:8]))
print("CAMERE", json.dumps(cameras))
print("MATERIALE fara textura:", [m["name"] for m in materials if not m["base"]][:40])
