import bpy,sys
from mathutils import Vector
src,out=sys.argv[-2:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
S=bpy.context.scene;ms=[o for o in S.objects if o.type=='MESH']
bpy.context.view_layer.update()
pts=[o.matrix_world@v.co for o in ms for v in o.data.vertices]
lo=Vector([min(p[i] for p in pts) for i in range(3)]);hi=Vector([max(p[i] for p in pts) for i in range(3)]);print('BOX',lo,hi)
S.render.engine='CYCLES';S.cycles.device='CPU';S.cycles.samples=48;S.cycles.use_denoising=False;S.render.film_transparent=True
S.cycles.sample_clamp_direct=2;S.cycles.sample_clamp_indirect=1;S.view_settings.view_transform='Standard'
w=bpy.data.worlds.new('w');S.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1);w.node_tree.nodes['Background'].inputs[1].default_value=.75
l=bpy.data.objects.new('l',bpy.data.lights.new('l','SUN'));l.data.energy=2.2;l.data.angle=.2;S.collection.objects.link(l)
c=bpy.data.cameras.new('c');c.type='ORTHO';c.clip_end=1e6;c.clip_start=1e-3;co=bpy.data.objects.new('c',c);S.collection.objects.link(co);S.camera=co
m=(lo+hi)/2;d=hi-lo;R=max(d)
S.render.image_settings.file_format='PNG';S.render.image_settings.color_mode='RGBA'
for n,v in {'px':(1,0,.0),'nx':(-1,0,.0)}.items():
    v=Vector(v);co.location=m+v*R*3;co.rotation_euler=(-v).to_track_quat('-Z','Y').to_euler()
    l.rotation_euler=(-(v+Vector((0,0,1.1))+Vector((-v.y,v.x,0))*.5)).to_track_quat('-Z','Y').to_euler() if n!='top' else (.5,.4,0)
    c.ortho_scale=R*1.02;S.render.resolution_x=S.render.resolution_y=1600
    S.render.filepath=f'{out}/{n}.png';bpy.ops.render.render(write_still=True)
