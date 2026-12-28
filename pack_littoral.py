"""Generate one shared set of coastal grids for Baie de Lannion–Plouézec. Input is a
directory of supplementary 5 km tiles produced separately by build.py."""
import argparse
import json
from pathlib import Path
import numpy as np
from scipy.ndimage import binary_fill_holes, distance_transform_edt
from terrain_codec import base, compress, decode, delta
from terrain_paths import terrain
from mosaics import zones

def tile_id(zone,key):
    x,y=map(int,zone.split('_'))
    dx,dy=map(int,key.split(','))
    return x+5*dx,y-5*dy

def sources(extra):
    # Prefer the larger eastern hydraulic mosaic where the surveys overlap.
    folders={}
    for origin,blocks in zones.items():
        for key,files in blocks.items():
            folders[tile_id(origin,key)]=(terrain/files[0]).parent
    for y in (6885,6890):
        for x in (210,215,220,225,230):
            if (x,y)!=(215,6890):
                folders[x,y]=extra/f'{x:04}_{y}'
    # The southern additions share one hydraulic graph, including the Léguer.
    for y,cols in [(6875,[220]),(6870,[210,215,220,225]),(6865,[210,215,220])]:
        for x in cols:
            block=(x-210)//5,(6870-y)//5
            folder=extra/'0210_6870'
            folders[x,y]=folder if block==(0,0) else folder/f'{block[0]},{block[1]}'
    return folders

def frames(x,y):
    for i in range(27):
        name,step=(f'{i//5}{i%5}',1) if i<25 else [('overview',4),('mobile',8)][i-25]
        row,col=(6890-y)*125,(x-210)*125
        size=625
        if step==1:
            row+=i//5*125
            col+=i%5*125
            size=125
        yield name,step,np.s_[row:row+size,col:col+size]

def coastal_mask(folders):
    wet=np.zeros((35*125,55*125),bool)
    valid=np.zeros_like(wet)
    for (x,y),folder in folders.items():
        for name,step,ix in frames(x,y):
            if step!=1:continue
            z,r=decode((folder/(name+'.zst')).read_bytes(),1000)
            valid[ix]=(z!=65535).reshape(125,8,125,8).any((1,3))
            wet[ix]=((z!=65535)&(r<=1400)).reshape(125,8,125,8).any((1,3))
    # Compute in strips with a halo to avoid a full-size distance matrix.
    mask=np.empty_like(wet)
    for j in range(0,len(wet),625):
        start=max(0,j-25)
        part=wet[start:j+650]
        mask[j:j+625]=(distance_transform_edt(~part)<=25)[j-start:j-start+625] if part.any() else False
    return retain_islands(mask,valid)

def retain_islands(mask,valid):
    # The 200 m buffer can leave enclosed gaps on high islands and small
    # isolated outcrops. Fill across tile boundaries, only where surveyed.
    # Open mainland gaps remain connected to the outside of the mosaic.
    return mask | (binary_fill_holes(mask) & valid)

def pack(folders,mask):
    manifest={}
    total=0
    for (x,y),folder in sorted(folders.items()):
        paths=[]
        dest=terrain/'0210_6890'/f'{(x-210)//5},{(6890-y)//5}'
        dest.mkdir(parents=True,exist_ok=True)
        for name,step,ix in frames(x,y):
            part=mask[ix]
            if not part.any():
                paths.append(None)
                continue
            src=folder/(name+'.zst')
            if part.all():
                if src.is_relative_to(terrain):
                    path=src
                else:
                    path=dest/src.name
                    path.write_bytes(src.read_bytes())
            else:
                side=8//step
                include=part.repeat(side,0).repeat(side,1)
                z,r=decode(src.read_bytes(),len(include))
                h=z[include].reshape(1,-1)
                residual=r[include].reshape(1,-1)-base(h)
                path=dest/(name+'.coast.zst')
                path.write_bytes(compress(part.tobytes()+delta(h)+delta(residual)))
            paths.append(path.relative_to(terrain).as_posix())
            total+=path.stat().st_size
        if paths[-1]:
            manifest[f'{x:04}_{y}']=paths
        print(x,y,total,flush=True)
    Path(__file__).with_name('littoral.json').write_text(json.dumps(manifest,indent=1)+'\n')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('extra',type=Path)
    folders=sources(parser.parse_args().extra.resolve())
    pack(folders,coastal_mask(folders))
