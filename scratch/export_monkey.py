import bpy, os
ROOT = r"C:/My Projects/Multiple Dragon/tmp_monkey"
EXTRACTED = os.path.join(ROOT, "extracted")
OUT = os.path.join(ROOT, "raw_monkey.glb")
KEEP_ACTIONS = {"Armature|Idle", "Armature|Run", "Armature|Jump", "Armature|Jump2", "Armature|Roar", "Armature|Die"}

# 1) relink any missing external textures
bpy.ops.file.find_missing_files(directory=EXTRACTED)

# 2) lightweight geometry: subdivision off
for o in bpy.data.objects:
    for m in o.modifiers:
        if m.type == 'SUBSURF':
            m.levels = 0
            m.render_levels = 0

# 3) mobile textures: 4096 -> 512 (a ~150px tall enemy never needs more)
for img in bpy.data.images:
    if img.size[0] > 512:
        img.scale(512, 512)
        img.pack()
        print("scaled", img.name, tuple(img.size))

# 4) only the animations the enemy uses
for a in list(bpy.data.actions):
    if a.name not in KEEP_ACTIONS:
        bpy.data.actions.remove(a)
arm = bpy.data.objects["Armature"]
ad = arm.animation_data or arm.animation_data_create()
ad.action = None
for t in list(ad.nla_tracks):
    ad.nla_tracks.remove(t)
for a in bpy.data.actions:
    tr = ad.nla_tracks.new()
    tr.name = a.name.split('|')[-1]
    st = tr.strips.new(tr.name, int(a.frame_range[0]), a)
    print("nla track", tr.name, tuple(a.frame_range))

# 5) select only the monkey mesh(es) + armature (no lights / cameras / floors)
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.data.objects:
    if o.type == 'ARMATURE' or (o.type == 'MESH' and o.parent == arm):
        o.hide_set(False)
        o.select_set(True)
bpy.context.view_layer.objects.active = arm
print("selected", [o.name for o in bpy.context.selected_objects])

bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format='GLB',
    use_selection=True,
    export_animations=True,
    export_animation_mode='NLA_TRACKS',
    export_apply=False,
    export_frame_step=2,
    export_optimize_animation_size=True,
    export_lights=False,
    export_cameras=False,
)
print("exported", OUT, os.path.getsize(OUT))
