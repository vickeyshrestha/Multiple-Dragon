"""Downscale every embedded texture in a .glb to at most N px (PNG stays PNG with alpha, JPEG stays JPEG), rebuilding the BIN chunk.
gltfpack's npm build can only resize textures while re-encoding them (-tc / -tw), which that build lacks.
Usage: python scratch/glb_limit_textures.py in.glb out.glb 512
"""
import io
import json
import struct
import sys

from PIL import Image

src, dst, limit = sys.argv[1], sys.argv[2], int(sys.argv[3])
data = open(src, 'rb').read()
json_len = struct.unpack('<I', data[12:16])[0]
gltf = json.loads(data[20:20 + json_len])
bin_off = 20 + json_len
bin_len = struct.unpack('<I', data[bin_off:bin_off + 4])[0]
blob = data[bin_off + 8:bin_off + 8 + bin_len]

views = gltf['bufferViews']
replaced = {}
for img in gltf.get('images', []):
    if 'bufferView' not in img:
        continue
    bv = views[img['bufferView']]
    raw = blob[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']]
    im = Image.open(io.BytesIO(raw))
    w, h = im.size
    if max(w, h) <= limit:
        continue
    s = limit / max(w, h)
    im = im.resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS)
    out = io.BytesIO()
    if img.get('mimeType') == 'image/jpeg' or (im.format == 'JPEG'):
        im.convert('RGB').save(out, format='JPEG', quality=88, optimize=True)
        img['mimeType'] = 'image/jpeg'
    else:
        im.save(out, format='PNG', optimize=True)
        img['mimeType'] = 'image/png'
    replaced[img['bufferView']] = out.getvalue()
    print(f'texture {w}x{h} -> {im.size[0]}x{im.size[1]}  {len(raw)} -> {len(out.getvalue())} bytes')

new = bytearray()
for i, bv in enumerate(views):
    chunk = replaced.get(i, blob[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']])
    while len(new) % 4:
        new.append(0)
    bv['byteOffset'] = len(new)
    bv['byteLength'] = len(chunk)
    new += chunk
while len(new) % 4:
    new.append(0)
gltf['buffers'][0]['byteLength'] = len(new)

js = json.dumps(gltf, separators=(',', ':')).encode()
while len(js) % 4:
    js += b' '
total = 12 + 8 + len(js) + 8 + len(new)
with open(dst, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, total))
    f.write(struct.pack('<II', len(js), 0x4E4F534A))
    f.write(js)
    f.write(struct.pack('<II', len(new), 0x004E4942))
    f.write(new)
print('wrote', dst, total, 'bytes')
