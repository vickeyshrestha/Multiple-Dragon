"""Blender: the downloaded wire cage (box_cage.glb: 221k triangles) rebuilt light from its own measurements, 1 x 1 x 1,
   in a back and a front half (the animal is drawn between them).   blender -b --factory-startup -P make_box_cage.py -- <out.glb>"""
import bpy, sys
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
# every second wire of the original (measured, 1 = half its width); its rounded edges are packed so tight they are solid
WIRES = [0, 0.31, -0.31, 0.57, -0.57, 0.74, -0.74]
EDGE, ROD, WIRE = 0.92, 0.075, 0.014
mats = {}
for n in ('frame', 'wire'):
    mats[n] = bpy.data.materials.new(n)
made = {'back': [], 'front': []}
def bar(half, a, b, r, sides, mat):
    a, b = Vector(a), Vector(b)
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides, radius=r, depth=(b - a).length, location=(a + b) / 2, rotation=(b - a).to_track_quat('Z', 'Y').to_euler(), end_fill_type='NOTHING')
    o = bpy.context.object
    o.data.materials.append(mats[mat])
    if sides > 4:
        bpy.ops.object.shade_smooth()
    made[half].append(o)
def pick(p):  # (-X looks at the viewer)
    return 'front' if p < 0 else 'back'
E = EDGE
for s in (-1, 1):
    for t in (-1, 1):
        bar(pick(s), (s * E, t * E, -E), (s * E, t * E, E), ROD, 8, 'frame')
        bar(pick(s), (s * E, -E, t * E), (s * E, E, t * E), ROD, 8, 'frame')
        bar('front' if t > 0 else 'back', (-E, s * E, t * E), (E, s * E, t * E), ROD, 8, 'frame')
        for q in (-1, 1):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=5, radius=ROD * 1.02, location=(s * E, t * E, q * E))
            o = bpy.context.object; o.data.materials.append(mats['frame']); bpy.ops.object.shade_smooth(); made[pick(s)].append(o)
F = E + ROD * 0.55
for w in WIRES:
    for s in (-1, 1):
        bar(pick(s), (s * F, w, -E), (s * F, w, E), WIRE, 4, 'wire')      # viewer's and far side
        bar(pick(s), (s * F, -E, w), (s * F, E, w), WIRE, 4, 'wire')
        for a, b in ((-E, 0), (0, E)):                                    # left and right: halved in depth
            bar(pick(a + b), (a, s * F, w), (b, s * F, w), WIRE, 4, 'wire')
        bar(pick(w if w else 1), (w, s * F, -E), (w, s * F, E), WIRE, 4, 'wire')
    for q, half in ((-1, 'back'), (1, 'front')):                          # floor, roof
        bar(half, (w, -E, q * F), (w, E, q * F), WIRE, 4, 'wire')
        bar(half, (-E, w, q * F), (E, w, q * F), WIRE, 4, 'wire')
for half, objs in made.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.object
    o.name = o.data.name = half
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o.scale = (0.5 / (E + ROD),) * 3
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    while o.data.uv_layers:
        o.data.uv_layers.remove(o.data.uv_layers[0])
    print('PART', half, sum(len(p.vertices) - 2 for p in o.data.polygons))
bpy.ops.export_scene.gltf(filepath=sys.argv[-1], export_format='GLB', export_yup=True)
