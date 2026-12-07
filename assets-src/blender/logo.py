"""RW monogram in 3D: the owner's reference mark (2026-12-08) extruded, bevelled and lit, with a soft shadow.

Run:  "C:/Program Files/Blender Foundation/blender.exe" -b --factory-startup --python-exit-code 1 \
        -P assets-src/blender/logo.py -- [--samples 256]
Out:  assets-src/out/logo/rw-3d.png (transparent; mark + shadow), then `node assets-src/scripts/rw-icons.mjs`.
The letter shapes are brand/logo/ripplewise-mark-mono.svg (reference pixel units, viewBox 17 59 284 132).
"""
import math
import os
import sys

import bmesh
import bpy

sys.path.insert(0, os.path.dirname(__file__))
import rw_common as rw  # noqa: E402

A = rw.args()
SAMPLES = int(A[A.index("--samples") + 1]) if "--samples" in A else 256
OUT = os.path.join(rw.ROOT, "assets-src", "out", "logo", "rw-3d.png")

S = 0.02  # scene units per reference pixel
CX, CY = 159.0, 125.0  # centre of the mark's box (x 17..301, y 59..191)
DEPTH = 0.36  # extrusion, about 0.7 x the stroke width
GAP = 0.1  # mark floats this far in front of the shadow wall


def arc(cx, cy, r, a0, a1, n=40):
    """Points on a circle in image coordinates (y down), a0 -> a1 degrees, both ends included."""
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n)))
            for i in range(n + 1)]


# Same shapes as ripplewise-mark-mono.svg; they overlap and are unioned below.
POLYS = [
    [(51, 59), (76, 59), (110, 113), (85, 113)],  # R: upper-left diagonal
    [(76, 59), *arc(120, 102, 43, -90, 90), *arc(120, 102, 21, 90, -90), (76, 81)],  # R: top bar + bowl
    [(60, 123), (120, 123), (120, 145), (72, 145), (43, 191), (17, 191)],  # R: middle bar + left leg
    [(105, 145), (130, 145), (159, 191), (134, 191)],  # R: leg (first stroke of the W)
    [(217, 59), (242, 59), (158, 191), (133, 191)],  # W: first long stroke
    [(197, 157), (219, 191), (192, 191), (184, 178)],  # W: short middle stroke
    [(276, 59), (301, 59), (219, 191), (192, 191)],  # W: last long stroke
]


def prism(name, pts):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    verts = [bm.verts.new(((x - CX) * S, 0.0, -(y - CY) * S)) for x, y in pts]
    face = bm.faces.new(verts)
    ext = bmesh.ops.extrude_face_region(bm, geom=[face])
    for v in [e for e in ext["geom"] if isinstance(e, bmesh.types.BMVert)]:
        v.co.y += DEPTH
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def build_mark():
    parts = [prism(f"RW{i}", p) for i, p in enumerate(POLYS)]
    base, rest = parts[0], parts[1:]
    others = bpy.data.collections.new("RW_operands")
    bpy.context.scene.collection.children.link(others)
    for ob in rest:
        bpy.context.collection.objects.unlink(ob)
        others.objects.link(ob)
    mod = base.modifiers.new("Union", "BOOLEAN")
    mod.operation = "UNION"
    mod.operand_type = "COLLECTION"
    mod.collection = others
    mod.solver = "EXACT"
    bpy.context.view_layer.objects.active = base
    bpy.ops.object.modifier_apply(modifier=mod.name)
    for ob in rest:
        bpy.data.objects.remove(ob)
    bpy.data.collections.remove(others)

    # merge the coplanar pieces the union leaves, so the bevel runs cleanly along each outline
    bm = bmesh.new()
    bm.from_mesh(base.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1), verts=bm.verts, edges=bm.edges)
    bm.to_mesh(base.data)
    bm.free()

    bev = base.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.07
    bev.segments = 8
    bev.limit_method = "ANGLE"
    bev.angle_limit = math.radians(40)
    bev.harden_normals = True
    base.name = "RW_Mark"
    base.data.materials.append(mark_material())
    return base


def mark_material():
    """Glossy blue in the §19 palette: light blue top-left -> brand blue -> indigo bottom-right, under a clear coat."""
    m = bpy.data.materials.new("RW_Blue")
    nt = m.node_tree
    nt.nodes.clear()
    n = nt.nodes.new
    out = n("ShaderNodeOutputMaterial")
    bsdf = n("ShaderNodeBsdfPrincipled")
    tc = n("ShaderNodeTexCoord")
    sep = n("ShaderNodeSeparateXYZ")
    grad = n("ShaderNodeMath")  # diagonal: x - z, so top-left is light and bottom-right is deep
    grad.operation = "SUBTRACT"
    rng = n("ShaderNodeMapRange")
    rng.inputs["From Min"].default_value = -3.6
    rng.inputs["From Max"].default_value = 3.6
    ramp = n("ShaderNodeValToRGB")
    els = ramp.color_ramp.elements
    els[0].position, els[0].color = 0.0, rw.lin("#5B9BFF")
    els[1].position, els[1].color = 1.0, rw.lin("#312E81")
    mid = els.new(0.5)
    mid.color = rw.lin("#2563EB")
    nt.links.new(tc.outputs["Object"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["X"], grad.inputs[0])
    nt.links.new(sep.outputs["Z"], grad.inputs[1])
    nt.links.new(grad.outputs["Value"], rng.inputs["Value"])
    nt.links.new(rng.outputs["Result"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.3
    bsdf.inputs["Metallic"].default_value = 0.15
    bsdf.inputs["Coat Weight"].default_value = 1.0
    bsdf.inputs["Coat Roughness"].default_value = 0.04
    bsdf.inputs["Specular IOR Level"].default_value = 0.6
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m


def shadow_wall():
    bpy.ops.mesh.primitive_plane_add(size=40, location=(0, DEPTH + GAP, 0), rotation=(math.radians(90), 0, 0))
    wall = bpy.context.active_object
    wall.name = "ShadowWall"
    wall.is_shadow_catcher = True
    return wall


def main():
    rw.reset()
    rw.setup_render(2400, 1200, SAMPLES, transparent=True)
    rw.setup_world(hdri="studio.exr", hdri_strength=0.55)
    build_mark()
    shadow_wall()
    # key from upper-left front: the shadow falls down-right on the wall, so the mark reads as raised
    rw.area_light("Key", (-5.0, -7.5, 6.0), (0, 0, 0), 1100, 7.0)
    # only the key casts a shadow: one direction, like a single light in a room
    for light in (
        rw.area_light("Fill", (7.0, -8.0, -1.0), (0, 0, 0), 320, 6.0, color="#DCE8FF"),
        rw.area_light("Rim", (3.0, -2.0, 7.0), (0, 0, 0), 380, 3.0, color="#C7D2FE"),
        rw.area_light("Strip", (-1.0, -6.0, 9.0), (0, 0, 0), 380, 1.2, shape="RECTANGLE"),
    ):
        light.data.use_shadow = False
    # a little from the upper left, so the bevelled sides show and the mark reads as a solid object
    rw.camera((-4.2, -29.0, 3.8), (0.2, 0, -0.2), lens=135)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.context.scene.render.filepath = OUT
    bpy.ops.render.render(write_still=True)
    print(f"[rw] wrote {OUT}")


main()
