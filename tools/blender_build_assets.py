"""Build high-detail procedural casino props in Blender and export them as GLB.

Run from the repo root:
    blender --background --python tools/blender_build_assets.py

Outputs:
    assets/models/chair.glb      channel-tufted leather casino chair (front = -Y in Blender -> +Z in glTF)
    assets/models/chandelier.glb two-tier brass + crystal chandelier (pivot = ceiling mount)
    assets/models/column.glb     fluted verde-marble column with gilded capital
    assets/models/bar_stool.glb  leather, walnut and brass bar / slot stool
    assets/models/stanchion.glb  brass velvet-rope post
"""
import bpy
import math
import os
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT = os.path.join(ROOT, 'assets', 'models')
os.makedirs(OUT, exist_ok=True)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, color, metallic=0.0, rough=0.5, emission=None, emission_strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = (*color, 1.0)
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Roughness'].default_value = rough
    if emission is not None:
        for key in ('Emission Color', 'Emission'):
            if key in bsdf.inputs:
                bsdf.inputs[key].default_value = (*emission, 1.0)
                break
        if 'Emission Strength' in bsdf.inputs:
            bsdf.inputs['Emission Strength'].default_value = emission_strength
    return m


def activate(obj):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def apply_mods(obj):
    activate(obj)
    for mod in list(obj.modifiers):
        try:
            bpy.ops.object.modifier_apply(modifier=mod.name)
        except Exception as exc:
            print('modifier apply failed', obj.name, mod.name, exc)


def finish(obj, mat, smooth=True):
    if mat is not None:
        obj.data.materials.clear()
        obj.data.materials.append(mat)
    if smooth:
        obj.data.polygons.foreach_set('use_smooth', [True] * len(obj.data.polygons))
    obj.data.update()
    return obj


def cube(name, loc, size, mat, bevel=0.0, seg=2, rot=(0, 0, 0), smooth=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel > 0:
        mod = obj.modifiers.new('bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = seg
        mod.limit_method = 'ANGLE'
        mod.angle_limit = math.radians(40)
        apply_mods(obj)
    finish(obj, mat, smooth=(bevel > 0) if smooth is None else smooth)
    return obj


def cylinder(name, loc, radius, depth, mat, verts=18, rot=(0, 0, 0), bevel=0.0, seg=2, smooth=True, radius2=None):
    if radius2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=radius, radius2=radius2, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    if bevel > 0:
        mod = obj.modifiers.new('bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = seg
        mod.limit_method = 'ANGLE'
        mod.angle_limit = math.radians(40)
        apply_mods(obj)
    finish(obj, mat, smooth)
    return obj


def sphere(name, loc, radius, mat, segments=18, rings=12, scale=(1, 1, 1), smooth=True, subdivisions=None):
    if subdivisions is not None:
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdivisions, radius=radius, location=loc)
    else:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=radius, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    finish(obj, mat, smooth)
    return obj


def torus(name, loc, major, minor, mat, rot=(0, 0, 0), major_seg=28, minor_seg=10, smooth=True):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=major_seg, minor_segments=minor_seg, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    finish(obj, mat, smooth)
    return obj


def rod(name, a, b, radius, mat, verts=10, smooth=True):
    a = Vector(a)
    b = Vector(b)
    d = b - a
    mid = (a + b) * 0.5
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=d.length, location=mid)
    obj = bpy.context.active_object
    obj.name = name
    obj.rotation_mode = 'QUATERNION'
    obj.rotation_quaternion = d.normalized().to_track_quat('Z', 'Y')
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    finish(obj, mat, smooth)
    return obj


def join_and_export(asset_name):
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    groups = {}
    for o in meshes:
        key = o.data.materials[0].name if o.data.materials else 'none'
        groups.setdefault(key, []).append(o)
    out_objs = []
    for key, objs in groups.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1:
            bpy.ops.object.join()
        obj = bpy.context.active_object
        obj.name = asset_name + '_' + key
        out_objs.append(obj)
    tris = 0
    for o in out_objs:
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)
    path = os.path.join(OUT, asset_name + '.glb')
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB')
    print(f'EXPORTED {asset_name}.glb  objects={len(out_objs)}  triangles={tris}  bytes={os.path.getsize(path)}')


# ============================================================
# CHAIR — channel-tufted leather casino chair, walnut frame, brass nailheads
# Blender: floor origin, faces -Y, back at +Y.
# ============================================================
def build_chair():
    reset()
    leather = material('Leather', (0.145, 0.014, 0.024), 0.02, 0.44)
    leather_dark = material('LeatherDark', (0.055, 0.006, 0.010), 0.02, 0.5)
    wood = material('Walnut', (0.07, 0.03, 0.012), 0.05, 0.36)
    brass = material('Brass', (0.62, 0.42, 0.14), 0.95, 0.26)

    # turned legs + ferrules
    for sx in (-1, 1):
        for sy in (-1, 1):
            lx, ly = sx * 0.27, sy * 0.24
            cylinder('leg_upper', (lx, ly, 0.30), 0.030, 0.30, wood, verts=14, radius2=0.038, bevel=0.004)
            cylinder('leg_lower', (lx, ly, 0.10), 0.026, 0.16, wood, verts=14, radius2=0.024, bevel=0.003)
            sphere('leg_knot', (lx, ly, 0.185), 0.042, wood, segments=12, rings=8, scale=(1, 1, 0.7))
            cylinder('ferrule', (lx, ly, 0.028), 0.034, 0.055, brass, verts=14, bevel=0.004)

    # seat frame + plump leather cushion
    cube('seat_frame', (0, 0, 0.455), (0.64, 0.61, 0.075), wood, bevel=0.035, seg=3)
    cube('seat_cushion', (0, -0.012, 0.55), (0.59, 0.55, 0.14), leather, bevel=0.058, seg=4)
    cube('seat_apron', (0, -0.292, 0.43), (0.50, 0.035, 0.075), wood, bevel=0.012, seg=2)
    sphere('apron_medallion', (0, -0.318, 0.43), 0.035, brass, segments=12, rings=8, scale=(1.25, 0.4, 1.0))

    # curved barrel back made of five channel-tufted leather bolsters backed by walnut
    angles = [-0.62, -0.31, 0.0, 0.31, 0.62]
    for i, a in enumerate(angles):
        c, s = math.cos(a), math.sin(a)
        # outer walnut shell
        r_shell = 0.345
        cube('back_shell', (s * r_shell, c * r_shell + 0.015, 0.985), (0.12, 0.055, 0.68), wood,
             bevel=0.024, seg=2, rot=(0, 0, -a))
        # padded channel in front of shell
        r_pad = 0.292
        cube('back_pad', (s * r_pad, c * r_pad + 0.015, 0.99), (0.108, 0.115, 0.63), leather,
             bevel=0.05, seg=4, rot=(-0.07, 0, -a))
        # slim piping groove between channels
        if i < len(angles) - 1:
            am = (a + angles[i + 1]) * 0.5
            rp = 0.342
            rod('back_pipe', (math.sin(am) * (rp - 0.04), math.cos(am) * (rp - 0.04) + 0.015, 0.70),
                (math.sin(am) * (rp - 0.01), math.cos(am) * (rp - 0.01) + 0.015, 1.28), 0.014, leather_dark, verts=8)
        # top crest rail
        cube('back_crest', (s * 0.352, c * 0.352 + 0.015, 1.315), (0.132, 0.085, 0.075), wood,
             bevel=0.028, seg=3, rot=(0, 0, -a))
        # brass nailheads along the crest and lower rail
        for zz in (0.69, 1.285):
            for off in (-0.038, 0.038):
                aa = a + off * 0.9
                rr = 0.372
                sphere('nail', (math.sin(aa) * rr, math.cos(aa) * rr + 0.015, zz), 0.011, brass, segments=8, rings=6, subdivisions=None)
    # gilded shell crest ornament
    sphere('crest_jewel', (0, 0.385, 1.32), 0.062, brass, segments=16, rings=10, scale=(1.0, 0.55, 1.15))

    # rolled leather arm rests with walnut end scrolls and brass studs
    for sx in (-1, 1):
        ax = sx * 0.355
        cylinder('arm_roll', (ax, -0.03, 0.825), 0.057, 0.55, leather, verts=18, rot=(math.pi / 2, 0, 0), bevel=0.018, seg=2)
        sphere('arm_end_front', (ax, -0.305, 0.825), 0.058, leather, segments=14, rings=10)
        sphere('arm_end_rear', (ax, 0.245, 0.825), 0.058, leather, segments=14, rings=10)
        cylinder('arm_scroll', (ax, -0.33, 0.825), 0.061, 0.035, wood, verts=20, rot=(math.pi / 2, 0, 0), bevel=0.012)
        sphere('arm_scroll_cap', (ax, -0.35, 0.825), 0.026, brass, segments=12, rings=8, scale=(1, 0.55, 1))
        for yy in (-0.21, 0.16):
            cylinder('arm_post', (ax, yy, 0.67), 0.028, 0.26, wood, verts=12, bevel=0.004)
        for k in range(4):
            sphere('arm_stud', (ax + sx * 0.058, -0.20 + k * 0.115, 0.842), 0.0105, brass, segments=8, rings=6)

    # front seat piping
    torus('seat_piping', (0, -0.012, 0.615), 0.255, 0.012, leather_dark, rot=(0, 0, 0), major_seg=32, minor_seg=6)
    join_and_export('chair')


# ============================================================
# CHANDELIER — two-tier brass fixture with 20 candles and many faceted crystals
# Origin at ceiling mount, body hangs down -Z in Blender (down in glTF after export).
# ============================================================
def build_chandelier():
    reset()
    brass = material('Brass', (0.58, 0.37, 0.11), 0.92, 0.28)
    dark = material('DarkBrass', (0.16, 0.09, 0.03), 0.85, 0.4)
    crystal = material('Crystal', (0.95, 0.82, 0.6), 0.15, 0.12, emission=(1.0, 0.68, 0.32), emission_strength=1.9)
    bulb = material('Bulb', (1.0, 0.86, 0.62), 0.0, 0.25, emission=(1.0, 0.72, 0.4), emission_strength=3.0)
    candle = material('Candle', (0.92, 0.86, 0.72), 0.0, 0.55, emission=(0.8, 0.6, 0.35), emission_strength=0.3)

    # ceiling canopy + chain/stem
    cylinder('canopy', (0, 0, -0.045), 0.2, 0.07, brass, verts=24, bevel=0.02)
    cylinder('canopy_ring', (0, 0, -0.09), 0.14, 0.045, dark, verts=20)
    rod('stem', (0, 0, -0.1), (0, 0, -1.22), 0.028, brass, verts=12)
    for zz, rr in ((-0.32, 0.065), (-0.64, 0.085), (-0.95, 0.11), (-1.2, 0.16)):
        sphere('stem_bead', (0, 0, zz), rr, brass, segments=16, rings=10, scale=(1, 1, 0.8))
    # ornate central urn
    cylinder('hub_urn', (0, 0, -1.34), 0.12, 0.26, brass, verts=18, radius2=0.26, bevel=0.02)
    sphere('hub_bulb', (0, 0, -1.56), 0.12, brass, segments=16, rings=10, scale=(1, 1, 0.7))
    torus('upper_ring', (0, 0, -1.46), 0.95, 0.045, brass, major_seg=48, minor_seg=10)
    torus('upper_ring_inner', (0, 0, -1.46), 0.78, 0.025, dark, major_seg=40, minor_seg=8)
    torus('lower_ring', (0, 0, -1.96), 0.56, 0.04, dark, major_seg=36, minor_seg=8)
    torus('lower_ring_gold', (0, 0, -1.96), 0.42, 0.022, brass, major_seg=32, minor_seg=8)

    def candle_arm(angle, r, z_ring, z_cup, z_bulb, scale=1.0):
        cx, sx = math.cos(angle), math.sin(angle)
        # S-curved arm from hub to ring made of three rods
        rod('arm_a', (cx * 0.12, sx * 0.12, -1.16), (cx * (r * 0.55), sx * (r * 0.55), z_ring + 0.06), 0.022 * scale, brass, verts=8)
        rod('arm_b', (cx * (r * 0.55), sx * (r * 0.55), z_ring + 0.06), (cx * r, sx * r, z_ring), 0.02 * scale, brass, verts=8)
        rod('arm_c', (cx * 0.11, sx * 0.11, -1.55), (cx * (r * 0.58), sx * (r * 0.58), z_ring + 0.03), 0.016 * scale, dark, verts=8)
        # bobèche, cup, candle, flame bulb
        cylinder('bobeche', (cx * r, sx * r, z_cup - 0.035), 0.075 * scale, 0.022 * scale, brass, verts=16)
        cylinder('candle_cup', (cx * r, sx * r, z_cup), 0.047 * scale, 0.06 * scale, brass, verts=14, radius2=0.058 * scale)
        cylinder('candle', (cx * r, sx * r, z_cup + 0.085 * scale), 0.026 * scale, 0.13 * scale, candle, verts=12)
        sphere('flame', (cx * r, sx * r, z_bulb), 0.048 * scale, bulb, segments=12, rings=8, scale=(1, 1, 1.7))
        # crystal drop hanging from the bobeche
        sphere('drop', (cx * (r - 0.02), sx * (r - 0.02), z_ring - 0.16), 0.048, crystal, subdivisions=1, smooth=False, scale=(1, 1, 2.2))
        sphere('drop_small', (cx * (r + 0.02), sx * (r + 0.02), z_ring - 0.29), 0.032, crystal, subdivisions=1, smooth=False, scale=(1, 1, 2.0))

    for i in range(12):
        candle_arm(i / 12 * math.tau + 0.13, 0.965, -1.46, -1.33, -1.145, 1.0)
    for i in range(8):
        candle_arm(i / 8 * math.tau + 0.4, 0.575, -1.96, -1.85, -1.68, 0.78)

    # crystal swags and pendants around the rings
    for i in range(24):
        a = i / 24 * math.tau
        r1, r2 = 0.93, 0.58
        rr = r1 if i % 2 == 0 else (r1 * 0.78)
        zz = -1.62 if i % 2 == 0 else -1.74
        sphere('crystal_a', (math.cos(a) * rr, math.sin(a) * rr, zz), 0.04 if i % 2 == 0 else 0.032, crystal, subdivisions=1, smooth=False, scale=(1, 1, 2.0))
    for i in range(12):
        a = i / 12 * math.tau + 0.26
        sphere('crystal_b', (math.cos(a) * 0.76, math.sin(a) * 0.76, -1.80), 0.034, crystal, subdivisions=1, smooth=False, scale=(1, 1, 2.1))
    for i in range(8):
        a = i / 8 * math.tau + 0.1
        sphere('crystal_c', (math.cos(a) * 0.44, math.sin(a) * 0.44, -2.07), 0.03, crystal, subdivisions=1, smooth=False, scale=(1, 1, 2.2))
    # large bottom finial crystal
    cylinder('finial_stem', (0, 0, -1.72), 0.035, 0.28, brass, verts=10)
    sphere('finial', (0, 0, -2.16), 0.085, crystal, subdivisions=1, smooth=False, scale=(1, 1, 2.2))
    join_and_export('chandelier')


# ============================================================
# COLUMN — fluted dark-green marble shaft with brass base & Corinthian-style capital
# Blender: origin floor, +Z up.
# ============================================================
def build_column():
    reset()
    verde = material('Verde', (0.012, 0.05, 0.035), 0.08, 0.24)
    cream = material('MarbleCream', (0.62, 0.52, 0.38), 0.05, 0.3)
    brass = material('Brass', (0.6, 0.4, 0.12), 0.95, 0.25)
    dark = material('DarkBrass', (0.14, 0.08, 0.025), 0.85, 0.36)

    # stepped plinth
    cube('plinth_low', (0, 0, 0.08), (1.02, 1.02, 0.16), cream, bevel=0.03, seg=2)
    cube('plinth_mid', (0, 0, 0.22), (0.86, 0.86, 0.13), verde, bevel=0.03, seg=2)
    torus('base_torus', (0, 0, 0.33), 0.40, 0.055, brass, major_seg=36, minor_seg=10)
    cylinder('base_ring', (0, 0, 0.42), 0.39, 0.14, brass, verts=32, bevel=0.025, seg=2)

    # fluted shaft generated as a star-profile mesh
    N = 48
    z0, z1 = 0.5, 7.1
    r_big, r_small = 0.355, 0.315
    verts, faces = [], []
    for zz in (z0, z1):
        for i in range(N):
            a = i / N * math.tau
            r = r_big if i % 2 == 0 else r_small
            # subtle entasis (slimmer toward top)
            k = 1.0 if zz < 1 else 0.94
            verts.append((math.cos(a) * r * k, math.sin(a) * r * k, zz))
    for i in range(N):
        j = (i + 1) % N
        faces.append((i, j, N + j, N + i))
    # caps
    c0 = len(verts); verts.append((0, 0, z0))
    c1 = len(verts); verts.append((0, 0, z1))
    for i in range(N):
        j = (i + 1) % N
        faces.append((c0, j, i))
        faces.append((c1, N + i, N + j))
    mesh = bpy.data.meshes.new('shaft_mesh')
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    shaft = bpy.data.objects.new('fluted_shaft', mesh)
    bpy.context.collection.objects.link(shaft)
    finish(shaft, verde, smooth=False)

    # necking ring + capital
    torus('neck_ring', (0, 0, 7.10), 0.37, 0.045, brass, major_seg=36, minor_seg=10)
    cylinder('capital_low', (0, 0, 7.25), 0.38, 0.22, verde, verts=32, radius2=0.46, bevel=0.02)
    torus('capital_ring', (0, 0, 7.38), 0.44, 0.04, brass, major_seg=36, minor_seg=10)
    cylinder('capital_bell', (0, 0, 7.52), 0.46, 0.28, dark, verts=32, radius2=0.56, bevel=0.025)
    cube('abacus', (0, 0, 7.74), (1.08, 1.08, 0.15), cream, bevel=0.035, seg=3)
    cube('abacus_gold', (0, 0, 7.63), (0.92, 0.92, 0.07), brass, bevel=0.025, seg=2)
    for sx in (-1, 1):
        for sy in (-1, 1):
            sphere('volute', (sx * 0.45, sy * 0.45, 7.52), 0.095, brass, segments=16, rings=10, scale=(1.0, 1.0, 0.55))
            sphere('volute_cap', (sx * 0.45, sy * 0.45, 7.58), 0.045, dark, segments=12, rings=8)
    join_and_export('column')


# ============================================================
# BAR STOOL — padded leather seat, walnut ring, brass column and footrest
# ============================================================
def build_bar_stool():
    reset()
    leather = material('Leather', (0.16, 0.016, 0.026), 0.02, 0.44)
    leather_dark = material('LeatherDark', (0.055, 0.006, 0.010), 0.02, 0.5)
    wood = material('Walnut', (0.075, 0.032, 0.013), 0.06, 0.34)
    brass = material('Brass', (0.62, 0.42, 0.14), 0.95, 0.25)

    # weighted brass base
    cylinder('base_bottom', (0, 0, 0.022), 0.27, 0.044, brass, verts=32, bevel=0.015, seg=2)
    cylinder('base_step', (0, 0, 0.07), 0.22, 0.055, brass, verts=28, radius2=0.15, bevel=0.012)
    sphere('base_dome', (0, 0, 0.115), 0.15, brass, segments=20, rings=10, scale=(1, 1, 0.55))

    # turned column with decorative rings
    cylinder('column', (0, 0, 0.43), 0.043, 0.66, brass, verts=20, bevel=0.008)
    for zz, rr in ((0.20, 0.06), (0.36, 0.052), (0.52, 0.052), (0.68, 0.07)):
        sphere('column_bead', (0, 0, zz), rr, brass, segments=16, rings=10, scale=(1, 1, 0.62))
    torus('footrest', (0, 0, 0.28), 0.205, 0.022, brass, major_seg=36, minor_seg=10)
    for a in (0, math.pi / 2, math.pi, math.pi * 1.5):
        rod('foot_spoke', (math.cos(a) * 0.045, math.sin(a) * 0.045, 0.28), (math.cos(a) * 0.205, math.sin(a) * 0.205, 0.28), 0.016, brass, verts=8)

    # walnut seat drum and leather cushion
    cylinder('seat_plate', (0, 0, 0.765), 0.295, 0.055, wood, verts=32, bevel=0.018, seg=2)
    cylinder('seat_frame', (0, 0, 0.805), 0.30, 0.045, wood, verts=32, bevel=0.012)
    cylinder('cushion', (0, 0, 0.865), 0.285, 0.11, leather, verts=32, bevel=0.045, seg=4)
    sphere('cushion_top', (0, 0, 0.925), 0.285, leather, segments=32, rings=10, scale=(1, 1, 0.25))
    torus('cushion_pipe', (0, 0, 0.845), 0.288, 0.013, leather_dark, major_seg=40, minor_seg=8)
    for i in range(16):
        a = i / 16 * math.tau
        sphere('stud', (math.cos(a) * 0.303, math.sin(a) * 0.303, 0.805), 0.0125, brass, segments=8, rings=6)
    # back ring support swivel detail under plate
    cylinder('swivel', (0, 0, 0.73), 0.09, 0.05, brass, verts=18, bevel=0.01)
    join_and_export('bar_stool')


# ============================================================
# STANCHION — polished brass roped-queue post
# ============================================================
def build_stanchion():
    reset()
    brass = material('Brass', (0.62, 0.42, 0.14), 0.95, 0.24)
    dark = material('DarkBrass', (0.15, 0.09, 0.03), 0.9, 0.34)

    cylinder('base', (0, 0, 0.04), 0.19, 0.05, brass, verts=32, bevel=0.018, seg=3)
    cylinder('base_cone', (0, 0, 0.095), 0.135, 0.065, brass, verts=28, radius2=0.06, bevel=0.012)
    cylinder('post', (0, 0, 0.52), 0.026, 0.82, brass, verts=18, bevel=0.004)
    sphere('post_bead', (0, 0, 0.30), 0.048, dark, segments=16, rings=10, scale=(1, 1, 0.7))
    sphere('post_bead2', (0, 0, 0.74), 0.043, dark, segments=16, rings=10, scale=(1, 1, 0.7))
    cylinder('collar', (0, 0, 0.925), 0.052, 0.035, brass, verts=20, bevel=0.008)
    sphere('ball', (0, 0, 1.005), 0.072, brass, segments=20, rings=12)
    sphere('ball_neck', (0, 0, 0.955), 0.042, brass, segments=14, rings=8)
    join_and_export('stanchion')


if __name__ == '__main__':
    build_chair()
    build_chandelier()
    build_column()
    build_bar_stool()
    build_stanchion()
    print('ALL BLENDER ASSETS BUILT')
