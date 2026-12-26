# The wing beat of the far-away birds of stage 3-2, photographed from the 3D scans at a three-quarter angle.
# blender -b --factory-startup -P photograph_birds.py -- <bird.glb> <goose|cardinal> <out folder>
import bpy, sys, math
from mathutils import Vector
src, kind, out = sys.argv[-3:]
N = 12
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
S = bpy.context.scene
arms = [o for o in S.objects if o.type == 'ARMATURE']
ms = [o for o in S.objects if o.type == 'MESH' and not o.name.startswith('Icosphere') and any(m.type == 'ARMATURE' for m in o.modifiers)]
if kind == 'goose':  # the file is a flock of five: keep one bird
    big = [o for o in ms if len(o.data.polygons) > 50][0]
    dg = bpy.context.evaluated_depsgraph_get()
    mid = lambda o: sum((o.evaluated_get(dg).matrix_world @ Vector(c) for c in o.evaluated_get(dg).bound_box), Vector()) / 8
    small = min((o for o in ms if len(o.data.polygons) < 50), key=lambda o: (mid(o) - mid(big)).length)
    for o in ms:
        if o not in (big, small): o.hide_render = True
    ms = [big, small]
    for m in bpy.data.materials:
        b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        b.inputs['Base Color'].default_value = (0.13, 0.10, 0.08, 1) if m.name.startswith('Black') else (0.35, 0.2, 0.05, 1)
        b.inputs['Roughness'].default_value = 1
def play(name):
    for a in arms:
        ad = a.animation_data or a.animation_data_create()
        for t in ad.nla_tracks: t.mute = True
        ad.action = bpy.data.actions[name]
        if hasattr(ad, 'action_slot') and ad.action.slots: ad.action_slot = ad.action.slots[0]
def box():
    dg = bpy.context.evaluated_depsgraph_get(); P = []
    for o in ms:
        e = o.evaluated_get(dg); me = e.to_mesh(); P += [e.matrix_world @ v.co for v in me.vertices]; e.to_mesh_clear()
    return [Vector([f(p[i] for p in P) for i in range(3)]) for f in (min, max)]
shots = []
if kind == 'goose':
    a0, a1 = bpy.data.actions[0].frame_range; shots = [(None, a0 + (a1 - a0) * i / N) for i in range(N)]
else:
    a0, a1 = bpy.data.actions['Flight_Loop'].frame_range; shots = [('Flight_Loop', a0 + (a1 - a0) * i / N) for i in range(N)] + [('Glide', 20)]
def pose(s):
    if s[0]: play(s[0])
    S.frame_set(int(s[1]), subframe=s[1] % 1)
lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
for s in shots:
    pose(s); a, b = box(); lo = Vector(map(min, lo, a)); hi = Vector(map(max, hi, b))
print('BOX', lo, hi)
c = (lo + hi) / 2; w = max(hi - lo)
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = 48; S.cycles.use_denoising = False
S.render.film_transparent = True; S.render.resolution_x = 128; S.render.resolution_y = 128; S.view_settings.view_transform = 'Standard'
wd = bpy.data.worlds.new('w'); S.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (0.6, 0.72, 0.9, 1); wd.node_tree.nodes['Background'].inputs[1].default_value = 0.9
sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sun.data.energy = 2.6; sun.rotation_euler = (0.5, -0.5, 0); S.collection.objects.link(sun)
cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; cd.ortho_scale = w * 1.12; cd.clip_start = w * 0.001; cd.clip_end = w * 20
co = bpy.data.objects.new('c', cd); S.collection.objects.link(co); S.camera = co
# birds look along -Y; from their left side (they fly to the left of the picture), a little from the front and above
az, el = math.radians(28), math.radians(20)
side = -1 if kind != 'x' else 1
d = Vector((side * math.cos(az) * math.cos(el), -math.sin(az) * math.cos(el), math.sin(el)))
co.location = c + d * w * 4; co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
for i, s in enumerate(shots):
    pose(s); S.render.filepath = f'{out}/{kind}_{i:02d}.png'; bpy.ops.render.render(write_still=True)
