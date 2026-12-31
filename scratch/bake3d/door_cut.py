from PIL import Image, ImageDraw, ImageFilter
import numpy as np, os, sys
out=sys.argv[1]
col=Image.open('bake_out/door_front.png').convert('RGBA')
dep=np.asarray(Image.open('bake_out/door_front_depth.png').convert('RGBA')).astype(int)
g=dep[...,0]; a=dep[...,3]
cand=((g>=133)&(g<=146)&(a>0)).astype(np.uint8)
cand[:150,:]=0; cand[885:,:]=0; cand[:,:150]=0; cand[:,700:]=0
im=Image.fromarray(cand*100).copy()
for seed in [(300,400),(530,400),(300,750),(530,750)]:
    if im.getpixel(seed)==100: ImageDraw.floodfill(im,seed,255)
m=(np.array(im)==255)
mi=Image.fromarray((m*255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
m=np.array(mi)>127
ys,xs=np.where(m); print('leaf box',xs.min(),xs.max(),ys.min(),ys.max(), m.sum())
rgb=np.asarray(col).astype(int)
cols=range(400,432); dark=[rgb[300:800,x,:3].sum(axis=1).mean() for x in cols]
seam=list(cols)[int(np.argmin(dark))]; print('seam',seam)
W=812
colc=col.crop((0,0,W,col.height)); mc=m[:,:W]
arr=np.array(colc)
frame=arr.copy(); frame[mc,3]=0
Image.fromarray(frame).save(f'{out}/door_frame.webp',quality=86,method=6)
xx=np.arange(W)[None,:].repeat(arr.shape[0],0)
for side,sel in [('l',xx<=seam),('r',xx>seam)]:
    leaf=arr.copy(); keep=mc&sel; leaf[~keep,3]=0
    L=Image.fromarray(leaf); bb=L.getbbox(); L.save(f'{out}/door_leaf_{side}.webp',quality=86,method=6); print(side,bb)
mask=np.zeros((arr.shape[0],W,4),np.uint8); mask[mc]=[255,255,255,255]
Image.fromarray(mask).save(f'{out}/door_mask.png',optimize=True)
for f in sorted(os.listdir(out)): print(f, os.path.getsize(f'{out}/{f}'))
