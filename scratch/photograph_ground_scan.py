import bpy,sys,glob
from mathutils import Vector
src,tex,out,res=sys.argv[-4:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src) if src.endswith('.fbx') else bpy.ops.import_scene.gltf(filepath=src)
S=bpy.context.scene; ms=[o for o in S.objects if o.type=='MESH']
for o in S.objects: print('OBJ',o.type,o.name,len(o.data.polygons) if o.type=='MESH' else '')
lods=[o for o in ms if 'LOD0' in o.name]
if lods:
    for o in ms:
        if o not in lods: bpy.data.objects.remove(o)
    ms=lods
bpy.context.view_layer.update()
pts=[o.matrix_world@v.co for o in ms for v in o.data.vertices]
lo=[min(p[i] for p in pts) for i in range(3)]; hi=[max(p[i] for p in pts) for i in range(3)]; print('BOX',lo,hi)
img=bpy.data.images.load(tex)
S.render.engine='CYCLES'; S.cycles.device='CPU'; S.cycles.samples=4; S.cycles.use_denoising=False; S.render.film_transparent=True
w=max(hi[0]-lo[0],hi[1]-lo[1]); S.render.resolution_x=S.render.resolution_y=int(res)
c=bpy.data.cameras.new('c'); c.type='ORTHO'; c.ortho_scale=w; c.clip_end=1e5; c.clip_start=1e-4; co=bpy.data.objects.new('c',c); co.location=((lo[0]+hi[0])/2,(lo[1]+hi[1])/2,hi[2]+w); S.collection.objects.link(co); S.camera=co
S.render.image_settings.file_format='PNG'; S.render.image_settings.color_mode='RGBA'
for mode in ('color','height'):
    m=bpy.data.materials.new(mode); m.use_nodes=True; n=m.node_tree; n.nodes.clear(); e=n.nodes.new('ShaderNodeEmission'); o=n.nodes.new('ShaderNodeOutputMaterial'); n.links.new(e.outputs[0],o.inputs[0])
    if mode=='color': t=n.nodes.new('ShaderNodeTexImage'); t.image=img; n.links.new(t.outputs[0],e.inputs[0])
    else:
        g=n.nodes.new('ShaderNodeNewGeometry'); s=n.nodes.new('ShaderNodeSeparateXYZ'); r=n.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value=lo[2]; r.inputs[2].default_value=lo[2]+w*0.4; r.clamp=False
        n.links.new(g.outputs['Position'],s.inputs[0]); n.links.new(s.outputs[2],r.inputs[0]); n.links.new(r.outputs[0],e.inputs[0])
    for q in ms: q.data.materials.clear(); q.data.materials.append(m)
    S.view_settings.view_transform='Standard' if mode=='color' else 'Raw'; S.render.image_settings.color_depth='8' if mode=='color' else '16'
    S.render.filepath=out+'_'+mode+'.png'; bpy.ops.render.render(write_still=True)
