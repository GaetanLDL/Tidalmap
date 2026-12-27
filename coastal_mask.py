"""Generate the Jaudy display mask after the full hydraulic calculation."""
import json
from pathlib import Path
import numpy as np
from scipy.ndimage import distance_transform_edt, label
from terrain_paths import terrain
from terrain_codec import decode

# 8 m aligns with all four resolutions and divides each 1 km detail grid.
blocks = [(-2,-1), (-1,-1), (-2,0), (-1,0), (-2,1), (-1,1)]
wet = np.zeros((1875,1250), dtype=bool)
valid = np.zeros_like(wet)
for bx,by in blocks:
    folder = terrain/'0250_6880'/f'{bx},{by}'
    for j in range(5):
        for i in range(5):
            z,spill = decode((folder/f'{j}{i}.zst').read_bytes(),1000)
            x,y = ((bx+2)*5+i)*125, ((by+1)*5+j)*125
            area = np.s_[y:y+125,x:x+125]
            valid[area] = True
            wet[area] = ((spill<=1200)&(z!=65535)).reshape(125,8,125,8).any(axis=(1,3))

# Stop at Pointe du Château on the western bank. Without this limit the
# open sea of 0240_6885 would reconnect Gouermel around the headland.
pointe = (243860, 6881273)
wet[:625, :(pointe[0]-240000)//8] = False

# Keep a 200 m margin across grid boundaries, including narrow streams.
mask = (distance_transform_edt(~wet)*8 <= 200) & valid
# Use the buffered shoreline so small gaps in the survey and local pools
# do not split the estuary. Never change the hydraulic spill thresholds.
components, _ = label(mask, structure=np.ones((3,3), dtype=bool))
def component_at(east, north):
    return components[(6885000-north)//8, (east-240000)//8]

jaudy = component_at(244500, 6875000)
if not jaudy or component_at(243400, 6871800) != jaudy:
    raise ValueError("Check the Jaudy channel and Pont Canada before publishing")
if component_at(*pointe) != jaudy:
    raise ValueError("Pointe du Château is outside the Jaudy mask")
if component_at(240553, 6877876) == jaudy:
    raise ValueError("Gouermel is no longer separate in the buffered mask")
mask = components == jaudy
runs = []
for row in mask:
    runs.append(np.flatnonzero(np.diff(np.r_[False,row,False])).tolist())
Path(__file__).with_name('jaudy-mask.json').write_text(json.dumps(runs,separators=(',',':'))+'\n')
print(mask.sum()*0.000064,'km²,',mask.reshape(15,125,10,125).any(axis=(1,3)).sum(),'detail grids')
