import bpy,sys
from mathutils import Vector
src,out,res,mode=sys.argv[-4:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
S=bpy.context.scene; ms=[o for o in S.objects if o.type=='MESH']
bpy.context.view_layer.update()
pts=[o.matrix_world@Vector(c) for o in ms for c in o.bound_box]
lo=[min(p[i] for p in pts) for i in range(3)]; hi=[max(p[i] for p in pts) for i in range(3)]; print('BOX',lo,hi)
img=[i for i in bpy.data.images if i.size[0]>1000][0]
def mat():
    m=bpy.data.materials.new('m'); m.use_nodes=True; n=m.node_tree; n.nodes.clear(); e=n.nodes.new('ShaderNodeEmission'); o=n.nodes.new('ShaderNodeOutputMaterial'); n.links.new(e.outputs[0],o.inputs[0])
    if mode=='color':
        t=n.nodes.new('ShaderNodeTexImage'); t.image=img; n.links.new(t.outputs[0],e.inputs[0])
    else:
        g=n.nodes.new('ShaderNodeNewGeometry'); s=n.nodes.new('ShaderNodeSeparateXYZ'); r=n.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value=hi[2]; r.inputs[2].default_value=lo[2]
        n.links.new(g.outputs['Position'],s.inputs[0]); n.links.new(s.outputs[2],r.inputs[0]); n.links.new(r.outputs[0],e.inputs[0])
    return m
M=mat()
for o in ms: o.data.materials.clear(); o.data.materials.append(M)
S.render.engine='CYCLES'; S.cycles.samples=4; S.cycles.use_denoising=False; S.cycles.device='CPU'
S.view_settings.view_transform='Raw' if mode!='color' else 'Standard'
S.render.film_transparent=True
w=max(hi[0]-lo[0],hi[1]-lo[1]); S.render.resolution_x=S.render.resolution_y=int(res)
c=bpy.data.cameras.new('c'); c.type='ORTHO'; c.ortho_scale=w; c.clip_end=1000; co=bpy.data.objects.new('c',c); co.location=((lo[0]+hi[0])/2,(lo[1]+hi[1])/2,lo[2]-50); co.rotation_euler=(3.14159265,0,0); S.collection.objects.link(co); S.camera=co
S.render.image_settings.file_format='PNG'; S.render.image_settings.color_mode='RGBA'; S.render.image_settings.color_depth='16' if mode!='color' else '8'
S.render.filepath=out; bpy.ops.render.render(write_still=True)
