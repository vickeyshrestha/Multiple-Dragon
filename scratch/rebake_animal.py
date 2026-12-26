"""Blender step of rebake_animal.mjs: a light body with one clean texture, the old colours baked onto it.
   blender -b --factory-startup -P rebake_animal.py -- <plain.glb> <out.glb> <triangles> <texture px>"""
import bpy, sys
src, out, tris, px = sys.argv[-4:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
hi = [o for o in bpy.data.objects if o.type == 'MESH'][0]
mat = hi.data.materials[0]; nt = mat.node_tree
colour = nt.nodes['Principled BSDF'].inputs['Base Color'].links[0].from_socket
em = nt.nodes.new('ShaderNodeEmission'); nt.links.new(colour, em.inputs['Color'])
nt.links.new(em.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
lo = hi.copy(); lo.data = hi.data.copy(); bpy.context.collection.objects.link(lo)
bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo
if lo.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
size = max(hi.dimensions)
bpy.ops.mesh.remove_doubles(threshold=size * 1e-4); bpy.ops.object.mode_set(mode='OBJECT')
while lo.data.uv_layers: lo.data.uv_layers.remove(lo.data.uv_layers[0])
m = lo.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, int(tris) / sum(len(p.vertices) - 2 for p in lo.data.polygons)); bpy.ops.object.modifier_apply(modifier='d')
bpy.ops.object.shade_smooth()
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=1.25, island_margin=0.003, area_weight=0.3); bpy.ops.object.mode_set(mode='OBJECT')
img = bpy.data.images.new('basecolor', int(px), int(px))
nm = bpy.data.materials.new('coat'); nm.use_nodes = True; lo.data.materials.clear(); lo.data.materials.append(nm)
t = nm.node_tree.nodes.new('ShaderNodeTexImage'); t.image = img; nm.node_tree.nodes.active = t
s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 4; s.cycles.device = 'CPU'; s.render.threads_mode = 'FIXED'; s.render.threads = 3
hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo
bpy.ops.object.bake(type='EMIT', use_selected_to_active=True, cage_extrusion=size * 0.01, max_ray_distance=size * 0.03, margin=6)
nm.node_tree.links.new(t.outputs['Color'], nm.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
bpy.data.objects.remove(hi)
print('LOW', len(lo.data.polygons))
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_image_format='JPEG', export_jpeg_quality=88)
