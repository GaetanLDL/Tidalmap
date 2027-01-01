"""Check 1 m spill connectivity on both sides of each 1 km seam."""
import json
from pathlib import Path
import numpy as np
from terrain_codec import decode,lib,base
from terrain_paths import terrain

def read(p):
    frame=p.read_bytes()
    if not p.name.endswith('.coast.zst'):
        return decode(frame,1000)
    raw=np.empty(4015625,'uint8')
    n=lib.ZSTD_decompress(raw.ctypes.data,raw.nbytes,frame,len(frame))
    m=raw[:15625].reshape(125,125).repeat(8,0).repeat(8,1).astype(bool)
    assert n==15625+4*m.sum()
    def restore(a,b):
        u=a.astype('uint16')|(b.astype('uint16')<<8)
        out=np.full(m.shape,65535,'uint16')
        out[m]=np.cumsum((u>>1)^(-(u&1)),dtype='uint16')
        return out
    a,b,c,d=raw[15625:n].reshape(4,-1)
    z=restore(a,b)
    return z,restore(c,d)+base(z)

def audit():
    edges={}
    for key,files in json.loads(Path(__file__).with_name('littoral.json').read_text()).items():
        x,y=map(int,key.split('_'))
        for i,name in enumerate(files[:25]):
            if not name:continue
            z,s=read(terrain/name)
            edges[x+i%5,y-i//5]=[np.stack([z[k],s[k]]).astype(int) for k in
                (np.s_[:,0],np.s_[:,-1],np.s_[0,:],np.s_[-1,:])]
    total=0
    for (x,y),e in sorted(edges.items()):
        for horizontal,key in enumerate(((x+1,y),(x,y-1))):
            if key not in edges:continue
            a,b=e[2*horizontal+1],edges[key][2*horizontal]
            valid=(a[0]!=65535)&(b[0]!=65535)
            total+=valid.sum()
            for u,v in [(a,b),(b,a)]:
                # A path via the neighbouring pixel bounds the spill from above.
                limit=np.maximum(v[1],u[0]-32168)
                diff=u[1]-limit
                bad=valid&(limit<=1400)&(diff>0)
                if not bad.any():continue
                k=np.argmax(np.where(bad,diff,0))
                print(x*1000+(k if horizontal else 1000),y*1000-(1000 if horizontal else k),
                      'NS' if horizontal else 'WE','AB' if u is a else 'BA',
                      bad.sum(),(bad&(diff>=10)).sum(),diff[k],u[0,k]-32768,u[1,k]-600,v[0,k]-32768,v[1,k]-600)
    print('grids',len(edges),'pairs',total)
if __name__=='__main__':audit()
