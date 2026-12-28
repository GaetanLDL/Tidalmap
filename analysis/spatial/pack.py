"""Pack the marine interpolation tables for the standalone viewer."""
import numpy as np, base64, json, gzip, hashlib
from pathlib import Path
from scipy.ndimage import distance_transform_edt
from scipy.spatial import cKDTree
from pack_overviews import read_mobile,terrain,root
outdir=Path('public')
outdir.mkdir(exist_ok=True)
def write(name,data):
 packed=gzip.compress(data,compresslevel=4,mtime=0)
 filename=name+'-'+hashlib.sha256(packed).hexdigest()[:10]+'.js'
 (outdir/filename).write_bytes(b'document.currentScript.spatial="'+base64.b64encode(packed)+b'";')
 return filename
xy=np.load('xy.npy')
co=np.load('co.npy')
assert len(xy)<65535
info={'points':write('points',np.column_stack([xy,co]).astype('<f4').tobytes()),'tiles':{}}
r=np.memmap('out',mode='r',dtype='=i4',shape=(3750,6875,8))
good=r[:,:,0]>=0
# Optional overlay. One bit per 8 m cell lets the browser trace shortest
# paths on demand without downloading a graph for each point.
info['sea']=write('sea',np.packbits(good,bitorder='little').tobytes())
info['distances']={}
info['phase']={}
tree=cKDTree(xy)
model=json.loads((root/'harmonics.json').read_text())['renote']
m2=model['names'].index('M2')
omega=model['omega'][m2]
coeff=co.astype('f4').astype(float)
m2signal=coeff[:,1+2*m2]+1j*coeff[:,2+2*m2]
def phase_offset(coords,ids,u):
 # Control: same four-neighbour rule, but Euclidean distance across land.
 dist,idx=tree.query(coords,k=5)
 for j in np.flatnonzero(dist[:,3]==dist[:,4]):
  ties=tree.query_ball_point(coords[j],dist[j,3]+1e-8)
  idx[j,:4]=sorted(ties,key=lambda i:(sum((xy[i]-coords[j])**2),i))[:4]
 inv=1/np.maximum(dist[:,:4]**2,1)
 inv[dist[:,0]==0]=[1,0,0,0]
 direct=(inv*m2signal[idx[:,:4]]).sum(1)
 sea=(u*m2signal[ids]).sum(1)
 # Re(C exp(i wt)): a smaller argument means a later maximum.
 delay=np.rint(-np.angle(sea*direct.conj())*3600/omega)
 assert np.all(abs(delay)<16384)
 return (delay+16384).astype('<u2')
print('connected',good.sum(),'isolated',np.sum(np.load('sea.npy')&~good),flush=True)
# Extend the mapping to retained shore cells via the nearest connected pixel.
# Marine path weights are never replaced for a connected wet point.
nearest=distance_transform_edt(~good,return_distances=False,return_indices=True)
used=set()
for key,files in json.loads((root/'littoral.json').read_text()).items():
 x,y=map(int,key.split('_'));a,b=(6890-y)*125,(x-210)*125
 z,s,mask=read_mobile(terrain/files[26])
 q=nearest[:,a:a+625,b:b+625]
 raw=r[q[0],q[1]]
 cells=raw[mask]
 ids=cells[:,:4]
 assert ids.min()>=0 and ids.max()<len(xy)
 used.update(np.unique(ids).tolist())
 d=cells[:,4:]
 w=1/np.maximum(d.astype(float),1)**2
 w[d[:,0]==0]=[1,0,0,0]
 w/=w.sum(axis=1,keepdims=True)
 u=np.rint(w*65535).astype('i4')
 u[:,0]+=65535-u.sum(axis=1).astype('i4')
 assert u.min()>=0
 records=np.zeros((625,625,7),dtype='<u2')
 records[mask]=np.column_stack([ids+1,u[:,1:]])
 # Match the actual quantized interpolation weights. The high bit flags
 # cells whose weights were borrowed from another point.
 distance=np.zeros(mask.shape,dtype='<u2')
 mean=np.rint((d.astype('i8')*u).sum(1)/6553500)
 assert mean.max()<32768
 distance[mask]=mean.astype('u2')
 distance[~good[a:a+625,b:b+625]] |= 32768
 phase=np.full(mask.shape,32768,dtype='<u2')
 valid=good[a:a+625,b:b+625]&mask
 yy,xx=np.nonzero(valid)
 keep=valid[mask]
 phase[valid]=phase_offset(np.column_stack([xx+b,yy+a]),ids[keep],u[keep])
 phases=[]
 names=[]
 paths=[]
 for step in (8,16,32,64):
  f=step//8;n=(625+f-1)//f
  if f==1:
   sample=records
   payload=distance.tobytes()
  else:
   # Same selection as the coarsened terrain, keeping height and sill paired.
   def patches(img):
    return np.pad(img,((0,n*f-625),)*2,constant_values=65535).reshape(n,f,n,f).transpose(0,2,1,3).reshape(n,n,-1)
   h=patches(z).astype('i4')
   v=h!=65535
   err=abs(h*v.sum(2,keepdims=True)-np.where(v,h,0).sum(2,keepdims=True))
   index=np.where(v,err,2**31).argmin(2)
   yy,xx=np.indices((n,n))
   pos=yy*f+index//f,xx*f+index%f
   sample=records[pos]
   # Store the selected subcell to trace from exactly the same 8 m point.
   payload=distance[pos].tobytes()+index.astype('u1').tobytes()
  offset=b'' if f==1 else index.astype('u1').tobytes()
  phases.append(write('phase-'+key+'-'+str(step),(phase if f==1 else phase[pos]).tobytes()+offset))
  paths.append(write('paths-'+key+'-'+str(step),payload))
  names.append(write(key+'-'+str(step),sample.reshape(-1,7).view('u1').T.copy().tobytes()))
 info['tiles'][key]=names
 info['distances'][key]=paths
 info['phase'][key]=phases
 print(key,len(used),flush=True)
(outdir/'manifest.json').write_text(json.dumps(info))
