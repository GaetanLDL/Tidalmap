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
if flood(w,h,c.c_void_p(q.ctypes.data),c.c_void_p(r.ctypes.data)):
    sys.exit('Not enough memory for connectivity calculation')
del q
lag=np.empty_like(r,dtype=np.uint8)
front=c.CDLL(str(root/'flood.so')).front
front.restype=c.c_int
if front(w,h,c.c_void_p(r.ctypes.data),c.c_void_p(lag.ctypes.data)):
    sys.exit('Not enough memory for visual front')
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
            # Keep true centimetre differences so rounding to 5 cm creates no false pools.
            spill=r[s]
            depth=np.where((spill<=1200)&(spill>0),spill-600-np.rint(a*100),0)
            depth=np.clip(np.nan_to_num(depth),0,8191).astype('uint16')
            packed=np.where(depth>0,depth*8+(-spill)%5,0).astype('uint16')
            mask[j*1000:(j+1)*1000,i*1000:(i+1)*1000]=np.stack(
                [lag[s],packed>>8,packed&255],axis=2)
            dy,dx=np.gradient(a)
            shade=np.nan_to_num((1+dx*.75+dy*.9)/np.sqrt(1+dx*dx+dy*dy),nan=1).clip(.38,1.42)
            # Red = flood threshold, green = height, blue = relief
            data=np.stack([np.ceil(r[s]/5),np.interp(a,[-20,-6,6,18,60],[0,6,246,252,255]),shade*128],axis=2)
            data[np.isnan(a)]=[255,0,0]
            Image.fromarray(data.round().astype('uint8')).save(dest/f'{j}{i}.png',compress_level=2)
    Image.fromarray(mask).save(dest/'water.png',compress_level=2)
    print(dest,flush=True)
