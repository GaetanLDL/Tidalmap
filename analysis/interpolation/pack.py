"""Generate and benchmark Renote interpolation tables from the local demo data."""
import json,base64,gzip,subprocess,tempfile
from pathlib import Path
import numpy as np
data=Path('data').read_text()
nodes=json.loads(data.split('=')[1].split(';')[0])
sea=np.frombuffer(base64.b64decode(data.split('atob("')[1].split('"')[0]),'u1')!=0
assert len(nodes)<65535 and sea.size==625**2
src='625 625\n'+np.where(sea,49,48).astype('u1').tobytes().decode()+'\n'+' '.join(str(x+625*y) for x,y,*_ in nodes)
with tempfile.TemporaryDirectory() as d:
 exe=d+'/weights'
 subprocess.run(['g++','-std=c++17','-O3',str(Path(__file__).with_name('weights.cpp')),'-o',exe],check=True)
 raw=subprocess.check_output([exe],input=src.encode())
r=np.frombuffer(raw,'=i4').reshape(-1,8)
valid=r[:,0]>=0
k=np.flatnonzero(valid)
ids=r[k,:4]
dist=r[k,4:]
w=1/np.maximum(dist.astype(float),1)**2
w[dist[:,0]==0]=[1,0,0,0]
w/=w.sum(axis=1,keepdims=True)
q=np.rint(w*65535).astype('i4')
q[:,0]+=65535-q.sum(axis=1).astype('i4')
assert np.all(q>=0) and np.all(q.sum(axis=1)==65535)
values=np.array([p[-1] for p in nodes])*.0015259255
def predict(weights):
 return sum(weights[:,i,None]*values[ids[:,i]] for i in range(4))
exact=predict(w)
approx=predict(q/65535)
print('covered, excluded',len(k),sum(sea)-len(k))
# 16 m variant shares one representative per 2x2 square. Use the first
# valid cell; assign a separate record to diagonally isolated cells.
x,y=k%625,k//625
group=x//2+313*(y//2)
alone=~valid[k+(1-2*(x%2)).clip(-1,1).astype(int)*(x!=624)] & ~valid[k+625*(1-2*(y%2))*(y!=624)]
group[alone]+=313**2*(1+x[alone]%2)
for step,g in [(8,k),(16,group)]:
 _,idx,mapping=np.unique(g,return_index=True,return_inverse=True)
 records=np.column_stack([ids[idx],q[idx,1:]]).astype('<u2')
 # Byte planes keep the high bytes of small indices highly compressible.
 blob=records.view('u1').T.copy().tobytes()
 packed=gzip.compress(blob,compresslevel=6,mtime=0)
 error=np.abs(approx[idx[mapping]]-exact)*1000
 print(step,len(idx),len(blob),len(packed), 'mm mean/p99/max',error.mean(),np.quantile(error,.99),error.max())
 Path(f'weights{step}.gz').write_bytes(packed)
 if step==8:
  assert (valid==sea).all()
