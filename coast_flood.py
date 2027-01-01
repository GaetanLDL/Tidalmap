"""Recompute the 1 m spill graph before applying the existing coastline cutout."""
import ctypes as c
from pathlib import Path
import subprocess
import numpy as np
from PIL import Image
from hydraulics import open_jaudy_channel
from pack_littoral import sources
from terrain_codec import base, decode
from trieux import MASKS

ROOT = Path(__file__).resolve().parent

def cells(folders):
    for (x,y),folder in sorted(folders.items(), key=lambda p:(-p[0][1],p[0][0])):
        for j in range(5):
            for i in range(5):
                west,north = x+i,y-j
                a,b = (6890-north)*1000,(west-210)*1000
                yield west,north,folder/f'{j}{i}.zst',np.s_[a:a+1000,b:b+1000]

def graph(extra,work):
    folders = sources(extra.resolve())
    q = np.empty((30000,55000),dtype='int16')
    q[:] = 1402
    for west,north,path,ix in cells(folders):
        z,_ = decode(path.read_bytes(),1000)
        q[ix] = np.where(z==65535,1402,base(z))
        # Restore the channel only for connectivity. The display stays masked.
        mask = MASKS/f'{west:04}_{north}.png'
        if mask.exists():
            with Image.open(mask) as im:
                q[ix][(z==65535)&np.asarray(im,dtype=bool)] = 150
    print('loaded',len(folders),flush=True)
    open_jaudy_channel(q,210000,6890000)
    subprocess.run(['c++','-std=c++17','-shared','-fPIC','-O3',str(ROOT/'flood.cpp'),'-o',str(work/'flood.so')],check=True)
    lib = c.CDLL(str((work/'flood.so').resolve()))
    if lib.flood(q.shape[1],q.shape[0],c.c_void_p(q.ctypes.data)):
        raise MemoryError('coast flood')
    q.tofile(work/'spill.bin')
    print('flood complete',flush=True)

def pack(work,previous):
    import json
    from audit_seams import read
    from terrain_codec import compress, delta
    from pack_overviews import read_mobile, reduce_cells

    q = np.memmap(work/'spill.bin',mode='r',dtype='int16',shape=(30000,55000))
    lib = c.CDLL(str((work/'flood.so').resolve()))
    lib.reduce_grid.restype = None
    def reduce(data):
        n = data.shape[1]
        out = np.zeros((n,n//2,3),'uint8')
        lib.reduce_grid(n,c.c_void_p(data.ctypes.data),c.c_void_p(out.ctypes.data))
        return out

    def save(name,raw):
        path = work/'tiles'/name
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_bytes(raw)

    def store(name,z,r,mask,step):
        include = mask.repeat(8//step,0).repeat(8//step,1)
        if name.endswith('.coast.zst'):
            z,r = z[include].reshape(1,-1),r[include].reshape(1,-1)
            prefix = mask.tobytes()
        else:
            assert include.all()
            prefix = b''
        save(name,compress(prefix+delta(z)+delta(r-base(z))))

    manifest = json.loads((ROOT/'littoral.json').read_text())
    coarse = json.loads((ROOT/'overviews.json').read_text())
    for key,files in manifest.items():
        x,y = map(int,key.split('_'))
        _,_,mask = read_mobile(previous/files[26])
        overview = np.zeros((2500,1250,3),'uint8')
        overview[:1250,:,:2] = 255
        counts = np.zeros(3,'int64')
        for k,name in enumerate(files[:25]):
            if not name:continue
            j,i = divmod(k,5)
            a,b = (6890-y+j)*1000,(x-210+i)*1000
            z,s = read(previous/name)
            valid = z!=65535
            r = np.where(valid,q[a:a+1000,b:b+1000],s).astype('uint16')
            assert np.all(r[valid]>=base(z)[valid])
            counts += [(valid&(s>r)).sum(),(valid&(s<r)).sum(),(valid&(s<=1400)&(r>1400)).sum()]
            part = mask[j*125:j*125+125,i*125:i*125+125]
            store(name,z,r,part,1)
            data = np.zeros((2000,1000,3),'uint8')
            data[:1000,:,0],data[:1000,:,1] = z>>8,z&255
            data[1000:,:,1],data[1000:,:,2] = r>>8,r&255
            small = reduce(reduce(data))
            for half in range(2):
                start = 1250*half+j*250
                overview[start:start+250,i*250:i*250+250] = small[half*250:half*250+250]
        for step,name,data in [(4,files[25],overview),(8,files[26],reduce(overview))]:
            h,rgb = np.split(data,2)
            z = h[:,:,0].astype('uint16')*256+h[:,:,1]
            r = rgb[:,:,1].astype('uint16')*256+rgb[:,:,2]
            store(name,z,r,mask,step)
        z,r,mask = read_mobile(work/'tiles'/files[26])
        bits = np.packbits(mask,bitorder='little').tobytes()
        for step,name in zip((16,32,64),coarse[key]):
            h,s = reduce_cells(z,r,step//8)
            s[h==65535] = 1402
            save(name,compress(bits+delta(h)+delta(s-base(h))))
        print(key,*counts,flush=True)

if __name__=='__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('extra',type=Path)
    parser.add_argument('previous',type=Path)
    parser.add_argument('work',type=Path)
    args = parser.parse_args()
    args.work.mkdir(parents=True,exist_ok=True)
    graph(args.extra,args.work)
    pack(args.work,args.previous)
