"""Blender: the downloaded steel animal cage trailer (30k triangles) made ready for the caged bears of Chitwan: shorter
   (a bear needs no 8 m), fewer bars so the bear shows, lighter wheels, standing on y = 0, 1 unit = 1 m, in four parts:
   base (wheels, frame, floor), back and front (bars, the bear is drawn between them) and roof.
   blender -b --factory-startup -P make_bear_wagon.py -- <in.glb> <out.glb>"""
import bpy, bmesh, sys
src, out = sys.argv[-2:]
SHORT, SCALE = 0.8, 0.5
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
parts = {k: [] for k in ('base', 'back', 'front', 'roof')}
islands = []
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=0.0005); bpy.ops.mesh.separate(type='LOOSE'); bpy.ops.object.mode_set(mode='OBJECT')
    islands += [(p, o.name) for p in bpy.context.selected_objects]
def box(o):
    c = [v.co for v in o.data.vertices]
    return [(min(v[i] for v in c), max(v[i] for v in c)) for i in range(3)]
bars = []
for o, kind in islands:
    b = box(o); cx, cy, cz = ((lo + hi) / 2 for lo, hi in b)
    tall = b[2][1] - b[2][0]
    if tall > 2 and b[2][1] > 2.5 and b[0][1] - b[0][0] < 0.5 and b[1][1] - b[1][0] < 0.5:
        bars.append((o, cx, cy)); continue
    part = 'roof' if b[2][0] > 2.5 else 'base'
    wheel = abs(cx) > 1.5 and cz < -0.6 and part == 'base'
    # (wheels move with the shorter frame but stay round)
    for v in o.data.vertices:
        v.co.y = v.co.y - cy + cy * SHORT if wheel else v.co.y * SHORT
    parts[part].append(o)
print('ISLANDS', len(islands), 'BARS', len(bars))
def thin(row, key):
    row.sort(key=key); n = len(row)
    for i, r in enumerate(row):
        if i % 2 and i != n - 1:
            bpy.data.objects.remove(r[0])
        else:
            o, cx, cy = r
            for v in o.data.vertices:
                v.co.y = v.co.y - cy + cy * SHORT
            parts['front' if cx < 0 else 'back'].append(o)   # (-X looks at the viewer)
ex = max(abs(b[1]) for b in bars)
for s in (-1, 1):
    side = [b for b in bars if b[1] * s > ex - 0.2]; thin(side, lambda r: r[2])
    end = [b for b in bars if abs(b[1]) <= ex - 0.2 and b[2] * s > 0]; thin(end, lambda r: r[1])
low = min(box(o)[2][0] for o in parts['base'])
for name, objs in parts.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join()
    o = bpy.context.object; o.name = o.data.name = name
    for v in o.data.vertices:
        v.co.z -= low; v.co *= SCALE
    n0 = len(o.data.polygons)
    if name != 'roof':
        m = o.modifiers.new('d', 'DECIMATE'); m.ratio = 0.33 if name == 'base' else 0.4
        bpy.ops.object.modifier_apply(modifier='d')
    bpy.ops.object.shade_smooth_by_angle(angle=0.7)
    while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
    print('PART', name, n0, len(o.data.polygons), [tuple(round(x, 2) for x in q) for q in box(o)])
for o in list(bpy.data.objects):
    if o.type != 'MESH': bpy.data.objects.remove(o)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True)
