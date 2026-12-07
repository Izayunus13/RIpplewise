"""Plip, the Ripplewise AI mascot: a glossy water-droplet character.

Run:   blender -b --factory-startup --python-exit-code 1 -P assets-src/blender/plip.py -- --mood calm [--samples 128] [--no-export]
Fallback still (transparent, no floor): ... -- --mood calm --fallback  -> assets-src/out/fallback/plip-<mood>.png
Sheet: blender -b --factory-startup --python-exit-code 1 -P assets-src/blender/plip.py -- --sheet
Outputs: docs/concept/plip-<mood>.png, docs/concept/plip-moods.png (--sheet), assets-src/out/plip.glb (calm run)

Hierarchy / pivots (for code-driven animation in R3F). L/R are the character's own left/right; it faces -Y
in Blender (= +Z in glTF), so the character's left is +X:
  Plip (root empty) > Body > Eye_L|Eye_R (eye centre) > Pupil_L|R (eye centre, rotate to look), Lid_L|R ("blink"
  shape key), Catch_L|R; Brow_L|R (brow centre); Mouth; Arm_L|R (shoulder); Leg_L|R (hip).
"""
import math
import os
import sys

import bpy
import bmesh
from mathutils import Matrix, Vector

sys.path.append(os.path.dirname(__file__))
import rw_common as rw  # noqa: E402

A = rw.args()
MOOD = A[A.index("--mood") + 1] if "--mood" in A else "calm"
SAMPLES = int(A[A.index("--samples") + 1]) if "--samples" in A else 128
SX = 1.28   # plump, cute body
LIFT = 1.5  # body centre above the water floor

LID = "#22407A"  # neutral navy lid line for every mood (lead review: coloured droopy lids read as sleepy)
MOODS = {
    # body tint + ring glow from design-system/tokens.json color.mood; brow (raise, inner tilt deg), blink,
    # pupil scale, body tilt (x, y, z deg). Celebrating = aqua body with violet accents (rings, sparkles).
    "calm": dict(tint="#5EEAD4", ring="#5EEAD4", brow=(0.0, -4), blink=0.0, pupil=1.0, tilt=(0, 3, -6)),
    "worried": dict(tint="#FBBF24", ring="#FBBF24", brow=(0.05, 28), blink=0.0, pupil=0.95, tilt=(0, -5, 4)),
    "alarmed": dict(tint="#FF7A6B", ring="#FF7A6B", brow=(0.075, 12), blink=0.0, pupil=0.78, tilt=(-5, 0, 0)),
    "celebrating": dict(tint="#5EEAD4", ring="#A78BFA", brow=(0.045, -8), blink=0.0, pupil=1.0, tilt=(0, 7, -4)),
}
SHOULDER = Vector((0.86, -0.3, -0.32))
HIP = Vector((0.3, -0.05, -0.84))
# arm / leg aim directions for the character's left (+X) side; right side mirrors X unless given
ARMS = {
    "rest": ((0.45, -0.1, -1.0), None),
    "calm": ((0.45, -0.15, -1.0), (-1.0, -0.3, 0.6)),          # right arm out and up: waving hello
    "worried": ((-0.5, -0.85, -0.45), None),                    # hands fidget in front of the belly
    "alarmed": ("cheek", None),                                  # hands on cheeks
    "celebrating": ((0.55, -0.15, 0.95), None),                 # both arms up
}
LEGS = {
    "rest": (0.12, -0.05, -1.0), "calm": (0.12, -0.12, -1.0), "worried": (-0.1, -0.15, -1.0),
    "alarmed": (0.04, 0.05, -1.0), "celebrating": (0.45, -0.25, -1.0),
}


# ---------- geometry helpers ----------
def surf(x, z):
    """Front surface point and outward normal of the body at (x, z)."""
    r = rw.droplet_radius(z, SX)
    y = -math.sqrt(max(r * r - x * x, 1e-8))
    d = 1e-3
    dr = (rw.droplet_radius(z + d, SX) - rw.droplet_radius(z - d, SX)) / (2 * d)
    n = Vector((x, y, -r * dr)).normalized()
    return Vector((x, y, z)), n


def facing(n):
    """Rotation whose local -Y points along n with local Z kept up."""
    return n.to_track_quat("-Y", "Z").to_matrix().to_4x4()


def ellipsoid(name, radii, offset=(0, 0, 0), segs=32, rings=16):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    bmesh.ops.scale(bm, vec=Vector(radii), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(offset), verts=bm.verts)
    bm.to_mesh(me)
    bm.free()
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def tube(name, pts, radius, mat):
    """Bevelled poly curve through local (x, z) points in the object's face plane (local y = 0)."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = radius
    cu.bevel_resolution = 4
    cu.use_fill_caps = True
    sp = cu.splines.new("POLY")
    sp.points.add(len(pts) - 1)
    for p, (u, v) in zip(sp.points, pts):
        p.co = (u, 0.0, v, 1.0)
    ob = bpy.data.objects.new(name, cu)
    bpy.context.collection.objects.link(ob)
    cu.materials.append(mat)
    for end in (pts[0], pts[-1]):  # rounded caps
        cap = ellipsoid(name + "_cap", (radius,) * 3, (end[0], 0, end[1]), 16, 8)
        cap.data.materials.append(mat)
        cap.parent = ob
    return ob


def place(ob, parent, matrix):
    ob.parent = parent
    ob.matrix_parent_inverse = Matrix.Identity(4)
    ob.matrix_basis = matrix


def lid_mesh(name, radii, open_deg=38.0, closed_deg=176.0, segs=32, rings=10):
    """Eyelid shell around the eyeball's +Z pole. Basis = open sliver, shape key 'blink' = fully closed."""
    def pts(theta_max):
        out = []
        for i in range(rings + 1):
            th = math.radians(theta_max) * i / rings
            for j in range(segs):
                ph = 2 * math.pi * j / segs
                out.append(Vector((radii[0] * math.sin(th) * math.cos(ph), radii[1] * math.sin(th) * math.sin(ph),
                                   radii[2] * math.cos(th))))
        return out
    verts = pts(open_deg)
    faces = [(i * segs + j, i * segs + (j + 1) % segs, (i + 1) * segs + (j + 1) % segs, (i + 1) * segs + j)
             for i in range(rings) for j in range(segs)]
    me = bpy.data.meshes.new(name)
    me.from_pydata([v[:] for v in verts], [], faces)
    me.validate()
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    ob.shape_key_add(name="Basis")
    sk = ob.shape_key_add(name="blink")
    sk.value = 0.0  # Blender 5.0 creates new keys at value 1.0
    for kv, co in zip(sk.data, pts(closed_deg)):
        kv.co = co
    return ob


def star(name, size, mat):
    """Flat 4-point sparkle facing the camera (-Y)."""
    verts = [(0, 0, 0)]
    for k in range(8):
        a = math.pi / 2 * k / 2
        r = size if k % 2 == 0 else size * 0.22
        verts.append((r * math.cos(a), 0, r * math.sin(a)))
    faces = [(0, 1 + k, 1 + (k + 1) % 8) for k in range(8)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    me.materials.append(mat)
    return ob


# ---------- build ----------
def build(mood):
    cfg = MOODS[mood]
    rw.reset()
    root = bpy.data.objects.new("Plip", None)
    bpy.context.collection.objects.link(root)
    body = rw.make_droplet("Body", sx=SX, subdiv=2, bend=-0.35)
    body.parent = root
    body.data.materials.append(rw.water_material("RW_PlipWater", tint=cfg["tint"], density=0.8, film=340, scatter=0.8, glow=0.8))

    # limbs are solid "jelly" (subsurface) so they read as chunky hands/feet, not refracting glass shapes
    limb_mat = rw.solid_material("RW_PlipLimb", cfg["tint"], rough=0.12, coat=1.0, sss=1.0,
                                 emission=0.15, emission_color=cfg["tint"])
    sclera = rw.solid_material("RW_Sclera", "#FFFFFF", rough=0.35, coat=0.8, emission=0.45)  # stays white beside the glowing body
    pupil_m = rw.solid_material("RW_Pupil", "#0B1530", rough=0.12, coat=1.0)
    ink = rw.solid_material("RW_Ink", "#0B1530", rough=0.3, coat=0.5)
    lid_m = rw.solid_material("RW_Lid", LID, rough=0.2, coat=1.0)
    catch_m = rw.emission_material("RW_Catchlight", "#FFFFFF", 6.0)

    # eyes
    eye_r = (0.19, 0.1, 0.23)
    for side, sx in (("L", 1), ("R", -1)):
        p, n = surf(0.34 * sx, -0.12)
        eye = ellipsoid(f"Eye_{side}", eye_r)
        eye.data.materials.append(sclera)
        place(eye, body, Matrix.Translation(p + n * 0.012) @ facing(n))
        ps = cfg["pupil"]
        pup = ellipsoid(f"Pupil_{side}", (0.128 * ps, 0.05, 0.152 * ps), (0, -0.064, -0.018))
        pup.data.materials.append(pupil_m)
        place(pup, eye, Matrix.Identity(4))
        c1 = ellipsoid(f"Catch_{side}", (0.038, 0.012, 0.038), (-0.045, -0.116, 0.045), 16, 8)
        c2 = ellipsoid(f"Catch_{side}_b", (0.018, 0.01, 0.018), (0.045, -0.112, -0.06), 12, 6)
        for c in (c1, c2):
            c.data.materials.append(catch_m)
            place(c, eye, Matrix.Identity(4))
        lid = lid_mesh(f"Lid_{side}", tuple(r * 1.07 for r in eye_r), open_deg=38 + cfg["blink"] * 138)
        lid.data.materials.append(lid_m)
        place(lid, eye, Matrix.Identity(4))
        # brow: pivot at its centre; positive tilt lifts the inner end (towards the nose)
        raise_, tilt = cfg["brow"]
        bp, bn = surf(0.33 * sx, 0.2 + raise_)
        brow = tube(f"Brow_{side}", [(u, 0.03 * (1 - (u / 0.1) ** 2)) for u in (-0.1, -0.05, 0, 0.05, 0.1)], 0.021, ink)
        place(brow, body, Matrix.Translation(bp + bn * 0.004) @ facing(bn) @ Matrix.Rotation(math.radians(tilt * sx), 4, "Y"))

    build_mouth(mood, body, ink)

    # arms (pivot at shoulder) and legs (pivot at hip)
    for side, sx in (("L", 1), ("R", -1)):
        sh = Vector((SHOULDER.x * sx, SHOULDER.y, SHOULDER.z))
        arm = ellipsoid(f"Arm_{side}", (0.115, 0.115, 0.19), (0, 0, -0.15))
        arm.data.materials.append(limb_mat)
        d = arm_dir(mood, side, sx, sh)
        reach = Matrix.Scale(max(1.0, d.length / 0.34), 4, (0, 0, 1)) if ARMS[mood][0] == "cheek" else Matrix.Identity(4)
        place(arm, body, Matrix.Translation(sh) @ aim(d) @ reach)  # render-only stretch so hands reach the cheeks
        hip = Vector((HIP.x * sx, HIP.y, HIP.z))
        leg = ellipsoid(f"Leg_{side}", (0.11, 0.11, 0.21), (0, 0, -0.2))
        leg.data.materials.append(limb_mat)
        ld = LEGS[mood]
        place(leg, body, Matrix.Translation(hip) @ aim(Vector((ld[0] * sx, ld[1], ld[2]))))
        # render-only: the limb roots sit inside the body; seen through the refracting water they read as blobs,
        # and the arm's mirror image in the glossy body doubled the hand into a "heart"
        for limb in (arm, leg):
            limb.visible_transmission = False
        arm.visible_glossy = False

    if mood == "celebrating":
        for i, (pos, size) in enumerate((((1.3, -0.4, 0.75), 0.15), ((-1.25, -0.3, 0.95), 0.12),
                                         ((0.95, -0.5, 1.45), 0.09), ((-0.75, -0.6, 1.55), 0.1),
                                         ((-1.45, -0.2, 0.1), 0.08), ((1.5, -0.2, 0.05), 0.07))):
            m = rw.emission_material(f"RW_Spark{i}", "#A78BFA" if i % 2 else "#5EEAD4", 2.5)  # low: AgX bleaches strong emission to white
            s = star(f"Sparkle_{i}", size, m)
            s.location = pos
            s.rotation_euler.y = math.radians(12 * i)
            s.parent = root

    root.location.z = LIFT
    root.rotation_euler = [math.radians(a) for a in cfg["tilt"]]
    return root, cfg


def arm_dir(mood, side, sx, shoulder):
    left, right = ARMS[mood]
    if side == "R" and right is not None:
        return Vector(right)
    if left == "cheek":
        cp, cn = surf(0.56 * sx, -0.3)
        return (cp + cn * 0.08) - shoulder
    return Vector((left[0] * sx, left[1], left[2]))


def aim(direction):
    return Vector(direction).normalized().to_track_quat("-Z", "Y").to_matrix().to_4x4()


def build_mouth(mood, body, ink, name="Mouth"):
    mp, mn = surf(0.0, -0.44)
    base = Matrix.Translation(mp + mn * 0.004) @ facing(mn)
    if mood == "calm":
        m = tube(name, [(u, 0.05 * (u / 0.12) ** 2) for u in [i / 12 * 0.24 - 0.12 for i in range(13)]], 0.022, ink)
    elif mood == "worried":
        m = tube(name, [(u, 0.016 * math.sin(u / 0.09 * 2 * math.pi) - 0.01) for u in
                           [i / 16 * 0.18 - 0.09 for i in range(17)]], 0.017, ink)
    elif mood == "alarmed":
        m = ellipsoid(name, (0.055, 0.03, 0.072), (0, -0.005, -0.01))
        m.data.materials.append(ink)
    else:  # celebrating: big open D-shaped smile with a tongue
        w, h = 0.13, 0.11
        me = bpy.data.meshes.new(name)
        bm = bmesh.new()
        # half-ellipse from (w,0) down through (0,-h) to (-w,0); the closing edge is the straight top lip
        vs = [bm.verts.new((w * math.cos(a), 0, -h * math.sin(a))) for a in [i / 16 * math.pi for i in range(17)]]
        bm.faces.new(vs)
        bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.03)
        bm.to_mesh(me)
        bm.free()
        m = bpy.data.objects.new(name, me)
        bpy.context.collection.objects.link(m)
        me.materials.append(ink)
        tongue = ellipsoid(name + "_cap_tongue", (0.06, 0.02, 0.035), (0, -0.03, -0.075))
        tongue.data.materials.append(rw.solid_material("RW_Tongue", "#FB7185", rough=0.3, coat=0.6))
        tongue.parent = m
        base = Matrix.Translation(mp + mn * 0.012 + Vector((0, 0, 0.04))) @ facing(mn)
    place(m, body, base)
    return m


# ---------- scene ----------
def stage(cfg):
    rw.setup_render(1200, 1200, SAMPLES)
    rw.setup_world("studio.exr", hdri_strength=0.5)
    rw.water_floor(glow=cfg["ring"], rings=((1.3, 1.0), (2.0, 0.55), (2.8, 0.28)))
    rw.refraction_dome(cfg["tint"], 0.4, center=(0, 0, LIFT))
    rw.camera((0, -6.4, 2.25), (0, 0, 1.32), lens=55, fstop=2.8, focus=(0, -0.95, LIFT - 0.12))
    rw.area_light("Key", (-1.6, -2.4, 7.2), (0, 0, LIFT), 700, 2.6, "#F1F5FF", transmission=False)
    # fill lights the eyes without a big flat reflection on the glossy body
    rw.area_light("Fill", (1.2, -5.0, 1.6), (0, 0, LIFT), 220, 4.0, "#F1F5FF", shape="RECTANGLE", glossy=False)
    rw.area_light("Rim", (1.6, 3.4, 3.2), (0, 0, LIFT), 420, 1.2, rw.PALETTE["violet"], transmission=False)
    rw.area_light("RimL", (-2.2, 3.0, 3.0), (0, 0, LIFT), 260, 1.0, cfg["tint"], transmission=False)
    rw.bloom(strength=0.3, threshold=0.9)


def stage_fallback(cfg):
    """Transparent still for the no-WebGL / reduced-motion fallback: no floor, and the refraction sees a full,
    even environment plus a tinted backlight, so the whole body reads as tinted water (no hard water line)."""
    rw.setup_render(768, 768, SAMPLES, transparent=True)
    rw.setup_world("studio.exr", hdri_strength=0.5, night_horizon=False)
    rw.refraction_dome(cfg["tint"], 0.45, center=(0, 0, LIFT), reflect=0.55)
    bpy.context.scene.render.use_compositing = False
    cam = rw.camera((0, -5.6, LIFT + 0.2), (0, 0, LIFT - 0.12), lens=55)
    cam.data.dof.use_dof = False
    rw.area_light("Key", (-1.6, -2.4, 7.2), (0, 0, LIFT), 700, 2.6, "#F1F5FF", transmission=False)
    rw.area_light("Fill", (1.2, -5.0, 1.6), (0, 0, LIFT), 220, 4.0, "#F1F5FF", shape="RECTANGLE", glossy=False)
    rw.area_light("Rim", (1.6, 3.4, 3.2), (0, 0, LIFT), 420, 1.2, rw.PALETTE["violet"], transmission=False)
    rw.area_light("RimL", (-2.2, 3.0, 3.0), (0, 0, LIFT), 260, 1.0, cfg["tint"], transmission=False)


def export():
    root = bpy.data.objects["Plip"]
    root.location = (0, 0, 0)
    root.rotation_euler = (0, 0, 0)
    for side, sx in (("L", 1), ("R", -1)):  # rest pose for the shipped asset
        arm = bpy.data.objects[f"Arm_{side}"]
        arm.matrix_basis = Matrix.Translation(Vector((SHOULDER.x * sx, SHOULDER.y, SHOULDER.z))) @ aim(
            Vector((ARMS["rest"][0][0] * sx, ARMS["rest"][0][1], ARMS["rest"][0][2])))
    body = bpy.data.objects["Body"]
    ink = bpy.data.materials["RW_Ink"]
    for mood in ("worried", "alarmed", "celebrating"):
        build_mouth(mood, body, ink, name=f"Mouth_{mood.capitalize()}")
    curves = [o for o in bpy.data.objects if o.type == "CURVE"]
    if curves:
        bpy.ops.object.select_all(action="DESELECT")
        for o in curves:
            o.select_set(True)
        bpy.context.view_layer.objects.active = curves[0]
        bpy.ops.object.convert(target="MESH")
    for o in [o for o in bpy.data.objects if o.name.startswith(("Brow_", "Mouth")) and "_cap" not in o.name]:
        caps = [c for c in o.children if "_cap" in c.name]  # fold caps/tongue into their feature: one node each
        if caps:
            bpy.ops.object.select_all(action="DESELECT")
            for c in caps + [o]:
                c.select_set(True)
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.join()
    parts = [root] + list(root.children_recursive)
    rw.export_glb(os.path.join(rw.ROOT, "assets-src", "out", "plip.glb"), parts)
    print("[rw] nodes:", sorted(o.name for o in parts))


def contact_sheet():
    import numpy as np
    tiles = []
    for mood in ("calm", "worried", "alarmed", "celebrating"):
        im = bpy.data.images.load(os.path.join(rw.ROOT, "docs", "concept", f"plip-{mood}.png"))
        w, h = im.size
        px = np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4)
        tiles.append(px.reshape(h // 2, 2, w // 2, 2, 4).mean(axis=(1, 3)))  # 2x box downsample
    th, tw = tiles[0].shape[:2]
    sheet = np.zeros((th * 2, tw * 2, 4), dtype=np.float32)
    # numpy rows run bottom-up in Blender images: top row = calm, worried
    sheet[th:, :tw], sheet[th:, tw:], sheet[:th, :tw], sheet[:th, tw:] = tiles
    out = bpy.data.images.new("sheet", tw * 2, th * 2, alpha=True)
    out.pixels[:] = sheet.ravel()
    out.filepath_raw = os.path.join(rw.ROOT, "docs", "concept", "plip-moods.png")
    out.file_format = "PNG"
    out.save()
    print("[rw] wrote docs/concept/plip-moods.png")


if "--sheet" in A:
    contact_sheet()
else:
    assert MOOD in MOODS, f"unknown mood {MOOD}"
    _, cfg = build(MOOD)
    if "--fallback" in A:
        stage_fallback(cfg)
        rw.render(os.path.join(rw.ROOT, "assets-src", "out", "fallback", f"plip-{MOOD}.png"))
    else:
        stage(cfg)
        rw.render(os.path.join(rw.ROOT, "docs", "concept", f"plip-{MOOD}.png"))
    if MOOD == "calm" and "--no-export" not in A and "--fallback" not in A:
        export()
print("[rw] RESULT plip ok")
