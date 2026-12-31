from PIL import Image, ImageFilter
import numpy as np, os, sys
out=sys.argv[1]
# lamp post: tight crop, 720 px tall
lamp=Image.open('bake_out/lights_front.png').convert('RGBA'); lamp=lamp.crop(lamp.getbbox())
lamp=lamp.resize((round(lamp.width*720/lamp.height),720),Image.LANCZOS); lamp.save(f'{out}/roof_lamp.webp',quality=88,method=6); print('lamp',lamp.size)
# fence panel: tight crop, 1024 wide
f=Image.open('bake_out/fence_front.png').convert('RGBA'); bb=f.getbbox(); print('fence bbox',bb,f.size); f=f.crop(bb)
f=f.resize((1024,round(f.height*1024/f.width)),Image.LANCZOS); f.save(f'{out}/roof_fence.webp',quality=86,method=6); print('fence',f.size)
# floor: interior of the slab, made seamless with a half-offset cross-fade
fl=Image.open('bake_out/floor_top.png').convert('RGBA'); W,H=fl.size
c=fl.crop((int(W*0.13),int(H*0.09),int(W*0.87),int(H*0.91))).convert('RGB').resize((1024,1024),Image.LANCZOS)
a=np.asarray(c).astype(float); n=a.shape[0]
sh=np.roll(np.roll(a,n//2,0),n//2,1)
y=np.abs(np.linspace(-1,1,n)); w=np.clip(1-np.maximum(y[:,None],y[None,:])**1.0,0,1)  # 1 in the centre, 0 at the edges
w=w**0.6
t=a*w[...,None]+sh*(1-w[...,None])
Image.fromarray(t.clip(0,255).astype(np.uint8)).save(f'{out}/roof_floor.jpg',quality=84,optimize=True,progressive=True)
for x in ['roof_lamp.webp','roof_fence.webp','roof_floor.jpg']: print(x, os.path.getsize(f'{out}/{x}'))
