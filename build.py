"""Rebuild tidal masks for a contiguous mosaic of local Litto3D grids."""
from pathlib import Path
import argparse, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
import subprocess
import ctypes as c
import numpy as np
from PIL import Image

root=Path(__file__).resolve().parent
parser=argparse.ArgumentParser()
parser.add_argument('--origin',default='0220_6880',type=str)
parser.add_argument('paths',nargs='+',type=Path)
args=parser.parse_args()
paths=args.paths
west,north=(int(v)*1000 for v in args.origin.split('_'))
from terrain_paths import terrain
from hydraulics import open_jaudy_channel
from trieux import mask_trieux
output=terrain/args.origin
sources={}
for folder in paths:
    for f in folder.rglob('*MNT1M*IGN69.asc'):
        with f.open('rb') as header:
            meta={k.lower():float(v) for k,v in (header.readline().split() for _ in range(6))}
        x=meta[b'xllcenter']-west
        y=north+1-meta[b'yllcenter']-1000
        if args.origin=='0220_6880' and not (-5000<=x<10000 and -5000<=y<10000):
            continue
        if (x%1000 or y%1000 or meta[b'cellsize']!=1 or
                meta[b'nrows']!=1000 or meta[b'ncols']!=1000):
            raise ValueError(f'Unexpected grid {f}')
        sources[int(x),int(y)]=f,meta[b'nodata_value']
blocks={(x//5000,y//5000) for x,y in sources}
if (0,0) not in blocks:
    sys.exit(f'Missing grids for {args.origin}')
xmin=min(x for x,y in blocks)*5000
ymin=min(y for x,y in blocks)*5000
w=max(x for x,y in blocks)*5000+5000-xmin
h=max(y for x,y in blocks)*5000+5000-ymin
cache=tempfile.TemporaryDirectory(prefix='tidalmap-',dir=root)
q=np.empty((h,w),dtype="int16")
q.fill(1202)
print(len(sources),'grids',len(blocks),'blocks',w,h,flush=True)
for (x,y),(f,nodata) in sorted(sources.items()):
    a=np.loadtxt(f,skiprows=6,dtype='f')
    a[a==nodata]=np.nan
    s=np.s_[y-ymin:y-ymin+1000,x-xmin:x-xmin+1000]
    np.save(Path(cache.name)/f"{x},{y}.npy",a)
    q[s]=np.nan_to_num(np.clip(np.round(a*100)+600,0,1201),nan=1202)
subprocess.run(['c++','-std=c++17','-shared','-fPIC','-O3',str(root/'flood.cpp'),'-o',str(root/'flood.so')],check=True)
lib=c.CDLL(str(root/'flood.so'))
print('Hydraulic connectivity',flush=True)
opening=open_jaudy_channel(q,west+xmin,north-ymin)
if lib.flood(w,h,c.c_void_p(q.ctypes.data)):
    sys.exit('Not enough memory for connectivity calculation')
if opening is not None:
    window, missing = opening
    window[missing] = 1202
r=q
lib.reduce_grid.restype=None
def reduce_grid(data):
    n=data.shape[1]
    result=np.zeros((n,n//2,3),'uint8')
    lib.reduce_grid(n,c.c_void_p(data.ctypes.data),c.c_void_p(result.ctypes.data))
    return result
def encode_block(block):
    bx,by=block
    dest=output
    if (bx,by)!=(0,0):
        dest=dest/f'{bx},{by}'
    dest.mkdir(exist_ok=True,parents=True)
    mask=np.zeros((2500,1250,3),'uint8')
    for j in range(5):
        for i in range(5):
            x=5000*bx+1000*i-xmin
            y=5000*by+1000*j-ymin
            s=np.s_[y:y+1000,x:x+1000]
            src=Path(cache.name)/f'{x+xmin},{y+ymin}.npy'
            a=np.load(src) if src.exists() else np.full((1000,1000),np.nan,'f')
            # Lossless centimetres in RGB. Reserve 65535 for missing terrain.
            cm=np.rint(a*100)
            if np.any((cm < -32768)|(cm > 32766)):
                raise ValueError('Elevation outside signed cm range')
            encoded=np.nan_to_num(cm+32768,nan=65535).astype('uint16')
            # Keep the original 1 m flood graph, including unreachable cells.
            spill=r[s]
            reach=np.stack(
                [np.zeros_like(spill),spill>>8,spill&255],axis=2)
            dy,dx=np.gradient(a)
            shade=np.nan_to_num((1+dx*.75+dy*.9)/np.sqrt(1+dx*dx+dy*dy),nan=1).clip(.38,1.42)
            data=np.stack([encoded>>8,encoded&255,shade*128],axis=2)
            data=data.round().astype('uint8')
            data=np.concatenate((data,reach.astype('uint8')))
            mask_trieux(data, west+xmin+x, north-ymin-y)
            small=reduce_grid(reduce_grid(data))
            for k in range(2):
                row=1250*k+j*250
                mask[row:row+250,i*250:i*250+250]=small[k*250:k*250+250]
            Image.fromarray(data).save(dest/f'{j}{i}.png',compress_level=2)
    Image.fromarray(mask).save(dest/'overview.png',compress_level=2)
    Image.fromarray(reduce_grid(mask)).save(dest/'mobile.png',compress_level=2)
    print(dest,flush=True)

# Independent PNG encoders share the read-only connectivity map.
with ThreadPoolExecutor(max_workers=2) as workers:
    list(workers.map(encode_block,sorted(blocks)))
