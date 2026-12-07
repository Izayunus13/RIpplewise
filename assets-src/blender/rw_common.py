"""Shared helpers for the Ripplewise Blender scripts (Blender 5.0, run headless).

Scene units: 1 unit ~ 1 dm. Z is up, camera looks along +Y.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
HDRI_DIR = os.path.join(os.path.dirname(bpy.app.binary_path), f"{bpy.app.version[0]}.{bpy.app.version[1]}",
                        "datafiles", "studiolights", "world")

PALETTE = {
    "aqua": "#5EEAD4", "teal": "#2DD4BF", "violet": "#A78BFA", "amber": "#FBBF24",
    "coral": "#FB7185", "navy0": "#060B1A", "navy1": "#0B1530", "navy2": "#0E1F3D",
}


def args():
    return sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def lin(hex_str, a=1.0):
    """sRGB hex -> linear RGBA (Blender shader colors are scene-linear)."""
    h = hex_str.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, a)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def setup_render(res_x, res_y, samples=128, transparent=False):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    device = "CPU"
    for kind in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = kind
        except TypeError:
            continue
        prefs.get_devices()
        devs = [d for d in prefs.devices if d.type == kind]
        if devs:
            for d in prefs.devices:
                d.use = d.type == kind
            device = kind
            break
    sc.cycles.device = "GPU" if device != "CPU" else "CPU"
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.cycles.denoiser = "OPENIMAGEDENOISE"
    sc.cycles.max_bounces = 24
    sc.cycles.transmission_bounces = 16
    sc.cycles.glossy_bounces = 8
    sc.cycles.transparent_max_bounces = 16
    sc.cycles.volume_bounces = 2
    sc.cycles.caustics_reflective = False
    sc.cycles.caustics_refractive = False
    sc.cycles.seed = 7
    sc.render.resolution_x, sc.render.resolution_y = res_x, res_y
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = transparent
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA" if transparent else "RGB"
    sc.view_settings.view_transform = "AgX"
    try:
        sc.view_settings.look = "AgX - Medium High Contrast"
    except TypeError:
        pass
    print(f"[rw] render device: {device}")
    return device


def setup_world(hdri="studio.exr", hdri_strength=0.7, bg_top="#0E1F3D", bg_bottom="#060B1A", hdri_rot=0.0,
                night_horizon=True, env_color=None):
    """Camera sees a navy gradient; every other ray (reflections, refraction, light) sees the HDRI."""
    w = bpy.data.worlds.new("RW_World")
    bpy.context.scene.world = w
    nt = w.node_tree
    nt.nodes.clear()
    n = nt.nodes.new
    out = n("ShaderNodeOutputWorld")
    mix = n("ShaderNodeMixShader")
    lp = n("ShaderNodeLightPath")
    # HDRI branch
    env = n("ShaderNodeTexEnvironment")
    env.image = bpy.data.images.load(os.path.join(HDRI_DIR, hdri), check_existing=True)
    mapping = n("ShaderNodeMapping")
    mapping.inputs["Rotation"].default_value[2] = hdri_rot
    tc = n("ShaderNodeTexCoord")
    nt.links.new(tc.outputs["Generated"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], env.inputs["Vector"])
    bg_hdri = n("ShaderNodeBackground")
    bg_hdri.inputs["Strength"].default_value = hdri_strength
    dirz = n("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Generated"], dirz.inputs["Vector"])
    horizon = n("ShaderNodeMapRange")
    horizon.interpolation_type = "SMOOTHSTEP"
    horizon.inputs["From Min"].default_value = 0.02 if night_horizon else -2.0
    horizon.inputs["From Max"].default_value = 0.45 if night_horizon else -1.0
    nt.links.new(dirz.outputs["Z"], horizon.inputs["Value"])
    night = n("ShaderNodeMix")
    night.data_type = "RGBA"
    night.inputs["A"].default_value = lin(bg_bottom)
    nt.links.new(horizon.outputs["Result"], night.inputs["Factor"])
    nt.links.new(env.outputs["Color"], night.inputs["B"])
    nt.links.new(night.outputs["Result"], bg_hdri.inputs["Color"])
    if env_color:  # even environment for refraction (lights cannot reach volumes inside glass without caustics)
        bg_hdri.inputs["Color"].default_value = lin(env_color)
        for link in list(bg_hdri.inputs["Color"].links):
            nt.links.remove(link)
    # camera gradient branch (screen-space vertical gradient)
    sep = n("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Window"], sep.inputs["Vector"])
    ramp = n("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = lin(bg_bottom)
    ramp.color_ramp.elements[1].color = lin(bg_top)
    nt.links.new(sep.outputs["Y"], ramp.inputs["Fac"])
    bg_cam = n("ShaderNodeBackground")
    bg_cam.inputs["Strength"].default_value = 1.0
    nt.links.new(ramp.outputs["Color"], bg_cam.inputs["Color"])
    nt.links.new(lp.outputs["Is Camera Ray"], mix.inputs["Fac"])
    nt.links.new(bg_hdri.outputs["Background"], mix.inputs[1])
    nt.links.new(bg_cam.outputs["Background"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    return w


def droplet_radius(z, sx=1.0, m=1.0):
    """Teardrop profile: tip at z=1, round bottom at z=-1. Returns radius at height z."""
    z = max(-1.0, min(1.0, z))
    t = math.acos(z)
    return sx * math.sin(t) * math.sin(t / 2) ** m


def make_droplet(name, sx=1.15, m=1.0, rings=48, segs=64, subdiv=2, bend=0.0):
    """Lathe the teardrop profile into a closed, smooth, manifold mesh centred on the origin."""
    verts = [(bend * 0.55 ** 2, 0.0, 1.0)]
    for i in range(1, rings):
        u = i / rings
        t = math.pi * (u ** 1.15)  # denser near the tip so the point stays clean
        r = sx * math.sin(t) * math.sin(t / 2) ** m
        z = math.cos(t)
        dx = bend * max(0.0, z - 0.45) ** 2  # optional playful curl of the tip
        for j in range(segs):
            a = 2 * math.pi * j / segs
            verts.append((r * math.cos(a) + dx, r * math.sin(a), z))
    verts.append((0.0, 0.0, -1.0))
    faces = []
    for j in range(segs):
        faces.append((0, 1 + (j + 1) % segs, 1 + j))
    for i in range(rings - 2):
        a0 = 1 + i * segs
        a1 = a0 + segs
        for j in range(segs):
            jn = (j + 1) % segs
            faces.append((a0 + j, a0 + jn, a1 + jn, a1 + j))
    last = 1 + (rings - 2) * segs
    bot = len(verts) - 1
    for j in range(segs):
        faces.append((last + j, last + (j + 1) % segs, bot))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.validate()
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    if subdiv:
        mod = ob.modifiers.new("Subdiv", "SUBSURF")
        mod.levels = min(subdiv, 1)  # viewport level = what export_apply bakes into the GLB
        mod.render_levels = subdiv
    return ob


def water_material(name, tint="#5EEAD4", density=0.55, film=320.0, emission=0.0, base="#E6FFFB", scatter=0.25,
                   glow=0.0):
    """Glossy water: full transmission, IOR 1.33, clearcoat, thin-film sheen, tinted absorbing volume."""
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    p = nt.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = lin(base)
    p.inputs["Roughness"].default_value = 0.03
    p.inputs["IOR"].default_value = 1.33
    p.inputs["Transmission Weight"].default_value = 1.0
    p.inputs["Coat Weight"].default_value = 1.0
    p.inputs["Coat Roughness"].default_value = 0.02
    p.inputs["Coat IOR"].default_value = 1.4
    p.inputs["Thin Film Thickness"].default_value = film
    p.inputs["Thin Film IOR"].default_value = 1.38
    if emission:
        p.inputs["Emission Color"].default_value = lin(tint)
        p.inputs["Emission Strength"].default_value = emission
    vol = nt.nodes.new("ShaderNodeVolumeAbsorption")
    vol.inputs["Color"].default_value = lin(tint)
    vol.inputs["Density"].default_value = density
    sca = nt.nodes.new("ShaderNodeVolumeScatter")
    sca.inputs["Color"].default_value = lin(tint)
    sca.inputs["Density"].default_value = scatter
    add = nt.nodes.new("ShaderNodeAddShader")
    nt.links.new(vol.outputs["Volume"], add.inputs[0])
    nt.links.new(sca.outputs["Volume"], add.inputs[1])
    vol_out = add.outputs["Shader"]
    if glow:  # faint inner glow so the water keeps its mood colour on a dark page
        em = nt.nodes.new("ShaderNodeEmission")
        em.inputs["Color"].default_value = lin(tint)
        em.inputs["Strength"].default_value = glow
        add2 = nt.nodes.new("ShaderNodeAddShader")
        nt.links.new(vol_out, add2.inputs[0])
        nt.links.new(em.outputs["Emission"], add2.inputs[1])
        vol_out = add2.outputs["Shader"]
    nt.links.new(vol_out, nt.nodes["Material Output"].inputs["Volume"])
    return mat


def solid_material(name, color, rough=0.25, coat=0.6, emission=0.0, emission_color=None, sss=0.0):
    mat = bpy.data.materials.new(name)
    p = mat.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = lin(color)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Coat Weight"].default_value = coat
    p.inputs["Coat Roughness"].default_value = 0.05
    if sss:
        p.inputs["Subsurface Weight"].default_value = sss
    if emission:
        p.inputs["Emission Color"].default_value = lin(emission_color or color)
        p.inputs["Emission Strength"].default_value = emission
    return mat


def emission_material(name, color, strength):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    nt.nodes.remove(nt.nodes["Principled BSDF"])
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = lin(color)
    em.inputs["Strength"].default_value = strength
    nt.links.new(em.outputs["Emission"], nt.nodes["Material Output"].inputs["Surface"])
    return mat


def water_floor(rings=((1.15, 1.0), (1.75, 0.55), (2.45, 0.28)), ring_width=0.028, glow="#5EEAD4",
                glow_strength=0.9, center=(0.0, 0.0), size=60.0, fade=(4.0, 11.0)):
    """Dark night-water plane with soft glowing ripple rings and matching bump undulation."""
    bpy.ops.mesh.primitive_plane_add(size=size, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.name = "WaterFloor"
    mat = bpy.data.materials.new("RW_WaterFloor")
    nt = mat.node_tree
    p = nt.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = lin("#050A18")
    p.inputs["Roughness"].default_value = 0.12
    p.inputs["Specular IOR Level"].default_value = 0.55
    p.inputs["Emission Color"].default_value = lin(glow)
    n = nt.nodes.new
    L = nt.links.new
    tc = n("ShaderNodeTexCoord")
    off = n("ShaderNodeVectorMath")
    off.operation = "SUBTRACT"
    off.inputs[1].default_value = (center[0], center[1], 0)
    L(tc.outputs["Object"], off.inputs[0])
    rad = n("ShaderNodeVectorMath")
    rad.operation = "LENGTH"
    L(off.outputs["Vector"], rad.inputs[0])
    r = rad.outputs["Value"]

    def math_node(op, a, b=None):
        m = n("ShaderNodeMath")
        m.operation = op
        for k, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                m.inputs[k].default_value = v
            else:
                L(v, m.inputs[k])
        return m.outputs["Value"]

    glow_sum = None
    for radius, weight in rings:
        d = math_node("DIVIDE", math_node("SUBTRACT", r, radius), ring_width)
        g = math_node("MULTIPLY", math_node("EXPONENT", math_node("MULTIPLY", math_node("POWER", d, 2.0), -1.0)), weight)
        glow_sum = g if glow_sum is None else math_node("ADD", glow_sum, g)
    L(math_node("MULTIPLY", glow_sum, glow_strength), p.inputs["Emission Strength"])
    # damped radial ripple for the bump: sin(r*f) * exp(-r*k)
    wave = math_node("MULTIPLY", math_node("SINE", math_node("MULTIPLY", r, 9.0)),
                     math_node("EXPONENT", math_node("MULTIPLY", r, -0.55)))
    bump = n("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.35
    bump.inputs["Distance"].default_value = 0.02
    L(wave, bump.inputs["Height"])
    L(bump.outputs["Normal"], p.inputs["Normal"])
    fader = n("ShaderNodeMapRange")
    fader.interpolation_type = "SMOOTHSTEP"
    fader.inputs["From Min"].default_value, fader.inputs["From Max"].default_value = fade
    L(r, fader.inputs["Value"])
    mix = n("ShaderNodeMixShader")
    L(fader.outputs["Result"], mix.inputs["Fac"])
    L(p.outputs["BSDF"], mix.inputs[1])
    L(n("ShaderNodeBsdfTransparent").outputs["BSDF"], mix.inputs[2])
    L(mix.outputs["Shader"], nt.nodes["Material Output"].inputs["Surface"])
    ob.data.materials.append(mat)
    return ob


def refraction_dome(color, strength, center=(0.0, 0.0, 0.0), radius=30.0, reflect=0.0):
    """Big sphere seen only by refraction rays. Blender 5.0 Cycles drops a glass object's volume contribution
    when the refracted ray escapes to the world (camera-invisible here), which left the upper half of the droplet black with a hard
    "water level" where refraction reached the floor. With this dome every refracted ray hits geometry.
    `reflect` (0..1) also tints plain outer reflections; keep 0 when a floor should keep reflecting the world."""
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, segments=32, ring_count=16, location=center)
    dome = bpy.context.active_object
    dome.name = "RefractionDome"
    mat = emission_material("RW_RefractionDome", color, strength)
    nt = mat.node_tree
    # only rays that already went through glass see the dome; plain reflections pass through to the world
    lp = nt.nodes.new("ShaderNodeLightPath")
    gate = nt.nodes.new("ShaderNodeMath")
    gate.operation = "GREATER_THAN"
    gate.inputs[1].default_value = 0.5
    nt.links.new(lp.outputs["Transmission Depth"], gate.inputs[0])
    blend = nt.nodes.new("ShaderNodeMath")  # fac = gate * (1 - reflect) + reflect
    blend.operation = "MULTIPLY_ADD"
    blend.inputs[1].default_value = 1.0 - reflect
    blend.inputs[2].default_value = reflect
    nt.links.new(gate.outputs["Value"], blend.inputs[0])
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(blend.outputs["Value"], mix.inputs["Fac"])
    nt.links.new(nt.nodes.new("ShaderNodeBsdfTransparent").outputs["BSDF"], mix.inputs[1])
    nt.links.new(nt.nodes["Emission"].outputs["Emission"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], nt.nodes["Material Output"].inputs["Surface"])
    dome.data.materials.append(mat)
    # glossy stays visible: rays that bounce inside the drop (total internal reflection) are glossy rays too
    for ray in ("camera", "diffuse", "volume_scatter", "shadow"):
        setattr(dome, "visible_" + ray, False)
    return dome


def area_light(name, loc, target, power, size, color="#FFFFFF", shape="DISK", glossy=True, transmission=True):
    ld = bpy.data.lights.new(name, "AREA")
    ld.energy = power
    ld.shape = shape
    ld.size = size
    ld.color = lin(color)[:3]
    ob = bpy.data.objects.new(name, ld)
    bpy.context.collection.objects.link(ob)
    ob.location = loc
    ob.visible_glossy = glossy
    ob.visible_transmission = transmission
    look_at(ob, target)
    return ob


def look_at(ob, target):
    d = Vector(target) - Vector(ob.location)
    ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


def camera(loc, target, lens=50, fstop=None, focus=None):
    cd = bpy.data.cameras.new("Camera")
    cd.lens = lens
    ob = bpy.data.objects.new("Camera", cd)
    bpy.context.collection.objects.link(ob)
    ob.location = loc
    look_at(ob, target)
    bpy.context.scene.camera = ob
    if fstop:
        cd.dof.use_dof = True
        cd.dof.aperture_fstop = fstop
        cd.dof.focus_distance = (Vector(focus or target) - Vector(loc)).length
    return ob


def bloom(strength=0.35, threshold=0.9, size=0.6):
    """Soft bloom on emissive accents through the 5.0 node-group compositor."""
    sc = bpy.context.scene
    tree = bpy.data.node_groups.new("RW_Comp", "CompositorNodeTree")
    sc.compositing_node_group = tree
    rl = tree.nodes.new("CompositorNodeRLayers")
    out = tree.nodes.new("NodeGroupOutput")
    tree.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    gl = tree.nodes.new("CompositorNodeGlare")
    for key, val in (("Type", "Bloom"), ("Quality", "High"), ("Threshold", threshold),
                     ("Strength", strength), ("Size", size)):
        try:
            gl.inputs[key].default_value = val
        except (KeyError, TypeError):
            print(f"[rw] glare input {key} not set")
    tree.links.new(rl.outputs["Image"], gl.inputs["Image"])
    tree.links.new(gl.outputs["Image"], out.inputs["Image"])


def render(path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    sc = bpy.context.scene
    sc.render.filepath = path
    import time
    t0 = time.time()
    bpy.ops.render.render(write_still=True)
    print(f"[rw] rendered {os.path.relpath(path, ROOT)} in {time.time() - t0:.1f}s")


def export_glb(path, objects):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    kw = dict(filepath=path, export_format="GLB", use_selection=True, export_apply=True,
              export_yup=True, export_morph=True, export_materials="EXPORT", export_cameras=False,
              export_lights=False)
    try:
        bpy.ops.export_scene.gltf(**kw, export_draco_mesh_compression_enable=True,
                                  export_draco_mesh_compression_level=6)
        draco = True
    except Exception as e:  # Draco lib missing -> plain GLB, gltf-transform compresses later
        print(f"[rw] draco export failed ({e}); exporting plain GLB")
        bpy.ops.export_scene.gltf(**kw)
        draco = False
    print(f"[rw] exported {os.path.relpath(path, ROOT)} {os.path.getsize(path) / 1024:.0f} KiB draco={draco}")
