"""Blender: a downloaded animated tree (100k triangles, 4096 px textures) -> a light source GLB for make_wind_tree.mjs.
   blender -b --factory-startup -P make_wind_tree.py -- <in.glb> <raw.glb> <trunk,branches,leaves object names> <bark triangles> <share of leaf cards kept>
   streets (trees.glb):   Object_8,Object_6,Object_10 5200 1
   Chitwan (chitwan.glb): Object_10,Object_8,Object_6 1700 0.6"""
import bmesh, bpy, random, sys
src, dst, names, bark_tris, keep = sys.argv[-5], sys.argv[-4], sys.argv[-3].split(','), int(sys.argv[-2]), float(sys.argv[-1])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
S = bpy.context.scene
trunk, branches, leaves = (bpy.data.objects[n] for n in names)
def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)
def slim(o, n):
    bpy.context.view_layer.objects.active = o
    # the hard-edge vertex splits of the file would tear open: weld them first
    w = o.modifiers.new('w', 'WELD'); w.merge_threshold = 0.0004
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, n / tris(o))
    for m in ('w', 'd'):
        bpy.ops.object.modifier_move_to_index(modifier=m, index=0 if m == 'w' else 1)
        bpy.ops.object.modifier_apply(modifier=m)
    for p in o.data.polygons:
        p.use_smooth = True
slim(trunk, bark_tris * 0.22)
slim(branches, bark_tris * 0.78)
if keep < 1:
    # fewer leaf cards, each a little bigger, so the crown stays as full
    random.seed(4)
    bm = bmesh.new(); bm.from_mesh(leaves.data)
    seen, gone = set(), []
    for v in bm.verts:
        if v in seen:
            continue
        card, todo = [], [v]
        seen.add(v)
        while todo:
            q = todo.pop(); card.append(q)
            for e in q.link_edges:
                o = e.other_vert(q)
                if o not in seen:
                    seen.add(o); todo.append(o)
        if random.random() > keep:
            gone += card
        else:
            c = sum((q.co for q in card), card[0].co * 0) / len(card)
            for q in card:
                q.co = c + (q.co - c) * keep ** -0.42
    bmesh.ops.delete(bm, geom=gone, context='VERTS')
    bm.to_mesh(leaves.data); bm.free()
# one bark material for the trunk and the branches (whose own texture is a 22 x 60 times repeated plain strip)
branches.data.materials[0] = trunk.data.materials[0]
m = trunk.data.materials[0]
nt = m.node_tree
b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
for l in list(b.inputs['Normal'].links):
    nt.links.remove(l)
for o in (branches, leaves):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=2)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
rig = next(o for o in S.objects if o.type == 'ARMATURE')
# the trunk joins the branches and hangs on their lowest bone
vg = trunk.vertex_groups.new(name=next(x for x in rig.data.bones if not x.parent).name) # (roots hardly move)
print('ROOT BONES', [x.name for x in rig.data.bones if not x.parent])
vg.add(range(len(trunk.data.vertices)), 1.0, 'REPLACE')
bpy.ops.object.select_all(action='DESELECT')
trunk.select_set(True); branches.select_set(True); bpy.context.view_layer.objects.active = branches
bpy.ops.object.join()
branches.name = branches.data.name = 'bark'
leaves.name = leaves.data.name = 'leaves'
for o in list(S.objects):
    if o.type == 'MESH' and o not in (branches, leaves):
        bpy.data.objects.remove(o)
for im in bpy.data.images:
    if im.size[0]:
        im.scale(1024, 1024); im.pack()
print('PART bark', tris(branches), len(branches.data.vertices), 'leaves', tris(leaves), len(leaves.data.vertices))
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_animations=True, export_force_sampling=True, export_yup=True, export_def_bones=False)
