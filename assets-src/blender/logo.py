"""Ripplewise 3D logo: glossy water droplet with an "R" drawn in glowing ripple tubes.

Run: blender -b --factory-startup --python-exit-code 1 -P assets-src/blender/logo.py [-- --samples 128 --skip-render]
Outputs: docs/concept/logo-hero.png, docs/concept/logo-transparent.png, assets-src/out/logo.glb
Header loop: ... logo.py -- --loop 96 --samples 64  ->  assets-src/out/logo-loop/f_000.png … (then brand-logo-loop.mjs)
"""
import math
import os
import sys

import bpy

sys.path.append(os.path.dirname(__file__))
import rw_common as rw  # noqa: E402

A = rw.args()
SAMPLES = int(A[A.index("--samples") + 1]) if "--samples" in A else 128
SKIP_RENDER = "--skip-render" in A
LOOP = int(A[A.index("--loop") + 1]) if "--loop" in A else 0  # frames at 24 fps; 0 = the stills + GLB

SX = 0.95          # droplet width factor, matched to brand/logo/ripplewise-mark.svg
LIFT = 1.25        # droplet centre height above the water plane

# The R in the SVG's 64x64 space (same geometry as ripplewise-mark.svg).
def svg_arc(cx, cy, r, a0, a1, n=18):
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)),
             cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]

STEM_BOWL = [(25, 52), (25, 29), (31, 29)] + svg_arc(31, 35, 6, -90, 90)[1:] + [(25, 41)]
LEG = [(30, 41), (38, 52)]
ECHO = svg_arc(31, 35, 11, -50, 50, 14)
STROKES = [(STEM_BOWL, 2.25, 4.0), (LEG, 2.25, 4.0), (ECHO, 1.3, 2.2)]  # (points, svg half-width, emission)
CAPS = [(25, 52), (25, 29), (38, 52), ECHO[0], ECHO[-1]]


def svg_to_local(x, y):
    """SVG space (droplet tip y=3, bottom y=61, centre x=32) -> droplet local x, z."""
    return (x - 32) / 29.0, 1 - (y - 3) / 29.0


def on_front(x, z, depth):
    """Point on the droplet's camera-facing surface (camera looks +Y), pushed `depth` inside."""
    r = rw.droplet_radius(z, SX)
    y = -math.sqrt(max(r * r - x * x, 0.0))
    return (x, y + depth, z)


def ripple_tube(name, pts, radius, emission, mat):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = radius
    cu.bevel_resolution = 4
    cu.use_fill_caps = True
    sp = cu.splines.new("POLY")
    dense = []
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):  # resample so the tube hugs the curved surface
        steps = max(1, int(math.hypot(x1 - x0, y1 - y0) / 1.0))
        dense += [(x0 + (x1 - x0) * k / steps, y0 + (y1 - y0) * k / steps) for k in range(steps)]
    dense.append(pts[-1])
    sp.points.add(len(dense) - 1)
    for p, (sx_, sy_) in zip(sp.points, dense):
        x, z = svg_to_local(sx_, sy_)
        p.co = (*on_front(x, z, radius * 1.15), 1.0)
    ob = bpy.data.objects.new(name, cu)
    bpy.context.collection.objects.link(ob)
    cu.materials.append(mat)
    return ob


def build():
    rw.reset()
    drop = rw.make_droplet("Logo_Drop", sx=SX, subdiv=2)
    drop.data.materials.append(rw.water_material("RW_LogoWater", tint="#2DD4BF", density=0.6, film=300, scatter=0.7, glow=0.9))
    # navy R on aqua water, matching brand/logo/ripplewise-mark.svg (a glowing aqua R vanished into the aqua body)
    glow = rw.solid_material("RW_RInk", "#0B1530", rough=0.12, coat=1.0)
    glow_soft = rw.solid_material("RW_RInkEcho", "#1E3A6E", rough=0.12, coat=1.0)
    parts = []
    for i, (pts, hw, _em) in enumerate(STROKES):
        parts.append(ripple_tube(f"Logo_R_{i}", pts, hw / 29.0, _em, glow if i < 2 else glow_soft))
    for i, (cx, cy) in enumerate(CAPS):
        hw = 1.3 if (cx, cy) in (ECHO[0], ECHO[-1]) else 2.25
        rad = hw / 29.0
        x, z = svg_to_local(cx, cy)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=rad, segments=24, ring_count=12, location=on_front(x, z, rad * 1.15))
        cap = bpy.context.active_object
        cap.name = f"Logo_R_cap{i}"
        cap.data.polygons.foreach_set("use_smooth", [True] * len(cap.data.polygons))
        cap.data.materials.append(glow_soft if hw < 2 else glow)
        parts.append(cap)
    root = bpy.data.objects.new("Logo", None)
    bpy.context.collection.objects.link(root)
    for o in [drop] + parts:
        o.parent = root
    return root, drop, parts


def render_hero():
    rw.setup_render(1600, 1000, SAMPLES)
    rw.setup_world("studio.exr", hdri_strength=0.55)
    root = bpy.data.objects["Logo"]
    root.location.z = LIFT
    root.rotation_euler.z = math.radians(-8)
    rw.water_floor()
    rw.refraction_dome("#2DD4BF", 0.9, center=(0, 0, LIFT))  # every refracted ray hits geometry: no black top
    rw.camera((0, -7.2, 1.85), (0, 0, 1.08), lens=50, fstop=2.8, focus=(0, -0.6, LIFT))
    # high key keeps its highlight above the R; no fill light: on pure glass it only adds a stray reflection dot
    rw.area_light("Key", (-2.0, -2.8, 6.6), (0, 0, LIFT), 520, 2.2, "#F1F5FF")
    rw.area_light("Rim", (1.4, 3.2, 2.6), (0, 0, LIFT), 380, 2.2, rw.PALETTE["violet"])
    rw.bloom(strength=0.35, threshold=0.85)
    rw.render(os.path.join(rw.ROOT, "docs", "concept", "logo-hero.png"))


def render_transparent():
    sc = bpy.context.scene
    for name in ("WaterFloor",):
        bpy.data.objects.remove(bpy.data.objects[name])
    rw.setup_render(1024, 1024, SAMPLES, transparent=True)
    sc.cycles.film_transparent_glass = True  # page background shows through the water, like a real drop
    sc.cycles.film_transparent_roughness = 0.1
    root = bpy.data.objects["Logo"]
    root.location.z = 0
    root.rotation_euler.z = 0
    bpy.data.objects["RefractionDome"].location = (0, 0, 0)
    cam = sc.camera
    cam.location = (0, -6.6, 0.0)
    rw.look_at(cam, (0, 0, -0.02))
    cam.data.dof.use_dof = False
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 2.25
    for name, loc in (("Key", (-2.0, -2.8, 5.4)), ("Rim", (1.4, 3.2, 1.2))):
        ob = bpy.data.objects[name]
        ob.location = loc
        rw.look_at(ob, (0, 0, 0))
    sc.render.use_compositing = False
    rw.render(os.path.join(rw.ROOT, "docs", "concept", "logo-transparent.png"))


def export():
    root = bpy.data.objects["Logo"]
    root.location = (0, 0, 0)
    root.rotation_euler = (0, 0, 0)
    tubes = [o for o in root.children if o.type == "CURVE"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in tubes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = tubes[0]
    bpy.ops.object.convert(target="MESH")
    rs = [o for o in root.children if o.name.startswith("Logo_R")]
    bpy.ops.object.select_all(action="DESELECT")
    for o in rs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = rs[0]
    bpy.ops.object.join()
    bpy.context.active_object.name = "Logo_R"
    rw.export_glb(os.path.join(rw.ROOT, "assets-src", "out", "logo.glb"),
                  [root, bpy.data.objects["Logo_Drop"], bpy.data.objects["Logo_R"]])


def render_loop(frames):
    """Seamless idle loop for the header logo: a slow sway that turns the R through the water's refraction, a soft
    bob with squash and stretch, and a key light drifting so the glints travel. Every motion completes a whole number
    of cycles over the loop, so the last frame flows into the first (the page plays it forever, unchanged)."""
    sc = bpy.context.scene
    rw.setup_render(288, 288, SAMPLES, transparent=True)
    sc.render.use_compositing = False
    sc.cycles.film_transparent_glass = True  # the page shows through the water, like a real drop
    sc.cycles.film_transparent_roughness = 0.1
    # full studio sky (no night horizon): grazing reflections at the rim would otherwise see near-black navy
    rw.setup_world("studio.exr", hdri_strength=0.7, night_horizon=False)
    rw.refraction_dome("#2DD4BF", 0.9, reflect=0.3)
    cam = rw.camera((0, -6.6, 0.0), (0, 0, -0.02))
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 2.6  # a little room for the bob and squash; the PNGs are cropped to the union later
    key = rw.area_light("Key", (-2.0, -2.8, 5.4), (0, 0, 0), 520, 2.2, "#F1F5FF")
    rw.area_light("Rim", (1.4, 3.2, 1.2), (0, 0, 0), 380, 2.2, rw.PALETTE["violet"])
    root = bpy.data.objects["Logo"]
    key_base = key.location.copy()
    out = os.path.join(rw.ROOT, "assets-src", "out", "logo-loop")
    for f in range(frames):
        ph = 2 * math.pi * f / frames
        root.rotation_euler = (math.radians(3.5) * math.sin(2 * ph + 0.6), 0, math.radians(20) * math.sin(ph))
        root.location.z = 0.045 * math.sin(2 * ph)
        s = 0.018 * math.cos(2 * ph)  # stretch while rising fastest, squash at the turn
        root.scale = (1 - s / 2, 1 - s / 2, 1 + s)
        a = math.radians(28) * math.sin(ph + 1.1)
        key.location = (key_base.x * math.cos(a) - key_base.y * math.sin(a), key_base.x * math.sin(a) + key_base.y * math.cos(a), key_base.z)
        rw.look_at(key, (0, 0, 0))
        rw.render(os.path.join(out, f"f_{f:03d}.png"))


build()
if LOOP:
    render_loop(LOOP)
else:
    if not SKIP_RENDER:
        render_hero()
        render_transparent()
    export()
print("[rw] RESULT logo ok")
