"""Rebuild tidal masks for a contiguous mosaic of local Litto3D grids."""
from pathlib import Path
import sys
import subprocess
import ctypes as c
import numpy as np
from PIL import Image

root=Path(__file__).resolve().parent
paths=[Path(arg) for arg in sys.argv[1:]]
sources={}
for folder in paths:
    for f in folder.rglob('*MNT1M*IGN69.asc'):
        with f.open('rb') as stream:
            meta={k.lower():float(v) for k,v in (stream.readline().split() for _ in range(6))}
        x=meta[b'xllcenter']-220000
        y=6880001-meta[b'yllcenter']-1000
        if not (-5000<=x<10000 and -5000<=y<10000):
            continue
        if (x%1000 or y%1000 or meta[b'cellsize']!=1 or
                meta[b'nrows']!=1000 or meta[b'ncols']!=1000):
            raise ValueError(f'Unexpected grid {f}')
        sources[int(x),int(y)]=f,meta[b'nodata_value']
blocks={(x//5000,y//5000) for x,y in sources}
if (0,0) not in blocks:
    sys.exit('Include the central MNT1m grids from 0220_6880 and any neighboring grids.')
xmin=min(x for x,y in blocks)*5000
ymin=min(y for x,y in blocks)*5000
w=max(x for x,y in blocks)*5000+5000-xmin
h=max(y for x,y in blocks)*5000+5000-ymin
z=np.full((h,w),np.nan,'f')
q=np.full((h,w),1201,'int16')
for (x,y),(f,nodata) in sorted(sources.items()):
    a=np.loadtxt(f,skiprows=6,dtype='f')
    a[a==nodata]=np.nan
    s=np.s_[y-ymin:y-ymin+1000,x-xmin:x-xmin+1000]
    z[s]=a
    q[s]=np.nan_to_num(np.clip(np.round(a*100)+600,0,1201),nan=1201)
r=np.empty_like(q)
subprocess.run(['cc','-shared','-fPIC','-O3',str(root/'flood.c'),'-o',str(root/'flood.so')],check=True)
flood=c.CDLL(str(root/'flood.so')).flood
flood.restype=c.c_int
# Only gaps continuously connected to the open sea can transmit water.
# Reuse flood on a binary grid. Seed only the northern edge by padding
# the east and west with impermeable columns. Keep z intact for display.
def marine_gaps(z):
    gaps=np.full((h,w+2),1201,'int16')
    gaps[:,1:-1][np.isnan(z)]=0
    connected=np.empty_like(gaps)
    if flood(w+2,h,c.c_void_p(gaps.ctypes.data),c.c_void_p(connected.ctypes.data)):
        sys.exit('Not enough memory for marine connectivity')
    return connected[:,1:-1]==0

# Zero is the hydraulic lower bound (-6 m IGN69), not a measured depth.
q[marine_gaps(z)]=0
if flood(w,h,c.c_void_p(q.ctypes.data),c.c_void_p(r.ctypes.data)):
    sys.exit('Not enough memory for connectivity calculation')
del q
for bx,by in sorted(blocks):
    dest=root/'tiles'
    if (bx,by)!=(0,0):
        dest=dest/f'{bx},{by}'
    dest.mkdir(exist_ok=True,parents=True)
    ox,oy=bx*5000-xmin,by*5000-ymin
    mask=np.zeros((5000,5000,3),'uint8')
    for j in range(5):
        for i in range(5):
            x=5000*bx+1000*i-xmin
            y=5000*by+1000*j-ymin
            s=np.s_[y:y+1000,x:x+1000]
            a=z[s]
            # Lossless centimetres in RGB. Reserve 65535 for missing terrain.
            cm=np.rint(a*100)
            if np.any((cm < -32768)|(cm > 32766)):
                raise ValueError('Elevation outside signed cm range')
            encoded=np.nan_to_num(cm+32768,nan=65535).astype('uint16')
            # Keep the original 1 m flood graph, including unreachable cells.
            spill=r[s]
            mask[j*1000:(j+1)*1000,i*1000:(i+1)*1000]=np.stack(
                [np.zeros_like(spill),spill>>8,spill&255],axis=2)
            dy,dx=np.gradient(a)
            shade=np.nan_to_num((1+dx*.75+dy*.9)/np.sqrt(1+dx*dx+dy*dy),nan=1).clip(.38,1.42)
            data=np.stack([encoded>>8,encoded&255,shade*128],axis=2)
            Image.fromarray(data.round().astype('uint8')).save(dest/f'{j}{i}.png',compress_level=2)
    Image.fromarray(mask).save(dest/'spill.png',compress_level=2)
    print(dest,flush=True)
