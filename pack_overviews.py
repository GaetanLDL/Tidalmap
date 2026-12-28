"""Generate 16, 32 and 64 m tiles from the coastal 8 m rasters."""
import json
from pathlib import Path
import numpy as np
from terrain_codec import base, compress, decode, delta, lib
from terrain_paths import terrain

root = Path(__file__).parent
N = 625

def read_mobile(path):
    frame = path.read_bytes()
    if not path.name.endswith('.coast.zst'):
        return (*decode(frame, N), np.ones((N,N), bool))
    raw = np.empty(5*N*N, 'uint8')
    size = lib.ZSTD_decompress(raw.ctypes.data, raw.nbytes, frame, len(frame))
    assert N*N <= size <= raw.size
    mask = raw[:N*N].reshape(N,N).astype(bool)
    assert size == N*N + 4*mask.sum()
    planes = raw[N*N:size].reshape(4,-1)
    def restore(lo, hi):
        zig = lo.astype('uint16') | (hi.astype('uint16') << 8)
        out = np.full((N,N),65535,'uint16')
        out[mask] = np.cumsum((zig >> 1) ^ (-(zig & 1)), dtype='uint16')
        return out
    z = restore(*planes[:2])
    return z, restore(*planes[2:]) + base(z), mask

def reduce_cells(z, spill, factor):
    # A 5 km tile ends with a partial cell. Never mix in the adjacent tile.
    n = (N+factor-1)//factor
    def patches(a):
        return np.pad(a, ((0,n*factor-N),)*2, constant_values=65535).reshape(
            n,factor,n,factor).transpose(0,2,1,3).reshape(n,n,-1)
    h = patches(z).astype('int32')
    valid = h != 65535
    count = valid.sum(2,keepdims=True)
    total = np.where(valid,h,0).sum(2,keepdims=True)
    # Choose the measured point nearest the mean, keeping its own sill.
    distance = np.where(valid,abs(h*count-total),2**31)
    i = distance.argmin(2)[...,None]
    def pick(a):
        return np.take_along_axis(a,i,axis=2)[:,:,0].astype('uint16')
    return pick(h),pick(patches(spill))

def generate():
    paths = {}
    manifest = json.loads((root/'littoral.json').read_text())
    for name, files in manifest.items():
        z, spill, mask = read_mobile(terrain/files[26])
        folder = terrain/'0210_6890'/f'{(int(name[:4])-210)//5},{(6890-int(name[5:]))//5}'
        folder.mkdir(parents=True,exist_ok=True)
        paths[name] = []
        # Preserve the exact 8 m cutout even for a coarse display.
        bits = np.packbits(mask,bitorder='little').tobytes()
        for step in (16,32,64):
            h,r = reduce_cells(z,spill,step//8)
            r[h==65535] = 1402
            path = folder/f'coast-{step}.zst'
            path.write_bytes(compress(bits+delta(h)+delta(r-base(h))))
            paths[name].append(path.relative_to(terrain).as_posix())
    (root/'overviews.json').write_text(json.dumps(paths,indent=1)+'\n')

if __name__ == '__main__':
    generate()
