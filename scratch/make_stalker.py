"""Blender: the downloaded Iron Stalker FBX (97 meshes, 321k triangles, 4096 px textures) -> one light GLB per detail level."""
import bpy, sys
src, dst, scale, px = sys.argv[-4], sys.argv[-3], float(sys.argv[-2]), int(sys.argv[-1])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.fbx_import(filepath=src)
S = bpy.context.scene
rig = next(o for o in S.objects if o.type == 'ARMATURE')
rig.animation_data.action = None
for pb in rig.pose.bones:
    pb.matrix_basis.identity()
# triangles to keep, by part (hair-thin wires and the parts nobody sees up close give the most)
KEEP = {'NurbsPath001': 0.075, 'NurbsPath002': 0.4, 'CreatureLP001': 0.17, 'LegnTeeth014LP001': 0.2}
groups = {}
for o in [o for o in S.objects if o.type == 'MESH']:
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    k = KEEP.get(o.name.replace('.', ''), 0.16 if n > 5000 else 0.22 if n > 1500 else 0.45 if n > 400 else 1) * scale
    bpy.context.view_layer.objects.active = o
    for c in [a for a in o.data.color_attributes]:
        o.data.color_attributes.remove(c)
    if k < 1:
        m = o.modifiers.new('d', 'DECIMATE')
        m.ratio = k
        bpy.ops.object.modifier_move_to_index(modifier='d', index=0)
        bpy.ops.object.modifier_apply(modifier='d')
    groups.setdefault(o.data.materials[0].name, []).append(o)
for name, objs in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = o.data.name = {'H': 'wires', 'L': 'body', 'T': 'tail'}[name[0]]
    bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
    print('PART', o.name, sum(len(p.vertices) - 2 for p in o.data.polygons), len(o.data.vertices))
import numpy as np
for im in bpy.data.images:
    if im.size[0] == 0: continue
    im.scale(px, px)
    a = np.empty(px * px * 4, dtype=np.float32); im.pixels.foreach_get(a)
    print('IMG', im.name, [round(float(a[i::4].mean()), 3) for i in range(3)], 'max', [round(float(a[i::4].max()), 2) for i in range(3)], 'min', round(float(a[0::4].min()), 2))
    im.pack()
for a in bpy.data.actions:
    a.name = a.name.split('|')[-1].replace(' ', '_')
# how far each clip travels
rig.animation_data_create()
for a in sorted(bpy.data.actions, key=lambda a: a.name):
    rig.animation_data.action = a
    rig.animation_data.action_slot = a.slots[0]
    f0, f1 = map(int, a.frame_range)
    out = []
    for f in (f0, (f0 + f1) // 2, f1):
        S.frame_set(f)
        out.append(' '.join(b + str(tuple(round(v, 2) for v in rig.pose.bones[b].head)) for b in ('Root', 'Bone', 'HeadBone', 'TailBone.030')))
    print('CLIP', a.name, f0, f1, '|', ' | '.join(out))
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_animations=True, export_animation_mode='ACTIONS', export_force_sampling=True,
                          export_optimize_animation_size=True, export_tangents=False, export_yup=True, export_image_format='AUTO', export_def_bones=False)
