"""Pack only the Jaudy cells inside the coastal mask at 1, 4 and 8 m."""
import json
from pathlib import Path
import numpy as np
from terrain_codec import base, compress, decode, delta
from terrain_paths import terrain

root = Path(__file__).parent
mask = np.zeros((1875,1250), dtype=bool)
for y,row in enumerate(json.loads((root/'jaudy-mask.json').read_text())):
    for start,end in zip(row[::2],row[1::2]):
        mask[y,start:end] = True

manifest = {}
for step,name in [(8,'mobile'),(4,'overview'),(1,None)]:
    size = 625 if name else 125  # number of 8 m cells on one side
    total = retained = 0
    for y in range(0,1875,size):
        for x in range(0,1250,size):
            block = f'{x//625-2},{y//625-1}'
            stem = name or f'{(y//125)%5}{(x//125)%5}'
            folder = terrain/'0250_6880'/block
            src = folder/(stem+'.zst')
            total += src.stat().st_size
            part = mask[y:y+size,x:x+size]
            if not part.any():
                continue
            if part.all():
                retained += src.stat().st_size
                continue
            side = 8//step
            include = part.repeat(side,axis=0).repeat(side,axis=1)
            z,r = decode(src.read_bytes(),size*side)
            h = z[include].reshape(1,-1)
            residual = r[include].reshape(1,-1)-base(h)
            # One presence byte per 8 m cell, then four delta planes in scan order.
            frame = compress(part.tobytes()+delta(h)+delta(residual))
            (folder/(stem+'.coast.zst')).write_bytes(frame)
            manifest.setdefault(block,[]).append(stem)
            retained += len(frame)
    print(step,total,retained,round((1-retained/total)*100,1),flush=True)
(root/'jaudy-frames.json').write_text(json.dumps(manifest,indent=2)+'\n')
