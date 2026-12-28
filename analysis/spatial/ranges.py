"""Run from repo root with Node and NumPy to rebuild the 2020–35 range overlay."""
import hashlib, base64, gzip, json, subprocess
from pathlib import Path
import numpy as np

root=Path('analysis/spatial')
points=json.loads((root/'manifest.json').read_text())['points']
script=(Path('Tidalmap-data/spatial')/points).read_text()
nodes=np.frombuffer(gzip.decompress(base64.b64decode(script.split('"')[1])),dtype='<f4').reshape(-1,73)[:,2:].copy()
# Reuse the viewer's astronomical basis. Scan all nodes in bounded batches.
src=Path('spatial.js').read_text()
js="""const models=require('./harmonics.json'),HOUR=3600000;
const start=Date.UTC(2020,0,1)-HOUR,stop=Date.UTC(2036,0,1)-HOUR;
"""+src[src.index('function basisAt'):src.index('function dot71')]
def basis(code):
    raw=subprocess.check_output(['node','-e',js+code])
    return np.frombuffer(raw,'<f4').reshape(-1,71)
b=basis("""
const a=new Float32Array(((stop-start)/(HOUR/2)+1)*71);
for(let t=start,i=0;t<=stop;t+=HOUR/2,i+=71)a.set(basisAt(t)[0],i);
process.stdout.write(Buffer.from(a.buffer))
""")
# Screen complete BM–PM–BM cycles by parabolically refined turning points.
# Keep the best 5 per node, then resample each extremum at one-minute intervals.
candidates=[]
for i in range(0,len(nodes),64):
    heights=nodes[i:i+64]@b.T
    for z in heights:
        rising=z[1:]>z[:-1]
        t=np.flatnonzero(rising[1:]!=rising[:-1])+1
        if rising[0]:t=t[1:]
        if len(t)%2==0:t=t[:-1]
        a,m,c=z[t-1],z[t],z[t+1]
        q=m-(c-a)**2/(8*(a+c-2*m))
        r=q[1::2]-np.minimum(q[:-2:2],q[2::2])
        idx=2*np.argpartition(r,-5)[-5:]
        candidates.append(t[idx[:,None]+np.arange(3)])
del b
times,indices=np.unique(candidates,return_inverse=True)
print(len(times),'turning point windows',flush=True)
fine=basis("""
const times="""+json.dumps(times.tolist())+""";
const a=new Float32Array(times.length*61*71);
let i=0;
for(const t of times)for(let m=-30;m<=30;m++,i+=71)a.set(basisAt(start+(t*30+m)*60000)[0],i);
process.stdout.write(Buffer.from(a.buffer))
""").reshape(-1,61,71)
ext=np.empty((len(nodes),5,3))
seconds=np.empty_like(ext)
indices=indices.reshape(ext.shape)
for j in range(len(times)):
    rows,k,l=np.where(indices==j)
    h=nodes[rows]@fine[j].T
    i=np.where(l==1,h.argmax(axis=1),h.argmin(axis=1))
    assert np.all((0<i)&(i<60))
    a,m,c=h[np.arange(len(i))[:,None],i[:,None]+np.arange(-1,2)].astype(float).T
    offset=(a-c)/(2*(a+c-2*m))
    seconds[rows,k,l]=np.rint((times[j]*30+i-30+offset)*60)
    ext[rows,k,l]=m+(c-a)*offset/4
score=ext[:,:,1]-np.minimum(ext[:,:,0],ext[:,:,2])
best=np.arange(len(nodes)),score.argmax(axis=1)
turns=seconds[best].astype(int)
# Blending timestamps only makes sense if the winning cycle is shared.
assert np.all(np.ptp(turns,axis=0)<3*3600), 'Different winning cycles'
assert np.all(np.diff(turns,axis=1)>0)
origin=int(turns.min())
def indexed(a):
    return [0]+np.rint(a).astype(int).tolist()
# Include the fixed Pleubian fallback used before spatial data arrive.
src=Path('tides.js').read_text()
fallback=json.loads(subprocess.check_output(['node','-e',js+
    src[src.index('function harmonic('):src.index('let curveDay')]+
    src[src.index('async function largestRange'):src.index('function speedText')]+
    'largestRange(models.pleubian).then(r=>console.log(JSON.stringify(r)))']))
out=dict(points=points,harmonics=hashlib.sha256(Path('harmonics.json').read_bytes()).hexdigest(),
         mm=indexed(score[best]*1000),epoch=1577833200000+origin*1000,
         seconds=[indexed(t-origin) for t in turns.T],
         heights=[indexed(h*1000) for h in ext[best].T],fallback=fallback)
(root/'ranges.json').write_text(json.dumps(out,separators=(',',':'))+'\n')
